import { QUOTE, notesWords, watchNotes } from './notes.ts'
import { retryReads } from './retry.ts'
import { type Board, type ThreadKinds, isSubjectHome, threadKinds, workerCardOf } from '/lib/board.js'
import { lampOf } from '/lib/cards.js'
import { clientOf } from '/lib/client.js'
import { morph } from '/lib/morph.js'
import { type Mount, type TabWords, type ViewCtx, ICON, viewLayer } from '/lib/view.js'
import { distinctNames, esc } from '/lib/words.js'
import { type Drawn, type FactSeen, type MessageView, type Party, type Seen, USER, WAITING, argsOf, changesDrawn, documentWords, partnersOf, placeOf, placesOf, unreadIn } from './model.ts'

const inbox = await clientOf<{
  homesSeenOn(board: Board): Seen | undefined
  isMuted(board: Board, home: string): boolean
  isClosed(board: Board, home: string, latest: number): boolean
  closeCall(home: string, through: number): readonly [string, unknown]
}>('/x/inbox/inbox.js', {
  homesSeenOn: () => undefined,
  isMuted: () => false,
  isClosed: () => false,
  closeCall: (home, through) => ['inbox/close', { home, through }],
})

/**
 * `comms/side`: Messages' column beside the main pane, at the rail's `side` scale. What waits on the user, then the
 * channels, the workers the user has direct messages with (the latest first) and the documents with mail, a follow,
 * their own posts or unsent notes, each a link to its place in `comms/home`, with how many of its messages wait on the user, else, while the
 * Inbox keeps how far the user read each place, how many are new to them. The open place is marked from the main
 * pane's location. A direct conversation or a document the user closed leaves the list until a message past the close
 * is written there. Its tab is the rail's badge: how many messages wait on the user, else how many are new to them.
 */

const ID = 'comms/side'
const HOME = 'comms/home'

/** How many of the user's direct messages are read to list who they are with: the latest. */
const PAGE = 500

/** How many of a place's messages past its mark are read to count what is new there: past it, the count reads `99+`. */
const RECENT = 100

const STYLE = `:where([data-view="${ID}"]) {
  display: flex; flex-direction: column; min-height: 0; height: 100%; font: var(--fs-l)/1.4 var(--ui); color: var(--ink);
  & .side-head { display: flex; align-items: center; min-height: 52px; padding: 0 var(--sp-l) 0 var(--sp-xl); flex: none; }
  & .side-head h1 { margin: 0; flex: 1; font: var(--display-weight) var(--fs-xl)/1.2 var(--display); }
  & .list { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: var(--sp-l); padding: var(--sp-xs) var(--sp-m) var(--sp-xl); }
  & .group h2 { display: flex; align-items: center; height: 26px; margin: 0; padding: 0 var(--sp-m); font: var(--fs-m)/1 var(--ui); color: var(--faint); }
  & .home { display: flex; align-items: center; gap: var(--sp-m); width: 100%; min-height: 30px; padding: 0 var(--sp-m); border: 0; border-radius: var(--radius-control);
    background: none; color: var(--muted); font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
  & .home:hover { background: var(--hover); color: var(--ink); }
  & .home:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .home[aria-current] { background: var(--panel-2); color: var(--ink); }
  & .home:is(.waits, .unread) { color: var(--ink); font-weight: 700; }
  & .home.muted:not(.waits) { color: var(--faint); }
  & .home.muted:not(.waits):is(:hover, [aria-current]) { color: var(--ink); }
  & .mute { display: grid; place-items: center; width: 14px; flex: none; color: var(--faint); }
  & .mute .icon { width: 14px; height: 14px; }
  & .new { flex: none; color: var(--muted); font: 400 var(--fs-s)/1 var(--ui); font-variant-numeric: tabular-nums; }
  & .notes { display: flex; align-items: center; gap: var(--sp-2xs); white-space: nowrap; }
  & .pre { width: 14px; flex: none; display: grid; place-items: center; color: var(--faint); }
  & .pre .icon { width: 14px; height: 14px; }
  & .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .sub { color: var(--faint); font-weight: 400; }
  & .count { min-width: 20px; height: 18px; padding: 0 6px; border-radius: var(--radius-pill); background: var(--accent); color: var(--panel);
    font: 700 var(--fs-xs)/18px var(--ui); text-align: center; font-variant-numeric: tabular-nums; }
  & form.home { cursor: text; }
  & form.home input { flex: 1; min-width: 0; padding: 0; border: 0; outline: none; background: none; color: var(--ink); font: inherit; }
  & .closable { position: relative; display: flex; align-items: center; }
  & .closable .home { padding-right: 30px; }
  & .closable .close { position: absolute; right: var(--sp-xs); display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0;
    border-radius: var(--radius-control); background: none; color: var(--muted); cursor: pointer; opacity: 0; }
  & .closable .close .icon { width: 14px; height: 14px; }
  & .closable:is(:hover, :focus-within) .close { opacity: 1; }
  & .closable .close:hover { background: var(--panel-2); color: var(--ink); }
  & .closable .close:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  @media (hover: none) { & .closable .close { opacity: 1; } }
  & .said { padding: 0 var(--sp-m); color: var(--ink); font-size: var(--fs-s); }
  & .failed { margin: var(--sp-l); color: var(--ink); }
}`

