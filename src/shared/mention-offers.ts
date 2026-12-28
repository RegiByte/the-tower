/**
 * What a composer suggests as the viewer types `@` or `#`: the workers it can mention and the channels it can name,
 * as `<tower-trigger-menu>` lists them, and the wiring that keeps one menu's list current. Every composer that writes a
 * message or a prompt takes the same items, so a worker or a channel is found the same way wherever it is named.
 */
import type { Board, Card } from '../bridge/board.ts'
import { rankedBadges } from './adds.ts'
import { workerKeyOf } from './crews.ts'
import { cardSubject } from './subjects.ts'
import type { Tower } from './shelf-page.ts'

/** An item of the list, as `<tower-trigger-menu items>` takes it. */
type Item = { value: string; label: string; hint?: string; keywords?: string[]; queryOnly?: boolean; trigger: '@' | '#' }

/** A `<tower-trigger-menu>`, as far as `offerMentions` fills it. */
type Menu = HTMLElement & { readonly open: boolean }

/** A message as far as mentions rank by it: who wrote it, by worker key, and when. @since 2.%NEXT:tower% */
export type Said = { author: { w: string }; at: string }

/**
 * Where a composer writes, as mentions rank by it: its floor (a worker on duty there ranks high), who follows it, its
 * recent messages, and the messages of the thread it answers, empty for a new thread or a prompt.
 * @since 2.%NEXT:tower%
 */
export type MentionPlace = { floor: string | undefined; followers: ReadonlySet<string>; history: readonly Said[]; thread: readonly Said[] }

/** A channel as `messaging/channels` names it. */
export type MentionChannel = { home: string; name: string; about: string }

const atOf = (said: Said) => Date.parse(said.at)

const authorActivity = (messages: readonly Said[]) => {
  const activity = new Map<string, number>()
  for (const message of messages) {
    const key = message.author.w
    activity.set(key, Math.max(activity.get(key) ?? 0, atOf(message)))
  }
  return activity
}

/**
 * The workers `@` suggests, one per unambiguous callsign, ranked by the worker's activity in the thread, on duty at
 * this place, or as a past author here. The remaining workers are found by typing their callsign. The words of each
 * worker's badges, which extensions give its card (a role, what it reviews), find it too: typing `@reviewer` lists the
 * workers whose badges say so.
 */
export const workerMentions = (board: Board, place: MentionPlace): Item[] => {
  const inThread = authorActivity(place.thread)
  const inPlace = authorActivity(place.history)
  const holders = new Map<string, { card: Card; floor: string }[]>()
  for (const floor of board.floors)
    for (const card of floor.cards) if (!card.continuedBy) holders.set(card.callsign, [...(holders.get(card.callsign) ?? []), { card, floor: floor.name }])
  const named = [...holders.values()].flatMap((held) => {
    const onDuty = held.filter((h) => h.card.onDuty)
    return onDuty.length === 1 ? onDuty : !onDuty.length && new Set(held.map((h) => workerKeyOf(h.card))).size === 1 ? [held[0]] : []
  })
  return named.map(({ card, floor }) => {
    const value = workerKeyOf(card)
    const threadAt = inThread.get(value)
    const placeAt = inPlace.get(value)
    const activeHere = card.onDuty && (place.followers.has(value) || card.project === place.floor)
    const tier = threadAt !== undefined ? 1 : activeHere ? 2 : !card.onDuty && placeAt !== undefined ? 3 : 4
    const at = threadAt ?? (tier === 3 ? placeAt! : Math.max(placeAt ?? 0, card.enteredAt, card.typedAt ?? 0, card.heardAt ?? 0))
    const keywords = rankedBadges(board, cardSubject(card)).map((badge) => badge.label)
    const item: Item = { value, label: card.callsign, hint: card.onDuty ? floor : `${floor} · off duty`, ...(keywords.length && { keywords }), trigger: '@', ...(tier === 4 && { queryOnly: true }) }
    return { tier, at, item }
  })
    .sort((a, b) => a.tier - b.tier || b.at - a.at || a.item.label.localeCompare(b.item.label))
    .map(({ item }) => item)
}

/**
 * The channels `#` suggests, the most recently written in first (`activity`: each channel's latest message time, by
 * home), then by name.
 */
export const channelMentions = (channels: readonly MentionChannel[], activity: ReadonlyMap<string, number>): Item[] =>
  channels.toSorted((a, b) => {
    const recent = (channel: MentionChannel) => activity.get(channel.home) ?? -Infinity
    return recent(b) - recent(a) || a.name.localeCompare(b.name)
  }).map((channel) => ({ value: channel.home, label: channel.name, hint: channel.about, trigger: '#' }))

/** What `offerMentions` reads as it fills a menu: the tower, the board and the place as they stand now. @since 2.%NEXT:tower% */
export type MentionSource = {
  tower: Tower
  board: () => Board
  place: () => MentionPlace
  /** Said to the viewer when a read the list needs fails. */
  failed: (error: Error) => void
}

/**
 * A menu `offerMentions` fills. `refresh`: fill it again while it is open or has the focus, after the place or the
 * board changed.
 * @since 2.%NEXT:tower%
 */
export type MentionOffer = { refresh(): void }

const q = encodeURIComponent

/**
 * Fills a `<tower-trigger-menu chars="@ #">` (or a `<tower-composer chars="@ #">`'s) with the workers and channels a
 * composer suggests, as it takes the focus and as its list opens. It reads the channels itself each time the field
 * takes the focus, and ranks them by their latest message the first time `#` opens after it.
 * @since 2.%NEXT:tower%
 */
export const offerMentions = (menu: Menu, source: MentionSource): MentionOffer => {
  let channels: readonly MentionChannel[] = []
  let activity: ReadonlyMap<string, number> = new Map()
  let listed = false
  let listing: Promise<void> | undefined
  let ranked = false
  let ranking: Promise<void> | undefined

  const fill = () => {
    const items = JSON.stringify([...workerMentions(source.board(), source.place()), ...channelMentions(channels, activity)])
    if (menu.getAttribute('items') !== items) menu.setAttribute('items', items)
  }
  const refresh = () => {
    if (menu.open || menu.matches(':focus-within')) fill()
  }
  const list = (): Promise<void> => {
    if (listed) return Promise.resolve()
    return (listing ??= source.tower.get('messaging/channels').then((directory) => {
      channels = directory.channels
      listed = true
      refresh()
    }).finally(() => { listing = undefined }))
  }
  const rank = () => {
    if (ranked || ranking) return
    ranked = true
    ranking = list()
      .then(() => Promise.all(channels.map(async ({ home }) => {
        const { messages } = await source.tower.get(`messaging/history?home=${q(home)}&limit=1` as 'messaging/history')
        return [home, messages[0] ? Date.parse(messages[0].at) : -Infinity] as const
      })))
      .then((entries) => {
        activity = new Map(entries)
        if (menu.open) fill()
      })
      .catch((err: Error) => {
        ranked = false
        source.failed(err)
      })
      .finally(() => { ranking = undefined })
  }
  /** A composer stays open for hours: what it suggests is read again each time it takes the focus. */
  const focused = () => {
    listed = ranked = false
    fill()
    list().catch(source.failed)
  }

  menu.querySelector('textarea, input')!.addEventListener('focus', focused)
  menu.addEventListener('openchange', (e) => {
    if (e.target !== menu) return
    const { value, trigger } = (e as CustomEvent<{ value: boolean; trigger: string | null }>).detail
    if (!value) return
    fill()
    if (trigger === '#') rank()
  })
  if (menu.matches(':focus-within')) focused()
  return { refresh }
}
