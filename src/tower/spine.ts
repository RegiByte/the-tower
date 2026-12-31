/**
 * The tower process as a system of braided resources, each started once its dependencies have and halted before them
 * (decision `spine`). The core's pieces:
 *
 *   core:config     the config's path and the system root's, the config as the file holds it now, and the code the
 *                   tower started on (`servedNow`)
 *   core:system     the live view of every log, stream, collection and daemon (src/system.ts), and who hears it change
 *   core:perf       server timings while observed, board-stream opens always (perf.ts)
 *   core:publisher  the board, and the clients of `GET /board` (publisher.ts)
 *   core:messaging  the messaging log's one writer and its verbs and reads (src/messaging/desk.ts)
 *   core:wakes      the wake engine: a worker's session logs a wake when messages arrive for it (wakes.ts)
 *   core:screens    the sessions' screens: running ones' mirrors, ended ones' last frames (screens.ts)
 *   core:dispatch   every verb's handler (dispatch.ts)
 *   core:slots      the slot loop: the extensions' slots, the policies' among them (src/slots.ts)
 *   core:http       the renderer API on the config's port (http.ts)
 *   core:extensions what the board and `GET /extensions` show of the extensions (extensions.ts)
 *
 * and one resource per extension the config and the checkout declare, `x:<cap>`, beside them (extensions.ts).
 */
import { defineResource, type StartedSystem, type StartedResource } from 'braided'
import { towerPort } from '../shared/model.ts'
import { configPath, systemPaths } from '../shared/paths.ts'
import { extensionSlots, runSlots } from '../slots.ts'
import { readConfig, takenConfig, watchSystem } from '../system.ts'
import { messagingDesk } from '../messaging/desk.ts'
import { dispatch } from './dispatch.ts'
import { extensions, type ExtensionsResource } from './extensions.ts'
import { httpServer } from './http.ts'
import { perf } from './perf.ts'
import { publisher, type PublisherResource } from './publisher.ts'
import { screens } from './screens.ts'
import { servedNow } from './served.ts'
import { wakes } from './wakes.ts'

/**
 * The config is read again on every call: the user edits it at any time, and every read sees the edit. The port is
 * read plainly: a JSON object short of what the tower takes still lets it come up and say so on the board. `served` is
 * the code the tower runs, read once as it starts: the process runs that code until it restarts.
 */
export const config = defineResource({
  start: () => {
    const paths = systemPaths(configPath())
    return { paths, read: () => takenConfig(paths.config), port: () => towerPort(readConfig(paths.config)), served: servedNow() }
  },
  halt: () => {},
})
export type ConfigResource = StartedResource<typeof config>

export const system = defineResource({
  dependencies: ['core:config'],
  start: async ({ 'core:config': { paths } }: { 'core:config': ConfigResource }) => {
    const listeners = new Set<() => void>()
    const live = await watchSystem(paths, () => {
      for (const listener of listeners) listener()
    })
    /** Calls `listener` after anything the system holds changes, until the returned function is called. */
    const onChange = (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }
    return { ...live, onChange }
  },
  halt: (live) => live.stop(),
})
export type SystemResource = StartedResource<typeof system>

type MessagingDeps = { 'core:config': ConfigResource; 'core:system': SystemResource; 'core:publisher': PublisherResource; 'core:extensions': ExtensionsResource }

/** Messaging's desk: closed until the http server, holding the port, opens it (decision `messaging-log`). */
export const messaging = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:extensions'],
  start: ({ 'core:config': { paths, read }, 'core:system': system, 'core:publisher': { everyCard, liveCards, cardsAt, latestBoard, mailFrom }, 'core:extensions': holder }: MessagingDeps) => {
    const desk = messagingDesk({ claims: holder.claims, views: holder.views, paths, readConfig: read, sessions: system.sessions, session: system.session, until: system.until, cards: () => everyCard(Date.now()), board: latestBoard, liveCards: () => liveCards(Date.now()), cardReads: () => cardsAt(Date.now()), now: () => new Date(), onChange: system.onChange, blocks: holder.messageBlocks, providerOf: holder.providerOf })
    mailFrom(desk, desk.onChange)
    return desk
  },
  halt: (desk) => desk.close(),
})
export type MessagingResource = StartedResource<typeof messaging>

type SlotsDeps = { 'core:config': ConfigResource; 'core:publisher': PublisherResource; 'core:extensions': ExtensionsResource }

export const slots = defineResource({
  dependencies: ['core:config', 'core:publisher', 'core:extensions'],
  start: ({ 'core:config': { read }, 'core:publisher': { board }, 'core:extensions': holder }: SlotsDeps) => runSlots([extensionSlots(holder, read, board)]),
  halt: ({ stop }) => stop(),
})

/** The tower's system: the core's resources by name. */
export const tower = () => ({
  'core:config': config,
  'core:system': system,
  'core:extensions': extensions,
  'core:perf': perf,
  'core:publisher': publisher,
  'core:messaging': messaging,
  'core:wakes': wakes,
  'core:screens': screens,
  'core:dispatch': dispatch,
  'core:slots': slots,
  'core:http': httpServer,
})
export type TowerResources = ReturnType<typeof tower>
export type TowerSystem = StartedSystem<TowerResources>
