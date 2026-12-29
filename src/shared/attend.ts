import type { Board, Wait } from '../bridge/board.ts'
import { findCard } from './crews.ts'
import { REMIND_MS, ringingSound, type Ring, type Sound } from './rings.ts'
import { askTransitions, asksBeganLine, attentionKeys, attentionOrder, dismissedOn, finishedTransitions, holds, snoozedKeys, isAbout, transitions, waitsBeganLine, type Attended } from './waits.ts'
import type { Handlers, StateEffect, TimerEffect } from './loop.ts'
import type { Viewer } from './viewer.ts'

/**
 * What a viewer is told about what asks for them (the board's waits, extensions' asks and offers): one that begins is
 * said, notified and rung, unless the user dismissed it or the viewer watches its worker; with `remind`, what they heed
 * rings again every `REMIND_MS` while the tower answers. A dismissal is the user's mark (`marks/dismiss`), read back from
 * the board's `dismissed` on every device: out of their way until the worker's next wait, and it closes its notification.
 * The worker the viewer watches is seen (`marks/seen`) while the board holds it finished: opening it, or having it open
 * as its answer comes, ends its finished on every device. The machine is `attendHandlers`, one pure handler per event on `loop.ts`; a renderer's own
 * machine holds `Attending` beside what it draws and hands it every `AttendEvent` (through `attendNext`, or its own
 * `loop`), with executors of what is said, notified, rung and kept in the viewer's record (`viewer.ts`). What the
 * viewer looks at reaches it as events too: the window's `focus` and `visible`, and `watch`.
 */

/** Whether the viewer's window has their eye: focused, and shown on screen. */
export type Eye = { focused: boolean; visible: boolean }

/**
 * The board the last transitions were read against (none until the first, which is silent: what waited when the
 * renderer opened is not news), the keys the user dismissed (the board's `dismissed`, with those dismissed here that the
 * board doesn't carry yet), their ring setting (as their `Viewer` record keeps it),
 * whether the tower stopped answering, which only `lost` says: a board seen again while it is lost is the one it held,
 * and what the viewer looks at: whether their window has their eye, and the worker their view is on (`at`, if any);
 * `saw`, the key of the finished answer last marked seen here, so a board that doesn't carry the mark yet asks no other.
 */
export type Attending = { board: Board | undefined; dismissed: ReadonlySet<string>; ring: Ring; lost: boolean; eye: Eye; at: string | undefined; saw?: string }

/** Attention before any board, the viewer looking at no worker, their window as `eye` says. */
export const attending = (eye: Eye = { focused: true, visible: true }): Attending => ({ board: undefined, dismissed: new Set(), ring: 'once', lost: false, eye, at: undefined })

/** What a window's focus and visibility listeners tell a renderer's machine, one event each. */
export type EyeEvent = { type: 'focus'; focused: boolean } | { type: 'visible'; visible: boolean }

/** What moves attention: a board arriving or lost, the viewer's record or window changing, a wait dismissed, a worker looked at. */
export type AttendEvent =
  | { type: 'board'; board: Board }
  | { type: 'lost'; lost: boolean }
  | { type: 'stored'; viewer: Pick<Viewer, 'ring'> }
  | { type: 'dismiss'; key: string }
  | { type: 'ring'; ring: Ring }
  | { type: 'remind' }
  | EyeEvent
  | { type: 'watch'; at: string | undefined }

/**
 * `announce` a sentence to a polite live region; `notify` the viewer of what began, and `unnotify` once it is over or
 * dismissed; `sound` a ring; `mark` the user's mark of keys dismissed (`marks/dismiss`); `see` the user's mark of a
 * worker seen up to its turns (`marks/seen`); `keep` a field of the viewer's record; the reminder is the timer `remind`.
 */
export type AttendEffect =
  | StateEffect<Attending>
  | { type: 'announce'; text: string }
  | { type: 'notify'; attended: Attended }
  | { type: 'unnotify'; key: string }
  | { type: 'sound'; sound: Sound }
  | { type: 'mark'; keys: string[] }
  | { type: 'see'; session: string; turns: number }
  | { type: 'keep'; field: 'ring'; value: Ring }
  | TimerEffect<AttendEvent>

/** The eye after `e`. */
export const eyeStep = (eye: Eye, e: EyeEvent): Eye => (e.type === 'focus' ? { ...eye, focused: e.focused } : { ...eye, visible: e.visible })

/** The worker the viewer watches: the one their view is on (`at`, if any), while the window has their eye. Its waits ring for nobody. */
export const watching = (eye: Eye, at: string | undefined): string | undefined => (eye.focused && eye.visible ? at : undefined)

/** The worker `a`'s viewer watches. */
export const watchedIn = (a: Attending): string | undefined => watching(a.eye, a.at)

/** What a step calls for beside the next state, which the step returns apart. */
export type AttendOut = Exclude<AttendEffect, StateEffect<Attending>>

export type AttendStep = [Attending, AttendOut[]]

const REMIND: TimerEffect<AttendEvent> = { type: 'timer/start', id: 'remind', ms: REMIND_MS, fire: { type: 'remind' } }

/** Rings `sound` unless rings are off, the next reminder `REMIND_MS` after it. */
const rung = (a: Attending, sound: Sound | undefined): AttendOut[] =>
  !sound || a.ring === 'off' ? [] : [{ type: 'sound', sound }, ...(a.ring === 'remind' ? [REMIND] : [])]

/**
 * What `board` says is out of the user's way (`dismissedOn`: dismissed or held back by a snooze), and of `held`, what
 * was dismissed here that still stands on it and that `prev`, the board before, didn't already hold out of the way: a
 * board built before the mark was written doesn't carry it yet, and one the board let go (a snooze ended) comes back.
 */
