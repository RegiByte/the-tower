/**
 * The prompts a runtime holds in its own queue, typed into its composer while its main loop's turn ran and not yet
 * taken into that turn. Derived from the log alone: the tower keeps no queue.
 *
 * A runtime that names a queued prompt (opencode's inbox: `prompt` with an `id`, delivered by `prompt.accepted` with
 * the same `id`) says both ends. Claude Code logs a prompt submitted mid-turn as it queues it and nothing as it delivers
 * it, so its delivery is inferred: every prompt it queued is taken at the main loop's next `tool.result`, which the step
 * after it reads; once a turn ends, by an Esc or by itself, Claude opens a turn on the oldest queued prompts, merging
 * those sent close together, and its `turn.started` names the last of them, which is taken with every one before it
 * (recorded on 2.1.349). That inference would be wrong if Claude delivered a queued prompt anywhere else, such as
 * inside a subagent's loop, opened a turn on a text other than the prompt as submitted, or put a prompt back in the
 * composer (its Up arrow, "Press up to edit queued messages"): the prompt would read queued until the main loop's next
 * tool result or a turn named by it, or taken while it waits in the composer.
 */
import type { Happening, MidTurn } from './events.ts'

/** A prompt waiting in its runtime's queue: when it was submitted (epoch ms), its origin as logged, its text, and the runtime's id for it. */
export type Queued = { at: number; origin: string; text: string; id?: string }

type Prompt = Extract<Happening, { t: 'prompt' }>

/**
 * Whether a prompt the log announces waits in its runtime's queue: one submitted from the composer, by the user or a
 * worker typing through the tower, that the runtime names by id, or that was typed while the main loop's turn runs
 * (`working`) on a runtime that queues those. A notice an app-server or plugin delivers is none, nor a message another
 * Claude session sends (`peer`), which Claude logs as it delivers it.
 */
export const waits = (prompt: Prompt, midTurn: MidTurn | undefined, working: boolean): boolean =>
  prompt.origin === 'composer' && (prompt.id !== undefined || (midTurn === 'queue' && working))

/** The prompts `happening` takes into the main loop's turn, out of `queued`: none when it takes none. */
export const taken = <Q extends { text: string; id?: string }>(queued: readonly Q[], happening: Happening): Q[] => {
  if ('agent' in happening && happening.agent !== undefined) return []
  if (happening.t === 'prompt.accepted') return happening.id === undefined ? [] : queued.filter((q) => q.id === happening.id)
  const unnamed = queued.filter((q) => q.id === undefined)
  if (happening.t === 'tool.result') return unnamed
  if (happening.t !== 'turn.started') return []
  if (happening.text === undefined) return unnamed
  return unnamed.slice(0, unnamed.findIndex((q) => q.text === happening.text) + 1)
}

/** `queued` without the prompts `happening` takes in; the same array when it takes none. */
export const queuedAfter = (queued: Queued[], happening: Happening): Queued[] => {
  const out = taken(queued, happening)
  return out.length ? queued.filter((q) => !out.includes(q)) : queued
}
