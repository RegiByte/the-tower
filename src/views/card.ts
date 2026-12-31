import { type Board, callOf, can, type Card, type Floor, noLongerOffered, offeredCall, sentHome, type Subject } from '/lib/board.js'
import { asksYou, BLOCKED_TEXT, drawnTitle, headName, headOf, headTip, HUE_CSS, headHueOf, washes, type DaemonVerb, detailsOf, gistLine, lampOf, LET_GO_MEANS, letGoAsk, letGoneLine, offDutyVerb, reachesServers, reapAsk, resumesRow, SERVERS_UNREACHED, serverUrl, showServerCall, statusName, statusTitle, pluginUnloadedFlagHtml, untestedFlagHtml, verbHint, verbLabel, whereParts, whyNot } from '/lib/cards.js'
import { hueProperties, NO_HUE, actsHtml as viewActsHtml, type ViewAct, sendHome, ICON, copyTelling, keyedTip, morphPanel, type Mount, pressOf, pressing, viewLayer, withIcons } from '/lib/view.js'
import { domId } from '/lib/morph.js'
import { keysHint, keyshortcuts } from '/lib/keys.js'
import { commandName, esc, modelName, when } from '/lib/words.js'
import { menuHtml, popoverButtonHtml, popoverHtml } from '/lib/elements.js'

/**
 * A worker: its head (who and where, a glance at its context, cost and leftovers, its details, what extensions add to
 * it in `card.head`, and Resume, Let go, Send home and the close) over its tabs, `card.panes`, which the renderer fills
 * with the views on the card and one per thing it showed. A worker that waits on you says so between them,
 * with the ways to where it is answered, while the tab shown is not one of those: a view that answers it says it shows
 * with a bubbling `answering` event (`Answering`), as the Brief and the terminal do. The
 * `head` option, false, draws its tabs alone; at cell scale, inside another view, its head has no close.
 *
 * The head's main line holds what identifies the worker (callsign, status and how long it has held it, context and
 * cost), then what extensions add, then its own verbs; under it, a line of where it works and the extensions' lines.
 * How dense it is follows the head's own width, its room, the same in a pane and in a cell: compact below 760px, where
 * the verbs draw as icons and the context as its number alone, regular to 1100px, wide above. Below 480px the status
 * shows its lamp and time, its words in its tip and to assistive tech. The head wraps and never clips: the actions
 * wrap first, then context and cost go under the status. The timer's width is reserved, so its tick never moves the
 * head. For a region that tucks what doesn't fit, the head marks its own controls `data-tuck` (their rank, the lowest
 * tucked first) and the text a menu shows in their place `data-tuck-text`. The place line keeps its floor and branch at
 * every width, the extensions' line beside it taking the room left and ending in "…".
 *
 * The head is a toolbar (design rule 15): what extensions add to it draws as icons, the label and hint the tip, an act
 * whose manifest names no icon as its label (its actions slot is marked `data-draw="icons"`). Of the worker's own
 * verbs only Resume shows its word, the one emphasized action; Send home is an icon, quiet until hovered or focused.
 *
 * The view or renderer holding the card speaks to it through its options (`CardOptions`): `acts`, its own controls at
 * the end of the head, a press dispatching a bubbling `act` event; at pane scale they come after the worker's verbs,
 * before the close. At cell scale also `pick`, the callsign as a menu of other workers, a choice dispatching a
 * bubbling `pick` event, and `omit`, the commands its head leaves out. With no head, the cell's one row holds the
 * lamp, the callsign, the tabs and the acts.
 */

/** A control of the view holding a card, at the end of the card's head. */
export type CardAct = ViewAct

/** The callsign as a menu of other workers, by card id, each with a `note` beside it; `label` heads the menu. */
export type CardPick = { label: string; tip?: string; choices: { id: string; note?: string }[] }

/**
 * `tower/card`'s options: `head`, false for its tabs alone; `acts`, at pane scale since 2.187; at cell
 * scale, `pick` and `omit` (`<cap>/<name>`). @since 1.113
 */
export type CardOptions = { head?: boolean; acts?: CardAct[]; pick?: CardPick; omit?: string[] }

const ID = 'tower/card'

