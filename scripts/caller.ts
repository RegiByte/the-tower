/**
 * The worker running an agent tool: its callsign, read from its own card on the board of the tower that started it.
 * The sandbox's `run` and `env` unset the worker's session so nothing reaches the real tower, and name the worker in
 * `TOWER_SANDBOX_CALLER` instead, so a tool run against the sandbox still knows whose it is.
 */
import path from 'node:path'
import { callerHeaders } from '../src/shared/api.ts'
import { towerUrl } from '../src/shared/model.ts'
import type { BoardMsg } from '../src/shared/shelf-page.ts'
import { readConfig } from '../src/system.ts'
import { firstMessage } from '../src/sse.ts'

export const SANDBOX_CALLER = 'TOWER_SANDBOX_CALLER'

/** A Claude the tower started: its session, and the hooks socket next to the config of the tower that runs it. */
const worker = process.env.TOWER_SESSION_ID && process.env.TOWER_HOOKS_SOCKET ? { session: process.env.TOWER_SESSION_ID, hooks: process.env.TOWER_HOOKS_SOCKET } : undefined

/** The worker's callsign, from the first board of the tower that started it. */
const callsignOf = async ({ session, hooks }: { session: string; hooks: string }): Promise<string> => {
  const tower = towerUrl(readConfig(path.join(path.dirname(hooks), 'config.json')))
  const res = await fetch(`${tower}/board`, { headers: callerHeaders(session) }).catch((err: Error) => {
    throw new Error(`No tower answers at ${tower} to name this worker (${err.message})`)
  })
  const msg = await firstMessage<BoardMsg>(res)
  if (!msg) throw new Error(`The tower at ${tower} closed the board stream before sending a board`)
  if ('error' in msg) throw new Error(`The tower at ${tower} can't build the board: ${msg.error.message}`)
  const card = msg.board.floors.flatMap((f) => f.cards).find((c) => c.id === session)
  if (!card) throw new Error(`The tower at ${tower} has no session ${session}`)
  return card.callsign
}

let asked: Promise<string | undefined> | undefined

/** The callsign of the worker running this, or undefined when no worker does (a person at a shell); read once. */
export const callerCallsign = (): Promise<string | undefined> =>
  (asked ??= process.env[SANDBOX_CALLER] !== undefined ? Promise.resolve(process.env[SANDBOX_CALLER]) : worker ? callsignOf(worker) : Promise.resolve(undefined))
