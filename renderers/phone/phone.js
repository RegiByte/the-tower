/**
 * Phone: the tower on a phone. Three tabs, each answering one question: the Inbox, what wants you (`inbox.js`); Workers,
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
import '/lib-ui/popover.js'
import '/lib-ui/toolbar.js'
import { callOf, can, cardSubject, runVerb, sentHome, shownSubject, subjectAt } from '/lib/board.js'
import { archivedCard, archivesMoved, archiveWant, lampOf, sendHomeAsk, shelfKind, shownTitle, statusWord, verbLabel, wordsOf } from '/lib/cards.js'
import { closableNoticer, toaster, toastsCss, watchTips } from '/lib/chrome.js'
import { clientOf } from '/lib/client.js'
import { writesCss } from '/lib/diff.js'
import { placeIn, pushOnLinks } from '/lib/history.js'
import { actionId, actionRegion, actionWords, addedActions, busOf, declaredLayout, isCommand, layoutKey, layoutOf, offeredIn, ordered, pickView, runCommandWith, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { failureOf, heldHandlers, loop, noReads, reading, valueOf } from '/lib/machine.js'
import { markdownCss } from '/lib/markdown.js'
import { closedIn, spawnIn } from '/lib/spawn.js'
import { allFloorsRow, componentsLayer, copyTelling, floorPickCss, floorPickHtml, floorRows, floorSheet, ICON, itemListCss, morphPanel, mountItemList, panelsCss, viewHost } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { answerOf, askKind, callOfWait, ownWords, picked, readsWrites, refusalSaid, revising, sheetHtml, sheetOf, wholeWrites } from './ask.js'
import { clearAsk, inboxHtml, inboxLine } from './inbox.js'
import { confirmHtml, menuHtml, phoneMenu, shownMenu, workerMenu } from './menu.js'
import { collectionRows, docHash, libraryHtml, listHash, listOfDoc, neighbours, rowHash, shelfRows, viewHash } from './library.js'
import { goneRowsHtml, needsLook, onDuty, workersHtml, workersLine } from './workers.js'

/**
 * @import { Board, Card, CardShown, FloorCollection, Renderer, ShelfEntry, Subject, Wait } from '/lib/board.js'
 * @import { ArchiveReads } from '/lib/cards.js'
 * @import { CommandKit, DisplayOpts, Hosted, Kit, ListRow, Location, Tab, View } from '/lib/view.js'
 * @import { Layout, Region } from '/lib/layout.js'
 * @import { Headline } from './library.js'
 * @import { HistoryEntry } from '/lib/history.js'
 * @import { Call, Sheet } from './ask.js'
 * @import { Draft } from '../../extensions/drafts/client/drafts.ts'
 * @typedef {typeof import('/x/inbox/inbox.js')} InboxClient
 * @typedef {typeof import('/x/drafts/drafts.js')} DraftsClient
 */

/**
 * Where the phone stands.
 * @typedef {{ t: 'inbox' } | { t: 'workers' } | { t: 'library' } | { t: 'list', key: string } | { t: 'gone', project: string } | { t: 'worker', id: string, pane: string | undefined } | { t: 'doc', key: string, arg: string | undefined, view: string | undefined }} Route
 */

const bar = /** @type {HTMLElement} */ (document.getElementById('bar'))
const screen = /** @type {HTMLElement} */ (document.getElementById('screen'))
const tabs = /** @type {HTMLElement} */ (document.getElementById('tabs'))
document.head.append(Object.assign(document.createElement('style'), { textContent: componentsLayer(panelsCss + markdownCss + toastsCss + writesCss + itemListCss + floorPickCss) }))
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

/** The element holding the caret: the line it is on in an editable, the field itself otherwise. */
const caret = () => {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !field.isContentEditable) return field
  const node = getSelection()?.focusNode
  return node instanceof Element ? node : node?.parentElement
}

/**
 * The app's height: the whole layout viewport, so it meets the screen's foot, where iOS Safari samples the colour of its
 * toolbar; the visual viewport while a field has the focus, so the field sits right above the keyboard. The page itself
 * stays at its top: iOS Safari scrolls it to bring a focused field above the keyboard, and the app is already there, but
 * a caret low in a tall field is left under the keyboard, so a shrink brings it back into view.
 */
const fitViewport = () => {
  const vv = window.visualViewport
  const root = document.documentElement.style
  const before = parseFloat(root.getPropertyValue('--vvh'))
  const height = vv && typing() ? vv.height : innerHeight
  if (scrollX || scrollY) scrollTo(0, 0)
  root.setProperty('--vvh', `${height}px`)
  document.body.toggleAttribute('data-keyboard', height < innerHeight)
  if (height < before && typing()) caret()?.scrollIntoView({ block: 'nearest' })
}
window.visualViewport?.addEventListener('resize', fitViewport)
window.visualViewport?.addEventListener('scroll', fitViewport)
window.addEventListener('scroll', fitViewport)
document.addEventListener('focusin', fitViewport)
document.addEventListener('focusout', () => requestAnimationFrame(fitViewport))
fitViewport()

