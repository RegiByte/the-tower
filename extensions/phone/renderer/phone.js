/**
 * Phone: the tower on a phone. Three tabs, each answering one question: the Inbox, what needs you (`inbox.js`) and the
 * messages for you, drawn by Messages' own view (`comms/home`, at its place of what waits on you); Workers,
 * how everyone is, and who went home (`workers.js`); the Library, what was made (`library.js`). The tabs show on their
 * roots and on a list, and hide inside a subject: a worker on its Brief with what writes to it at the foot
 * (`card.composer`), a document in the view the tower picks for its type (`board.main`). An ask that takes more than
 * one tap opens its sheet in a drawer over the screen (`ask.js`).
 *
 * The hash is the route: empty for the Inbox, `#workers`, `#library`, `#l/<collection or shelf entry>` a list,
 * `#g/<project>` a floor's past workers, `#w/<id>` a worker, `#d/<subject>[~<file>]` a document (a shelf entry's file
 * after the `~`). Each screen keeps its scroll, its floor and its search on its history entry, and each sheet, the
 * phone's own and every drawer a view opens, is an entry of its own, so Back and the OS gesture close it first and
 * find everything as it was left.
 */
import '/lib-ui/drawer.js'
import '/lib-ui/fields.js'
import '/lib-ui/popover.js'
import '/lib-ui/toolbar.js'
import '/lib-ui/menu.js'
import { followViewport } from '/lib-ui/viewport.js'
import { otherScheme } from '/lib/design.js'
import { callOf, can, cardSubject, offeredCall, parentOf as subjectParent, runVerb, shownSubject, subjectAt } from '/lib/board.js'
import { answerCss, answerIn, refusalSaid } from '/lib/answer.js'
import { archivedCard, archivesMoved, verbLabel, letGoAsk, letGoneLine, reapAsk, boardErrorHtml, archiveWant, drawnTitle, headOf, HUE_CSS, headHueOf, lampOf, needsCount, seenCall, snoozeCall, snoozeSaid, wakeCall, waitsOnYouOf, washes, shelfKind, shownTitle, statusWord, stoppedTurnLine, wordsOf } from '/lib/cards.js'
import { closableNoticer, toaster, toastsCss, watchTips } from '/lib/chrome.js'
import { clientOf } from '/lib/client.js'
import { placeIn, pushOnLinks } from '/lib/history.js'
import { actionId, actionRegion, actionWords, addedActions, busOf, declaredLayout, dialogLabel, displayed, isCommand, layoutKey, layoutOf, offeredIn, ordered, pickView, regionsOf, runActionOn, runCommandWith, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { subjectMenu, subjectMenus } from '/lib/palette.js'
import { SUBJECT_MENU, subjectAreaHtml, subjectButtonHtml, subjectMenuHtml } from '/lib/elements.js'
import { failureOf, heldHandlers, loop, noReads, reading, valueOf } from '/lib/machine.js'
import { markdownCss } from '/lib/markdown.js'
import { closedIn, hiring, spawnIn, spawnSource } from '/lib/spawn.js'
import { hueProperties, NO_HUE, sendHome, allFloorsRow, deleteAsk, componentsLayer, copyTelling, floorPickCss, floorRows, floorSheet, ICON, morphPanel, mountItemList, panelsCss, viewHost, writeSince } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { inboxLine, needsHtml, snoozedHtml, TERMINAL } from './inbox.js'
import { confirmHtml, menuHtml, phoneMenu, waitMenu } from './menu.js'
import { argsOf, argsPart, collectionRows, docHash, libraryHtml, listHash, listOfDoc, neighbours, rowHash, shelfRows, viewHash } from './library.js'
import { goneRowsHtml, needsLook, onDuty, workersHtml, workersLine } from './workers.js'

/**
 * @import { Board, Card, CardShown, FloorCollection, Renderer, ShelfEntry, Subject } from '/lib/board.js'
 * @import { ArchiveReads } from '/lib/cards.js'
 * @import { CommandKit, DisplayOpts, Hosted, Kit, ListRow, Location, View } from '/lib/view.js'
 * @import { Layout, Region } from '/lib/layout.js'
 * @import { Headline } from './library.js'
 * @import { HistoryEntry } from '/lib/history.js'
 * @import { SpawnSource } from '/lib/spawn.js'
 * @typedef {typeof import('/x/inbox/inbox.js')} InboxClient
 */

/**
 * Where the phone stands.
 * @typedef {{ t: 'inbox' } | { t: 'workers' } | { t: 'library' } | { t: 'list', key: string } | { t: 'gone', project: string } | { t: 'worker', id: string, pane: string | undefined } | { t: 'doc', key: string, arg: string | undefined, args: string[], view: string | undefined }} Route
 */

const bar = /** @type {HTMLElement} */ (document.getElementById('bar'))
const screen = /** @type {HTMLElement} */ (document.getElementById('screen'))
const tabs = /** @type {HTMLElement} */ (document.getElementById('tabs'))
document.head.append(Object.assign(document.createElement('style'), { textContent: componentsLayer(panelsCss + markdownCss + toastsCss + answerCss + floorPickCss + HUE_CSS) }))
watchTips(document)
/**
 * Nothing zooms the page: iOS Safari pinches it whatever `touch-action` says once a pinch outlasts its first gesture
 * event, so every gesture event and every move of two fingers is refused.
 */
const unzoomed = (/** @type {Event} */ e) => e.preventDefault()
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, unzoomed, { passive: false })
document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), { passive: false })

/** Whether a field that raises the keyboard has the focus. */
const typing = () => document.activeElement?.matches('input, textarea, [contenteditable="true"], [contenteditable=""]') ?? false

/**
 * The app follows the part of the screen above the keyboard (`followViewport`): its foot, and a field there, meet the
 * keyboard, and return to the screen's foot as it closes.
 */
followViewport(document.documentElement)

const stack = /** @type {HTMLElement} */ (document.getElementById('toasts'))
const toast = toaster(stack)
const notice = closableNoticer(stack)
const bus = busOf()

/** The Inbox as the bundled `inbox` extension derives it; empty, and nothing marked, where it doesn't run. */
const inbox = await /** @type {typeof clientOf<InboxClient>} */ (clientOf)('/x/inbox/inbox.js', { inboxOf: () => [], needsYou: () => false, unreadOn: () => 0 })

const declared = /** @type {Renderer} */ ((await tower.get('renderers')).renderers.find((/** @type {Renderer} */ r) => r.name === 'phone'))
/** The region a document's screen is: a shown file or a shelf entry opens there in the view the tower picks for its type. */
const SCREEN = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'board.main'))
/** The region a worker's screens are, its segments: its Brief first, and every other view on its card the layout keeps. */
const PANES = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'card.panes'))
/** The region over the screen: a view display asks for there, drawn in a tall sheet. */
const DIALOG = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'board.dialog'))
const LAYOUT_KEY = layoutKey('phone')
const CONFIG_LAYOUT = usableConfigLayout(declared)
/** @type {Layout | undefined} */
let viewerLayout = /** @type {Layout | undefined} */ (await tower.store.get(LAYOUT_KEY))

/** The board as the tower last sent it, and what each board after the first draws. */
const boards = { latest: /** @type {Board | undefined} */ (undefined), next: () => {} }
/** Since when there is no live board: the times drawn stop there until the next one. @type {number | undefined} */
let staleAt
/**
 * The board's failure stays over the last board drawn, until the tower sends a board again; a lost tower dims it.
 * @param {(Error & { code: string }) | undefined} error
 */
const showBoardError = (error) => {
  const lostAt = error?.code === 'disconnected' ? staleAt : undefined
  const shown = /** @type {HTMLElement} */ (document.getElementById('board-error'))
  shown.innerHTML = error ? boardErrorHtml(error, lostAt) : ''
  document.body.classList.toggle('lost', lostAt !== undefined)
}
await new Promise((resolve) =>
  tower.subscribe((/** @type {Board} */ next) => {
    const first = !boards.latest
    boards.latest = next
    staleAt = undefined
    showBoardError(undefined)
    if (first) resolve(next)
    else boards.next()
  }),
)
const board = () => /** @type {Board} */ (boards.latest)
/** @returns {Layout} */
const layout = () => layoutOf(declaredLayout(board(), declared.layout ?? {}), CONFIG_LAYOUT, viewerLayout)
/** The views a document's screen offers on `subject`. @param {Subject} subject */
const offeredOn = (subject) => offeredIn(viewsOf(board()), SCREEN, layout(), declared.kit ?? [], subject)
/** The view `id` where the screen offers it on `subject`, as a location naming it asks. @param {Subject} subject @param {string} id */
const namedView = (subject, id) => offeredOn(subject).find((v) => v.id === id)
/** The view a document's screen draws `subject` in. @param {Subject} subject */
const viewFor = (subject) => pickView(board(), offeredOn(subject), layout()[SCREEN.id]?.order, subject)

/** A document's subject and args from its route's `<key>[~<args>]`, `arg` the first. @param {string} at */
const docRoute = (at) => {
  const cut = at.indexOf('~')
  const args = argsOf(cut < 0 ? undefined : at.slice(cut + 1))
  return { t: /** @type {const} */ ('doc'), key: decodeURIComponent(cut < 0 ? at : at.slice(0, cut)), arg: args[0], args }
}