const CSS = `:where([data-view="${ID}"]) {
  gap: min(var(--sp-m), var(--fit-pad));
  & .bar { --tabs-room: var(--sp-m); flex: none; container: card-head / inline-size; padding: var(--sp-m) var(--sp-xl); background-color: var(--panel); border: 1px solid var(--line); border-width: var(--fit-hair) var(--fit-hair) 1px; border-radius: var(--fit-outer) var(--fit-outer) var(--fit-inner) var(--fit-inner); box-shadow: var(--shadow-head); }
  & .bar-top { display: flex; flex-direction: column; gap: var(--sp-xs); min-width: 0; }
  & .bar-top[hidden] { display: none; }
  & .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  & .part, & :is([data-holds="badges"], [data-holds="lines"], [data-holds="actions"]) { display: contents; }
  & .bar-main { display: flex; flex-wrap: wrap; align-items: first baseline; gap: var(--sp-s) var(--sp-l); }
  & .bar-info { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-xs) var(--sp-l); flex: 0 1 auto; white-space: nowrap; color: var(--muted); font-size: var(--fs-s); }
  & .bar-info :is(.who, .lead) { display: inline-flex; align-items: center; gap: inherit; }
  & .bar-info .who { flex: 0 1 auto; flex-wrap: wrap; }
  & .bar-info .lead { flex: none; }
  & .bar-info .call { flex: none; font: var(--name-weight) var(--fs-2xl)/1 var(--display); letter-spacing: var(--name-tracking); color: var(--ink); }
  & .head-title { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 var(--fs-2xl)/1.15 var(--ui); color: var(--ink); }
  &.titled .bar-info .call { font: 600 var(--fs-s)/1 var(--display); color: var(--muted); }
  & :is(.call, .where) .copy { min-height: 0; padding: 0; border: 0; border-radius: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: copy; }
  & :is(.call, .where) .copy:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.15em; }
  & .where .copy { font-family: var(--mono); font-size: var(--fs-xs); }
  & .bar-info .state { flex: none; display: inline-flex; align-items: center; gap: var(--sp-s); font-size: var(--fs-s); font-variant-numeric: tabular-nums; }
  & .bar-info .state .status-word { font-weight: 600; color: var(--muted); }
  & .bar-info .state:is(.needs, .broken, .working, .ready) .status-word, & .bar-info .state.stuck .status-word { color: var(--c-text); }
  & .bar-info .state.stuck { --c: var(--needs); --c-text: var(--needs-text); }
  & .bar-info .stats { flex: none; display: flex; align-items: center; gap: var(--sp-l); }
  & .bar-info b { color: var(--ink); font-variant-numeric: tabular-nums; }
  & .bar-info .meter { width: 56px; --fill: var(--working); }
  & .bar-info .ports { color: var(--ink); cursor: pointer; font-family: var(--mono); font-size: var(--fs-xs); padding: 1px var(--sp-s); border: 0; border-radius: var(--radius-control); background: var(--panel-2); }
  & .bar-info .untested { color: var(--muted); font-size: var(--fs-s); text-decoration: underline dotted; cursor: help; white-space: nowrap; }
  & .bar-info .ports.orphan { color: var(--on-broken); background: var(--broken); }
  & .bar-info .dismiss { flex: none; min-height: 0; padding: 1px var(--sp-s); font-size: var(--fs-xs); font-weight: 400; color: var(--muted); }
  & .bar-info .dismiss:hover { color: var(--ink); }
  & .bar-actions { flex: 0 1 auto; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--sp-s); margin-left: auto; }
  & .bar-actions .icon-btn { aspect-ratio: 1; color: var(--muted); }
  & .bar-actions .icon-btn.worded { aspect-ratio: auto; padding: 0 var(--sp-s); }
  & .bar-actions .icon-btn.worded small { font-size: var(--fs-s); }
  & .verb[data-send-home]:is(:hover, :focus-visible) { color: var(--broken-text); }
  @media (pointer: coarse) { & .bar-actions :is(.icon-btn, .verb:not(.primary)) { min-width: 44px; min-height: 44px; } }
  & .verb { display: inline-flex; align-items: center; gap: var(--sp-xs); }
  & .verb:not(.primary) { display: inline-grid; place-items: center; min-width: var(--control); min-height: var(--control); padding: 0; color: var(--muted); }
  & .verb:not(.primary) .word { display: none; }
  & .verb:not(.primary) .icon { width: var(--icon-m); height: var(--icon-m); }
  & .bar-sub { display: flex; align-items: center; gap: var(--sp-l); min-width: 0; white-space: nowrap; color: var(--muted); font-size: var(--fs-s); }
  & .bar-sub .where { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  & .bar-sub:has(.adds-line) .where { flex: none; max-width: 50%; }
  & .bar-sub .adds-line { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--ink); }
  & .bar-line { gap: var(--sp-s); margin-top: var(--sp-m); color: var(--muted); font-size: var(--fs-m); white-space: nowrap; }
  & .bar-top[hidden] ~ .bar-line { margin-top: 0; }
  & .bar-line .shown-adds { display: flex; align-items: center; gap: var(--sp-s); }
  @container card-head (width < 760px) {
    & .bar-main, & .bar-info { gap: var(--sp-xs) var(--sp-m); }
    & .bar-info .call { font-size: var(--fs-l); }
    & .head-title { font-size: var(--fs-l); }
    & .bar-info .meter { display: none; }
    & .bar-actions { gap: var(--sp-2xs); }
    & :is(.bar-actions, .acts) button { min-height: 0; padding: 3px var(--sp-s); font-size: var(--fs-s); }
    & .bar-actions .verb { display: inline-grid; place-items: center; min-width: var(--control); min-height: var(--control); padding: 0; }
    & .verb .word { display: none; }
    & .verb .icon { width: var(--icon-m); height: var(--icon-m); }
    & .bar-line { margin-top: var(--sp-xs); }
  }
  @container card-head (width < 480px) {
    & .bar-info { flex: 1 1 0; }
    & .bar-actions { flex: 1000 1 0; max-width: max-content; }
    & .state .status-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    & .state { gap: var(--sp-xs); }
  }
  & :is(.bar-details, .bar-left) [data-tower-popover="body"] { box-sizing: border-box; width: min(620px, calc(100vw - 16px)); max-height: 70vh; padding: var(--sp-l) var(--sp-xl) var(--sp-xl); scrollbar-gutter: stable; }
  & .bar-details h3, & .bar-left h3 { margin: 0 0 var(--sp-l); font: var(--name-weight) var(--fs-l)/1 var(--display); letter-spacing: var(--name-tracking); }
  & .bar-left .proc { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; align-items: center; gap: var(--sp-xs) var(--sp-l); padding: var(--sp-s) 0; border-top: 1px solid var(--line); font-size: var(--fs-s); }
  & .bar-left .proc code { font-family: var(--mono); }
  & .bar-left .proc .on { color: var(--muted); font-family: var(--mono); }
  & .bar-left .proc .on.orphan { color: var(--broken-text); }
  & .bar-left .proc-acts { display: flex; align-items: center; gap: var(--sp-s); }
  & .bar-left .off-loopback { color: var(--faint); font-size: var(--fs-xs); }
  & .bar-left .others > summary { padding: var(--sp-s) 0; border-top: 1px solid var(--line); color: var(--muted); font-size: var(--fs-s); cursor: pointer; }
  & .bar-left .proc .cmd { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--mono); color: var(--muted); }
  & .bar-left .all { display: flex; justify-content: flex-end; padding-top: var(--sp-l); border-top: 1px solid var(--line); }
  & .bar-details dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--sp-xs) var(--sp-xl); margin: 0; font-size: var(--fs-s); }
  & .bar-details dt { color: var(--faint); }
  & .bar-details dd:not(tower-fields dd) { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--mono); }
  & .bar-details tower-fields { margin-bottom: var(--sp-l); padding-bottom: var(--sp-l); border-bottom: 1px solid var(--line); }
  & .ask { display: none; align-items: center; gap: var(--sp-l); flex: none; padding: var(--sp-m) var(--sp-l) var(--sp-m) var(--sp-xl); border-radius: var(--radius-card); font-size: var(--fs-l);
    background: color-mix(in oklab, var(--needs) 11%, var(--panel)); border: 1px solid var(--needs); }
  &.asking .ask { display: flex; }
  & .ask .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .ask .what b { color: var(--needs-text); }
  & .ask .call { font: var(--name-weight) var(--fs-l)/1 var(--display); letter-spacing: var(--name-tracking); }
  & .ask button { flex: none; }
  & .screen { position: relative; flex: 1; min-height: 0; overflow: hidden; border-radius: var(--fit-inner); }
  &.cell { gap: 0; }
  &.cell .bar { --tabs-room: 0px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; column-gap: var(--sp-m); padding: var(--sp-xs) var(--sp-m);
    border: 0; border-bottom: 1px solid var(--line); border-radius: 0; box-shadow: none; }
  &.cell .bar-top { grid-column: 1 / 3; }
  &.cell .bar-line { grid-column: 1 / -1; }
  &.cell .acts { grid-column: 3; grid-row: 1; display: flex; align-items: center; gap: var(--sp-2xs); padding-left: var(--sp-s); border-left: 1px solid var(--line); }
  &.cell .acts:empty { display: none; }
  &.cell .mini { display: none; }
  &.cell.bare .bar { align-items: center; }
  &.cell.bare .mini { display: flex; align-items: center; gap: var(--sp-xs); grid-column: 1; grid-row: 1; font: var(--name-weight) var(--fs-m)/1 var(--display); letter-spacing: var(--name-tracking); color: var(--ink); }
  &.cell.bare .bar-line { grid-column: 2; grid-row: 1; margin: 0; min-width: 0; overflow: hidden; }
  &.cell .pick { min-height: 0; padding: 0 2px; background: none; border: 0; color: var(--muted); }
  &.cell .pick svg { width: 12px; height: 12px; }
  &.cell .screen { border-radius: 0; }
}`

