/**
 * The worker running an agent tool: its callsign, read from its own card on the board of the tower that started it.
 * The sandbox's `run` and `env` unset the worker's session so nothing reaches the real tower, and keep it under
 * `TOWER_SANDBOX_CALLER_SESSION` and `TOWER_SANDBOX_CALLER_HOOKS` instead, so a tool run against the sandbox that
 * acts on the worker's own things (tool:ios's device) can still look it up.
 */
import path from 'node:path'
import { callerHeaders } from '../src/shared/api.ts'
import { towerUrl } from '../src/shared/model.ts'
import type { BoardMsg } from '../src/shared/shelf-page.ts'
import { readConfig } from '../src/system.ts'
import { firstMessage } from '../src/sse.ts'

export const SANDBOX_CALLER_SESSION = 'TOWER_SANDBOX_CALLER_SESSION'
export const SANDBOX_CALLER_HOOKS = 'TOWER_SANDBOX_CALLER_HOOKS'

type Worker = { session: string; hooks: string }

const workerOf = (session: string | undefined, hooks: string | undefined): Worker | undefined =>
  session && hooks ? { session, hooks } : undefined

/** A Claude the tower started: its session, and the hooks socket next to the config of the tower that runs it. */
export const worker =
  workerOf(process.env.TOWER_SESSION_ID, process.env.TOWER_HOOKS_SOCKET) ??
  workerOf(process.env[SANDBOX_CALLER_SESSION], process.env[SANDBOX_CALLER_HOOKS])

/** The worker's callsign, from the first board of the tower that started it. */
const callsignOf = async ({ session, hooks }: Worker): Promise<string> => {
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
  (asked ??= worker ? callsignOf(worker) : Promise.resolve(undefined))
