/**
 * Phone: the tower on a phone, as a stack of screens with a way back. Home lists who waits on you, then each floor's
 * workers on duty, then what was shown and the shelves; a worker opens on its Brief with what writes to it at the foot
 * (`card.composer`) and its shown documents above; a shown document opens in `tower/document`, a shelf entry in
 * `tower/shelf`, each in the view the tower picks for it (`board.main`). The hash is the route: empty for home, `#w/<id>` a worker, `#d/<subject>[~<file>]` a document (a shelf
 * entry's file after the `~`), `#shown` and `#shelf` their lists.
 */
import '/lib-ui/popover.js'
import '/lib-ui/toolbar.js'
import { cardSubject, subjectAt } from '/lib/board.js'
import { attentionOrder, gistLine, lampOf, shelfKind, shelfSource, shownTitle, statusWord } from '/lib/cards.js'
import { ask, closableNoticer, toaster, toastsCss, watchTips } from '/lib/chrome.js'
import { actionId, actionRegion, actionWords, addedActions, busOf, declaredLayout, isCommand, layoutKey, layoutOf, offeredIn, pickView, runCommandWith, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { runVerb } from '/lib/board.js'
import { writesCss } from '/lib/diff.js'
import { placeIn, pushOnLinks } from '/lib/history.js'
import { markdownCss } from '/lib/markdown.js'
import { domId } from '/lib/morph.js'
import { componentsLayer, morphPanel, panelsCss, viewHost } from '/lib/view.js'
import { esc, span } from '/lib/words.js'
import { answerOf, askKind, callOfWait, ownWords, picked, readsWrites, refusalSaid, revising, sheetHtml, sheetOf, wholeWrites } from './ask.js'

/**
 * @import { Board, Card, CardShown, Renderer, Subject, Wait } from '/lib/board.js'
 * @import { CommandKit, DisplayOpts, Hosted, Kit, Location, View } from '/lib/view.js'
 * @import { Layout, Region } from '/lib/layout.js'
 * @import { Call, Sheet } from './ask.js'
 */

/**
 * Where the phone stands.
 * @typedef {{ t: 'home' } | { t: 'shown' } | { t: 'shelf' } | { t: 'worker', id: string } | { t: 'doc', key: string, arg: string | undefined }} Route
 */

const bar = /** @type {HTMLElement} */ (document.getElementById('bar'))
const screen = /** @type {HTMLElement} */ (document.getElementById('screen'))
const app = /** @type {HTMLElement} */ (document.getElementById('app'))
document.head.append(Object.assign(document.createElement('style'), { textContent: componentsLayer(panelsCss + markdownCss + toastsCss + writesCss) }))
watchTips(document)

/** The visual viewport's height and offset, so the foot stays above the keyboard where the browser doesn't resize the layout for it (iOS Safari). */
const fitViewport = () => {
  const vv = window.visualViewport
  document.documentElement.style.setProperty('--vvh', `${vv ? vv.height : innerHeight}px`)
  app.style.transform = vv && vv.offsetTop ? `translateY(${vv.offsetTop}px)` : ''
}
window.visualViewport?.addEventListener('resize', fitViewport)
window.visualViewport?.addEventListener('scroll', fitViewport)
fitViewport()

const stack = /** @type {HTMLElement} */ (document.getElementById('toasts'))
const toast = toaster(stack)
const notice = closableNoticer(stack)
const bus = busOf()

const declared = /** @type {Renderer} */ ((await tower.get('renderers')).renderers.find((/** @type {Renderer} */ r) => r.name === 'phone'))
/** The region a document's screen is: a shown file or a shelf entry opens there in the view the tower picks for its type. */
const SCREEN = /** @type {Region} */ ((declared.regions ?? []).find((r) => r.id === 'board.main'))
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
/** The view a document's screen draws `subject` in. @param {Subject} subject */
const viewFor = (subject) => pickView(board(), offeredIn(viewsOf(board()), SCREEN, layout(), declared.kit ?? [], subject), layout()[SCREEN.id]?.order, subject)
/** @returns {Layout} */
const layout = () => layoutOf(declaredLayout(board(), declared.layout ?? {}), CONFIG_LAYOUT, viewerLayout)

/** A document's route: its subject, and the file of a shelf entry shown in it. @param {string} key @param {string | undefined} arg */
const docHash = (key, arg) => `#d/${encodeURIComponent(key)}${arg === undefined ? '' : `~${encodeURIComponent(arg)}`}`

/** @param {string} hash @returns {Route} */
const routeOf = (hash) => {
  const at = hash.replace(/^#/, '')
  if (at.startsWith('w/')) return { t: 'worker', id: decodeURIComponent(at.slice(2)) }
  if (at.startsWith('d/')) {
    const rest = at.slice(2)
    const cut = rest.indexOf('~')
    return cut < 0 ? { t: 'doc', key: decodeURIComponent(rest), arg: undefined } : { t: 'doc', key: decodeURIComponent(rest.slice(0, cut)), arg: decodeURIComponent(rest.slice(cut + 1)) }
  }
  return at === 'shown' ? { t: 'shown' } : at === 'shelf' ? { t: 'shelf' } : { t: 'home' }
}
const route = () => routeOf(location.hash)

/**
 * Runs an extension's action `<cap>/<name>` on `on`, as a press of its button would. Answers whether the subject offers it.
 * @param {string} command @param {Subject | undefined} on
 */
const runAction = async (command, on) => {
  const action = on && addedActions(board(), on).find((a) => actionId(a) === command)
  if (!action || !on) return false
  const words = actionWords(board(), action)
  if (words.destructive && !(await ask(`${words.label}?`, words.label))) return true
  await (isCommand(action) ? runCommandWith(board(), action, on, kit) : runVerb(action))
  return true
}

/**
 * The hash of the screen that shows `subject` in the view `opts` names, or in the screen's own when it names none: a
 * worker on its Brief, the board home, a document in the view picked for it. Undefined where the phone has none.
 * @param {Subject | string} subject @param {DisplayOpts} [opts] @returns {string | undefined}
 */
const screenOf = (subject, opts = {}) => {
  const key = typeof subject === 'string' ? subject : subject.key
  const allows = (/** @type {string} */ view) => opts.view === undefined || opts.view === view
  if (key.startsWith('card:')) return allows('tower/brief') ? `#w/${encodeURIComponent(key.slice('card:'.length))}` : undefined
  if (key === 'board') return opts.view === undefined ? '' : undefined
  const at = subjectAt(board(), key)
  const view = at && viewFor(at)
  return view && allows(view.id) ? docHash(key, undefined) : undefined
}

/** Displays a subject on its screen; one the phone has no screen for is said so. @param {Subject | string} subject @param {DisplayOpts} [opts] */
const display = (subject, opts) => {
  const hash = screenOf(subject, opts)
  if (hash === undefined) toast('The phone has no screen for this: open it in the tower page.')
  else place.push(hash)
}

/**
 * Goes to a location a view names. The first a view mounted on a document names, a file of that document where the
 * route names none, is where the phone stands already, the view having picked the file it shows first: the route's
 * entry is named so in place, as an entry added for it would lead Back to the document unnamed, whose view picks the
 * same file and adds it again. Every later one is the viewer moving, and adds an entry.
 * @param {Location} at
 */
const goTo = (at) => {
  const hash = docHash(at.subject ?? '', at.args?.[0])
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
  confirm: (text, verb) => ask(text, verb),
  run: runAction,
  go: (at) => goTo(at),
  href: (at) => ('kind' in at ? docHash(at.key, undefined) : docHash(at.subject ?? '', at.args?.[0])),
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

const ICON = {
  shown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 20h18M5 20V5h3v15M10 20V8h3v12M15 20l2.5-13 3 .6L18 20"/></svg>',
}

const cards = () => board().floors.flatMap((f) => f.cards)
/** @param {string} id */
const cardOf = (id) => cards().find((c) => c.id === id)
/** @param {string} project */
const floorOf = (project) => board().floors.find((f) => f.id === project)
/** @param {string} project */
const floorHtml = (project) => {
  const f = floorOf(project)
  return f ? `<span class="floor" style="${f.color ? `--p:${esc(f.color)}` : ''}">${esc(f.name)}</span>` : ''
}

/** Why a worker waits on you, in a few words: what its wait asks, a permission by the tool its turn waits on. @param {Card} c */
const whyOf = (c) => {
  if (c.status === 'blocked') return c.blocked === 'login' ? "held by Claude's sign-in" : "held by Claude's trust screen"
  if (c.status === 'needs_input') {
    const ask = board().waiting.find((w) => w.id === c.id)?.ask
    const tool = c.tool?.split(' ')[0]
    return ask === 'question' ? 'asks a question' : ask === 'plan' ? 'wants its plan approved' : ask === 'permission' && tool ? `asks to run ${tool}` : 'asks you'
  }
  return c.status === 'failed' ? 'failed' : 'answered'
}

/** A worker's row; `waits`, a row of the waiting. @param {Card} c @param {boolean} waits */
const rowHtml = (c, waits) =>
  `<a class="row ${esc(lampOf(c))}${waits ? ' waits' : ''}" id="${domId(waits ? 'waits' : 'worker', c.id)}" href="#w/${encodeURIComponent(c.id)}"><span class="lamp"></span><span class="main">
    <span class="top"><span class="call">${esc(c.callsign)}</span>${floorHtml(c.project)}<span class="age">${esc(span(Date.now() - c.enteredAt))}</span></span>
    <span class="why">${esc(waits ? whyOf(c) : statusWord(c))}</span><span class="gist">${esc(gistLine(c) ?? '')}</span></span><span class="chev" aria-hidden="true">›</span></a>`

/**
 * A row leading to a list, a document or a page: `id` names it to the morph, `attrs` are its link's attributes.
 * @param {string} id @param {string} attrs @param {string} icon @param {string} title @param {string} line @param {string} [age]
 */
const linkRowHtml = (id, attrs, icon, title, line, age = '') =>
  `<a class="row" id="${domId('link', id)}" ${attrs}><span class="icon">${icon}</span><span class="main"><span class="top"><span class="call">${esc(title)}</span>${age}</span><span class="gist">${line}</span></span><span class="chev" aria-hidden="true">›</span></a>`

/** Every markdown file a worker showed, newest first. */
const shownAll = () =>
  cards()
    .flatMap((c) => c.shown.filter((s) => s.kind === 'file').map((s) => ({ c, s, key: `shown:${c.id}/${s.at}` })))
    .sort((a, b) => b.s.at - a.s.at)
const shelfCount = () => board().floors.reduce((n, f) => n + (f.shelf?.length ?? 0), 0)

const homeHtml = () => {
  const waiting = attentionOrder(board(), { dismissed: new Set() }).flatMap((a) => ('cap' in a ? [] : [cardOf(a.id)].filter((c) => c !== undefined)))
  const waits = new Set(waiting.map((c) => c.id))
  const floors = board()
    .floors.map((f) => ({ f, on: f.cards.filter((c) => !waits.has(c.id) && (c.live || c.onDuty)) }))
    .filter(({ on }) => on.length)
    .map(({ f, on }) => `<h2 class="group-h">${esc(f.name)} <span class="count">${on.length}</span></h2><div>${on.map((c) => rowHtml(c, false)).join('')}</div>`)
    .join('')
  const shown = shownAll().length
  const shelves = shelfCount()
  return `<div class="scroll">${waiting.length ? `<h2 class="group-h">Waiting on you <span class="count">${waiting.length}</span></h2><div>${waiting.map((c) => rowHtml(c, true)).join('')}</div>` : ''}${
    floors || (waiting.length ? '' : '<p class="empty">No worker is on duty.</p>')
  }<h2 class="group-h">Read</h2><div>${linkRowHtml('shown', 'href="#shown"', ICON.shown, 'Shown', esc(`${shown} ${shown === 1 ? 'document' : 'documents'} workers showed you`))}${linkRowHtml('shelf', 'href="#shelf"', ICON.shelf, 'Shelf', esc(`${shelves} ${shelves === 1 ? 'page' : 'pages'} beside the floors`))}</div></div>`
}

const shownHtml = () => {
  const all = shownAll()
  return `<div class="scroll">${
    all.map(({ c, s, key }) => linkRowHtml(key, `href="${esc(docHash(key, undefined))}"`, ICON.shown, shownTitle(s), `${esc(c.callsign)} ${floorHtml(c.project)}`, `<span class="age">${esc(span(Date.now() - s.at))}</span>`)).join('') ||
    '<p class="empty">No worker on the board has shown you a document.</p>'
  }</div>`
}

/**
 * Where a shelf entry's row leads: a `link` entry to its page in a new tab, as it refuses to be framed; any other to
 * the entry drawn by `tower/shelf`.
 * @param {string} project @param {number} n @param {import('/lib/board.js').ShelfEntry} entry
 */
const shelfAttrs = (project, n, entry) =>
  shelfKind(entry) === 'link'
    ? `href="${esc(/** @type {{ link: string }} */ (entry).link)}" target="_blank" rel="noreferrer"`
    : `href="${esc(docHash(`shelf:${project}/${n}`, undefined))}"`

const shelfHtml = () =>
  `<div class="scroll">${
    board()
      .floors.filter((f) => f.shelf?.length)
      .map((f) => `<h2 class="group-h">${esc(f.name)}</h2><div>${(f.shelf ?? []).map((e, n) => linkRowHtml(`shelf:${f.id}/${n}`, shelfAttrs(f.id, n, e), ICON.shelf, e.label, esc(shelfSource(e)))).join('')}</div>`)
      .join('') || '<p class="empty">No floor has a shelf.</p>'
  }</div>`

const BACK = '<button class="back" type="button" data-back aria-label="Back">‹</button>'

/** @param {Route} r */
const barHtml = (r) => {
  if (r.t === 'worker') {
    const c = cardOf(r.id)
    return c
      ? `${BACK}<span class="title"><b>${esc(c.callsign)}</b><small class="${esc(lampOf(c))}"><span class="lamp"></span>${esc(statusWord(c))} · ${esc(floorOf(c.project)?.name ?? '')}</small></span>`
      : `${BACK}<span class="title"><b>Gone</b></span>`
  }
  if (r.t === 'doc') {
    const s = subjectAt(board(), r.key)
    const shown = s?.kind === 'shown' ? /** @type {CardShown} */ (s.value) : undefined
    const by = shown && cardOf(shown.session)
    const label = s?.kind === 'shelf' ? floorOf(/** @type {{ project: string }} */ (s.value).project)?.shelf?.[/** @type {{ n: number }} */ (s.value).n]?.label : undefined
    return `${BACK}<span class="title"><b>${esc(shown ? shownTitle(shown) : (label ?? 'Document'))}</b><small>${esc(shown ? `shown by ${by?.callsign ?? 'a worker'}` : 'shelf')}</small></span>`
  }
  if (r.t === 'shown' || r.t === 'shelf') return `${BACK}<span class="title"><b>${r.t === 'shown' ? 'Shown' : 'Shelf'}</b></span>`
  const live = cards().filter((c) => c.live).length
  return `<span class="title home"><b>Tower</b><small>${live} at work · ${board().waiting.length} waiting</small></span>`
}

/**
 * What is drawn: the screen's route key, the view mounted on it and the subject it is on, the file it shows of it, and
 * whether that view has gone anywhere yet.
 */
const drawn = { at: '', key: '', arg: /** @type {string | undefined} */ (undefined), went: false, hosted: /** @type {Hosted | undefined} */ (undefined) }
const unmount = () => {
  drawn.hosted?.close()
  drawn.hosted = undefined
  drawn.key = ''
  drawn.arg = undefined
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
  drawn.hosted = hosting.mountView(view, root, subject, { scale: undefined, options: {}, args: arg === undefined ? undefined : [arg] })
}

/**
 * Draws a list screen of `html`: afresh when the screen changes, else morphed, so a row under a finger, the list's
 * scroll and the focus stay through every board.
 * @param {string} at @param {string} html
 */
const drawList = (at, html) => {
  if (drawn.at !== at) {
    unmount()
    screen.replaceChildren()
    drawn.at = at
  }
  morphPanel(screen, html)
}

/** @param {string} id */
const drawWorker = (id) => {
  const c = cardOf(id)
  if (!c) return drawList(`gone:w/${id}`, '<p class="empty">This worker has left the board.</p>')
  if (drawn.at !== `w/${id}`) {
    unmount()
    screen.innerHTML = '<div class="worker"><nav class="chips" aria-label="Shown"></nav><div class="brief-host"></div><div class="ask-host"></div></div>'
    drawn.at = `w/${id}`
  }
  const chips = /** @type {HTMLElement} */ (screen.querySelector('.chips'))
  const shown = c.shown.filter((s) => s.kind === 'file')
  chips.hidden = !shown.length
  morphPanel(chips, shown.map((s) => `<a id="${domId('chip', `${c.id}/${s.at}`)}" href="${esc(docHash(`shown:${c.id}/${s.at}`, undefined))}">${ICON.shown}${esc(shownTitle(s))}</a>`).join(''))
  const brief = viewsOf(board()).find((v) => v.id === 'tower/brief')
  if (!brief) throw new Error('the tower offers no tower/brief view, which every worker screen draws')
  mountOn(/** @type {HTMLElement} */ (screen.querySelector('.brief-host')), brief, cardSubject(c), undefined)
  drawAsk(c)
}

/**
 * The wait the worker screen answers: its key (the wait's own, with the call it asks about, so each of several asks
 * raised at once gets a sheet of its own), its entry on the board, the call it waits on, and the sheet's state.
 * Undefined while the worker shown waits on nothing.
 * @type {{ key: string, card: Card, wait: Wait | undefined, call: Call | undefined, sheet: Sheet } | undefined}
 */
let asking

/** What a permission's call writes, read from the call: the board says it only by its lines. @param {string} id @param {string} call */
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

const askHost = () => /** @type {HTMLElement | null} */ (screen.querySelector('.ask-host'))
const drawSheet = () => {
  const host = askHost()
  if (host) morphPanel(host, asking ? sheetHtml(asking.card, asking.wait, asking.call, asking.sheet) : '')
}

/** Draws the sheet while the worker waits on the user to answer it, the composer hidden meanwhile. @param {Card} c */
const drawAsk = (c) => {
  const waits = c.status === 'needs_input' || c.status === 'blocked'
  screen.querySelector('.worker')?.classList.toggle('asks', waits)
  const wait = waits ? board().waiting.find((w) => w.id === c.id) : undefined
  const key = waits ? `${wait?.key ?? `${c.id}@${c.enteredAt}`}#${wait?.call ?? ''}` : undefined
  if (asking?.key !== key) {
    const call = callOfWait(wait)
    asking = key ? { key, card: c, wait, call, sheet: sheetOf(call) } : undefined
    if (readsWrites(call)) readCall()
  } else if (asking) asking = { ...asking, card: c, wait }
  drawSheet()
}

/** Sends the answer a press on `press` makes, and says what the tower answered. @param {string} press */
const answer = (press) => {
  if (!asking || asking.sheet.sending) return
  const host = /** @type {HTMLElement} */ (askHost())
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

/** @param {string} key @param {string | undefined} arg */
const drawDoc = (key, arg) => {
  const subject = subjectAt(board(), key)
  if (!subject) return drawList(`gone:d/${key}`, '<p class="empty">No longer on the board: the worker that showed it has left.</p>')
  if (drawn.at !== `d/${key}`) {
    unmount()
    screen.innerHTML = '<div class="doc-host"></div>'
    drawn.at = `d/${key}`
  }
  const host = /** @type {HTMLElement} */ (screen.querySelector('.doc-host'))
  const view = viewFor(subject)
  if (!view) return void (unmount(), (host.innerHTML = '<p class="empty">The tower offers no view this phone can draw it in: open it in the tower page.</p>'))
  mountOn(host, view, subject, arg)
}

/** Keeps the browser's bar in the colour of the phone's own. */
const followBarColour = () => {
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', getComputedStyle(bar).backgroundColor)
}

function draw() {
  const r = route()
  morphPanel(bar, barHtml(r))
  document.body.dataset.route = r.t
  if (r.t === 'worker') drawWorker(r.id)
  else if (r.t === 'doc') drawDoc(r.key, r.arg)
  else drawList(r.t, r.t === 'shown' ? shownHtml() : r.t === 'shelf' ? shelfHtml() : homeHtml())
  followBarColour()
}

/** The list screen's scroller, where there is one. */
const scroller = () => /** @type {HTMLElement | null} */ (screen.querySelector(':scope > .scroll'))

/**
 * Where the phone stands in the tab's history: each list screen keeps its scroll on its entry as the viewer leaves it,
 * and finds it there again on Back, a back gesture or a reload.
 */
const place = placeIn(
  window,
  () => ({ scroll: scroller()?.scrollTop }),
  () => (draw(), restore()),
)

/** Puts the screen back as its entry kept it. */
const restore = () => {
  const top = place.view('scroll')
  const at = scroller()
  if (at && typeof top === 'number') at.scrollTop = top
}

/** Back goes where the viewer came from in this tab, or home when the phone opened on this screen. */
const back = () => place.back(() => place.push(''))
pushOnLinks(document, place)

document.addEventListener('click', (e) => {
  const at = /** @type {Element} */ (e.target)
  if (at.closest('[data-back]')) return back()
  const pick = /** @type {HTMLElement | null} */ (at.closest('.ask [data-pick]'))
  const own = /** @type {HTMLElement | null} */ (at.closest('.ask [data-own]'))
  const press = /** @type {HTMLElement | null} */ (at.closest('.ask [data-answer]'))
  if (!asking || asking.sheet.sending) return
  if (at.closest('.ask [data-reread]')) return readCall()
  if (at.closest('.ask [data-whole]')) {
    asking = { ...asking, sheet: wholeWrites(asking.sheet) }
    return drawSheet()
  }
  if (at.closest('.ask [data-revising]')) {
    asking = { ...asking, sheet: revising(asking.sheet) }
    drawSheet()
    return void (asking.sheet.revising && /** @type {HTMLElement | null} */ (askHost()?.querySelector('[name="feedback"]'))?.focus())
  }
  if (pick) asking = { ...asking, sheet: picked(asking.sheet, asking.call, Number(pick.dataset.pick), pick.dataset.label ?? '') }
  else if (own) asking = { ...asking, sheet: ownWords(asking.sheet, asking.call, Number(own.dataset.own)) }
  else if (press) return answer(press.dataset.answer ?? '')
  else return
  drawSheet()
  if (own) /** @type {HTMLElement | null} */ (askHost()?.querySelector(`[name="other-${own.dataset.own}"]`))?.focus()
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
draw()
restore()

/** A door for agents checking the phone: where it stands, and its place in the tab's history. */
Object.assign(window, { phone: { route, place } })