/** `Bash npm test` → the tool's name in bold, then what it acts on. */
const toolHtml = (tool: string) => {
  const [name, ...target] = tool.split(' ')
  return `<span class="tool"><b>${esc(name)}</b> ${esc(target.join(' '))}</span>`
}

/** A `<tower-popover>` (`/lib-ui/popover.js`), as the card fills it. */
type Popover = HTMLElement & { open: boolean; body: HTMLElement }

/** An item of a `<tower-menu>` (`/lib-ui/menu.js`), as the card fills it. */
type PickItem = { value: string; label: string; hint?: string; disabled?: boolean }

/** A `<tower-menu>` (`/lib-ui/menu.js`), as the card opens it. */
type PickMenu = HTMLElement & { items: { type: 'group'; label: string; items: PickItem[] }[]; openAt(payload: string, anchor: Element): Promise<unknown> }

/** A meter's fill: ink, broken past `hot`. */
const fillOf = (pct: number, hot: number) => (pct > hot ? 'var(--broken)' : 'var(--ink)')

/** How many cards were mounted on this page: each one's popovers get ids of their own. */
let mounts = 0

export const mount: Mount = (host, { tower, board: first, subject, kit, options, scale, scope }) => {
  let board = first
  let at = subject
  let card = subject.value as Card
  let opts = options as CardOptions
  let head = opts.head !== false
  const cell = scale === 'cell'
  const pop = `card-${++mounts}`
  host.innerHTML = `<style>${viewLayer(CSS)}${viewLayer(HUE_CSS)}</style><div class="bar">
    ${cell ? '<span class="mini"></span>' : ''}<div class="bar-top"${head ? '' : ' hidden'}>
      <div class="part title-part"></div>
      <div class="bar-main"><div class="bar-info"><span class="who"><span class="part lead"></span><span class="part stats-part"></span></span><span data-holds="badges"></span></div>
        <div class="bar-actions"><span class="part details-part"></span><span data-holds="actions" data-draw="icons" id="${esc(domId(`${scope}/card.head`, subject.key))}" data-owned></span><span class="part own"></span></div></div>
      <div class="bar-sub"><span class="part where-part"></span><span data-holds="lines"></span></div></div>
    <div class="tab-row bar-line" data-holds="tabs"></div>${cell ? '<span class="acts"></span>' : ''}</div>
  ${popoverHtml(`${pop}-details`, 'details', { align: 'end' }, 'bar-details')}${popoverHtml(`${pop}-left`, 'left running', { align: 'start' }, 'bar-left')}${cell ? menuHtml(`${pop}-pick`, 'bar-pick') : ''}
  <div class="ask"></div>
  <div class="screen" data-holds="views"></div>`
  host.classList.toggle('cell', cell)
  const $ = <E extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<E>(selector)!
  const top = $('.bar-top')
  /**
   * The acts of the view holding a cell come where they are read: after the head's verbs while the head shows, after
   * the tabs on the one row of a cell with no head.
   */
  const placeActs = () => cell && (head ? top : $('.bar-line')).after($('.acts'))
  const details = $<Popover>('.bar-details')
  const left = $<Popover>('.bar-left')
  /** What the head leaves out: nothing at pane scale. */
  const omitted = () => ({ omit: cell ? (opts.omit ?? []) : [] })
  let headRegion = head ? kit.region(top, 'card.head', subject, omitted()) : undefined
  const panes = kit.region(host, 'card.panes', subject)

  /**
   * The menu of workers to pick opens under the ▾ pressed, filled as the board stands then; a choice is the view's to
   * act on. Focus goes back to the ▾ once it closes, unless a press outside took it somewhere.
   */
  const picker = cell ? $<PickMenu>('.bar-pick') : undefined
  picker?.addEventListener('action', (e) => {
    e.stopPropagation()
    host.dispatchEvent(new CustomEvent('pick', { bubbles: true, detail: { id: (e as CustomEvent<{ value: string }>).detail.value } }))
  })
  async function openPicker(button: HTMLElement) {
    if (!picker || !opts.pick) return
    picker.items = pickItems(opts.pick)
    await picker.openAt('pick', button)
    const active = document.activeElement
    if (!active || active === document.body || picker.contains(active)) button.focus()
  }

  /** The views shown now where the worker is answered, by the element each is in. */
  const answering = new Set<EventTarget>()
  const drawAsking = () => void host.classList.toggle('asking', head && !answering.size && (card.status === 'needs_input' || card.status === 'blocked'))
  host.addEventListener('answering', (e) => {
    e.stopPropagation()
    if ((e as CustomEvent<boolean>).detail) answering.add(e.target!)
    else answering.delete(e.target!)
    drawAsking()
  })

  const floor = () => board.floors.find((f) => f.id === card.project)

  /** Why a daemon verb can't run now: a daemon it needs is down. */
  const heldWhy = (verb: DaemonVerb) => whyNot(board, verb)

  /**
   * A core verb, its icon beside its word, the icon alone at compact room. `tuck` is its rank among the head's own
   * controls a region may tuck when even icons don't fit, the lowest first. Held, while a daemon it needs is down, it
   * says why in place of `tip`.
   */
  const verbHtml = (v: { verb: 'resume' | 'let-go' | 'send-home'; mark: string; icon: string; tip: string; tuck: number; tone: string }) => {
    const label = verbLabel('card', v.verb)
    const held = v.verb === 'send-home' ? undefined : heldWhy(v.verb)
    return `<button class="verb ${v.tone}${held ? ' held' : ''}" id="${esc(verbId(v.verb))}" ${held ? 'aria-disabled="true"' : v.mark} aria-label="${esc(label)}" data-tip="${esc(held ?? v.tip)}" data-tuck="${v.tuck}">${v.icon}<span class="word">${label}</span></button>`
  }

  /** A head button's id: the mount's scope first, since one worker's head can be mounted in several views at once. */
  const verbId = (name: string) => domId(`${scope}/verb`, name)

  /** What Send home ends. */
  const sendHomeTitle = (c: Card) => {
    const sent = sentHome(cards(), c)
    const who = sent.some((h) => h.id === c.id) ? `${c.callsign} and everyone under it` : `everyone under ${c.callsign}`
    return sent.length === 1 ? `end ${sent[0]!.callsign}; it can be resumed` : `end ${sent.map((h) => h.callsign).join(', ')}: ${who} that runs; each can be resumed`
  }

  /** Whether the `send-home` command's chords do `verb` to the worker now (`offDutyVerb`), and the keymap binds any. */
  const keyedNow = (verb: 'send-home' | 'let-go') => offDutyVerb(card) === verb && Boolean(keysHint(board.keys, 'send-home'))

  /** The button's `aria-keyshortcuts` while its chords do `verb`. */
  const keyed = (verb: 'send-home' | 'let-go') => (keyedNow(verb) ? ` aria-keyshortcuts="${keyshortcuts(board.keys, 'send-home')}"` : '')

  /** A tip with the chords, while they do `verb`. */
  const offDutyTip = (tip: string, verb: 'send-home' | 'let-go') => (keyedNow(verb) ? `${tip} (${keysHint(board.keys, 'send-home')})` : tip)

  const cards = () => board.floors.flatMap((f) => f.cards)

  type Resource = Card['resources'][number]

  const endHtml = (r: Resource) => `<button data-reap-process="${esc(JSON.stringify(callOf(r, 'reap')))}" data-tip="end process ${r.pid}">${verbLabel('resource', 'reap')}</button>`

  const procHtml = (r: Resource, on: string, acts: string) =>
    `<div class="proc"><code>${r.pid}</code>${on}<span class="cmd" data-tip="${esc(r.command)}">${esc(commandName(r.command))}</span><span class="proc-acts">${acts}</span></div>`

  /** Open beside for each port, or, where this page can't reach the worker's machine on loopback, why not. */
  const openHtml = (r: Resource) =>
    reachesServers(location.hostname)
      ? r.ports.map((p) => `<button data-open-port="${p}" data-pid="${r.pid}" data-tip="open ${esc(serverUrl(p))} beside ${card.callsign}’s terminal">Open${r.ports.length > 1 ? ` :${p}` : ''} beside</button>`).join('')
      : `<span class="off-loopback" data-tip="${esc(SERVERS_UNREACHED)}">open on the tower’s machine</span>`

  /** Asked before ending what a running worker runs beside its session, its servers among them. */
  const runsAsk = (c: Card) => `End what ${c.callsign} runs beside its session? It may still be using it.\n\n${c.resources.map((r) => `${r.pid}  ${r.command}`).join('\n')}`

  const endAllHtml = (c: Card) => `<div class="all"><button class="danger" data-reap>${verbLabel('card', 'reap')} ${c.resources.length}</button></div>`

  /** While the worker runs, its listening processes are servers to open or end, the rest folded under them. */
  function servingHtml(c: Card) {
    const servers = c.resources.filter((r) => r.ports.length)
    const others = c.resources.filter((r) => !r.ports.length)
    const otherRows = others.map((r) => procHtml(r, '<span class="on"></span>', endHtml(r))).join('')
    return `<h3>${servers.length ? `Serving from ${c.callsign}` : `Running for ${c.callsign}`}</h3>${servers.map((r) => procHtml(r, `<span class="on">${r.ports.map((p) => `:${p}`).join(' ')}</span>`, openHtml(r) + endHtml(r))).join('')}
    ${!others.length ? '' : servers.length ? `<details class="others" data-owned="attributes"><summary>${others.length} other process${others.length === 1 ? '' : 'es'}</summary>${otherRows}</details>` : otherRows}
    ${endAllHtml(c)}`
  }

  /** What the worker left running once it stopped, each process ended on its own or all at once. */
  function leftoversHtml(c: Card) {
    const on = (r: Resource) => `<span class="on ${r.orphan ? 'orphan' : ''}">${[...r.ports.map((p) => `:${p}`), r.orphan ? 'orphan' : ''].filter(Boolean).join(' ')}</span>`
    return `<h3>Left running by ${c.callsign}</h3>${c.resources.map((r) => procHtml(r, on(r), endHtml(r))).join('')}${endAllHtml(c)}`
  }

  function leftHtml(c: Card) {
    if (!c.resources.length) return `<h3>${c.callsign} ${c.live ? 'runs nothing beside its session' : 'left nothing running'}</h3>`
    return c.live ? servingHtml(c) : leftoversHtml(c)
  }

  /** The head's one control for the worker's processes: its servers while it runs, else what it left running. */
  function processesHtml(c: Card) {
    const ports = c.resources.flatMap((r) => r.ports.map((p) => `:${p}`)).join(' ')
    const [tone, label, tip] = !c.live
      ? [c.resources.some((r) => r.orphan) ? 'orphan' : '', `${c.resources.length}▪ ${ports}`, 'processes left running: click to see them and end them']
      : ports
        ? ['', `serving ${ports}`, `${c.callsign} serves ${ports}: click to open or end`]
        : ['', `${c.resources.length}▪`, `processes ${c.callsign} runs: click to see them and end them`]
    return popoverButtonHtml(`${pop}-left`, `<button class="ports ${tone}" data-owned="attributes" data-tip="${esc(tip)}">${label}</button>`)
  }

  /** The rest of what is known about the worker: the fields extensions publish about it, what it does now in full, and every detail. */
  function detailsHtml(c: Card) {
    const rows = [['now', gistLine(c)], ...detailsOf(c, board.runtimes), resumesRow(c, when), ['started', when(c.startedAt)]].filter(([, value]) => value)
    return `<h3>${c.callsign}</h3><tower-fields subject="${esc(`card:${c.id}`)}" data-owned="children"></tower-fields><dl>${rows.map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join('')}</dl>`
  }

  /** The ▾ that opens the menu of workers to pick, where the view holding the card gives one. */
  const pickHtml = () => (opts.pick ? `<button class="pick" data-pick-open aria-haspopup="menu" aria-label="${esc(opts.pick.label)}" data-tip="${esc(opts.pick.tip ?? opts.pick.label)}">${ICON.caret}</button>` : '')

  /** The menu of workers to pick: each by its callsign, with its note, else its status, under the pick's label. */
  function pickItems(p: CardPick): PickMenu['items'] {
    const all = cards()
    const items = p.choices.flatMap(({ id, note }) => {
      const c = all.find((d) => d.id === id)
      return c ? [{ value: id, label: c.callsign, hint: note ?? statusName(c) } satisfies PickItem] : []
    })
    return [{ type: 'group', label: p.label, items: items.length ? items : [{ value: '', label: 'no other worker to pick', disabled: true }] }]
  }

  /** The controls of the view or renderer holding the card, each its icon, else its label. */
  const actsHtml = () => viewActsHtml(opts.acts ?? [])

  /** The cell's own row parts: the lamp and callsign while the head is hidden, and the acts of the view holding it. */
  function drawCell(c: Card) {
    morphPanel($('.mini'), `<span class="lamp ${lampOf(c)}" data-tip="${esc(statusName(c))}"></span><span role="heading" aria-level="2">${c.callsign}</span>${pickHtml()}`)
    morphPanel($('.acts'), actsHtml())
  }

  /** Where the worker works, its branch a button that copies it, or on a detached worktree the worktree's name. */
  const whereHtml = (c: Card) =>
    whereParts(c, floor() as Floor, undefined)
      .map((part) => {
        if (part.t !== 'branch' || !c.worktree) return withIcons(esc(part.text))
        const [copied, what] = c.worktree.branch ? [c.worktree.branch, 'branch'] : [c.worktree.name, 'worktree’s name']
        return `<button type="button" class="copy" data-copy="${esc(copied)}" data-tip="${esc(copied)} · click to copy the ${what}">${withIcons(esc(part.text))}</button>`
      })
      .join(' · ')

  /**
   * The head's hue: its properties on the bar, which its title's colour inherits, fitted to the theme as it is now, and its wash.
   * Drawn again when the scheme, the themes or the viewer's prefs change the surfaces it is fitted to.
   */
  function drawHue() {
    const hue = headHueOf(board, card)
    const bar = $('.bar')
    bar.classList.toggle('hue-wash', washes(card, hue))
    const properties = hue ? hueProperties(hue.hue) : NO_HUE
    for (const [name, value] of Object.entries(properties)) bar.style.setProperty(name, value || null)
  }

  function draw() {
    const c = card
    const ctx = c.context
    if (cell) drawCell(c)
    const titled = headOf(board, c)
    const hued = (text: string) => (headHueOf(board, c) ? `<span class="hue-text">${text}</span>` : text)
    host.classList.toggle('titled', !!titled)
    drawHue()
    morphPanel(
      $('.title-part'),
      titled ? `<span class="head-title" role="heading" aria-level="2" aria-label="${esc(headName(titled, c.callsign))}" data-tip="${esc(headTip(titled, (id) => board.floors.flatMap((f) => f.cards).find((w) => w.id === id)?.callsign))}">${hued(esc(drawnTitle(board, c, titled)))}</span>` : '',
    )
    morphPanel(
      $('.lead'),
      `<span class="call"${titled ? '' : ' role="heading" aria-level="2"'}><button type="button" class="copy" data-copy="${esc(c.callsign)}" data-tip="${esc(c.callsign)} · click to copy the callsign">${titled ? c.callsign : hued(c.callsign)}</button></span>${cell ? pickHtml() : ''}
    <span class="state ${lampOf(c)}${c.stuck ? ' stuck' : ''}" data-tip="${esc(statusTitle(c))}"><span class="lamp"></span><span class="status-word">${statusName(c)}</span><span translate="no" data-since="${c.enteredAt}"></span></span>`,
    )
    morphPanel($('.where-part'), `<span class="where" data-tuck-text data-tip="${esc(c.cwd)}">${whereHtml(c)}</span>`)
    morphPanel(
      $('.stats-part'),
      `<span class="stats">
      ${ctx === undefined ? '' : `<span class="meter" data-tip="context window: ${ctx}% · ${esc(modelName(c.model))}" style="--fill:${fillOf(ctx, 80)}"><i style="width:${ctx}%"></i><span class="sr-only">context window, ${esc(modelName(c.model))}:</span></span><b>${ctx}%</b>`}
      ${c.costUsd != null ? `<b>$${c.costUsd.toFixed(2)}</b>` : ''}
      ${untestedFlagHtml(c, board) ?? ''}
      ${pluginUnloadedFlagHtml(c, board) ?? ''}
      ${can(c, 'reap') ? processesHtml(c) : ''}
    </span>`,
    )
    morphPanel($('.details-part'), popoverButtonHtml(`${pop}-details`, `<button class="icon-btn" id="${esc(verbId('details'))}" data-owned="attributes" aria-label="details" data-tip="everything else about ${c.callsign}" data-tuck="1">${ICON.info}</button>`))
    morphPanel(
      $('.own'),
      `${can(c, 'resume') ? verbHtml({ verb: 'resume', mark: 'data-resume', icon: ICON.resume, tip: verbHint('card', 'resume', c), tuck: 3, tone: 'primary' }) : ''}
    ${can(c, 'let-go') ? verbHtml({ verb: 'let-go', mark: `data-let-go${keyed('let-go')}`, icon: ICON.letGo, tip: offDutyTip(`let ${c.callsign} go: ${LET_GO_MEANS}`, 'let-go'), tuck: 2, tone: '' }) : ''}
    ${can(c, 'send-home') ? verbHtml({ verb: 'send-home', mark: `data-send-home${keyed('send-home')}`, icon: ICON.sendHome, tip: offDutyTip(sendHomeTitle(c), 'send-home'), tuck: 4, tone: '' }) : ''}
    ${scale !== 'cell' ? `${actsHtml()}<button class="icon-btn" id="${esc(verbId('home'))}" data-home aria-label="back to the skyline" ${keyedTip(board.keys, 'back to the skyline', 'home')}>${ICON.close}</button>` : ''}`,
    )
    morphPanel(details.body, detailsHtml(c))
    morphPanel(left.body, leftHtml(c))
    drawAsking()
    morphPanel(
      $('.ask'),
      `<span class="what"><span class="call">${c.callsign}</span> ${c.blocked ? esc(BLOCKED_TEXT[c.blocked]) : (asksYou(c) ?? (c.tool ? `asks to ${toolHtml(c.tool)}` : 'needs you'))}</span>
    <button class="primary" id="${esc(verbId('brief'))}" data-brief>Open Brief</button>
    ${can(c, 'drive') ? `<button id="${esc(verbId('drive'))}" data-drive ${keyedTip(board.keys, 'answer in its terminal', 'pane-terminal')}>${verbLabel('card', 'drive')}</button>` : ''}`,
    )
  }

  const told = <T,>(request: Promise<T>) => request.catch((err: Error) => void kit.toast(err.message))

  /** A worker started from here opens once the board carries it. */
  const opened = (reply: { t: string; id?: string } | void) => reply?.t === 'spawned' && kit.display(`card:${reply.id}`)

  host.addEventListener('click', async (e) => {
    const target = e.target as Element
    const region = target.closest('[data-region]')
    if (region && host.contains(region)) return
    const button = target.closest<HTMLElement>('button')
    if (!button) return
    const c = card
    if (button.matches('[data-home]')) return kit.display('board')
    if (button.matches('[data-copy]')) return void copyTelling(button.dataset.copy!, button.dataset.copy!, kit.toast)
    if (button.matches('[data-act]')) return void host.dispatchEvent(new CustomEvent('act', { bubbles: true, detail: { id: button.dataset.act } }))
    if (button.matches('[data-pick-open]')) return void openPicker(button)
    if (button.matches('[data-brief]')) return kit.display(subject, { view: 'tower/brief' })
    if (button.matches('[data-drive]')) return void kit.run('pane-terminal', subject)
    if (button.matches('[data-resume]')) {
      const call = callOf(c, 'resume')
      return call ? opened(await told(pressing(button, () => tower.run(call)))) : kit.toast(noLongerOffered(c.callsign, 'resume'))
    }
    if (button.matches('[data-let-go]')) {
      if (!(await kit.confirm(letGoAsk(c), verbLabel('card', 'let-go')))) return
      if (await told(pressing(button, async () => tower.run(offeredCall(c, 'let-go', c.callsign))))) kit.toast(letGoneLine(c))
      return
    }
    if (button.matches('[data-send-home]')) return void sendHome({ board: () => board, tower, confirm: kit.confirm, toast: kit.toast, arriving: (id) => kit.display(`card:${id}`) }, pressOf(button), c)
    if (button.matches('[data-open-port]')) {
      const r = c.resources.find((r) => r.pid === Number(button.dataset.pid))
      if (!r) return kit.toast(`Process ${button.dataset.pid} has stopped`)
      const shown = told(pressing(button, () => tower.run(showServerCall(c, r, Number(button.dataset.openPort)))))
      left.open = false
      return void shown
    }
    if (button.matches('[data-reap-process]')) return void told(pressing(button, () => tower.run(JSON.parse(button.dataset.reapProcess!))))
    if (button.matches('[data-reap]') && (await kit.confirm(c.live ? runsAsk(c) : reapAsk(c), 'End them'))) void told(pressing(button, async () => tower.run(offeredCall(c, 'reap', c.callsign))))
  })

  /** The options as they stand now: the head shown or hidden in place, its tabs, scroll and terminal kept. */
  function retune(next: CardOptions) {
    const omitWas = JSON.stringify(omitted())
    opts = next
    head = opts.head !== false
    top.hidden = !head
    host.classList.toggle('bare', cell && !head)
    placeActs()
    if (!head) (headRegion?.close(), (headRegion = undefined))
    else if (!headRegion) headRegion = kit.region(top, 'card.head', at, omitted())
    else if (JSON.stringify(omitted()) !== omitWas) headRegion.options?.(omitted())
    draw()
  }

  host.classList.toggle('bare', cell && !head)
  placeActs()
  draw()
  const restyled = [tower.onScheme(drawHue), tower.onThemes(drawHue), tower.prefs.on(drawHue)]

  return {
    options: (next) => retune(next as CardOptions),
    update(next: Board, now: Subject) {
      board = next
      at = now
      card = now.value as Card
      draw()
      headRegion?.update(now)
      panes.update(now)
    },
    show: (s) => panes.show?.(s) ?? false,
    visible: (on) => (panes.visible?.(on), headRegion?.visible?.(on)),
    close() {
      for (const off of restyled) off()
      headRegion?.close()
      panes.close()
    },
  }
}