const MUTED = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.5a3.5 3.5 0 0 1 6.2-2.2M11.5 7.5v1.8l1.3 2.2H5M6.6 13.2a1.6 1.6 0 0 0 2.8 0M2 14 14 2"/></svg>'

const INBOX = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l2-6h8l2 6v4H2zM2 9h3.5l1 1.5h3l1-1.5H14"/></svg>'

/** A place the column lists: its home, its words (a document's folder too while another listed has its name), how many of its messages wait on the user, and its latest messages, read while the Inbox keeps marks. */
type Entry = { home: string; name: string; folder?: string; waits: number; party?: Party; latest?: number; recent?: MessageView[] }

type Read = { waiting: number; channels: Entry[]; direct: Entry[]; documents: Entry[]; subjects: Entry[] }

/**
 * What the column draws from the log: every channel and document it lists, the user's inbox, and every message that
 * reaches the user, which a direct conversation's messages at the other worker's inbox do unless the user wrote them.
 */
const drawnOf = (read: Read): Drawn => ({
  homes: new Set([`inbox:${USER}`, ...read.channels.map((e) => e.home), ...read.documents.map((e) => e.home), ...read.subjects.map((e) => e.home)]),
  roots: new Set(),
  messages: new Set(),
  reached: true,
})

/**
 * The channel a message arrived at that changes only what is new there: by someone else, reaching nothing of the
 * user's, at a channel the column lists. Undefined for any other fact.
 */
const newAtChannel = (fact: FactSeen, read: Read): Entry | undefined =>
  (fact.t === 'post' || fact.t === 'reply') && fact.w !== USER && !(USER in (fact.reach ?? {})) ? read.channels.find((e) => e.home === fact.home) : undefined

type Tower = ViewCtx['tower']

/** A home the column lists by its discussions, not as a channel or a conversation: a document's, a path's, a subject's. */
const discussed = (home: string) => !/^(channel|inbox):/.test(home)

/** The user's own discussions of documents and subjects, including replies in threads somebody else opened. */
const writtenIn = async (tower: Tower) => {
  const homes = new Set<string>()
  let after = 0
  for (;;) {
    const { messages } = await tower.get(`messaging/sent?worker=user&after=${after}&limit=500` as 'messaging/sent')
    for (const { home } of messages) {
      if (discussed(home)) homes.add(home)
    }
    if (messages.length < 500) return homes
    after = messages.at(-1)!.n
  }
}

const notedHomes = (notes: Record<string, number>) => Object.keys(notes).filter((home) => notes[home])

/** How many of `messages` wait in each place. */
const waitsByPlace = (messages: readonly MessageView[], placeOf: (m: MessageView) => string): Map<string, number> => {
  const by = new Map<string, number>()
  for (const m of messages) by.set(placeOf(m), (by.get(placeOf(m)) ?? 0) + 1)
  return by
}