/** @param {string} hash @returns {Route} */
const routeOf = (hash) => {
  const at = hash.replace(/^#/, '')
  const rest = (/** @type {number} */ n) => decodeURIComponent(at.slice(n))
  if (at.startsWith('w/')) {
    const [id, pane] = rest(2).split('~')
    return { t: 'worker', id, pane }
  }
  if (at.startsWith('l/')) return { t: 'list', key: rest(2) }
  if (at.startsWith('g/')) return { t: 'gone', project: rest(2) }
  if (at.startsWith('d/')) return { ...docRoute(at.slice(2)), view: undefined }
  if (at.startsWith('v/')) {
    const [cap, name, ...rest] = at.slice(2).split('/')
    return { ...docRoute(rest.join('/')), view: `${cap}/${name}` }
  }
  return at === 'workers' ? { t: 'workers' } : at === 'library' ? { t: 'library' } : { t: 'inbox' }
}
const route = () => routeOf(location.hash)

/** The tab a route is under, none inside a subject. @param {Route} r @returns {'inbox' | 'workers' | 'library' | undefined} */
const tabOf = (r) => (r.t === 'inbox' || r.t === 'workers' || r.t === 'library' ? r.t : r.t === 'list' ? 'library' : r.t === 'gone' ? 'workers' : undefined)

/** Where Back goes from a screen the phone opened on: a list's document to its list, a list to its tab, anything else to the Inbox. @param {Route} r */
const parentOf = (r) => {
  if (r.t === 'doc') {
    const of = listOfDoc(r.key, r.arg)
    return of ? listHash(of.list) : ''
  }
  return r.t === 'list' ? '#library' : r.t === 'gone' ? '#workers' : ''
}

const cards = () => board().floors.flatMap((f) => f.cards)

/**
 * The floors' archives the phone has read, by project, each read again as its floor's archive moves: where a worker
 * that went home is found, and the gone-home list of a floor.
 */
const archives = loop({
  state: /** @type {ArchiveReads} */ (noReads()),
  handlers: heldHandlers(),
  execute: {
    read: reading((project) => tower.archive(project)),
    draw: () => draw(),
    toast: ({ message }) => toast(message),
  },
})

/** A worker by id: on the board, else in an archive the phone has read. @param {string} id */
const cardOf = (id) => cards().find((c) => c.id === id) ?? archivedCard(archives.state(), id)

/** Reads every floor's archive that holds anyone and isn't read as the board stands: for a worker the board left out. */
const readArchives = () => {
  for (const f of board().floors) if (f.archived) archives.dispatch(archiveWant(board(), f))
}

/** A subject by key: on the board, else a showing of a worker that went home. @param {string} key @returns {Subject | undefined} */
const subjectOf = (key) => {
  const at = subjectAt(board(), key)
  if (at || !key.startsWith('shown:')) return at
  const [id, when] = key.slice('shown:'.length).split('/')
  const c = archivedCard(archives.state(), id)
  const s = c?.shown.find((s) => String(s.at) === when)
  return c && s && shownSubject(c, s)
}

/** @param {string} project */
const floorHtml = (project) => {
  const f = board().floors.find((f) => f.id === project)
  return f ? `<span class="floor" style="${f.color ? `--p:${esc(f.color)}` : ''}">${esc(f.name)}</span>` : ''
}

/**
 * What the phone's `display` puts on a screen for `subject` in `opts.view` (or the phone's pick): its route hash, and
 * `show` when the view mounted on an ancestor (`comms/home` on `board` for a `thread`, `direct` or `message`) is handed
 * `subject` through `show(subject)`. Undefined where the phone has no screen for it.
 * @param {Subject | string} subject @param {DisplayOpts} [opts] @returns {{ hash: string, show?: Subject } | undefined}
 */
const screenTarget = (subject, opts = {}) => {
  const key = typeof subject === 'string' ? subject : subject.key
  const allows = (/** @type {string} */ view) => opts.view === undefined || opts.view === view
  if (key.startsWith('card:')) {
    const id = key.slice('card:'.length)
    if (allows(BRIEF)) return { hash: workerHash(id, undefined) }
    const c = cardOf(id)
    return c && panesOn(cardSubject(c)).some((v) => v.id === opts.view) ? { hash: workerHash(id, opts.view) } : undefined
  }
  if (key === 'board') return opts.view === undefined ? { hash: '' } : undefined
  const at = typeof subject === 'string' ? subjectOf(key) : subject
  if (at && opts.view === undefined && (at.kind === 'collection' || (at.kind === 'shelf' && shelfKind(/** @type {ShelfEntry} */ (at.value)) === 'md'))) return { hash: listHash(key) }
  const view = at && viewFor(at)
  if (view) return allows(view.id) ? { hash: docHash(key) } : undefined
  const hosted = at && displayed({ board: board(), views: viewsOf(board()), regions: regions(), layout: layout(), kit: declared.kit ?? [], main: SCREEN }, at, opts.view)
  if (!hosted || hosted.pane) return undefined
  return { hash: hrefOf(hosted), ...(at.key !== (hosted.subject ?? 'board') && { show: at }) }
}

/**
 * A location's route: the subject in the view it names, where that is another the screen offers on it than the
 * phone's pick (an image of a document, drawn alone by `tower/image`); else the document's, in the phone's pick.
 * @param {Location} at
 */
const hrefOf = (at) => {
  const key = at.subject ?? ''
  const s = subjectOf(key)
  const named = s && viewFor(s)?.id !== at.view ? namedView(s, at.view) : undefined
  const args = at.args ?? []
  return named ? viewHash(named.id, key, ...args) : docHash(key, ...args)
}

/**
 * Runs `fn` once the phone stands where a sheet close on its way lands, at once when none is on its way: a view that
 * closes its sheet and then opens another or moves, in one press, does so after the browser has stepped off the sheet's
 * entry, which it does later.
 * @param {() => void} fn
 */
const afterClose = (fn) => (closing ? void arrivals.push(fn) : fn())

/**
 * Displays a subject: in the sheet over the screen, where `opts` names a view the sheet offers on it or a subject it is
 * of; else on its screen, the sheet closed first, handing `show` to a view mounted on an ancestor. One the phone has no
 * screen for is said so.
 * @param {Subject | string} subject @param {DisplayOpts} [opts]
 */
const display = (subject, opts) =>
  afterClose(() => {
    const over = overFor(subject, opts)
    if (over) return void openOver(over.view, over.subject, opts?.options).catch((/** @type {Error} */ err) => toast(err.message))
    const target = screenTarget(subject, opts)
    if (target === undefined) return toast('The phone has no screen for this: open it in the tower page.')
    const open = () => {
      place.push(target.hash)
      if (target.show && !drawn.hosted?.show(target.show)) toast(`${target.show.key} isn't there any more`)
    }
    if (place.entry().sheet === 'dialog') void moving(() => place.closeSheet()).then(open)
    else open()
  })

/**
 * Goes to a location a view names. The first a view mounted on a document names, a file of that document where the
 * route names none, is where the phone stands already, the view having picked the file it shows first: the route's
 * entry is named so in place, as an entry added for it would lead Back to the document unnamed, whose view picks the
 * same file and adds it again. Every later one is the viewer moving, and adds an entry.
 * @param {Location} at
 */
const goTo = (at) => {
  const hash = hrefOf(at)
  const r = route()
  const first = !drawn.went
  drawn.went = true
  if (!(first && r.t === 'doc' && r.key === at.subject && r.arg === undefined)) return place.push(hash)
  place.replace(hash)
  drawn.arg = argsPart(at.args ?? [])
}

/** What the phone lends the commands it runs and the views it hosts. @type {CommandKit & Required<Pick<Kit, 'displays' | 'go' | 'href' | 'menuArea' | 'menuButton'>>} */
const kit = {
  display,
  displays: (subject, opts) => overFor(subject, opts) !== undefined || screenTarget(subject, opts) !== undefined,
  toast: (text, action) => toast(text, action),
  notice: (text, action) => notice(text, action, () => {}),
  confirm: (text, verb) => confirm(text, verb),
  run: (command, on) => {
    if (command === 'spawn') return spawnFrom(on)
    if (command === 'pane-terminal') return toast('The phone has no terminal: open it in the tower page.'), Promise.resolve(true)
    return runActionOn(board(), command, on, kit)
  },
  go: (at) => afterClose(() => goTo(at)),
  href: (at) => ('kind' in at ? docHash(at.key) : hrefOf(at)),
  hire: (request) => spawning.hire(request),
  menuArea: subjectAreaHtml,
  menuButton: subjectButtonHtml,
  bus,
}

/** The regions views may ask for: this renderer's, and those extensions declare for their own views. */
const regions = () => regionsOf(board(), declared)

const hosting = viewHost({
  tower,
  board,
  views: () => viewsOf(board()),
  layout,
  declared: regions,
  kit: declared.kit ?? [],
  lent: kit,
  fills: {
    contributions: (el, id, subject) => {
      const holds = regions().find((r) => r.id === id)?.holds ?? []
      return actionRegion(el, subject, { board, entry: () => layout()[id], holds }, kit)
    },
  },
})

// A segment's words wait for its view's module.
hosting.onArrival(() => draw())

/** The Inbox now, as the extension derives it. */
const items = () => inbox.inboxOf(board())

/** What needs the user now: the workers' asks and failures, the extensions' offers, workers stranded on duty. */
const needs = () => items().filter(inbox.needsYou)

/** Answers from an Inbox row on their way, by the wait's key. @type {Set<string>} */
const sending = new Set()

/**
 * What each screen kept of itself on the entry stood on: the floor Workers shows, and a list's search. Read from the
 * entry on every move, written to it as the viewer leaves.
 */
const kept = { floor: '', query: '' }

/**
 * The lists the phone has read, by the list's subject key: their rows, and what they were read for, so a list is read
 * again only when its items change. A document opened from a list finds its neighbours here.
 * @type {Map<string, { version: string, rows: ListRow[] }>}
 */
const lists = new Map()

/** A list's subject: a collection, or a markdown shelf entry. @param {string} key */
const listSubject = (key) => {
  const s = subjectAt(board(), key)
  return s && (s.kind === 'collection' || s.kind === 'shelf') ? s : undefined
}

/** The version a list's items stand at: a collection's items and their times, a shelf entry's read once per screen. @param {Subject} s */
const versionOf = (s) => (s.kind === 'collection' ? /** @type {FloorCollection} */ (s.value).items.map((i) => `${i.id}@${i.modifiedAt}`).join('\n') : 'once')

/** Reads a list's rows unless they are read as its items stand. @param {string} key */
const readList = (key) => {
  const s = listSubject(key)
  if (!s) return
  const version = versionOf(s)
  if (lists.get(key)?.version === version) return
  const value = /** @type {{ project: string, id: string, n: number }} */ (s.value)
  lists.set(key, { version, rows: lists.get(key)?.rows ?? [] })
  const read = s.kind === 'collection' ? tower.get(/** @type {'titles/collection/<project>/<collection>'} */ (`titles/collection/${value.project}/${value.id}`)) : tower.get(/** @type {'titles/shelf/<project>/<n>'} */ (`titles/shelf/${value.project}/${value.n}`))
  read.then(
    (/** @type {Headline[]} */ titles) => {
      const now = listSubject(key)
      if (!now || lists.get(key)?.version !== version) return
      lists.set(key, { version, rows: now.kind === 'collection' ? collectionRows(/** @type {FloorCollection} */ (now.value), titles) : shelfRows(/** @type {ShelfEntry} */ (now.value), titles) })
      draw()
    },
    (/** @type {Error} */ err) => {
      lists.delete(key)
      toast(err.message)
    },
  )
}

const BACK = '<button class="back" type="button" data-back aria-label="Back">‹</button>'

/** @param {string} title @param {string} line @param {string} [right] */
const titleHtml = (title, line, right = '') => `<span class="title"><b>${esc(title)}</b><small>${line}</small></span>${right}`

/** The ‹ › a document opened from a list steps through it by, in the list's order. @param {Route & { t: 'doc' }} r */
const stepsHtml = (r) => {
  const of = listOfDoc(r.key, r.arg)
  const rows = of && lists.get(of.list)?.rows
  if (!of || !rows) return ''
  const { previous, next } = neighbours(rows, of.row)
  const step = (/** @type {ListRow | undefined} */ row, /** @type {string} */ label, /** @type {string} */ glyph) =>
    `<button type="button" class="step" aria-label="${label}"${row ? ` data-step="${esc(rowHash(of.list, row.key))}"` : ' disabled'}>${glyph}</button>`
  return `<span class="steps">${step(previous, 'Previous', '‹')}${step(next, 'Next', '›')}</span>`
}

/** ` · snoozed until …` beside the status of a worker the user snoozed, else nothing. @param {Card} c */
const snoozedLine = (c) => {
  const snoozed = board().snoozed.find((s) => s.id === c.id)
  return snoozed ? ` · snoozed ${esc(snoozeSaid(snoozed, Date.now()))}` : ''
}

/**
 * A worker's screen title: its title (`headOf`) when it has one, else its callsign, in its hue, which the bar carries,
 * over its callsign, status and floor.
 * @param {Card} c @param {import('/lib/cards.js').Head | undefined} head
 */
const workerTitleHtml = (c, head) => {
  const title = head && drawnTitle(board(), c, head)
  const lead = esc(title ?? c.callsign)
  return `<span class="title"><b${head && title !== head.title ? ` aria-label="${esc(head.title)}"` : ''}>${headHueOf(board(), c) ? `<span class="hue-text">${lead}</span>` : lead}</b><small class="${esc(lampOf(c))}"><span class="lamp"></span>${head ? `${esc(c.callsign)} · ` : ''}${esc(c.onDuty ? statusWord(c) : 'gone home')}${snoozedLine(c)} · ${floorHtml(c.project)}</small></span>`
}

/** The ⋯ of a tab's screen, which opens the phone's own menu. */
const MORE = `<button class="more" type="button" data-menu="" aria-label="More">${ICON.more}</button>`

/** @param {Route} r */
const barHtml = (r) => {
  if (r.t === 'inbox') {
    const onYou = waitsOnYouOf(board())
    return titleHtml('Inbox', esc(inboxLine(needsCount(onYou) - onYou.mail.length, onYou.mail.length)), MORE)
  }
  if (r.t === 'workers') return titleHtml('Workers', esc(workersLine(board())), MORE)
  if (r.t === 'library') return titleHtml('Library', 'shown, shelves and collections', MORE)
  if (r.t === 'gone') return `${BACK}${titleHtml('Gone home', floorHtml(r.project))}`
  if (r.t === 'list') {
    const s = listSubject(r.key)
    const value = /** @type {{ project?: string, label?: string }} */ (s?.value ?? {})
    const label = value.label
    const n = lists.get(r.key)?.rows.length
    return `${BACK}${titleHtml(label ?? 'Gone', `${n === undefined ? '' : `${n} document${n === 1 ? '' : 's'} · `}${floorHtml(value.project ?? '')}`)}`
  }
  if (r.t === 'worker') {
    const c = cardOf(r.id)
    return c
      ? `${BACK}${workerTitleHtml(c, headOf(board(), c))}${moreHtml(`card:${c.id}`, `More on ${c.callsign}`)}`
      : `${BACK}${titleHtml(archives.state().held && Object.values(archives.state().held).some((h) => h.t === 'reading') ? 'Reading…' : 'Gone', '')}`
  }
  const s = subjectOf(r.key)
  const of = listOfDoc(r.key, r.arg)
  if (r.t === 'doc' && r.view === MESSAGES) return `${BACK}${titleHtml('Messages', '')}`
  if (r.t === 'doc' && r.view !== undefined && r.arg !== undefined) return `${BACK}${titleHtml(decodeURIComponent(r.arg.split('/').pop() ?? r.arg), '')}`
  if (s?.kind === 'shown') {
    const shown = /** @type {CardShown} */ (s.value)
    const more = moreHtml(s.key, `More on ${shownTitle(shown)}`)
    return `${BACK}${titleHtml(shownTitle(shown), `shown by ${esc(cardOf(shown.session)?.callsign ?? 'a worker')}`, more)}`
  }
  const row = of && lists.get(of.list)?.rows.find((x) => x.key === of.row)
  const listed = of && listSubject(of.list)
  const listLabel = listed && /** @type {{ label: string }} */ (listed.value).label
  const entry = s?.kind === 'shelf' ? /** @type {ShelfEntry} */ (s.value) : undefined
  const title = row?.title ?? r.arg ?? entry?.label ?? 'Document'
  const more = s ? moreHtml(s.key, `More on ${title}`) : ''
  return `${BACK}${titleHtml(title, esc(listLabel ?? (entry ? 'shelf' : '')), `${r.t === 'doc' ? stepsHtml(r) : ''}${more}`)}`
}

/**
 * The ⋯ of a screen's subject, named `label`, which opens the shared subject menu on `key` as a sheet; none where that
 * menu has nothing to offer.
 * @param {string} key @param {string} label
 */
const moreHtml = (key, label) =>
  subjectMenu(board(), key, menuContext())
    ? `<tower-menu-button for="${SUBJECT_MENU}" payload="${esc(key)}" data-owned="children"><button class="more" type="button" aria-label="${esc(label)}">${ICON.more}</button></tower-menu-button>`
    : ''

const TAB_ICON = {
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/></svg>',
  workers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3c.5-.2 1-.3 1.5-.3 2.5 0 4.5 2 4.5 4.5"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="M15.5 5.2l3.7-1 3 14.6-3.8 1z"/></svg>',
}

/** The tab bar: each tab's badge, what needs you with the messages waiting on you, and the workers needing a look. @param {Route} r */
const tabsHtml = (r) => {
  const at = tabOf(r)
  const asks = needsCount(waitsOnYouOf(board()))
  const look = onDuty(board()).filter(needsLook).length
  const tab = (/** @type {'inbox' | 'workers' | 'library'} */ t, /** @type {string} */ href, /** @type {string} */ name, /** @type {number} */ n, /** @type {string} */ cls) =>
    `<a href="${href}" class="tab" ${at === t ? 'aria-current="page"' : ''}>${TAB_ICON[t]}${n ? `<span class="badge ${cls}" aria-label="${n}">${n}</span>` : ''}<span>${name}</span></a>`
  return tab('inbox', '#', 'Inbox', asks, 'needs') + tab('workers', '#workers', 'Workers', look, 'broken') + tab('library', '#library', 'Library', 0, '')
}

/**
 * What is drawn: the screen's route key, the view mounted on it and the subject it is on, the file it shows of it, and
 * whether that view has gone anywhere yet.
 */
const drawn = { at: '', key: '', arg: /** @type {string | undefined} */ (undefined), went: false, hosted: /** @type {Hosted | undefined} */ (undefined) }
/** The list mounted on a list screen, while one is. @type {ReturnType<typeof mountItemList> | undefined} */
let listed
const unmount = () => {
  drawn.hosted?.close()
  drawn.hosted = undefined
  drawn.key = ''
  drawn.arg = undefined
}

/** Starts drawing the screen `at`, emptied, unless it is drawn already. @param {string} at */
const enter = (at) => {
  if (drawn.at === at) return false
  unmount()
  listed = undefined
  screen.replaceChildren()
  drawn.at = at
  return true
}

/** The view, subject and file a hosted view's kept state is of. @param {string} key @param {string | undefined} arg */
const hostedAt = (key, arg) => (arg === undefined ? key : `${key}~${arg}`)

/**
 * What the view `key` (`<view>|<subject>`) on the file `arg` kept of itself on the entry stood on, where the entry
 * kept it of that view: a step through a list names the entry another document in place.
 * @param {string} key @param {string | undefined} arg
 */
const keptFor = (key, arg) => {
  const held = /** @type {{ at?: unknown, kept?: unknown } | undefined} */ (place.view('hosted'))
  return held?.at === hostedAt(key, arg) ? held.kept : undefined
}

/** Mounts the view on `subject` in `el` with its route's `args`, or hands the mounted one its subject again. @param {HTMLElement} el @param {View} view @param {Subject} subject @param {string[]} args */
const mountOn = (el, view, subject, args) => {
  const key = `${view.id}|${subject.key}`
  const arg = argsPart(args)
  if (drawn.key === key && drawn.arg === arg && drawn.hosted) return drawn.hosted.update(subject)
  unmount()
  const root = Object.assign(document.createElement('div'), { className: 'view-root' })
  el.replaceChildren(root)
  drawn.key = key
  drawn.arg = arg
  drawn.went = false
  drawn.hosted = hosting.mountView(view, root, subject, { scale: undefined, options: {}, args: args.length ? args : undefined, kept: keptFor(key, arg) })
}

/**
 * Draws a screen of `html`: afresh when the screen changes, else morphed, so a row under a finger, the scroll and the
 * focus stay through every board.
 * @param {string} at @param {string} html
 */
const drawHtml = (at, html) => {
  enter(at)
  morphPanel(screen, html)
}

const inboxDeps = () => ({ card: cardOf, floorHtml, sending })

/** Whether the viewer opened the Inbox's fold of snoozed workers. */
let snoozedOpen = false
screen.addEventListener('toggle', (e) => {
  const fold = /** @type {HTMLElement} */ (e.target)
  if (fold instanceof HTMLDetailsElement && fold.classList.contains('snoozed')) snoozedOpen = fold.open
}, true)

/** The view the Inbox's messages are: Messages' own, on the board, at what waits on the user, which it opens on. */
const MESSAGES = 'comms/home'

/**
 * The Inbox screen: the cards of what needs the user, then the messages for them in Messages' own view, so a reply,
 * a Clear and Clear all act as they do on the page. Without Messages, only the cards, or a line saying there are none.
 */
const drawInbox = () => {
  if (enter('inbox')) screen.innerHTML = '<div class="scroll inbox" data-scroller><div class="needs"></div><div class="snoozed-part"></div><div class="messages"></div></div>'
  morphPanel(/** @type {HTMLElement} */ (screen.querySelector('.needs')), needsHtml(board(), needs(), inboxDeps()))
  morphPanel(/** @type {HTMLElement} */ (screen.querySelector('.snoozed-part')), snoozedHtml(board(), inboxDeps(), Date.now(), snoozedOpen))
  const host = /** @type {HTMLElement} */ (screen.querySelector('.messages'))
  const view = viewsOf(board()).find((v) => v.id === MESSAGES)
  const subject = subjectOf('board')
  if (view && subject) return mountOn(host, view, subject, [])
  unmount()
  host.innerHTML = needs().length ? '' : '<p class="empty">Nothing waits on you.</p>'
}

/** A list screen: the rows of a collection or a markdown shelf entry, searched, a row opening its document. @param {string} key */
const drawList = (key) => {
  if (enter(`l/${key}`)) {
    screen.innerHTML = '<div class="listing"></div>'
    const s = listSubject(key)
    const label = s ? /** @type {{ label: string }} */ (s.value).label : ''
    listed = mountItemList(/** @type {HTMLElement} */ (screen.firstElementChild), label, 'nothing kept', (row) => place.push(rowHash(key, row)))
    const input = /** @type {HTMLInputElement} */ (screen.querySelector('.item-search input'))
    input.value = kept.query
    input.addEventListener('input', () => (kept.query = input.value))
  }
  if (!listSubject(key)) return drawHtml(`gone:l/${key}`, '<p class="empty">No longer on the board.</p>')
  readList(key)
  listed?.draw(lists.get(key)?.rows ?? [])
}

/** A floor's past workers, from its archive, searched by callsign, prompt, answer or id. @param {string} project */
const drawGone = (project) => {
  const f = board().floors.find((f) => f.id === project)
  if (!f) return drawHtml(`gone:g/${project}`, '<p class="empty">No such floor.</p>')
  if (enter(`g/${project}`)) {
    screen.innerHTML = `<div class="listing"><label class="item-search"><input type="search" placeholder="Search by callsign, prompt, answer or id" aria-label="Search past workers" autocomplete="off" spellcheck="false"></label><div class="scroll rows" data-scroller></div></div>`
    const input = /** @type {HTMLInputElement} */ (screen.querySelector('input'))
    input.value = kept.query
    input.addEventListener('input', () => {
      kept.query = input.value
      draw()
    })
  }
  archives.dispatch(archiveWant(board(), f))
  const read = archives.state().held[project]
  const archive = valueOf(read) ?? failureOf(read)
  morphPanel(/** @type {HTMLElement} */ (screen.querySelector('.rows')), goneRowsHtml(f, archive, wordsOf(kept.query)))
}

/** The hash of a worker's screen on its view `pane`, its Brief when none. @param {string} id @param {string | undefined} pane */
const workerHash = (id, pane) => `#w/${encodeURIComponent(id)}${pane === undefined ? '' : `~${pane}`}`

/**
 * The views a worker's screen offers as its segments, in the layout's order: those the tower offers on its card in
 * `card.panes` that the phone can host.
 * @param {Subject} s
 */
const panesOn = (s) =>
  ordered(
    offeredIn(viewsOf(board()), PANES, layout(), declared.kit ?? [], s).filter((v) => v.module),
    layout()[PANES.id]?.order,
  )

/** What a segment says of `v` on `s`, by its module's `tab`: `undefined` where the view draws no tab there; its label alone until its module is here. @param {View} v @param {Subject} s */
const paneWords = (v, s) => {
  const words = hosting.tabWords(v, s)
  return words === 'waiting' ? {} : words
}

/** A worker's segments, the one on `at` current. @param {Card} c @param {View[]} panes @param {View} at */
const segmentsHtml = (c, panes, at) =>
  panes
    .flatMap((v) => {
      const words = paneWords(v, cardSubject(c))
      if (!words) return []
      const n = words.text ? `<span class="n${words.tone === 'unseen' ? ' unseen' : ''}">${esc(words.text)}</span>` : ''
      return [`<a href="${workerHash(c.id, v.id === BRIEF ? undefined : v.id)}" class="seg"${v.id === at.id ? ' aria-current="page"' : ''}${words.tip ? ` title="${esc(words.tip)}"` : ''}>${esc(v.words.label)}${n}</a>`]
    })
    .join('')

const BRIEF = 'tower/brief'

/** @param {string} id @param {string | undefined} pane */
const drawWorker = (id, pane) => {
  const c = cardOf(id)
  if (!c) {
    readArchives()
    const reading = Object.values(archives.state().held).some((h) => h.t === 'reading')
    return drawHtml(`gone:w/${id}`, `<p class="empty">${reading ? 'Reading the archive…' : 'No worker of this id is on the board or in its archive.'}</p>`)
  }
  const subject = cardSubject(c)
  const panes = panesOn(subject)
  const at = panes.find((v) => v.id === (pane ?? BRIEF))
  if (!at) return drawHtml(`gone:w/${id}~${pane}`, `<p class="empty">The phone offers no ${esc(pane ?? BRIEF)} on a worker.</p>`)
  if (enter(`w/${id}~${at.id}`)) screen.innerHTML = `<div class="worker"><tower-fields subject="${esc(`card:${c.id}`)}" data-owned="children"></tower-fields><nav class="segs" aria-label="Its screens"></nav><div class="brief-host"></div></div>`
  const worker = /** @type {HTMLElement} */ (screen.querySelector('.worker'))
  morphPanel(/** @type {HTMLElement} */ (worker.querySelector('.segs')), segmentsHtml(c, panes, at))
  worker.dataset.pane = at.id
  mountOn(/** @type {HTMLElement} */ (worker.querySelector('.brief-host')), at, subject, [])
}

/** Draws the subject `key` in `named`, the view its route names, or the view the phone picks for it, with its route's `args`. @param {string} key @param {string[]} args @param {string | undefined} named */
const drawDoc = (key, args, named) => {
  const arg = args[0]
  const subject = subjectOf(key)
  if (!subject) {
    if (key.startsWith('shown:')) readArchives()
    return drawHtml(`gone:d/${key}`, '<p class="empty">No longer on the board: the worker that showed it has left.</p>')
  }
  const of = listOfDoc(key, arg)
  if (of) readList(of.list)
  if (enter(`d/${key}`)) screen.innerHTML = '<div class="doc-host"></div>'
  const host = /** @type {HTMLElement} */ (screen.querySelector('.doc-host'))
  const view = named === undefined ? viewFor(subject) : namedView(subject, named)
  if (!view) return void (unmount(), (host.innerHTML = '<p class="empty">The tower offers no view this phone can draw it in: open it in the tower page.</p>'))
  mountOn(host, view, subject, args)
}

/**
 * Makes the viewer closing `el` (a swipe, a press outside, Escape) close the sheet the entry stood on names. Only its
 * own `openchange` says so: a combobox's list or a drawer stacked inside it fires one too, which bubbles up through it.
 * @param {HTMLElement} el
 */
const closesSheet = (el) =>
  el.addEventListener('openchange', (e) => {
    if (e.target !== el || (/** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value)) return
    el.dataset.shutting = ''
    place.closeSheet()
  })

/**
 * A drawer over any screen, open while the entry stood on names its sheet: closing it closes the sheet.
 * @param {string} id
 */
const sheetDrawer = (id) => {
  const el = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (Object.assign(document.createElement('tower-drawer'), { id }))
  el.dataset.owned = 'children'
  document.body.append(el)
  closesSheet(el)
  return el
}

/**
 * Closes a drawer, marked shutting until it opens again: iOS Safari tints its toolbar from what passes the screen's foot,
 * a sheet's filled button as it slides away included, and keeps that tint once the sheet is gone, so a shutting sheet
 * slides away without them.
 * @param {HTMLElement & { open: boolean }} el
 */
const shut = (el) => {
  el.dataset.shutting = ''
  el.open = false
}

/** The drawer an ask's sheet opens in. */
const drawer = sheetDrawer('ask-drawer')
/** The form that answers the ask in that drawer. */
const asked = answerIn(drawer.body.appendChild(document.createElement('div')), { tower, terminal: TERMINAL })
/** The drawer a worker's ⋯ menu opens in. */
const menu = sheetDrawer('menu-drawer')

/** The worker whose ask the drawer shows, by the sheet named on the entry stood on. */
const sheetCard = () => {
  const sheet = place.entry().sheet
  return sheet?.startsWith('ask:') ? sheet.slice('ask:'.length) : undefined
}

/** Whether a sheet close is on its way: the entry it closes off is still stood on until the browser steps back. */
let closing = false

/** The drawer as the entry stood on names it: open on the worker's ask while that worker still asks, closed otherwise. */
const drawDrawer = () => {
  const id = sheetCard()
  const c = id === undefined ? undefined : cardOf(id)
  if (!c || closing) return void (drawer.open && shut(drawer))
  if (!drawer.open) {
    drawer.setAttribute('label', c.callsign)
    delete drawer.dataset.shutting
    drawer.open = true
  }
  asked.follow(c, board().waiting.find((w) => w.id === id))
  if (asked.state().t === 'none') {
    closing = true
    place.closeSheet()
  }
}

/** The phone's own menu drawer, open while the entry stood on names it (`menu`). */
const drawMenu = () => {
  if (place.entry().sheet !== 'menu') return void (menu.open && shut(menu))
  morphPanel(menu.body, menuHtml(phoneMenu(tower.scheme())))
  if (menu.open) return
  menu.setAttribute('label', 'The phone')
  delete menu.dataset.shutting
  menu.open = true
}

/**
 * The shared subject menu, a sheet from the bottom: every ⋯ on a subject opens it, filled by `subjectMenus` as the board
 * and the screen stand. While open it is an entry of its own (`menu:<key>`), so Back and the OS back gesture close it.
 */
document.body.insertAdjacentHTML('beforeend', subjectMenuHtml())
const sharedMenu = /** @type {HTMLElementTagNameMap['tower-menu']} */ (document.getElementById(SUBJECT_MENU))
sharedMenu.setAttribute('presentation', 'sheet')

/** Whether the shared menu is open, as its own `openchange` last said: it says so before the SDK's state settles. */
let sharedOpen = false

sharedMenu.addEventListener('openchange', (e) => {
  if (e.target !== sharedMenu) return
  const { value } = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail
  sharedOpen = value
  const sheet = place.entry().sheet
  if (value) return void (sheet?.startsWith('menu:') || place.openSheet(`menu:${String(sharedMenu.api?.getPayload() ?? '')}`))
  if (sheet?.startsWith('menu:') && !closing) (closing = true), place.closeSheet()
})

/** The shared menu as the entry stood on names it: closed once the entry leaves it; an entry naming it closed (a reload) is stepped off. */
const drawSharedMenu = () => {
  const on = place.entry().sheet?.startsWith('menu:') ?? false
  if (on && !sharedOpen && !closing) return void ((closing = true), place.closeSheet())
  if (!on && sharedOpen) sharedMenu.api?.close()
}

/** Resolves once the phone stands off the shared menu's entry, at once when it isn't on it. @returns {Promise<unknown>} */
const leaveMenu = () =>
  new Promise((resolve) => {
    if (!place.entry().sheet?.startsWith('menu:') || closing) return afterClose(() => resolve(undefined))
    closing = true
    arrivals.push(resolve)
    place.closeSheet()
  })

/** The views the screen has open, each on its subject: a worker's pane, a document's view. @returns {import('/lib/palette.js').Opened[]} */
const menuOpened = () => {
  const r = route()
  if (r.t === 'worker') return [{ view: r.pane ?? BRIEF, subject: `card:${r.id}` }]
  return r.t === 'doc' ? [{ view: r.view ?? '', subject: r.key }] : []
}

/** What the subject menu reads beyond the board: the open views, and the subjects the phone holds (`menuSubject`). */
const menuContext = () => ({ open: menuOpened(), origins: {}, held: menuSubject })

/** A subject the menu names, by key: on the board, a worker that went home, or one a view holds. @param {string} key */
const menuSubject = (key) => overSubject(key) ?? kit.bus.at(key)

/**
 * A line that opens a worker's terminal: the phone has none, so the menu leaves it out.
 * @param {import('/lib/palette.js').MenuLine} line
 */
const drivesTerminal = (line) => line.does.t === 'action' && line.does.subject === 'card' && line.does.verb === 'drive'

/** Says an error a menu line's call met. @param {Error} err */
const sayError = (err) => void toast(err.message)

/**
 * What the phone adds to a worker's menu ahead of the shared lines: waking it, each snooze and Dismiss or Done, as
 * the page's snooze button offers them.
 * @param {string} key @returns {NonNullable<ReturnType<import('/lib/palette.js').SubjectMenusDeps['beside']>['first']>}
 */
const menuAside = (key) => {
  const c = key.startsWith('card:') ? cardOf(key.slice('card:'.length)) : undefined
  const lines = c ? waitMenu(board(), c, Date.now()).map((e) => ({ ...e, run: () => void leaveMenu().then(() => waitAct(c, e.act, e.key)) })) : []
  return lines.length ? [{ label: 'Waiting on you', lines }] : []
}

/**
 * Runs what a line of the shared menu picks that the phone runs itself, once off the menu's entry: a worker's or a
 * conversation's verb, an extension's action, a view on a subject, a place to go.
 * @param {Extract<import('/lib/palette.js').MenuPick, { t: 'action' | 'added' | 'open' | 'go' }>} does @param {import('/lib/view.js').Press} press
 */
const runPick = async (does, press) => {
  await leaveMenu()
  if (does.t === 'added') {
    const on = menuSubject(does.subject)
    return on ? runAdded(on, actionId(does.action)) : toast('What it acts on left the board.')
  }
  if (does.t === 'open') return display(does.subject, { view: does.view })
  if (does.t === 'go') {
    const to = does.target
    if (to.t === 'worker') return place.push(workerHash(to.id, undefined))
    return to.t === 'item' || to.t === 'shown' ? display(to.subject) : toast('The phone has no screen for this: open it in the tower page')
  }
  if (does.subject === 'floor') return does.verb === 'spawn' || does.verb === 'cut' ? openSpawn(does.project) : toast('Open it in the tower page: the phone runs no floor verbs')
  const c = cardOf(does.id)
  if (!c) return toast('That worker is no longer on the board')
  if (does.subject === 'resource') {
    const r = c.resources.find((x) => x.pid === does.pid)
    const call = r && callOf(r, 'reap')
    return call ? void tower.run(call).catch(sayError) : toast('It no longer offers that.')
  }
  if (does.subject === 'conversation') {
    const conv = c.conversations.find((v) => v.id === does.conversation)
    if (does.verb === 'goto' && conv?.resumedBy) return place.push(workerHash(conv.resumedBy.id, undefined))
    const call = conv && callOf(conv, 'resume')
    return call ? void tower.run(call).catch(sayError) : toast('It no longer offers that.')
  }
  const verb = does.verb
  if (verb === 'send-home') return void sendHomeFrom(c, press)
  if (verb === 'interrupt') return void stopTurnFrom(c)
  if (verb === 'goto') {
    const to = c.conversations.at(-1)?.resumedBy
    return to ? place.push(workerHash(to.id, undefined)) : toast('It no longer offers that.')
  }
  if (verb === 'reap') return void ((await confirm(reapAsk(c), 'End them')) && tower.run(offeredCall(c, 'reap', c.callsign)).catch(sayError))
  if (verb === 'let-go') return void ((await confirm(letGoAsk(c), verbLabel('card', 'let-go'))) && tower.run(offeredCall(c, 'let-go', c.callsign)).then(() => toast(letGoneLine(c)), sayError))
  const call = verb === 'resume' || verb === 'carry-on' ? callOf(c, verb) : undefined
  return call ? void tower.run(call).catch(sayError) : toast('It no longer offers that.')
}

subjectMenus(sharedMenu, {
  board,
  opened: menuOpened,
  origins: () => ({}),
  held: menuSubject,
  display: (key) => void leaveMenu().then(() => display(key)),
  file: (does) => void tower.run([does.verb, { path: does.path }]).catch(sayError),
  dir: (does) => void leaveMenu().then(() => (does.verb === 'editor' ? openEditorAt(does.project, does.dir) : toast('A shell opens in the tower page'))),
  unkeep: (does) => void leaveMenu().then(() => unkeepFrom(does)),
  copy: (does) => void copyTelling(does.text, does.what, toast),
  call: (write) => void tower.run(write).catch(sayError),
  pane: (id, view) => void leaveMenu().then(() => place.push(workerHash(id, view === BRIEF ? undefined : view))),
  pick: (does, press) => void runPick(does, press).catch(sayError),
  beside: (key) => ({ first: menuAside(key), omit: drivesTerminal }),
  pin: () => {},
  screen: () => {},
})

/** Opens a floor's dir in the user's editor, with the call the board offers on the floor. @param {string} project @param {string} dir */
const openEditorAt = (project, dir) => {
  const f = board().floors.find((g) => g.id === project)
  if (!f) return toast('That floor is no longer on the board')
  tower.run(offeredCall(f, 'editor', f.name), { dir }).catch(sayError)
}

/** Deletes a kept item for good, asked first. @param {Extract<import('/lib/palette.js').MenuPick, { t: 'unkeep' }>} does */
const unkeepFrom = async (does) => {
  const c = board().floors.find((f) => f.id === does.project)?.collections.find((d) => d.id === does.collection)
  const item = c?.items.find((i) => i.id === does.id)
  if (!c || !item) return toast('That item is no longer kept')
  if (await confirm(deleteAsk(c, item, item.tag), 'Delete')) tower.call('collection/delete', { project: does.project, collection: c.id, id: item.id }).catch(sayError)
}

/**
 * The drawer a view opened over the screen (a document's ⋯ section menu, a draft's actions), while one is: an entry of
 * its own (`view`), so Back and the OS back gesture close it, and nothing else. A sheet opened inside one still open
 * (a chip's) takes no entry of its own, so its closing never steps off the drawer's: Back closes the drawer with it.
 * @type {(HTMLElement & { open: boolean }) | undefined}
 */
let viewSheet
screen.addEventListener('opened', (e) => {
  const el = /** @type {HTMLElement & { open: boolean }} */ (e.target)
  afterClose(() => {
    if (!el.open || !el.isConnected || (viewSheet?.open && viewSheet !== el)) return
    viewSheet = el
    delete el.dataset.shutting
    if (place.entry().sheet !== 'view') place.openSheet('view')
  })
})
screen.addEventListener('closed', (e) => {
  if (e.target !== viewSheet) return
  viewSheet = undefined
  if (place.entry().sheet !== 'view') return
  closing = true
  place.closeSheet()
})

/**
 * A view's drawer as the entry stood on names it: closed once the entry leaves it (Back, the OS gesture, another sheet
 * taking its place); an entry naming one that no longer stands (the view closed under it, a reload) is stepped off.
 */
const drawViewSheet = () => {
  if (viewSheet && !viewSheet.isConnected) viewSheet = undefined
  const on = place.entry().sheet === 'view'
  if (on && !viewSheet && !closing) return void ((closing = true), place.closeSheet())
  if (on || !viewSheet) return
  const was = viewSheet
  viewSheet = undefined
  shut(was)
}

/** Sends a worker home with everyone under it that runs, asked first. @param {Card} c @param {import('/lib/view.js').Press} press */
const sendHomeFrom = (c, press) => sendHome({ board, tower, confirm, toast, arriving: (id) => afterClose(() => place.push(workerHash(id, undefined))) }, press, c)

/** Stops a working worker's turn, said once its log shows the turn ended. @param {Card} c */
const stopTurnFrom = (c) => {
  tower.run(offeredCall(c, 'interrupt', c.callsign)).then(() => toast(stoppedTurnLine(c)), sayError)
}

/**
 * Snoozes `c`, wakes it or puts what it holds the user on out of their way, on every device, as the menu line `act`
 * asks; a snooze said until when. Dismiss or Done marks only `key`, the wait the menu was filled with, while it still
 * waits: one raised since is left for the user to see.
 * @param {Card} c @param {string} act @param {string} [key]
 */
const waitAct = async (c, act, key) => {
  const onYou = waitsOnYouOf(board())
  try {
    if (act === 'wake') return void (await tower.call(...wakeCall(c)))
    if (act === 'dismiss') {
      if (!key || ![...onYou.waits, ...onYou.stranded, ...onYou.finished].some((w) => w.key === key)) return void toast(`${c.callsign} no longer waits on that`)
      return void (await tower.call('marks/dismiss', { keys: [key] }))
    }
    const [route, body] = snoozeCall(c, /** @type {import('/lib/cards.js').SnoozeChoice} */ (act.slice('snooze:'.length)), Date.now())
    await tower.call(route, body)
    toast(`${c.callsign} snoozed ${snoozeSaid(body, Date.now())}`, { label: 'Wake', run: () => void tower.call(...wakeCall(c)).catch(sayError) })
  } catch (err) {
    toast(/** @type {Error} */ (err).message)
  }
}

/** Does what a press on an entry of the phone's own menu asks. @param {string} act */
const menuAct = (act) => {
  if (act === 'scheme') void flipScheme()
}

/**
 * Runs what an extension offers on `s` by its id, as its entry in a ⋯ sheet does: a destructive one once confirmed, a
 * command with what the phone lends it, a verb said done.
 * @param {Subject} s @param {string} id
 */
const runAdded = async (s, id) => {
  const action = addedActions(board(), s).find((a) => actionId(a) === id)
  if (!action) return toast('It no longer offers that.')
  const words = actionWords(board(), action)
  if (words.destructive && !(await confirm(`${words.label}?`, words.label))) return
  if (isCommand(action)) return void (await runCommandWith(board(), action, s, kit))
  const reply = /** @type {{ said?: string } | undefined} */ (await runVerb(action))
  toast(reply?.said ?? words.label)
}

/**
 * Draws the other colour scheme, kept for this browser, and loads the page again on the entry it stood on: iOS Safari
 * tints its bars from the page as it loads and keeps that tint while the page stays, whatever the page then draws.
 */
const flipScheme = async () => {
  tower.prefs.set({ scheme: otherScheme(tower.scheme()) })
  await moving(() => place.closeSheet())
  location.reload()
}

/** The sheet over the screen (`board.dialog`), an entry of its own (`dialog`): Back, a swipe down or a press outside closes it. */
const dialogSheet = sheetDrawer('dialog-drawer')
/** The view the sheet holds, while it holds one, on the subject of `key`. @type {{ key: string, view: string, root: HTMLElement, hosted: Hosted } | undefined} */
let over

/** A subject by key as the sheet finds it: a worker that went home too, from its floor's archive. @param {string} key */
const overSubject = (key) => {
  const c = key.startsWith('card:') ? cardOf(key.slice('card:'.length)) : undefined
  return subjectOf(key) ?? (c && cardSubject(c))
}

/**
 * Where the sheet draws the view `view` on `subject`: on it, or on the nearest subject up its chain the sheet offers
 * that view on; nothing when it offers it on none.
 * @param {Subject} subject @param {string} view @returns {{ view: View, subject: Subject } | undefined}
 */
const overAt = (subject, view) => {
  const offered = offeredIn(viewsOf(board()), DIALOG, layout(), declared.kit ?? [], subject).find((v) => v.id === view)
  if (offered) return { view: offered, subject }
  const up = subjectParent(subject)
  const above = up === undefined ? undefined : overSubject(up)
  return above && overAt(above, view)
}

/** Where display puts `subject` in the sheet: only where `opts` names a view. @param {Subject | string} subject @param {DisplayOpts} [opts] */
const overFor = (subject, opts) => {
  const s = opts?.view === undefined ? undefined : typeof subject === 'string' ? overSubject(subject) : subject
  return s && overAt(s, /** @type {string} */ (opts?.view))
}

/**
 * Opens the sheet on `view` drawing `subject` with `options` over the layout's, taking the place of any other sheet; the
 * view already there is kept when it is the same, and handed `options` when given.
 * @param {View} view @param {Subject} subject @param {Record<string, unknown>} [options]
 */
const openOver = async (view, subject, options) => {
  const laid = layout()[DIALOG.id]?.options?.[view.id] ?? {}
  if (over?.view === view.id && over.key === subject.key) return void (options && over.hosted.options({ ...laid, ...options }))
  const sheet = place.entry().sheet
  if (sheet !== undefined && sheet !== 'dialog') await moving(() => place.closeSheet())
  dropOver()
  const root = Object.assign(document.createElement('div'), { className: 'view-root' })
  dialogSheet.body.append(root)
  dialogSheet.setAttribute('label', dialogLabel(view, subject))
  if (view.size) dialogSheet.dataset.size = view.size
  else delete dialogSheet.dataset.size
  over = { key: subject.key, view: view.id, root, hosted: hosting.mountView(view, root, subject, { scale: 'dialog', options: { ...laid, ...options }, close: () => void (over?.root === root && place.closeSheet()) }) }
  if (place.entry().sheet === 'dialog') draw()
  else place.openSheet('dialog')
}

/** Closes the view the sheet holds. */
const dropOver = () => {
  const was = over
  over = undefined
  if (!was) return
  was.hosted.close()
  was.root.remove()
}

/**
 * The sheet as the entry stood on names it: open on its view while the entry is its own, closed and its view with it
 * once the entry leaves it; an entry naming a sheet that no longer stands (a reload), or whose subject left the board,
 * is stepped off.
 */
const drawOver = () => {
  const on = place.entry().sheet === 'dialog'
  if (on && !over && !closing) return void ((closing = true), place.closeSheet())
  if (!on || !over) return void (dialogSheet.open && shut(dialogSheet), dropOver())
  const at = overSubject(over.key)
  if (!at) return void (closing || ((closing = true), place.closeSheet()))
  over.hosted.update(at)
  if (dialogSheet.open) return
  delete dialogSheet.dataset.shutting
  dialogSheet.open = true
}

/** The drawer a confirm opens in. */
const confirming = sheetDrawer('confirm-drawer')

/** The confirm asked now, and the function its answer goes to, while one is. @type {{ text: string, verb: string, answer: (yes: boolean) => void } | undefined} */
let question

/** Calls `fn`, which moves the phone to another entry, and resolves once the phone stands on it. @param {() => void} fn */
const moving = (fn) => new Promise((resolve) => (arrivals.push(resolve), fn()))
/** Who waits on the phone's next arrival on an entry. @type {Array<(v: unknown) => void>} */
const arrivals = []

/**
 * Asks `text` (a question, then what it means after a blank line, as the shared asks are written) in a sheet with
 * Cancel and `verb`, taking the place of any sheet open; answers whether `verb` was pressed. Cancel, Back, a press
 * outside and a swipe down answer no.
 * @param {string} text @param {string} verb @returns {Promise<boolean>}
 */
const confirm = async (text, verb) => {
  if (place.entry().sheet !== undefined) await moving(() => place.closeSheet())
  question?.answer(false)
  return new Promise((resolve) => {
    question = { text, verb, answer: (yes) => ((question = undefined), resolve(yes)) }
    place.openSheet('confirm')
  })
}

/** The confirm's drawer as the entry stood on names it: open while a confirm is asked, its question answered no once the entry leaves it. */
const drawConfirm = () => {
  const on = place.entry().sheet === 'confirm'
  if (on && !question && !closing) return void ((closing = true), place.closeSheet())
  if (!on || !question) return void (question?.answer(false), confirming.open && shut(confirming))
  const [title, ...rest] = question.text.split('\n\n')
  confirming.setAttribute('label', title)
  morphPanel(confirming.body, confirmHtml(rest.join('\n\n'), question.verb))
  if (confirming.open) return
  delete confirming.dataset.shutting
  confirming.open = true
}

/** The drawer the new-worker form opens in. */
const spawnSheet = sheetDrawer('spawn-drawer')
spawnSheet.setAttribute('label', 'New worker')
const spawnRoot = document.createElement('div')
spawnSheet.body.append(spawnRoot)

/**
 * The new-worker form (`spawnIn`) in its sheet, an entry of its own (`spawn`). Once a worker starts the phone opens it,
 * in place of the screen of what it was started from, which may go with its start: Back finds nothing gone. A start a
 * command asked for (`kit.hire`, `hiring`) leaves the phone where it is and is told to the command.
 * Opened, it leaves the caret alone, so the keyboard rises only once the viewer taps a field.
 */
const spawning = hiring(
  {
    board,
    run: (call, body) => tower.run(call, body),
    sign: (f) => `<span class="sign"${f.color ? ` style="--p:${esc(f.color)}"` : ''}><span class="name">${esc(f.name)}</span></span>`,
    unsent: (words) => tower.call('spawn/unsent', words),
    shown: () => {},
    started: (id, _, from) => {
      afterClose(() => (from ? (place.replace(workerHash(id, undefined)), draw()) : place.push(workerHash(id, undefined))))
    },
    toast,
    upload: (name, data) => tower.call('upload', { name, data }).then((r) => r.path),
    region: hosting.region,
    bus,
  },
  (io) =>
    spawnIn(
      {
        root: spawnRoot,
        open: () => (place.entry().sheet === 'spawn' ? draw() : place.openSheet('spawn')),
        close: () => place.entry().sheet === 'spawn' && ((closing = true), place.closeSheet()),
        focus: () => {},
      },
      io,
    ),
)

/**
 * A press on the form's buttons leaves the focus in the field typed in: iOS takes its keyboard down as the field loses
 * it, the sheet grows back under the finger, and the click lands on whatever is there by then.
 */
spawnSheet.addEventListener('mousedown', (e) => {
  if (typing() && /** @type {Element} */ (e.target).closest('tower-composer .composer-foot button')) e.preventDefault()
})

/**
 * Opens the new-worker form on `project`, or on no floor yet, on the text of `from` when given, taking the place of any sheet open.
 * @param {string | undefined} project @param {SpawnSource} [from]
 */
const openSpawn = async (project, from) => {
  await new Promise((resolve) => afterClose(() => resolve(undefined)))
  const sheet = place.entry().sheet
  if (sheet !== undefined && sheet !== 'spawn') await moving(() => place.closeSheet())
  spawning.dispatch({ type: 'open', project, on: undefined, text: from?.text ?? '', from })
}

/**
 * The new-worker form on `on`: its floor, and its text when it has one to prompt with, read now. Answers whether it is
 * of a floor that can start a worker; a text that can't be read is said so.
 * @param {Subject | undefined} on
 */
const spawnFrom = async (on) => {
  const f = on?.project === undefined ? undefined : board().floors.find((f) => f.id === on.project)
  if (!on || !f || !can(f, 'spawn')) return false
  const from = await spawnSource(tower, board(), on).catch((/** @type {Error} */ err) => err)
  if (from instanceof Error) toast(from.message)
  else void openSpawn(f.id, from)
  return true
}

/**
 * A chip's sheet over the form (`<tower-popover presentation="auto">`): an entry of its own (`spawn/topic`), so Back
 * and the OS back gesture close it and only it.
 * @type {(HTMLElement & { open: boolean }) | undefined}
 */
let spawnTopic
spawnSheet.body.addEventListener('opened', (e) => {
  const el = /** @type {HTMLElement & { open: boolean }} */ (e.target)
  if (!el.matches('tower-popover')) return
  afterClose(() => {
    if (!el.open || !el.isConnected) return
    spawnTopic = el
    spawnSheet.dataset.stacked = ''
    if (place.entry().sheet !== 'spawn/topic') place.openSheet('spawn/topic')
  })
})
spawnSheet.body.addEventListener('closed', (e) => {
  if (e.target !== spawnTopic) return
  spawnTopic = undefined
  delete spawnSheet.dataset.stacked
  if (place.entry().sheet !== 'spawn/topic') return
  closing = true
  place.closeSheet()
})

/**
 * The form's drawer as the entry stood on names it: open while the form is (`spawn`, or `spawn/topic` with a chip's
 * sheet over it), closed otherwise, the form told it closed however it went (Back, a swipe, Close); an entry naming a
 * form or a chip's sheet that no longer stands is stepped off, and a chip's sheet closes once the entry leaves it.
 */
const drawSpawn = () => {
  const sheet = place.entry().sheet
  const on = sheet === 'spawn' || sheet === 'spawn/topic'
  const st = spawning.state()
  if (spawnTopic && !spawnTopic.isConnected) spawnTopic = undefined
  if (sheet === 'spawn/topic' && !spawnTopic && !closing) return void ((closing = true), place.closeSheet())
  if (sheet !== 'spawn/topic' && spawnTopic) {
    const was = spawnTopic
    spawnTopic = undefined
    delete spawnSheet.dataset.stacked
    was.open = false
  }
  if (on && st.t === 'closed' && !closing) return void ((closing = true), place.closeSheet())
  if (!on) {
    if (spawnSheet.open) shut(spawnSheet)
    if (st.t === 'editing' || (st.t === 'starting' && st.shown)) spawning.dispatch(closedIn(spawnRoot))
    return
  }
  if (st.t === 'closed') return
  if (spawnSheet.open) return
  delete spawnSheet.dataset.shutting
  spawnSheet.open = true
}

/**
 * The floors' sheet over the Workers screen picking the floor it shows (`floors`), an entry of its own so Back closes
 * it and only it. A floor picked is written once the phone stands on the screen's entry again, which would otherwise
 * bring back the floor it kept.
 */
const filterFloors = floorSheet(document.body, (key) => void moving(() => place.closeSheet()).then(() => ((kept.floor = key), draw())))
closesSheet(filterFloors.drawer)

/**
 * A floors' sheet as the entry stood on names it: opened on `rows()` with `chosen` marked while `on`, closed otherwise.
 * @param {ReturnType<typeof floorSheet>} s @param {boolean} on @param {() => ListRow[]} rows @param {string | undefined} chosen
 */
const drawFloorSheet = (s, on, rows, chosen) => {
  if (!on) return void (s.drawer.open && shut(s.drawer))
  if (s.drawer.open) return
  delete s.drawer.dataset.shutting
  s.show(rows(), chosen)
}

const drawFloors = () => {
  const sheet = place.entry().sheet
  drawFloorSheet(filterFloors, sheet === 'floors', () => [allFloorsRow, ...floorRows(board().floors)], kept.floor)
}

/** Answers a worker's ask from its Inbox row, where one tap answers it: a permission that writes nothing, or trust. @param {string} id @param {string} press */
const answerRow = (id, press) => {
  const c = cardOf(id)
  const wait = board().waiting.find((w) => w.id === id)
  if (!c || !wait || sending.has(wait.key)) return
  sending.add(wait.key)
  draw()
  const sent = press === 'trust' ? tower.call('ask/trust', { id }) : tower.call('ask/answer', { id, call: /** @type {string} */ (wait.call), answer: press === 'allow' ? { t: 'allow' } : { t: 'deny' } })
  sent.then(
    () => toast(`${press === 'deny' ? 'Denied' : 'Answered'}: ${c.callsign} goes on.`),
    (/** @type {Error} */ err) => {
      sending.delete(wait.key)
      toast(refusalSaid(err, TERMINAL))
      draw()
    },
  )
}

/** Keeps the browser's bar in the colour of the phone's own. */
const followBarColour = () => {
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', getComputedStyle(bar).backgroundColor)
}

/** A worker's header carries its hue: its title's colour, and its wash when its extension asks for one. @param {Route} r */
const drawBarHue = (r) => {
  const c = r.t === 'worker' ? cardOf(r.id) : undefined
  const hue = c && headHueOf(board(), c)
  bar.classList.toggle('hue-wash', !!c && washes(c, hue))
  const properties = hue ? hueProperties(hue.hue) : NO_HUE
  for (const [name, value] of Object.entries(properties)) bar.style.setProperty(name, value || null)
}

function draw() {
  const r = route()
  for (const want of archivesMoved(archives.state(), board())) archives.dispatch(want)
  for (const key of sending) if (!board().waiting.some((w) => w.key === key)) sending.delete(key)
  morphPanel(bar, barHtml(r))
  drawBarHue(r)
  morphPanel(tabs, tabsHtml(r))
  document.body.dataset.route = r.t
  document.body.toggleAttribute('data-tabs', tabOf(r) !== undefined)
  if (r.t === 'worker') drawWorker(r.id, r.pane)
  else if (r.t === 'doc') drawDoc(r.key, r.args, r.view)
  else if (r.t === 'list') drawList(r.key)
  else if (r.t === 'gone') drawGone(r.project)
  else if (r.t === 'workers') drawHtml('workers', workersHtml(board(), kept.floor, floorHtml, inbox.unreadOn))
  else if (r.t === 'library') drawHtml('library', libraryHtml(board(), floorHtml))
  else drawInbox()
  drawDrawer()
  drawMenu()
  drawSharedMenu()
  drawConfirm()
  drawSpawn()
  drawFloors()
  drawViewSheet()
  drawOver()
  followBarColour()
  tick()
}

/** The times the views drew, as they stand now. */
const tick = () => writeSince(document, staleAt ?? Date.now())
tower.onBoardError((error) => ((staleAt ??= Date.now()), showBoardError(error)))
setInterval(tick, 1000)

/** The screen's scroller, where it has one: a list's rows, or the screen's own. */
const scroller = () => /** @type {HTMLElement | null} */ (screen.querySelector('.item-groups, [data-scroller]'))

/** Calls an extension's verb, as its client names the call: the core's client types only the core's verbs. @param {readonly [string, unknown]} call */
const callExtension = ([verb, body]) => tower.call(/** @type {never} */ (verb), /** @type {never} */ (body))

/** The key of the finished answer last marked seen here, so a board that doesn't carry the mark yet asks no other. @type {string | undefined} */
let saw

/** Marks the answer of the worker open seen on every device while the board holds it finished, and the page is shown. @param {Route} r */
const seeAnswer = (r) => {
  if (r.t !== 'worker' || document.hidden) return
  const c = cards().find((c) => c.id === r.id)
  const answer = c && board().finished.find((w) => w.id === c.id)
  const call = c && seenCall(board(), c)
  if (!answer || !call || answer.key === saw) return
  saw = answer.key
  tower.call(...call).catch((/** @type {Error} */ err) => toast(err.message))
}

/** Marks the worker opened seen, where it has news for the user: its answer, and what it showed. @param {Route} r */
const markSeen = (r) => {
  seeAnswer(r)
  if (r.t !== 'worker' || !inbox.seenCall) return
  const c = cards().find((c) => c.id === r.id)
  if (!c || !items().some((i) => i.t === 'shown' && i.subject.startsWith(`shown:${c.id}/`))) return
  callExtension(inbox.seenCall(c)).catch((/** @type {Error} */ err) => toast(err.message))
}

/**
 * Where the phone stands in the tab's history: each screen keeps its scroll, the floor picked, its search and what the
 * view it hosts keeps of itself (a Brief's place and open tool calls, a document's scroll) on its entry as the viewer
 * leaves it, and finds them there again on Back, a back gesture or a reload.
 */
const place = placeIn(
  window,
  () => ({ scroll: scroller()?.scrollTop, floor: kept.floor, query: kept.query, hosted: drawn.hosted && { at: hostedAt(drawn.key, drawn.arg), kept: drawn.hosted.kept() } }),
  (/** @type {HistoryEntry} */ entry) => arrive(entry),
)

/**
 * Draws the entry stood on as it was left. A sheet's entry keeps nothing of the screen under it, which stays as it
 * stood: its floor and search are left as they are.
 * @param {HistoryEntry} entry
 */
const arrive = (entry) => {
  closing = false
  const was = drawn.at
  if (entry.sheet === undefined) {
    kept.floor = typeof entry.view.floor === 'string' ? entry.view.floor : ''
    kept.query = typeof entry.view.query === 'string' ? entry.view.query : ''
  }
  draw()
  if (drawn.at !== was) markSeen(route())
  restore(entry)
  for (const arrived of arrivals.splice(0)) arrived(entry)
}

/** Puts the screen's scroll back as its entry kept it. @param {HistoryEntry} entry */
const restore = (entry) => {
  const top = entry.view.scroll
  const at = scroller()
  if (at && typeof top === 'number') at.scrollTop = top
}

/** Back goes where the viewer came from in this tab, or up from the screen the phone opened on. */
const back = () => place.back(() => place.push(parentOf(route())))
pushOnLinks(document, place)
screen.addEventListener('kept', () => place.keep())

/** Revives a worker stranded on duty from its Inbox card: carries its cut-off turn on, or resumes it. @param {HTMLElement} at */
const revive = (at) => {
  const c = cardOf(at.dataset.revive ?? '')
  const call = c && (at.dataset.verb === 'carry-on' ? callOf(c, 'carry-on') : callOf(c, 'resume'))
  if (!call) return toast('It no longer offers that.')
  tower.run(call).catch((/** @type {Error} */ err) => toast(err.message))
}

/** Runs an extension's ask's action from its Inbox card, a destructive one only once confirmed. @param {HTMLElement} at */
const runOffer = async (at) => {
  const ask_ = board().asks.find((a) => a.key === at.dataset.offer)
  const action = ask_?.actions[Number(at.dataset.n)]
  if (!ask_ || !action) return toast('It no longer asks.')
  const words = actionWords(board(), action)
  if (words.destructive && !(await confirm(`${words.label}?`, words.label))) return
  if (!isCommand(action)) return runVerb(action).catch((/** @type {Error} */ err) => toast(err.message))
  const on = subjectAt(board(), ask_.subject)
  if (!on) return toast(`What it asks about left the board: ${words.label} can't run on it.`)
  runCommandWith(board(), action, on, kit).catch((/** @type {Error} */ err) => toast(err.message))
}

document.addEventListener('click', (e) => {
  const at = /** @type {Element} */ (e.target)
  const hit = (/** @type {string} */ sel) => /** @type {HTMLElement | null} */ (at.closest(sel))
  if (hit('[data-back]')) return back()
  const step = hit('[data-step]')
  if (step) return (place.replace(step.dataset.step ?? ''), draw())
  const floorPick = hit('[data-floor-pick]')
  if (floorPick) return place.openSheet('floors')
  const spawnAt = hit('[data-spawn]')
  if (spawnAt) return void openSpawn(spawnAt.dataset.spawn || undefined)
  const menuAt = hit('[data-menu]')
  if (menuAt) return place.openSheet('menu')
  const confirmed = hit('[data-confirm]')
  if (confirmed) return (question?.answer(confirmed.dataset.confirm === 'yes'), place.closeSheet())
  const entry = hit('[data-menu-act]')
  if (entry) return menuAct(entry.dataset.menuAct ?? '')
  const open = hit('[data-ask]')
  if (open) return place.openSheet(`ask:${open.dataset.ask}`)
  const row = hit('[data-row-answer]')
  if (row) return answerRow(row.dataset.card ?? '', row.dataset.rowAnswer ?? '')
  const reviveAt = hit('[data-revive]')
  if (reviveAt) return revive(reviveAt)
  const offer = hit('[data-offer]')
  if (offer) return void runOffer(offer)
  if (hit('[data-archive-read]')) {
    const r = route()
    const f = r.t === 'gone' ? board().floors.find((f) => f.id === r.project) : undefined
    return f && (archives.dispatch({ ...archiveWant(board(), f), type: 'refresh' }), draw())
  }
})
boards.next = () => {
  draw()
  seeAnswer(route())
}
document.addEventListener('visibilitychange', () => seeAnswer(route()))
tower.store.on((key) => {
  if (key !== LAYOUT_KEY) return
  void tower.store.get(LAYOUT_KEY).then((stored) => {
    viewerLayout = /** @type {Layout | undefined} */ (stored)
    draw()
  })
})
// A worker's colour is fitted to the theme's surfaces as they are when drawn, so a change of scheme or prefs draws again.
tower.onScheme(draw)
tower.onThemes(draw)
tower.prefs.on(draw)
arrive(place.entry())

/** A door for agents checking the phone: where it stands, and its place in the tab's history. */
Object.assign(window, { phone: { route, place } })
