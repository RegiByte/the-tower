/** What messaging's reads answer (decision `messaging-log`): messages as their lines, with names read now, never stored. */
import type { Message } from './facts.ts'
import type { Enriched } from './fold.ts'

/** A worker, the user or an extension as a reader sees it: its key, its name now, whether it is on duty. */
export type Party = { w: string; name: string; onDuty: boolean }

/** A message as a read gives it: its line, its thread, its author and addressees by name, its reactions. */
export type MessageView = Message & { root: number; home: string; author: Party; addressed?: Party[]; reactions?: { emoji: string; by: Party[] }[] }

/** Who a message reached, and who of them still has it. */
export type Reach = { reached: Party[]; pending: Party[] }

export type MessagingReads = {
  /** What a worker still has, oldest first, each with why it reached them. @since 2.105 */
  'messaging/pending': { worker: Party; messages: (MessageView & { reasons: string[] })[] }
  /** A worker's own messages, each with who it reached and who still has it. @since 2.105 */
  'messaging/sent': { worker: Party; messages: (MessageView & { reach: Reach })[] }
  /** A message's thread, its root first, and the message's reach. @since 2.105 */
  'messaging/thread/<m>': { m: number; root: number; home: string; reach: Reach; messages: MessageView[] }
  /** A home's messages, or the direct messages between the caller and a worker (`with`). @since 2.105 */
  'messaging/history': { home: string; with?: Party; messages: MessageView[] }
  /** The log's facts after the cursor; `through`, the last one read; `last`, the log's last. @since 2.105 */
  'messaging/facts': { facts: Enriched[]; through: number; last: number }
  /** Every channel with its home key. @since 2.105 */
  'messaging/channels': { channels: { n: number; name: string; about: string; home: string }[] }
  /** A worker's follows, each with the session that made it last. @since 2.106 */
  'messaging/follows': { worker: Party; follows: { on: string; session: string }[] }
  /** The workers following a home or a thread. @since 2.106 */
  'messaging/followers': { on: string; followers: Party[] }
}
