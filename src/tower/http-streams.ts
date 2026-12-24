import { randomUUID } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import type http from 'node:http'
import type { Writable } from 'node:stream'
import { eventStream } from './encoding.ts'
import { withLiveness } from '../bridge/status.ts'
import { isLive } from '../bridge/verbs.ts'
import { apiError, isApiError, TRANSPORT, type ApiError, type RouteInput } from '../shared/api.ts'
import { attachJob, attachShell } from '../shared/client.ts'
import type { JobStream } from '../shared/jobs.ts'
import { type Caller } from '../shared/extensions.ts'
import { fileVersions } from '../file-versions.ts'
import type { ScreenMsg, TerminalMsg, VersionMsg } from '../shared/shelf-page.ts'
import type { MessagingMsg } from '../messaging/reads.ts'
import type { ShellStream } from '../shared/terms.ts'
import { mediaTypeOf } from '../shared/media.ts'
import { followPage } from '../page-versions.ts'
import { OK, type Answer } from './answers.ts'
import type { ScreensResource } from './screens.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'
import { fail, type ReadReply } from './http-replies.ts'
import type { shownFiles } from './http-shown.ts'

type Deps = {
  paths: ConfigResource['paths']
  system: SystemResource
  mirrors: ScreensResource
  messaging: MessagingResource
  shownPage: ReturnType<typeof shownFiles>['shownPage']
  versionRead: (read: string, caller: Caller) => Promise<ReadReply | undefined>
}