const stack = /** @type {HTMLElement} */ (document.getElementById('toasts'))
const toast = toaster(stack)
const notice = closableNoticer(stack)
const bus = busOf()

/** The Inbox as the bundled `inbox` extension derives it; empty, and nothing marked, where it doesn't run. */
const inbox = await /** @type {typeof clientOf<InboxClient>} */ (clientOf)('/x/inbox/inbox.js', { inboxOf: () => [], needsYou: () => false, unreadOn: () => 0 })

/** Drafts as the bundled `drafts` extension keeps them: a new worker's prompt kept in one, or started from one. None where it doesn't run. */
const drafts = await /** @type {typeof clientOf<DraftsClient>} */ (clientOf)('/x/drafts/drafts.js', { draftsOf: () => undefined })
/** The drafts collection's reads and writes. */
const draftIo = {
  call: tower.call,
  /** @param {string} project @param {string} id */
  read: (project, id) => tower.text(drafts.draftPath(project, id)),
  /** @param {Error} err */
  failed: (err) => toast(err.message),
}

const declared = /** @type {Renderer} */ ((await tower.get('renderers')).renderers.find((/** @type {Renderer} */ r) => r.name === 'phone'))
/** The region a document's screen is: a shown file or a shelf entry opens there in the view the tower picks for its type. */
const SCREEN = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'board.main'))
/** The region a worker's screens are, its segments: its Brief first, and every other view on its card the layout keeps. */
const PANES = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'card.panes'))
const LAYOUT_KEY = layoutKey('phone')
const CONFIG_LAYOUT = usableConfigLayout(declared)
/** @type {Layout | undefined} */
let viewerLayout = /** @type {Layout | undefined} */ (await tower.store.get(LAYOUT_KEY))

