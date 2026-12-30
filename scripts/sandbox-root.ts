/**
 * Where the sandbox (`scripts/sandbox.ts`) lives, and the tower its config serves: what the agent tools read. Its root is
 * `TOWER_SANDBOX`, else a tower worker's own `/tmp/tower-<callsign>` (lowercase), else `/tmp/tower-sandbox`.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { towerUrl } from '../src/shared/model.ts'
import { readConfig } from '../src/system.ts'
import { callerCallsign } from './caller.ts'

/** The sandbox of a person running it by hand, on port 4399. */
export const SHARED_SANDBOX = '/tmp/tower-sandbox'

const ownRoot = async (): Promise<string> => {
  const callsign = await callerCallsign().catch((err: Error) => {
    throw new Error(`${err.message} to name its sandbox: set TOWER_SANDBOX`)
  })
  return callsign ? `/tmp/tower-${callsign.toLowerCase()}` : SHARED_SANDBOX
}

export const SANDBOX_ROOT = process.env.TOWER_SANDBOX ?? (await ownRoot())
export const SANDBOX_CONFIG = path.join(SANDBOX_ROOT, 'config.json')

/** The URL of the sandbox's tower, from the port in its config. */
export const sandboxUrl = (): string => {
  if (!existsSync(SANDBOX_CONFIG)) throw new Error(`no sandbox at ${SANDBOX_ROOT}: npm run sandbox -- up`)
  return towerUrl(readConfig(SANDBOX_CONFIG))
}