export const httpStreams = ({ paths, system, mirrors, messaging, shownPage, versionRead }: Deps) => {
  /**
   * A viewer that stops reading (a suspended tab, a frozen web view) is closed once it has read nothing of what waits
   * for it this long, or once this much waits: a stream's bytes can't be skipped, and its client reconnects and starts
   * again from a snapshot. A burst (every monitor's snapshot on one connection) can wait for a moment, well under both.
   */
  const STALL_MS = 30_000
  const MAX_BEHIND = 64 * 1024 * 1024

  /** Each event stream with writes waiting, and the timer that closes it unless they drain first. */
  const stalls = new Map<Writable, NodeJS.Timeout>()

  const unstall = (out: Writable) => {
    clearTimeout(stalls.get(out))
    stalls.delete(out)
  }

  const sse = (out: Writable, data: unknown) => {
    if (out.writableEnded || out.destroyed) return
    out.write(`data: ${JSON.stringify(data)}\n\n`)
    if (out.writableLength > MAX_BEHIND) return void out.destroy()
    if (!out.writableNeedDrain || stalls.has(out)) return
    stalls.set(out, setTimeout(() => out.destroy(), STALL_MS))
    out.once('drain', () => unstall(out))
  }

  type Stop = () => void

  /**
   * A snapshot of the session's screen, then its output as the host logs it; a session no longer running has only
   * its snapshot, its last frame. `undefined` for a session nobody logged.
   */
  async function screenStream(id: string, send: (msg: ScreenMsg) => void): Promise<Stop | undefined> {
    const session = system.session(id)
    if (!session) return
    const { facts } = session
    const running = isLive(withLiveness(facts.state, id, system.live()?.ids ?? new Set()).status)
    if (running) {
      const stop = await mirrors.watch(id, {
        snapshot: ({ data, cols, rows }) => send({ t: 'snapshot', data, cols, rows, exited: false }),
        event: (event) => {
          if (event[1] === 'o') send({ t: 'o', data: event[2] })
          if (event[1] === 'r') send({ t: 'r', size: event[2] })
          if (event[1] === 'x') send({ t: 'x', exitCode: event[2].exitCode })
        },
      })
      if (stop) return stop
    }
    send({ t: 'snapshot', ...(await mirrors.lastFrame(id)), exited: true })
    return () => {}
  }

  /** How many terminals are open on each session. */
  const terminals = new Map<string, number>()

  /** A session's screen stream, opened by an interactive terminal: its snapshot says how many others are open. */
  async function terminalStream(id: string, send: (msg: TerminalMsg) => void): Promise<Stop | undefined> {
    const others = terminals.get(id) ?? 0
    terminals.set(id, others + 1)
    let open = true
    const close = () => {
      if (!open) return
      open = false
      if (terminals.get(id) === 1) terminals.delete(id)
      else terminals.set(id, terminals.get(id)! - 1)
    }
    const stop = await screenStream(id, (msg) => send(msg.t === 'snapshot' ? { ...msg, terminals: others } : msg)).catch((err) => {
      close()
      throw err
    })
    if (!stop) {
      close()
      return
    }
    return () => {
      stop()
      close()
    }
  }

  const shellStream = (id: string, send: (msg: ShellStream) => void): Stop => attachShell(paths.terms, id, send)
  const jobStream = (id: string, send: (msg: JobStream) => void): Stop => attachJob(paths.jobsSocket, id, send)

  const openSse = (req: http.IncomingMessage, res: http.ServerResponse) => {
    const out = eventStream(req, res)
    return out.on('close', () => unstall(out))
  }

  async function streamScreen(id: string, req: http.IncomingMessage, res: http.ServerResponse) {
    if (!system.session(id)) return fail(res, 'not_found', `No session "${id}"`)
    const out = openSse(req, res)
    let gone = false
    let stop: Stop | undefined
    req.on('close', () => ((gone = true), stop?.()))
    stop = await screenStream(id, (msg) => sse(out, msg))
    if (gone) stop?.()
  }

  /** A daemon's stream of a PTY, a shell's or a job's, until its end or an error, which close the response. */
  function streamPty<M extends { t: string }>(stream: (id: string, send: (msg: M) => void) => Stop, id: string, req: http.IncomingMessage, res: http.ServerResponse) {
    const out = openSse(req, res)
    const stop = stream(id, (msg) => {
      sse(out, msg)
      if (msg.t === 'x' || msg.t === 'error') out.end()
    })
    req.on('close', stop)
  }

  /**
   * Streams multiplexed onto one SSE connection per client: a browser holds at most six connections to a host, and
   * every live screen would otherwise take one. The client opens `GET /mux`, learns its id from the first message,
   * then adds and drops streams by `POST /mux/watch {mux, key, path}` and `/mux/unwatch {mux, key}`. Each event
   * arrives as `{key, data}`, `data` being a message of the stream at `path` (src/shared/shelf-page.ts `Streams`).
   */
  type Mux = { out: Writable; streams: Map<string, Promise<Stop | undefined>> }
  const muxes = new Map<string, Mux>()

  function openMux(req: http.IncomingMessage, res: http.ServerResponse) {
    const id = randomUUID()
    const mux: Mux = { out: openSse(req, res), streams: new Map() }
    muxes.set(id, mux)
    sse(mux.out, { t: 'mux', id })
    req.on('close', () => {
      muxes.delete(id)
      for (const stream of mux.streams.values()) void stream.then((stop) => stop?.())
    })
  }

  const versions = fileVersions()

  /**
   * The versions of a shown html page as the shown read serves it (`followPage`): of the page and of every module file
   * its bundle reads or would read but finds gone (`shownPage`), found again by the same bundling on each change.
   */
  const shownPageVersions = (id: string, page: string, send: (msg: VersionMsg) => void): Promise<Stop> =>
    followPage(page, async () => {
      const text = statSync(page, { throwIfNoEntry: false })?.isFile() ? readFileSync(page, 'utf8') : undefined
      return text === undefined ? [] : (await shownPage(id, page, text)).modules
    }, versions.watch, send)

  /**
   * The versions of the file a read serves (`version/shown/<id>/<path>`), the read answered first as over HTTP for
   * `caller`: refused with its failure, or as `invalid` when what it answers is no file.
   */
  async function versionStream(read: string, send: (msg: VersionMsg) => void, caller: Caller): Promise<Stop | ApiError> {
    const reply = await versionRead(read, caller)
    if (!reply) return apiError('not_found', `No read at "${read}" serves a file`)
    if (reply.t === 'file') return reply.shownBy !== undefined && mediaTypeOf(reply.file) === 'text/html' ? shownPageVersions(reply.shownBy, reply.file, send) : versions.watch(reply.file, send)
    if (isApiError(reply.body)) return reply.body
    return apiError('invalid', `${read} answers no file: a version is a file's, of a read that serves one (shown, shelf, collection)`)
  }

  const streamAt = (path: string, send: (msg: ScreenMsg | TerminalMsg | ShellStream | JobStream | VersionMsg | MessagingMsg) => void, caller: Caller): Promise<Stop | ApiError | undefined> => {
    if (path === 'messaging/live') return Promise.resolve(messaging.live(send))
    const version = /^version\/(.+)$/.exec(path)?.[1]
    if (version) return versionStream(version, send, caller)
    const screen = /^screen\/([\w-]+)$/.exec(path)?.[1]
    if (screen) return screenStream(screen, send)
    const terminal = /^terminal\/([\w-]+)$/.exec(path)?.[1]
    if (terminal) return terminalStream(terminal, send)
    const shell = /^shell\/([\w-]+)$/.exec(path)?.[1]
    if (shell) return Promise.resolve(shellStream(shell, send))
    const job = /^job\/([\w-]+)\/screen$/.exec(path)?.[1]
    return Promise.resolve(job ? jobStream(job, send) : undefined)
  }

  async function muxWatch({ mux: muxId, key, path }: RouteInput['mux/watch'], caller: Caller): Promise<Answer> {
    const mux = muxes.get(muxId)
    if (!mux) return apiError('not_found', `No mux "${muxId}"`)
    void mux.streams.get(key)?.then((stop) => stop?.())
    const stream = streamAt(path, (data) => sse(mux.out, { key, data }), caller)
    /** A stream that fails to open answers its watch with the failure, and the mux holds it as one with nothing to stop. */
    mux.streams.set(key, stream.then((opened) => (typeof opened === 'function' ? opened : undefined), () => undefined))
    const opened = await stream
    if (!opened) return apiError('not_found', `Nothing streams at "${path}"`)
    return typeof opened === 'function' ? OK : opened
  }

  function muxUnwatch({ mux: muxId, key }: RouteInput['mux/unwatch']): Answer {
    const mux = muxes.get(muxId)
    void mux?.streams.get(key)?.then((stop) => stop?.())
    mux?.streams.delete(key)
    return OK
  }

  /** The mux's verbs, which hold this server's connections: every other verb is the dispatch's. */
  const MUX: { [R in keyof typeof TRANSPORT]: (input: RouteInput[R], caller: Caller) => Answer | Promise<Answer> } = { 'mux/watch': muxWatch, 'mux/unwatch': muxUnwatch }

  const clearStalls = () => {
    for (const timer of stalls.values()) clearTimeout(timer)
    stalls.clear()
  }

  return { streamScreen, streamPty, shellStream, jobStream, openMux, MUX, clearStalls }
}
