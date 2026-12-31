import type { SystemView } from '../src/bridge/board.ts'
import type { Config } from '../src/shared/model.ts'
import { NO_MARKS } from '../src/bridge/marks.ts'

/** A system with nothing in it under `config`, with `over` set. */
export const viewOf = (config: Config, over: Partial<SystemView> = {}): SystemView => ({
  config,
  sessions: [],
  host: undefined,
  processes: [],
  peers: [],
  shells: [],
  jobs: [],
  heldJobs: [],
  items: [],
  repos: new Map(),
  firstReads: new Map(),
  logFiles: new Map(),
  readings: [],
  streams: [],
  extensions: [],
  stores: [],
  paths: { config: '/config.json', collections: '/c' },
  keeps: [],
  themes: {},
  offeredThemes: {},
  renderersAt: '',
  viewers: {},
  marks: NO_MARKS,
  mail: [],
  pending: new Map(),
  pressure: undefined,
  now: 0,
  ...over,
})
