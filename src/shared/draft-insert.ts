import { composerSubject, type Draft } from './subjects.ts'
import type { Kit, RegionHandle } from './views.ts'

/** Where handed-over text goes: at the caret of the open composer `at`, into the kept draft `key`, or nowhere. */
export type InsertPlace = { t: 'caret'; at: number } | { t: 'kept'; key: string } | { t: 'closed' }

/** A composer open on the page, as the choice reads it: the draft it writes and whether the focus is inside it. */
export type OpenComposer = { draft: string; focused: boolean }

/**
 * Where text a composer's tool hands over for `draft` goes (decision `composer-tools`): into the draft it was started
 * in, never into whatever composer has the focus now. `caret`: a composer of `open` on that draft, the one holding the
 * focus among several, else the first; `kept`: the draft's kept text, its composer closed; `closed`: an `open` draft
 * whose composer is gone, which nothing keeps.
 */
export const insertPlace = (draft: Draft, open: readonly OpenComposer[]): InsertPlace => {
  const on = open.flatMap((c, at) => (c.draft === draft.key ? [{ at, focused: c.focused }] : []))
  const at = on.find((c) => c.focused) ?? on[0]
  if (at) return { t: 'caret', at: at.at }
  return draft.t === 'kept' ? { t: 'kept', key: draft.key } : { t: 'closed' }
}

const SPACE = /\s/

/**
 * `text` as it goes into `value` over `start`..`end`: set apart by a space from a word that touches either side, so
 * words handed over never run into the words beside them.
 */
export const wordsAt = (value: string, start: number, end: number, text: string): string => {
  const before = value[start - 1]
  const after = value[end]
  const lead = before !== undefined && !SPACE.test(before) && !SPACE.test(text[0] ?? ' ') ? ' ' : ''
  const trail = after !== undefined && !SPACE.test(after) && !SPACE.test(text.at(-1) ?? ' ') ? ' ' : ''
  return lead + text + trail
}

/**
 * A kept draft's value with `text` added at its end: the text itself where nothing was kept, the kept text and `text`
 * where it is a string, and the same object with its `text` grown where it holds one. Any other value is no draft.
 */
export const keptWith = (kept: unknown, text: string): string | { text: string } => {
  if (kept === undefined || kept === null) return text
  if (typeof kept === 'string') return kept + wordsAt(kept, kept.length, kept.length, text)
  const held = kept as { text?: unknown }
  if (typeof held === 'object' && typeof held.text === 'string') return { ...held, text: held.text + wordsAt(held.text, held.text.length, held.text.length, text) }
  throw new Error(`this kept draft is neither text nor an object holding its text: ${JSON.stringify(kept)}`)
}

/**
 * A queue per key: `step` for `key` starts once every step begun for that key before it has settled, so two inserts
 * into one draft, a tool streaming its words, each read what the one before wrote.
 */
export const inTurns = () => {
  const last = new Map<string, Promise<unknown>>()
  return <T>(key: string, step: () => Promise<T>): Promise<T> => {
    const run = (last.get(key) ?? Promise.resolve()).then(step, step)
    const settled = run.catch(() => {})
    last.set(key, settled)
    void settled.then(() => last.get(key) === settled && last.delete(key))
    return run
  }
}

/**
 * Mounts the `composer.tools` region in `composer`, on its `draft`, writing to the subject keyed `to`, through `kit`'s
 * `region`. Call it once the draft is restored in its box, so what a tool hands back joins the restored words; close the
 * handle as the composer goes. @since 2.201
 *
 * While the tools stand, the composer's subject is on `kit`'s bus, under `to`, and the composer names it
 * (`data-subject`), so focus anywhere in the composer, its text box included, is on that subject: a chord pressed
 * there runs a command on `composer` with it (since 2.%NEXT:tower%).
 */
export function composerTools(composer: HTMLElement & { readonly tools: HTMLElement; draft: Draft | undefined }, kit: Pick<Kit, 'region' | 'bus'>, draft: Draft, to: string): RegionHandle {
  const subject = composerSubject(draft, to)
  composer.draft = draft
  composer.dataset.subject = subject.key
  kit.bus.publish(subject, to)
  const region = kit.region(composer.tools, 'composer.tools', subject, {})
  return {
    ...region,
    close: () => {
      region.close()
      kit.bus.clear(subject.key)
      if (composer.draft === draft) composer.draft = undefined
      if (composer.dataset.subject === subject.key) delete composer.dataset.subject
    },
  }
}