/** The board as the tower last sent it, and what each board after the first draws. */
const boards = { latest: /** @type {Board | undefined} */ (undefined), next: () => {} }
await new Promise((resolve) =>
  tower.subscribe((/** @type {Board} */ next) => {
    const first = !boards.latest
    boards.latest = next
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

/** A document's subject and arg from its route's `<key>[~<arg>]`. @param {string} at */
const docRoute = (at) => {
  const cut = at.indexOf('~')
  return { t: /** @type {const} */ ('doc'), key: decodeURIComponent(cut < 0 ? at : at.slice(0, cut)), arg: cut < 0 ? undefined : decodeURIComponent(at.slice(cut + 1)) }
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
 * Runs an extension's action `<cap>/<name>` on `on`, as a press of its button would. Answers whether the subject offers it.
 * @param {string} command @param {Subject | undefined} on
 */
const runAction = async (command, on) => {
  const action = on && addedActions(board(), on).find((a) => actionId(a) === command)
  if (!action || !on) return false
  const words = actionWords(board(), action)
  if (words.destructive && !(await confirm(`${words.label}?`, words.label))) return true
  await (isCommand(action) ? runCommandWith(board(), action, on, kit) : runVerb(action))
  return true
}

/**
 * The hash of the screen that shows `subject` in the view `opts` names, or in the screen's own when it names none: a
 * worker on its Brief, the Inbox for the board, a collection or a markdown shelf entry as its list, a document in the
 * view picked for it. Undefined where the phone has none.
 * @param {Subject | string} subject @param {DisplayOpts} [opts] @returns {string | undefined}
 */
const screenOf = (subject, opts = {}) => {
  const key = typeof subject === 'string' ? subject : subject.key
  const allows = (/** @type {string} */ view) => opts.view === undefined || opts.view === view
  if (key.startsWith('card:')) return allows('tower/brief') ? `#w/${encodeURIComponent(key.slice('card:'.length))}` : undefined
  if (key === 'board') return opts.view === undefined ? '' : undefined
  const at = subjectOf(key)
  if (at && opts.view === undefined && (at.kind === 'collection' || (at.kind === 'shelf' && shelfKind(/** @type {ShelfEntry} */ (at.value)) === 'md'))) return listHash(key)
  const view = at && viewFor(at)
  return view && allows(view.id) ? docHash(key) : undefined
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
  return named ? viewHash(named.id, key, at.args?.[0]) : docHash(key, at.args?.[0])
}

/**
 * Runs `fn` once the phone stands where a sheet close on its way lands, at once when none is on its way: a view that
 * closes its sheet and then opens another or moves, in one press, does so after the browser has stepped off the sheet's
 * entry, which it does later.
 * @param {() => void} fn
 */
const afterClose = (fn) => (closing ? void arrivals.push(fn) : fn())

/** Displays a subject on its screen; one the phone has no screen for is said so. @param {Subject | string} subject @param {DisplayOpts} [opts] */
const display = (subject, opts) =>
  afterClose(() => {
    const hash = screenOf(subject, opts)
    if (hash === undefined) toast('The phone has no screen for this: open it in the tower page.')
    else place.push(hash)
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
  drawn.arg = at.args?.[0]
}

/** What the phone lends the commands it runs and the views it hosts. @type {CommandKit & Required<Pick<Kit, 'displays' | 'go' | 'href'>>} */
const kit = {
  display,
  displays: (subject, opts) => screenOf(subject, opts) !== undefined,
  toast: (text, action) => toast(text, action),
  notice: (text, action) => notice(text, action, () => {}),
  confirm: (text, verb) => confirm(text, verb),
  run: (command, on) => (command === 'spawn' ? spawnFrom(on) : runAction(command, on)),
  go: (at) => afterClose(() => goTo(at)),
  href: (at) => ('kind' in at ? docHash(at.key) : hrefOf(at)),
  bus,
}

const hosting = viewHost({
  tower,
  board,
  views: () => viewsOf(board()),
  layout,
  declared: () => declared.regions ?? [],
  kit: declared.kit ?? [],
  lent: kit,
  fills: {
    contributions: (el, id, subject) => {
      const region = (declared.regions ?? []).find((r) => r.id === id)
      if (!region) throw new Error(`phone declares no region ${id}`)
      return actionRegion(el, subject, { board, entry: () => layout()[id], holds: region.holds }, kit)
    },
  },
})

/** The Inbox now: what the extension derives, and the waits an answer from a row is on its way for. */
const items = () => inbox.inboxOf(board())
/** Answers from an Inbox row on their way, by the wait's key. @type {Set<string>} */
const sending = new Set()

/** The title of the showing a subject key names, wherever its worker is. @param {string} key */
const shownTitleOf = (key) => {
  const s = subjectOf(key)
  return s?.kind === 'shown' ? shownTitle(/** @type {CardShown} */ (s.value)) : undefined
}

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

/** The ⋯ of a tab's screen, which opens the phone's own menu. */
const MORE = `<button class="more" type="button" data-menu="" aria-label="More">${ICON.more}</button>`

/** @param {Route} r */
const barHtml = (r) => {
  if (r.t === 'inbox') return titleHtml('Inbox', esc(inboxLine(items(), inbox.needsYou)), MORE)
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
      ? `${BACK}<span class="title"><b>${esc(c.callsign)}</b><small class="${esc(lampOf(c))}"><span class="lamp"></span>${esc(c.onDuty || c.live ? statusWord(c) : 'gone home')} · ${floorHtml(c.project)}</small></span><button class="more" type="button" data-menu="${esc(c.id)}" aria-label="More on ${esc(c.callsign)}">${ICON.more}</button>`
      : `${BACK}${titleHtml(archives.state().held && Object.values(archives.state().held).some((h) => h.t === 'reading') ? 'Reading…' : 'Gone', '')}`
  }
  const s = subjectOf(r.key)
  const of = listOfDoc(r.key, r.arg)
  if (r.t === 'doc' && r.view !== undefined && r.arg !== undefined) return `${BACK}${titleHtml(decodeURIComponent(r.arg.split('/').pop() ?? r.arg), '')}`
  if (s?.kind === 'shown') {
    const shown = /** @type {CardShown} */ (s.value)
    const more = shownMenu(board(), s).length ? `<button class="more" type="button" data-menu="${esc(s.key)}" aria-label="More on ${esc(shownTitle(shown))}">${ICON.more}</button>` : ''
    return `${BACK}${titleHtml(shownTitle(shown), `shown by ${esc(cardOf(shown.session)?.callsign ?? 'a worker')}`, more)}`
  }
  const row = of && lists.get(of.list)?.rows.find((x) => x.key === of.row)
  const listed = of && listSubject(of.list)
  const listLabel = listed && /** @type {{ label: string }} */ (listed.value).label
  const entry = s?.kind === 'shelf' ? /** @type {ShelfEntry} */ (s.value) : undefined
  return `${BACK}${titleHtml(row?.title ?? r.arg ?? entry?.label ?? 'Document', esc(listLabel ?? (entry ? 'shelf' : '')), r.t === 'doc' ? stepsHtml(r) : '')}`
}

const TAB_ICON = {
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/></svg>',
  workers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3c.5-.2 1-.3 1.5-.3 2.5 0 4.5 2 4.5 4.5"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="M15.5 5.2l3.7-1 3 14.6-3.8 1z"/></svg>',
}

/** The tab bar: each tab's badge, the asks waiting on you and the workers needing a look. @param {Route} r */
const tabsHtml = (r) => {
  const at = tabOf(r)
  const asks = items().filter(inbox.needsYou).length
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

/** Mounts the view on `subject` in `el`, or hands the mounted one its subject again. @param {HTMLElement} el @param {View} view @param {Subject} subject @param {string | undefined} arg */
const mountOn = (el, view, subject, arg) => {
  const key = `${view.id}|${subject.key}`
  if (drawn.key === key && drawn.arg === arg && drawn.hosted) return drawn.hosted.update(subject)
  unmount()
  const root = Object.assign(document.createElement('div'), { className: 'view-root' })
  el.replaceChildren(root)
  drawn.key = key
  drawn.arg = arg
  drawn.went = false
  drawn.hosted = hosting.mountView(view, root, subject, { scale: undefined, options: {}, args: arg === undefined ? undefined : [arg], kept: keptFor(key, arg) })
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

const inboxDeps = () => ({ card: cardOf, floorHtml, hrefOf: (/** @type {string} */ subject) => screenOf(subject), shownTitle: shownTitleOf, sending })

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

/** A floor's past workers, from its archive, searched by callsign, prompt or answer. @param {string} project */
const drawGone = (project) => {
  const f = board().floors.find((f) => f.id === project)
  if (!f) return drawHtml(`gone:g/${project}`, '<p class="empty">No such floor.</p>')
  if (enter(`g/${project}`)) {
    screen.innerHTML = `<div class="listing"><label class="item-search"><input type="search" placeholder="Search by callsign, prompt or answer" aria-label="Search past workers" autocomplete="off" spellcheck="false"></label><div class="scroll rows" data-scroller></div></div>`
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
 * `card.panes` that the phone can host, a view that itself holds the region (the page's worker view) not among them.
 * @param {Subject} s
 */
const panesOn = (s) =>
  ordered(
    offeredIn(viewsOf(board()), PANES, layout(), declared.kit ?? [], s).filter((v) => v.module && !v.regions?.includes(PANES.id)),
    layout()[PANES.id]?.order,
  )

/** What a segment says of `v` on `s`, by its module's `tab`: `undefined` where the view draws no tab there; its label alone until its module is here. @param {View} v @param {Subject} s */
const paneWords = (v, s) => {
  if (!v.tab) return {}
  const module = hosting.loaded(v)
  if (!module) return (void hosting.moduleOf(v).then(() => draw()), {})
  return /** @type {Tab} */ (module[v.tab])(board(), s)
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
    asking = undefined
    const reading = Object.values(archives.state().held).some((h) => h.t === 'reading')
    return drawHtml(`gone:w/${id}`, `<p class="empty">${reading ? 'Reading the archive…' : 'No worker of this id is on the board or in its archive.'}</p>`)
  }
  const subject = cardSubject(c)
  const panes = panesOn(subject)
  const at = panes.find((v) => v.id === (pane ?? BRIEF))
  if (!at) return drawHtml(`gone:w/${id}~${pane}`, `<p class="empty">The phone offers no ${esc(pane ?? BRIEF)} on a worker.</p>`)
  if (enter(`w/${id}~${at.id}`)) screen.innerHTML = '<div class="worker"><nav class="segs" aria-label="Its screens"></nav><div class="brief-host"></div><div class="ask-host"></div></div>'
  const worker = /** @type {HTMLElement} */ (screen.querySelector('.worker'))
  morphPanel(/** @type {HTMLElement} */ (worker.querySelector('.segs')), segmentsHtml(c, panes, at))
  worker.dataset.pane = at.id
  mountOn(/** @type {HTMLElement} */ (worker.querySelector('.brief-host')), at, subject, undefined)
  if (!drawer.open) worker.classList.toggle('asks', at.id === BRIEF && askIn(c))
}

/** Draws the subject `key` in `named`, the view its route names, or the view the phone picks for it. @param {string} key @param {string | undefined} arg @param {string | undefined} named */
const drawDoc = (key, arg, named) => {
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
  mountOn(host, view, subject, arg)
}

/**
 * The wait the sheet answers: its key (the wait's own, with the call it asks about, so each of several asks raised at
 * once gets a sheet of its own), its worker, its entry on the board, the call it waits on, and the sheet's state.
 * Undefined while no sheet is shown.
 * @type {{ key: string, card: Card, wait: Wait | undefined, call: Call | undefined, sheet: Sheet } | undefined}
 */
let asking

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
/** The drawer a worker's ⋯ menu opens in. */
const menu = sheetDrawer('menu-drawer')

/** The worker whose ask the drawer shows, by the sheet named on the entry stood on. */
const sheetCard = () => {
  const sheet = place.entry().sheet
  return sheet?.startsWith('ask:') ? sheet.slice('ask:'.length) : undefined
}

/** Where the sheet is drawn: the drawer while it is open, else the foot of the worker's screen. */
const sheetHost = () => (drawer.open ? drawer.body : /** @type {HTMLElement | null} */ (screen.querySelector('.ask-host')))

/** What the call the wait is on writes, read from the call: the board says it only by its lines. @param {string} id @param {string} call */
const writesOf = async (id, call) => {
  const { ask } = await tower.toolCall(id, call)
  if (ask?.t !== 'permission' || !ask.writes) throw new Error("its call doesn't say what it writes: answer it in its terminal on the computer")
  return ask.writes
}

/** Reads what the call the wait is on writes, and says so in the sheet when it can't be read. */
const readCall = () => {
  if (!asking?.call) return
  const reading = { ...asking, call: asking.call, sheet: { ...asking.sheet, unread: undefined } }
  asking = reading
  drawSheet()
  const failed = (/** @type {string} */ unread) => {
    if (asking?.key !== reading.key) return
    asking = { ...asking, sheet: { ...asking.sheet, unread } }
    drawSheet()
  }
  void writesOf(reading.card.id, reading.call.id).then(
    (writes) => {
      if (asking?.key !== reading.key) return
      asking = { ...asking, call: { ...reading.call, writes } }
      drawSheet()
    },
    (/** @type {Error} */ err) => failed(`What it writes couldn't be read: ${err.message}`),
  )
}

const drawSheet = () => {
  const host = sheetHost()
  if (host) morphPanel(host, asking ? sheetHtml(asking.card, asking.wait, asking.call, asking.sheet) : '')
}

/** Follows what `c` asks into the sheet, a fresh sheet for each new wait. Answers whether it waits on the user. @param {Card} c */
const askIn = (c) => {
  const waits = c.status === 'needs_input' || c.status === 'blocked'
  const wait = waits ? board().waiting.find((w) => w.id === c.id) : undefined
  const key = waits ? `${wait?.key ?? `${c.id}@${c.enteredAt}`}#${wait?.call ?? ''}` : undefined
  if (asking?.key !== key) {
    const call = callOfWait(wait)
    asking = key ? { key, card: c, wait, call, sheet: sheetOf(call) } : undefined
    if (readsWrites(call)) readCall()
  } else if (asking) asking = { ...asking, card: c, wait }
  drawSheet()
  return waits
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
    asking = undefined
  }
  if (!askIn(c)) {
    closing = true
    place.closeSheet()
  }
}

/** What the ⋯ menu the entry stood on is on: a worker's id, or a showing's subject key. */
const menuOn = () => {
  const sheet = place.entry().sheet
  return sheet?.startsWith('menu:') ? sheet.slice('menu:'.length) : undefined
}

/** The worker whose ⋯ menu the entry stood on opens. */
const menuCard = () => cardOf(menuOn() ?? '')

/** The showing whose ⋯ menu the entry stood on opens. */
const menuShown = () => {
  const key = menuOn()
  return key?.startsWith('shown:') ? subjectOf(key) : undefined
}

/**
 * The menu drawer as the entry stood on names it: the phone's own (`menu`), a worker's (`menu:<id>`) while that worker
 * is found, or a showing's (`menu:shown:<card>/<at>`) while it is.
 */
const drawMenu = () => {
  const c = menuCard()
  const s = menuShown()
  const own = place.entry().sheet === 'menu'
  if (!own && !c && !s) return void (menu.open && shut(menu))
  morphPanel(menu.body, menuHtml(c ? workerMenu(c) : s ? shownMenu(board(), s) : phoneMenu(tower.scheme())))
  if (menu.open) return
  menu.setAttribute('label', c ? c.callsign : s ? shownTitle(/** @type {CardShown} */ (s.value)) : 'The phone')
  delete menu.dataset.shutting
  menu.open = true
}

/**
 * The drawer a view opened over the screen (a document's ⋯ section menu, a draft's actions), while one is: an entry of
 * its own (`view`), so Back and the OS back gesture close it, and nothing else.
 * @type {(HTMLElement & { open: boolean }) | undefined}
 */
let viewSheet
screen.addEventListener('opened', (e) => {
  const el = /** @type {HTMLElement & { open: boolean }} */ (e.target)
  afterClose(() => {
    if (!el.open || !el.isConnected) return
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

/** Sends a worker home with everyone under it that runs, asked first. @param {Card} c */
const sendHomeFrom = async (c) => {
  const sent = sentHome(cards(), c)
  if (!(await confirm(sendHomeAsk(c, sent), verbLabel('card', 'send-home')))) return
  try {
    for (const call of callOf(c, 'send-home') ?? []) await tower.run(call)
    toast(`Sent ${sent.map((h) => h.callsign).join(', ')} home`)
  } catch (err) {
    toast(/** @type {Error} */ (err).message)
  }
}

/** Does what a press on a menu entry asks, the menu closed first: by the confirm's sheet taking its place, where it asks one. @param {string} act */
const menuAct = (act) => {
  const c = menuCard()
  const s = menuShown()
  if (c && act === 'send-home') return void sendHomeFrom(c)
  if (act === 'scheme') return void flipScheme()
  place.closeSheet()
  if (c && act === 'copy-id') void copyTelling(c.id, 'its id', toast)
  const action = s && addedActions(board(), s).find((a) => !isCommand(a) && `verb:${a.verb}` === act)
  if (action && !isCommand(action)) void runVerb(action).then((reply) => toast(/** @type {{ said?: string }} */ (reply)?.said ?? actionWords(board(), action).label), (/** @type {Error} */ err) => toast(err.message))
}

/**
 * Draws the other colour scheme, kept for this browser, and loads the page again on the entry it stood on: iOS Safari
 * tints its bars from the page as it loads and keeps that tint while the page stays, whatever the page then draws.
 */
const flipScheme = async () => {
  tower.prefs.set({ scheme: tower.scheme() === 'dark' ? 'light' : 'dark' })
  await moving(() => place.closeSheet())
  location.reload()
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

/** The drawer the new-worker form opens in: the floor it is on, then the form. */
const spawnSheet = sheetDrawer('spawn-drawer')
spawnSheet.setAttribute('label', 'New worker')
const spawnHead = Object.assign(document.createElement('div'), { className: 'spawn-head' })
const spawnRoot = document.createElement('div')
spawnSheet.body.append(spawnHead, spawnRoot)

/**
 * The new-worker form (`spawnIn`) in its sheet, an entry of its own (`spawn`): a prompt it closes on is kept as a draft,
 * or in the draft it was opened on, which is deleted once a worker starts on it; the phone then opens the new worker, in
 * place of the draft's screen when it started from one, so Back finds no draft gone.
 * Opened, it leaves the caret alone, so the keyboard rises only once the viewer taps a field.
 */
const spawning = spawnIn(
  {
    root: spawnRoot,
    open: () => (place.entry().sheet === 'spawn' ? draw() : place.openSheet('spawn')),
    close: () => place.entry().sheet === 'spawn' && ((closing = true), place.closeSheet()),
    focus: () => {},
  },
  {
    board,
    run: (call, body) => tower.run(call, body),
    sign: (f) => `<span class="sign"${f.color ? ` style="--p:${esc(f.color)}"` : ''}><span class="name">${esc(f.name)}</span></span>`,
    drafts: { draftsOf: drafts.draftsOf, keepUnsent: drafts.keepUnsent, titleOf: drafts.titleOf },
    draftIo,
    held: async (/** @type {Draft} */ d) => d,
    kept: () => {},
    shown: () => {},
    started: (id, /** @type {Draft | undefined} */ d) => {
      afterClose(() => (d ? (place.replace(workerHash(id, undefined)), draw()) : place.push(workerHash(id, undefined))))
      if (d) void drafts.discard(draftIo, d)
    },
    toast,
    upload: (name, data) => tower.call('upload', { name, data }).then((r) => r.path),
  },
)

/**
 * A press on the form's buttons leaves the focus in the field typed in: iOS takes its keyboard down as the field loses
 * it, the sheet grows back under the finger, and the click lands on whatever is there by then.
 */
spawnSheet.addEventListener('mousedown', (e) => {
  if (typing() && /** @type {Element} */ (e.target).closest(':is(footer button, [data-attach], [data-floor-pick])')) e.preventDefault()
})

/**
 * Opens the new-worker form on `project`, or on no floor yet, on the draft `sent` when given, taking the place of any sheet open.
 * @param {string | undefined} project @param {{ d: Draft, text: string }} [sent]
 */
const openSpawn = async (project, sent) => {
  await new Promise((resolve) => afterClose(() => resolve(undefined)))
  const sheet = place.entry().sheet
  if (sheet !== undefined && sheet !== 'spawn') await moving(() => place.closeSheet())
  spawning.dispatch({ type: 'open', project, on: sent?.d, text: sent?.text ?? '' })
}

/**
 * The new-worker form on `on`: its floor, and the draft when it is one, its text read as it is on disk now. Answers
 * whether it opened; a draft that can't be read is said so.
 * @param {Subject | undefined} on
 */
const spawnFrom = async (on) => {
  const f = on?.project === undefined ? undefined : board().floors.find((f) => f.id === on.project)
  if (!on || !f || !can(f, 'spawn')) return false
  if (on.kind !== `item.${drafts.DRAFTS}`) return (void openSpawn(f.id), true)
  const d = await drafts.draftToStart(draftIo, board().floors, f.id, /** @type {{ id: string }} */ (on.value).id)
  if (typeof d === 'string') return (toast(d), true)
  void openSpawn(f.id, { d, text: d.text })
  return true
}

/**
 * The form's drawer as the entry stood on names it: open while the form is (`spawn`, or `spawn/floor` with the floors
 * over it), closed otherwise, the form told it closed however it went (Back, a swipe, Cancel); an entry naming a form
 * that no longer stands is stepped off. Its head names the floor it is on.
 */
const drawSpawn = () => {
  const sheet = place.entry().sheet
  const on = sheet === 'spawn' || sheet === 'spawn/floor'
  const st = spawning.state()
  if (on && st.t === 'closed' && !closing) return void ((closing = true), place.closeSheet())
  if (!on) {
    if (spawnSheet.open) shut(spawnSheet)
    if (st.t === 'editing' || (st.t === 'starting' && st.shown)) spawning.dispatch(closedIn(spawnRoot))
    return
  }
  if (st.t === 'closed') return
  morphPanel(spawnHead, floorPickHtml(board().floors.find((f) => f.id === st.project), 'Pick a floor'))
  if (spawnSheet.open) return
  delete spawnSheet.dataset.shutting
  spawnSheet.open = true
}

/**
 * The floors' sheets, each an entry of its own so Back closes it and only it: one over the Workers screen picking the
 * floor it shows (`floors`), and one stacked over the new-worker form picking the floor it starts on (`spawn/floor`),
 * which keeps everything typed in the form. A floor picked for the screen is written once the phone stands on the
 * screen's entry again, which would otherwise bring back the floor it kept.
 */
const filterFloors = floorSheet(document.body, (key) => void moving(() => place.closeSheet()).then(() => ((kept.floor = key), draw())))
const spawnFloors = floorSheet(spawnSheet.body, (key) => (spawning.dispatch({ type: 'floor', project: key }), place.closeSheet()))
closesSheet(filterFloors.drawer)
closesSheet(spawnFloors.drawer)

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
  const st = spawning.state()
  drawFloorSheet(filterFloors, sheet === 'floors', () => [allFloorsRow, ...floorRows(board().floors)], kept.floor)
  drawFloorSheet(spawnFloors, sheet === 'spawn/floor' && st.t === 'editing', () => floorRows(board().floors.filter((f) => can(f, 'spawn'))), st.t === 'editing' ? st.project : undefined)
}

/** Sends the answer a press on `press` makes, and says what the tower answered. @param {string} press */
const answer = (press) => {
  if (!asking || asking.sheet.sending) return
  const host = /** @type {HTMLElement} */ (sheetHost())
  const typed = (/** @type {string} */ name) => /** @type {HTMLInputElement | null} */ (host.querySelector(`[name="${name}"]`))?.value ?? ''
  const kind = askKind(asking.card, asking.wait)
  if (kind === 'login' || kind === 'terminal') return
  const made = kind === 'trust' ? undefined : answerOf(kind, asking.call, asking.sheet, press, typed)
  if (made && 'missing' in made) return void ((asking = { ...asking, sheet: { ...asking.sheet, said: made.missing } }), drawSheet())
  const sent = asking
  asking = { ...sent, sheet: { ...sent.sheet, sending: true, said: undefined } }
  drawSheet()
  const id = sent.card.id
  const sending = made ? tower.call('ask/answer', { id, call: /** @type {Call} */ (sent.call).id, answer: made.answer }) : tower.call('ask/trust', { id })
  sending.then(
    () => {
      if (asking?.key !== sent.key) return
      asking = { ...asking, sheet: { ...asking.sheet, sent: true } }
      drawSheet()
    },
    (/** @type {Error} */ err) => {
      if (asking?.key !== sent.key) return
      asking = { ...asking, sheet: { ...asking.sheet, sending: false, said: refusalSaid(err) } }
      drawSheet()
    },
  )
}

/** Answers a worker's ask from its Inbox row, where one tap answers it: a permission that writes nothing, or trust. @param {string} id @param {string} press */
const answerRow = (id, press) => {
  const c = cardOf(id)
  const wait = board().waiting.find((w) => w.id === id)
  if (!c || !wait || sending.has(wait.key)) return
  const call = callOfWait(wait)
  sending.add(wait.key)
  draw()
  const sent = press === 'trust' ? tower.call('ask/trust', { id }) : tower.call('ask/answer', { id, call: /** @type {Call} */ (call).id, answer: press === 'allow' ? { t: 'allow' } : { t: 'deny' } })
  sent.then(
    () => toast(`${press === 'deny' ? 'Denied' : 'Answered'}: ${c.callsign} goes on.`),
    (/** @type {Error} */ err) => {
      sending.delete(wait.key)
      toast(refusalSaid(err))
      draw()
    },
  )
}

/** Keeps the browser's bar in the colour of the phone's own. */
const followBarColour = () => {
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', getComputedStyle(bar).backgroundColor)
}

function draw() {
  const r = route()
  for (const want of archivesMoved(archives.state(), board())) archives.dispatch(want)
  for (const key of sending) if (!board().waiting.some((w) => w.key === key)) sending.delete(key)
  morphPanel(bar, barHtml(r))
  morphPanel(tabs, tabsHtml(r))
  document.body.dataset.route = r.t
  document.body.toggleAttribute('data-tabs', tabOf(r) !== undefined)
  if (r.t !== 'worker' && !drawer.open) asking = undefined
  if (r.t === 'worker') drawWorker(r.id, r.pane)
  else if (r.t === 'doc') drawDoc(r.key, r.arg, r.view)
  else if (r.t === 'list') drawList(r.key)
  else if (r.t === 'gone') drawGone(r.project)
  else if (r.t === 'workers') drawHtml('workers', workersHtml(board(), kept.floor, floorHtml, inbox.unreadOn))
  else if (r.t === 'library') drawHtml('library', libraryHtml(board(), floorHtml))
  else drawHtml('inbox', inboxHtml(board(), items(), inbox.needsYou, inboxDeps()))
  drawDrawer()
  drawMenu()
  drawConfirm()
  drawSpawn()
  drawFloors()
  drawViewSheet()
  followBarColour()
}

/** The screen's scroller, where it has one: a list's rows, or the screen's own. */
const scroller = () => /** @type {HTMLElement | null} */ (screen.querySelector('.item-groups, [data-scroller]'))

/** Calls an extension's verb, as its client names the call: the core's client types only the core's verbs. @param {readonly [string, unknown]} call */
const callExtension = ([verb, body]) => tower.call(/** @type {never} */ (verb), /** @type {never} */ (body))

/** Marks the worker opened seen, where it has news for the user: the turns it showed them, and what it showed. @param {Route} r */
const markSeen = (r) => {
  if (r.t !== 'worker' || !inbox.seenCall) return
  const c = cards().find((c) => c.id === r.id)
  if (!c || !(inbox.unreadOn(c) || items().some((i) => i.t === 'shown' && i.subject.startsWith(`shown:${c.id}/`)))) return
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

/** Marks an Inbox row done. @param {string} key */
const done = (key) => {
  const item = items().find((i) => i.key === key)
  if (!item || !inbox.doneCall) return
  callExtension(inbox.doneCall([item])).catch((/** @type {Error} */ err) => toast(err.message))
}

/** Clears the Inbox's news, every worker seen and every review note done, once confirmed: no mark goes back. */
const clearNews = async () => {
  const [seen, news] = [board(), items().filter((i) => !inbox.needsYou(i))]
  if (!news.length || !inbox.clearCall || !(await confirm(clearAsk(news), 'Clear all'))) return
  callExtension(inbox.clearCall(seen, news)).catch((/** @type {Error} */ err) => toast(err.message))
}

document.addEventListener('click', (e) => {
  const at = /** @type {Element} */ (e.target)
  const hit = (/** @type {string} */ sel) => /** @type {HTMLElement | null} */ (at.closest(sel))
  if (hit('[data-back]')) return back()
  const step = hit('[data-step]')
  if (step) return (place.replace(step.dataset.step ?? ''), draw())
  const floorPick = hit('[data-floor-pick]')
  if (floorPick) return place.openSheet(spawnSheet.contains(floorPick) ? 'spawn/floor' : 'floors')
  const spawnAt = hit('[data-spawn]')
  if (spawnAt) return void openSpawn(spawnAt.dataset.spawn || undefined)
  const menuAt = hit('[data-menu]')
  if (menuAt) return place.openSheet(menuAt.dataset.menu ? `menu:${menuAt.dataset.menu}` : 'menu')
  const confirmed = hit('[data-confirm]')
  if (confirmed) return (question?.answer(confirmed.dataset.confirm === 'yes'), place.closeSheet())
  const entry = hit('[data-menu-act]')
  if (entry) return menuAct(entry.dataset.menuAct ?? '')
  const open = hit('[data-ask]')
  if (open) return place.openSheet(`ask:${open.dataset.ask}`)
  const row = hit('[data-row-answer]')
  if (row) return answerRow(row.dataset.card ?? '', row.dataset.rowAnswer ?? '')
  if (hit('[data-clear-news]')) return void clearNews()
  const doneAt = hit('[data-done]')
  if (doneAt) return done(doneAt.dataset.done ?? '')
  const reviveAt = hit('[data-revive]')
  if (reviveAt) return revive(reviveAt)
  const offer = hit('[data-offer]')
  if (offer) return void runOffer(offer)
  if (hit('[data-archive-read]')) {
    const r = route()
    const f = r.t === 'gone' ? board().floors.find((f) => f.id === r.project) : undefined
    return f && (archives.dispatch({ ...archiveWant(board(), f), type: 'refresh' }), draw())
  }
  const pick = hit('.ask [data-pick]')
  const own = hit('.ask [data-own]')
  const press = hit('.ask [data-answer]')
  if (!asking || asking.sheet.sending) return
  if (hit('.ask [data-reread]')) return readCall()
  if (hit('.ask [data-whole]')) {
    asking = { ...asking, sheet: wholeWrites(asking.sheet) }
    return drawSheet()
  }
  if (hit('.ask [data-revising]')) {
    asking = { ...asking, sheet: revising(asking.sheet) }
    drawSheet()
    return void (asking.sheet.revising && /** @type {HTMLElement | null} */ (sheetHost()?.querySelector('[name="feedback"]'))?.focus())
  }
  if (pick) asking = { ...asking, sheet: picked(asking.sheet, asking.call, Number(pick.dataset.pick), pick.dataset.label ?? '') }
  else if (own) asking = { ...asking, sheet: ownWords(asking.sheet, asking.call, Number(own.dataset.own)) }
  else if (press) return answer(press.dataset.answer ?? '')
  else return
  drawSheet()
  if (own) /** @type {HTMLElement | null} */ (sheetHost()?.querySelector(`[name="other-${own.dataset.own}"]`))?.focus()
})
boards.next = draw
tower.store.on((key) => {
  if (key !== LAYOUT_KEY) return
  void tower.store.get(LAYOUT_KEY).then((stored) => {
    viewerLayout = /** @type {Layout | undefined} */ (stored)
    draw()
  })
})
tower.onScheme(followBarColour)
arrive(place.entry())

/** A door for agents checking the phone: where it stands, and its place in the tab's history. */
Object.assign(window, { phone: { route, place } })