const dismissedWith = (board: Board, held: ReadonlySet<string>, prev: Board | undefined): ReadonlySet<string> => {
  const standing = new Set(attentionKeys(board))
  const boardHeld = prev ? dismissedOn(prev) : new Set<string>()
  return new Set([...dismissedOn(board), ...[...held].filter((k) => standing.has(k) && !boardHeld.has(k))])
}

/** The keys out of the user's way on `next` that weren't on `prev`: their notifications close. */
const outOfWayFrom = (prev: Board | undefined, next: Board): string[] => {
  const before = prev ? dismissedOn(prev) : new Set<string>()
  return [...dismissedOn(next)].filter((k) => !before.has(k))
}

/**
 * The waits that hold their worker on `next`, stood on `prev` too and were out of the way there by a snooze, and are no
 * longer: a question snoozed until later is asked again as its snooze ends, as a wait that begins is.
 */
const wokenFrom = (prev: Board | undefined, next: Board): Wait[] => {
  if (!prev) return []
  const held = new Set(snoozedKeys(prev))
  const stood = new Set(prev.waiting.map((w) => w.key))
  const out = dismissedOn(next)
  return next.waiting.filter((w) => holds(w) && stood.has(w.key) && held.has(w.key) && !out.has(w.key))
}

const heeds = (a: Attending) => (x: Attended) => !a.dismissed.has(x.key)

/** The reminder runs while the ring is `remind`, and only then. */
const retime = (ring: Ring): AttendOut => (ring === 'remind' ? REMIND : { type: 'timer/cancel', id: 'remind' })

const into = (state: Attending): AttendEffect => ({ type: 'state', state })

/**
 * What `a` comes to once the worker its viewer watches is seen: its answer marked seen while the board holds it finished, once per
 * answer (`saw`).
 */
const seeing = (a: Attending): AttendEffect[] => {
  const id = watchedIn(a)
  const answer = id === undefined ? undefined : a.board?.finished.find((w) => w.id === id)
  const card = answer && findCard(a.board!, answer.id)
  if (!answer || !card || answer.key === a.saw) return [into(a)]
  return [into({ ...a, saw: answer.key }), { type: 'see', session: card.id, turns: card.turns }]
}

/** The attention machine: one handler per event. */
export const attendHandlers: Handlers<Attending, AttendEvent, AttendEffect> = {
  /**
   * The waits and asks that began are said, notified and rung but for the watched worker's; those that ended close, and
   * so does a finished answer once seen on any device. A policy's offer is among the asks.
   */
  board: (a, { board }) => {
    const waits = transitions(a.board, board)
    const asks = askTransitions(a.board, board)
    const next = { ...a, board, dismissed: dismissedWith(board, a.dismissed, a.board) }
    const heeded = heeds(next)
    const watched = watchedIn(a)
    const waking = wokenFrom(a.board, board)
    const began = [...waits.began, ...waking].filter((w) => heeded(w) && w.id !== watched)
    const text = [waitsBeganLine([...waits.began, ...waking].filter(heeded), (id) => findCard(board, id)!.callsign), asksBeganLine(asks.began.filter(heeded))].filter(Boolean).join(' ')
    const begun = [...began, ...asks.began.filter((x) => heeded(x) && !isAbout(x, watched))]
    return [
      ...seeing(next),
      ...[...waits.ended, ...asks.ended, ...finishedTransitions(a.board, board).ended].map((x): AttendEffect => ({ type: 'unnotify', key: x.key })),
      ...outOfWayFrom(a.board, board).map((key): AttendEffect => ({ type: 'unnotify', key })),
      ...(text ? [{ type: 'announce' as const, text }] : []),
      ...begun.map((attended): AttendEffect => ({ type: 'notify', attended })),
      ...rung(next, ringingSound(begun, watched)),
    ]
  },
  lost: (a, { lost }) => [into({ ...a, lost })],
  /** The ring setting as the viewer's record was read: another renderer of theirs may have changed it. */
  stored: (a, { viewer: { ring } }) => [into({ ...a, ring }), ...(ring === a.ring ? [] : [retime(ring)])],
  /** A wait's or an offer's `key` dismissed: out of the way here at once, marked for every device, its notification closed. */
  dismiss: (a, { key }) => [into({ ...a, dismissed: new Set([...a.dismissed, key]) }), { type: 'mark', keys: [key] }, { type: 'unnotify', key }],
  /** How waits ring chosen: kept for every renderer of the viewer's. */
  ring: (a, { ring }) => [into({ ...a, ring }), { type: 'keep', field: 'ring', value: ring }, retime(ring)],
  /** The reminder is due: what the viewer heeds rings again, but for the watched worker's waits, unless the tower is lost. */
  remind: (a) => {
    if (a.ring !== 'remind') return []
    if (a.lost || !a.board) return [REMIND]
    const sound = ringingSound(attentionOrder(a.board, a), watchedIn(a))
    return sound ? rung(a, sound) : [REMIND]
  },
  focus: (a, e) => seeing({ ...a, eye: eyeStep(a.eye, e) }),
  visible: (a, e) => seeing({ ...a, eye: eyeStep(a.eye, e) }),
  watch: (a, { at }) => seeing({ ...a, at }),
}

/** The state after `e`, and what it calls for beside it. */
export function attendNext(a: Attending, e: AttendEvent): AttendStep {
  const effects = (attendHandlers[e.type] as (a: Attending, e: AttendEvent) => AttendEffect[])(a, e)
  return [effects.find((f): f is StateEffect<Attending> => f.type === 'state')?.state ?? a, effects.filter((f): f is AttendOut => f.type !== 'state')]
}
