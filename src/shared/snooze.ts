import type { Board, Card, SnoozedWorker } from '../bridge/board.ts'
import { clockAt, esc } from './format.ts'

/**
 * Snoozing a worker, as every renderer offers it: the choices of how long, the time each wakes it in the viewer's own
 * time zone, the calls that mark it, and how a snooze is said. The tower stores only the time (`marks/snooze`).
 */

/** The hour of the morning a "tomorrow morning" snooze wakes at, in the viewer's time zone. */
const MORNING_HOUR = 9

/** Before this hour a "tomorrow morning" snooze wakes the same day's morning: the night still belongs to the day before. */
const NIGHT_ENDS_HOUR = 5

const HOUR_MS = 3_600_000

/** How long a snooze lasts: an hour, three, till the next morning, or until the worker needs the user. @since 2.%NEXT:tower% */
export type SnoozeChoice = 'hour' | 'hours' | 'morning' | 'needs'

/** The choices in the order every renderer offers them, each with its label. @since 2.%NEXT:tower% */
export const SNOOZE_CHOICES: readonly { choice: SnoozeChoice; label: string }[] = [
  { choice: 'hour', label: 'For an hour' },
  { choice: 'hours', label: 'For 3 hours' },
  { choice: 'morning', label: 'Tomorrow morning' },
  { choice: 'needs', label: 'Until it needs you' },
]

/** The next morning after `now` (epoch ms), at `MORNING_HOUR` in the viewer's time zone. */
const morningAfter = (now: number) => {
  const at = new Date(now)
  if (at.getHours() >= NIGHT_ENDS_HOUR) at.setDate(at.getDate() + 1)
  at.setHours(MORNING_HOUR, 0, 0, 0)
  return at.getTime()
}

/** When a snooze chosen at `now` wakes the worker (epoch ms): none for `needs`, which waits until it needs the user. @since 2.%NEXT:tower% */
export const snoozeUntil = (choice: SnoozeChoice, now: number): number | undefined =>
  choice === 'hour' ? now + HOUR_MS : choice === 'hours' ? now + 3 * HOUR_MS : choice === 'morning' ? morningAfter(now) : undefined

/** How a snooze is said: `until 17:40`, `until Wed 9:00`, or `until it needs you`. @since 2.%NEXT:tower% */
export const snoozeSaid = (snooze: Pick<SnoozedWorker, 'until'>, now: number) => (snooze.until === undefined ? 'until it needs you' : `until ${clockAt(snooze.until, now)}`)

/** The call that snoozes the worker on `card` with `choice`, made at `now`. @since 2.%NEXT:tower% */
export const snoozeCall = (card: Pick<Card, 'id'>, choice: SnoozeChoice, now: number) => {
  const until = snoozeUntil(choice, now)
  return ['marks/snooze', { session: card.id, ...(until !== undefined && { until }) }] as const
}

/** The call that wakes the worker on `card`. @since 2.%NEXT:tower% */
export const wakeCall = (card: Pick<Card, 'id'>) => ['marks/wake', { session: card.id }] as const

/** The value of a snooze menu's item that wakes the worker. */
export const WAKE = 'wake'

/**
 * What a snooze menu offers on the worker `id` of `board` at `now`: each choice, the time it wakes as its hint, after
 * waking it on a worker snoozed, whom a new snooze takes from now. An item's value is its `SnoozeChoice`, or `WAKE`.
 * @since 2.%NEXT:tower%
 */
export const snoozeItems = (board: Board, id: string, now: number) => {
  const snoozed = board.snoozed.find((s) => s.id === id)
  const choices = SNOOZE_CHOICES.map(({ choice, label }) => {
    const until = snoozeUntil(choice, now)
    return { value: choice as string, label, hint: until === undefined ? 'only its questions, screens and failures show' : `until ${clockAt(until, now)}` }
  })
  return snoozed ? [{ value: WAKE, label: 'Wake now', hint: `snoozed ${snoozeSaid(snoozed, now)}` }, ...choices] : choices
}

/** A `<tower-menu>` (`/lib-ui/menu.js`) a renderer holds for snoozing. @since 2.%NEXT:tower% */
export type SnoozeMenu = HTMLElement & { items: ReturnType<typeof snoozeItems>; openAt(payload: string, anchor: Element): Promise<unknown> }

/**
 * Opens `menu` under `anchor` with what it offers on the worker `id` of `board` at `now` (`snoozeItems`), and resolves
 * to the value chosen, `undefined` once it closes with none. Focus goes back to `anchor` when the menu left it nowhere.
 * @since 2.%NEXT:tower%
 */
export const chooseSnooze = async (menu: SnoozeMenu, board: Board, id: string, anchor: HTMLElement, now: number): Promise<string | undefined> => {
  let chosen: string | undefined
  const take = (e: Event) => (chosen = (e as CustomEvent<{ value: string }>).detail.value)
  menu.addEventListener('action', take)
  menu.items = snoozeItems(board, id, now)
  try {
    await menu.openAt(id, anchor)
  } finally {
    menu.removeEventListener('action', take)
  }
  if (chosen === undefined && anchor.isConnected && (document.activeElement === document.body || menu.contains(document.activeElement))) anchor.focus()
  return chosen
}

/** Whether the worker on `card` is one a snooze means something for: on duty, or with an answer the user hasn't seen. */
const snoozable = (board: Board, card: Card) => card.onDuty || board.finished.some((w) => w.id === card.id) || board.waiting.some((w) => w.id === card.id)

/**
 * What a worker's head says of snoozing it, beside its status: until when it is snoozed, which wakes it when pressed;
 * else a snooze that opens the menu of how long (`chooseSnooze`), on a worker a snooze means something for. The same in
 * every renderer: `data-snooze` and `data-wake` carry the worker's id. @since 2.%NEXT:tower%
 */
export const snoozeHeadHtml = (board: Board, card: Card, now: number) => {
  const snoozed = board.snoozed.find((s) => s.id === card.id)
  if (snoozed) return `<button class="dismiss" data-wake="${esc(card.id)}" aria-label="Wake ${esc(card.callsign)}, snoozed ${esc(snoozeSaid(snoozed, now))}" data-tip="wake: its answers wait on you again">snoozed ${esc(snoozeSaid(snoozed, now))} · wake</button>`
  return snoozable(board, card) ? `<button class="dismiss" data-snooze="${esc(card.id)}" aria-haspopup="menu" data-tip="snooze: its answers wait until later, its questions still reach you">snooze</button>` : ''
}