/** Each of `entries` with its messages past its mark, or its latest while it has none: what can be new there. */
const withRecent = (tower: Tower, entries: Entry[], seen: Seen): Promise<Entry[]> =>
  Promise.all(
    entries.map(async (e) => {
      if (seen.muted.includes(e.home)) return e
      const mark = seen.seen[e.home]
      const page = mark === undefined ? '' : `&after=${mark}`
      const { messages } = await tower.get(`messaging/history?home=${encodeURIComponent(e.home)}${page}&limit=${RECENT}` as 'messaging/history')
      return { ...e, recent: messages }
    }),
  )

/** The number of a place's newest message, none while it holds none. */
const latestIn = async (tower: Tower, home: string): Promise<number | undefined> =>
  (await tower.get(`messaging/history?home=${encodeURIComponent(home)}&limit=1` as 'messaging/history')).messages[0]?.n

/**
 * What the column lists; with what can be new in each place while the Inbox keeps marks (`seen`), so it can be
 * counted, and each document's newest message, so it can be closed.
 */
const readSide = async (tower: Tower, seen: Seen | undefined, homes: string[], kinds: ThreadKinds): Promise<Read> => {
  const [pending, follows, channels, inbox] = await Promise.all([
    tower.get('messaging/pending?worker=@user' as 'messaging/pending'),
    tower.get('messaging/follows?worker=@user' as 'messaging/follows'),
    tower.get('messaging/channels'),
    tower.get(`messaging/history?home=@user&limit=${PAGE}` as 'messaging/history'),
  ])
  const placeOf = placesOf([...inbox.messages, ...pending.messages])
  const waits = waitsByPlace(pending.messages, placeOf)
  const listed = new Set([...follows.follows.map((f) => f.on), ...pending.messages.map((m) => m.home), ...homes])
  const documents = [...listed].filter((h) => /^(doc|path):/.test(h))
  const subjects = [...listed].filter((h) => isSubjectHome(h, kinds))
  const recent = (entries: Entry[]) => (seen ? withRecent(tower, entries, seen) : entries)
  const [channelsListed, direct, docs, subjectsListed] = await Promise.all([
    recent(channels.channels.map((c) => ({ home: c.home, name: c.name, waits: waits.get(c.home) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name))),
    recent(partnersOf(inbox.messages, pending.messages, placeOf).map(({ party: p, latest }) => ({ home: `@${p.w}`, name: p.name, waits: waits.get(`@${p.w}`) ?? 0, party: p, latest }))),
    Promise.all(documents.map(async (h) => ({ home: h, name: documentWords(h)!.name, waits: waits.get(h) ?? 0, latest: seen ? await latestIn(tower, h) : undefined }))).then(recent),
    Promise.all(subjects.map(async (h) => {
      const latest = await tower.get(`messaging/history?home=${encodeURIComponent(h)}&limit=1` as 'messaging/history')
      return { home: h, name: latest.names[h] ?? h, waits: waits.get(h) ?? 0, latest: latest.messages[0]?.n }
    })).then((entries) => recent(entries.sort((a, b) => a.name.localeCompare(b.name)))),
  ])
  return { waiting: pending.messages.length, channels: channelsListed, direct, documents: docs, subjects: subjectsListed }
}

/** How many of a place's messages are new to the user, of its latest; none while the Inbox keeps no marks. */
const newIn = (e: Entry, seen: Seen | undefined): number => (seen && e.recent ? unreadIn(e.recent, seen, e.home) : 0)

/** A count of what is new as the column writes it: past the latest read, `99+`. */
const newWords = (n: number): string => (n === 0 ? '' : n >= RECENT ? `${RECENT - 1}+` : String(n))

/**
 * The rail's badge: what waits on the user, loud, else what is new to them across every place, quiet, so new
 * messages never drown out what waits.
 */
const tabOf = (read: Read, seen: Seen | undefined): TabWords | undefined => {
  if (read.waiting) return { text: String(read.waiting), tone: 'unseen', tip: `Messages for you: ${read.waiting}. They stay in Messages for you until you reply, react, or select Clear.` }
  const fresh = [...read.channels, ...read.direct, ...read.documents].reduce((n, e) => n + newIn(e, seen), 0)
  return fresh ? { text: newWords(fresh), tip: `${newWords(fresh)} new` } : undefined
}

export const mount: Mount = (host, ctx) => {
  const { tower, kit } = ctx
  let board = ctx.board
  let shown: { t: 'reading' } | { t: 'read'; read: Read } | { t: 'failed'; message: string } = { t: 'reading' }
  let written = new Set<string>()
  let notes: Record<string, number> = {}
  let naming = false
  /** Hidden while another rail entry is open: it stops drawing and goes on reading, since its tab is the rail's badge. */
  let hidden = false
  /** A channel just opened, gone to by the first read begun after it, if that read lists it. */
  let opening: string | undefined
  let said = ''
  host.innerHTML = `<style>${viewLayer(STYLE)}</style><div class="side-head"><h1>Messages</h1></div><nav class="list" aria-label="Messages" data-list></nav>`
  const list = host.querySelector<HTMLElement>('[data-list]')!

  const openHome = () => {
    const at = kit.location?.()
    return at?.view === HOME ? placeOf(at.args).home : undefined
  }
  const href = (home: string) => esc(kit.href?.({ view: HOME, subject: 'board', args: argsOf({ home }) }) ?? '#')
  /** A document's row says where it lives in its tip. */
  const tipOf = (home: string) => {
    const doc = documentWords(home)
    return doc ? ` title="${esc(doc.where)}"` : ''
  }
  const row = (open: string | undefined, e: Entry, pre: string, sub = '') => {
    const seen = inbox.homesSeenOn(board)
    const fresh = e.waits ? '' : newWords(newIn(e, seen))
    const muted = inbox.isMuted(board, e.home) ? ' muted' : ''
    const tally = e.waits ? `<span class="count">${e.waits}</span>` : muted ? `<span class="mute">${MUTED}</span>` : fresh ? `<span class="new" title="${esc(`${fresh} new`)}">${fresh}</span>` : ''
    const count = notes[e.home]
    const unsent = count ? `<span class="new notes" title="${esc(`${notesWords(count)} on ${e.name} kept on the document, not sent yet`)}">${QUOTE}${notesWords(count)}</span>` : ''
    return `<a class="home${e.waits ? ' waits' : fresh ? ' unread' : ''}${muted}"${muted && ' title="Muted"'} href="${href(e.home)}" data-go="${esc(e.home)}"${e.home === open ? ' aria-current="page"' : ''}><span class="pre">${pre}</span><span class="name"${tipOf(e.home)}>${e.folder ? `<span class="sub">${esc(e.folder)}/</span>` : ''}${esc(e.name)}${sub}</span>${unsent}${tally}</a>`
  }

  const draw = () => {
    if (hidden) return
    if (shown.t !== 'read') return morph(list, shown.t === 'failed' ? `<p class="failed">${esc(shown.message)}</p>` : '')
    const { read } = shown
    const open = openHome() ?? (kit.location?.()?.view === HOME ? WAITING : undefined)
    const lamp = (p: Party) => {
      const card = workerCardOf(board, p.w)
      return `<span class="lamp ${card ? lampOf(card) : 'quiet'}"></span>`
    }
    const offDuty = (p: Party) => ((workerCardOf(board, p.w)?.onDuty ?? p.onDuty) ? '' : ' <span class="sub">· off duty</span>')
    const direct = (e: Entry): Entry => ({ ...e, name: workerCardOf(board, e.party!.w)?.callsign ?? e.name })
    const shut = (e: Entry) => e.latest !== undefined && inbox.isClosed(board, e.home, e.latest)
    const listed = read.direct.filter((e) => !shut(e)).map(direct)
    const listedDocuments = read.documents.filter((e) => !shut(e))
    const names = distinctNames(listedDocuments.map((e) => e.home.replace(/^(doc|path):/, '')))
    const documents = listedDocuments.map((e, i): Entry => {
      const cut = names[i]!.lastIndexOf('/')
      return cut > 0 ? { ...e, name: names[i]!.slice(cut + 1), folder: names[i]!.slice(0, cut) } : e
    })
    const closable = !!inbox.homesSeenOn(board)
    /** A row with a close beside it while the Inbox keeps marks and the place holds a message to close it through. */
    const closableRow = (e: Entry, html: string, label: string) =>
      `<div class="closable">${html}${closable && e.latest !== undefined ? `<button class="close" data-close="${esc(e.home)}" data-through="${e.latest}" aria-label="${esc(label)}" title="Close: it comes back when a message arrives; its history stays, and what waits on you stays in Messages for you">${ICON.close}</button>` : ''}</div>`
    const directRow = (e: Entry) => closableRow(e, row(open, e, lamp(e.party!), offDuty(e.party!)), `Close the conversation with ${e.name}`)
    const documentRow = (e: Entry) => closableRow(e, row(open, e, ICON.doc), `Close the discussion of ${e.folder ? `${e.folder}/` : ''}${e.name}`)
    const subjects = read.subjects.filter((e) => !shut(e))
    const subjectRow = (e: Entry) => closableRow(e, row(open, e, ICON.thread), `Close the discussion of ${e.name}`)
    const newChannel = naming
      ? `<form class="home" data-new><span class="pre">#</span><input name="name" placeholder="new-channel" aria-label="New channel's name" pattern="[a-z0-9][a-z0-9-]*" autocomplete="off"></form>`
      : `<button class="home" data-naming><span class="pre">${ICON.plus}</span><span class="name sub">New channel</span></button>`
    morph(
      list,
      `<div class="group">${row(open, { home: WAITING, name: 'Messages for you', waits: read.waiting }, INBOX)}</div>
      <div class="group"><h2>Channels</h2>${read.channels.map((e) => row(open, e, '#')).join('')}${newChannel}${said ? `<p class="said">${esc(said)}</p>` : ''}</div>
      ${listed.length ? `<div class="group"><h2>Direct messages</h2>${listed.map(directRow).join('')}</div>` : ''}
      ${documents.length ? `<div class="group"><h2>Documents</h2>${documents.map(documentRow).join('')}</div>` : ''}
      ${subjects.length ? `<div class="group"><h2>Subjects</h2>${subjects.map(subjectRow).join('')}</div>` : ''}`,
    )
    const made = opening && list.querySelector<HTMLAnchorElement>(`a[data-go="${CSS.escape(opening)}"]`)
    if (made) ((opening = undefined), made.click())
  }

  let tab: TabWords | undefined
  /** Tells the page the rail's badge changed, when it did. */
  const retab = () => {
    const next = shown.t === 'read' ? tabOf(shown.read, inbox.homesSeenOn(board)) : undefined
    if (JSON.stringify(next) === JSON.stringify(tab)) return
    tab = next
    host.dispatchEvent(new CustomEvent('tab', { bubbles: true }))
  }

  let reading: Promise<void> | undefined
  let again = false
  /** The latest recount asked for at each channel since the last whole read began: one answering after it is dropped. */
  const recounts = new Map<string, number>()
  const retry = retryReads(() => void reread())
  const reread = (): Promise<void> => {
    if (reading) return ((again = true), reading)
    const going = opening
    recounts.clear()
    reading = readSide(tower, inbox.homesSeenOn(board), [...written, ...notedHomes(notes)], threadKinds(board))
      .then(
        (read) => ((shown = { t: 'read', read }), retry.landed()),
        (err: Error) => ((shown = { t: 'failed', message: `Messages couldn't be read: ${err.message}` }), retry.failed()),
      )
      .then(() => {
        reading = undefined
        draw()
        if (opening === going) opening = undefined
        retab()
        if (again) return ((again = false), reread())
      })
    return reading
  }
  /**
   * Reads again what is new at one channel the column lists, while the Inbox keeps marks: nothing else there changed.
   * While a whole read is under way, that read starts again once it answers instead, so it ends after this message.
   */
  const recount = (channel: Entry) => {
    const seen = inbox.homesSeenOn(board)
    if (!seen) return
    if (reading) return void (again = true)
    const asked = (recounts.get(channel.home) ?? 0) + 1
    recounts.set(channel.home, asked)
    void withRecent(tower, [channel], seen).then(
      ([next]) => {
        if (shown.t !== 'read' || recounts.get(channel.home) !== asked) return
        shown = { t: 'read', read: { ...shown.read, channels: shown.read.channels.map((e) => (e.home === channel.home ? next! : e)) } }
      },
      (err: Error) => ((shown = { t: 'failed', message: `Messages couldn't be read: ${err.message}` }), retry.failed()),
    ).then(() => {
      if (closed) return
      draw()
      retab()
    })
  }
  let settle: ReturnType<typeof setTimeout> | undefined
  const soon = () => {
    clearTimeout(settle)
    settle = setTimeout(reread, 120)
  }

  host.addEventListener('click', (e) => {
    const at = (e.target as Element).closest<HTMLElement>('[data-go],[data-naming],[data-close]')
    if (!at) return
    if (at.dataset.close) {
      const { close: home, through } = at.dataset
      return void (tower.call as (v: string, b: unknown) => Promise<unknown>)(...inbox.closeCall(home, Number(through))).catch((err: Error) => {
        said = err.message
        draw()
      })
    }
    if (at.dataset.naming !== undefined) {
      naming = true
      said = ''
      draw()
      return void list.querySelector<HTMLInputElement>('[data-new] input')?.focus()
    }
    if (!kit.href) {
      e.preventDefault()
      kit.go({ view: HOME, subject: 'board', args: argsOf({ home: at.dataset.go! }) })
    }
  })
  host.addEventListener('submit', (e) => {
    const form = (e.target as Element).closest<HTMLFormElement>('[data-new]')
    if (!form) return
    e.preventDefault()
    const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim()
    if (!name) return
    void (tower.call as (v: string, b: unknown) => Promise<{ n: number }>)('messaging/channel', { name, about: '' }).then(
      ({ n }) => {
        naming = false
        said = ''
        opening = `channel:${n}`
        void reread()
      },
      (err: Error) => {
        said = err.message
        draw()
      },
    )
  })
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && naming) {
      naming = false
      said = ''
      draw()
    }
  })
  host.addEventListener('focusout', (e) => {
    const form = (e.target as Element).closest('[data-new]')
    if (naming && form && !form.contains(e.relatedTarget as Node)) {
      naming = false
      said = ''
      draw()
    }
  })

  const unstore = watchNotes(tower, (next) => {
    const before = new Set(notedHomes(notes))
    const after = notedHomes(next)
    notes = next
    if (before.size !== after.length || after.some((home) => !before.has(home))) void reread()
    else draw()
  })
  let unwatch = () => {}
  let closed = false
  void tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts').then(async ({ last }) => {
    written = await writtenIn(tower)
    if (closed) return
    void reread()
    unwatch = tower.messaging(last, (msg) => {
      if (msg.t !== 'fact') {
        shown = { t: 'failed', message: `Messages stopped following the log: ${msg.message}` }
        return draw()
      }
      const { fact } = msg
      if ((fact.t === 'post' || fact.t === 'reply') && fact.w === 'user' && fact.home && discussed(fact.home)) {
        written.add(fact.home)
      }
      if (shown.t !== 'read') return soon()
      const channel = newAtChannel(fact, shown.read)
      if (channel) return recount(channel)
      if (changesDrawn(fact, drawnOf(shown.read))) soon()
    })
  }).catch((err: Error) => ((shown = { t: 'failed', message: `Messages couldn't be read: ${err.message}` }), draw()))

  return {
    update(next) {
      const [was, now] = [inbox.homesSeenOn(board), inbox.homesSeenOn(next)]
      board = next
      if (now && (!was || was.muted.join('\n') !== now.muted.join('\n'))) void reread()
      draw()
      retab()
    },
    visible(on) {
      hidden = !on
      if (on) draw()
    },
    tab: () => tab,
    close() {
      closed = true
      clearTimeout(settle)
      retry.stop()
      unwatch()
      unstore()
    },
  }
}
