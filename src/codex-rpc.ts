/**
 * A client of a Codex app-server listening on a unix socket (`codex app-server --listen unix://…`), which speaks JSON-RPC
 * in WebSocket text frames: enough to ask it something and start a turn. It subscribes to nothing, so the server sends
 * it no thread's notifications, and it answers no request the server makes: the TUI connected to the same server does.
 */
import { randomBytes } from 'node:crypto'
import http from 'node:http'
import type { Duplex } from 'node:stream'

export type CodexRpc = { call: (method: string, params: unknown) => Promise<unknown>; close: () => void }

/** How long a request waits for its answer before it fails. */
const ANSWER_MS = 15_000

const TEXT = 0x1
const CLOSE = 0x8
const PING = 0x9
const PONG = 0xa

/** A frame a client sends: final, masked, its length in the shortest form. */
const frame = (opcode: number, payload: Buffer): Buffer => {
  const mask = randomBytes(4)
  const length = payload.length
  const head =
    length < 126
      ? Buffer.from([0x80 | opcode, 0x80 | length])
      : length < 65_536
        ? Buffer.from([0x80 | opcode, 0x80 | 126, length >> 8, length & 0xff])
        : Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(length)); return b })()])
  return Buffer.concat([head, mask, payload.map((byte, i) => byte ^ mask[i % 4])])
}

/** The whole frames at the start of `buffer`, unmasked as a server sends them, and the bytes after them. */
const framesIn = (buffer: Buffer): { frames: { fin: boolean; opcode: number; payload: Buffer }[]; rest: Buffer } => {
  const frames = []
  let at = 0
  for (;;) {
    if (buffer.length < at + 2) break
    const fin = (buffer[at] & 0x80) !== 0
    const opcode = buffer[at] & 0x0f
    let length = buffer[at + 1] & 0x7f
    let start = at + 2
    if (length === 126) {
      if (buffer.length < at + 4) break
      length = buffer.readUInt16BE(at + 2)
      start = at + 4
    } else if (length === 127) {
      if (buffer.length < at + 10) break
      length = Number(buffer.readBigUInt64BE(at + 2))
      start = at + 10
    }
    if (buffer.length < start + length) break
    frames.push({ fin, opcode, payload: buffer.subarray(start, start + length) })
    at = start + length
  }
  return { frames, rest: buffer.subarray(at) }
}

const upgraded = (socket: string): Promise<Duplex> =>
  new Promise((resolve, reject) => {
    const request = http.request({
      socketPath: socket,
      path: '/',
      headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': randomBytes(16).toString('base64'), 'sec-websocket-version': '13' },
    })
    request.on('upgrade', (_response, stream: Duplex, head: Buffer) => {
      if (head.length) stream.unshift(head)
      resolve(stream)
    })
    request.on('response', (response) => reject(new Error(`the Codex app-server at ${socket} answered ${response.statusCode} to a WebSocket upgrade`)))
    request.on('error', reject)
    request.end()
  })

/** A connection to the app-server at `socket`, initialized as the client `name`. */
export const connectCodex = async (socket: string, name: string): Promise<CodexRpc> => {
  const stream = await upgraded(socket)
  const waiting = new Map<number, { resolve: (result: unknown) => void; reject: (err: Error) => void }>()
  let next = 0
  let buffer: Buffer = Buffer.alloc(0)
  let parts: Buffer[] = []
  const send = (message: object) => stream.write(frame(TEXT, Buffer.from(JSON.stringify(message))))
  const fail = (err: Error) => {
    for (const { reject } of waiting.values()) reject(err)
    waiting.clear()
  }
  const take = (text: string) => {
    const message = JSON.parse(text) as { id?: number; method?: string; result?: unknown; error?: { message?: string } }
    if (message.method !== undefined || message.id === undefined) return
    const waiter = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error) waiter?.reject(new Error(`the Codex app-server refused: ${message.error.message ?? JSON.stringify(message.error)}`))
    else waiter?.resolve(message.result)
  }
  stream.on('data', (chunk: Buffer) => {
    const { frames, rest } = framesIn(Buffer.concat([buffer, chunk]))
    buffer = rest
    for (const { fin, opcode, payload } of frames) {
      if (opcode === PING) stream.write(frame(PONG, payload))
      else if (opcode === CLOSE) stream.end()
      else if (opcode === TEXT || opcode === 0) {
        parts.push(payload)
        if (fin) {
          const text = Buffer.concat(parts).toString()
          parts = []
          take(text)
        }
      }
    }
  })
  stream.on('error', fail)
  stream.on('close', () => fail(new Error(`the Codex app-server at ${socket} closed the connection`)))
  const call = (method: string, params: unknown): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = ++next
      const timer = setTimeout(() => waiting.delete(id) && reject(new Error(`the Codex app-server didn't answer ${method} in ${ANSWER_MS / 1000} s`)), ANSWER_MS)
      waiting.set(id, {
        resolve: (result) => (clearTimeout(timer), resolve(result)),
        reject: (err) => (clearTimeout(timer), reject(err)),
      })
      send({ id, method, params })
    })
  await call('initialize', { clientInfo: { name, title: null, version: '0' }, capabilities: { experimentalApi: true } })
  send({ method: 'initialized' })
  return { call, close: () => stream.destroy() }
}
