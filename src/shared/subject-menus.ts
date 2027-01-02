import type { Board } from '../bridge/board.ts'
import type { Press } from './press.ts'
import type { Subject } from './subjects.ts'
import { glyphHtml, glyphOf } from './adds.ts'
import { ICON, type IconName } from './icons.ts'
import type { Call } from './api.ts'
import { linePin, openWithCall, subjectMenu, type MenuLine, type MenuPick, type Opened, type SubjectMenu } from './subject-menu.ts'

type Runners = { [T in MenuPick['t']]: (does: Extract<MenuPick, { t: T }>, press: Press) => void }

/** What the renderer lends its subject menu, read when it opens or a pinned line runs. @since 2.184 */
export type SubjectMenusDeps = {
  board: () => Board
  opened: () => Opened[]
  origins: () => Record<string, string>
  display: (subject: string) => void
  file: Runners['file']
  dir: Runners['dir']
  /** Deletes a kept item once the user agrees. @since 2.188 */
  unkeep: Runners['unkeep']
  /** Puts words on the clipboard, saying how it went. @since 2.190 */
  copy: Runners['copy']
  /** Runs a verb a line calls as the press `press`, saying what the tower refused: an "Open with" pick's config write. @since 2.209 */
  call: (call: Call, press: Press) => void
  pane: (id: string, view: 'tower/terminal' | 'tower/brief') => void
  pick: (does: Extract<MenuPick, { t: 'action' | 'added' | 'open' | 'go' }>, press: Press) => void
  beside: (key: string, place: string | undefined, menu: SubjectMenu) => Beside
  pin: (region: string, pin: string, on: boolean) => void
  screen: (region: string, on: boolean) => void
  /**
   * The subjects the page holds, by key, for a subject the board doesn't carry: a viewer subject never on it (a message),
   * @since 2.190, or a worker the board left out that the page read from its floor's archive, @since 2.211.
   */
  held?: (key: string) => Subject | undefined
}

/** A worker's terminal and brief open on that worker, whichever is selected. */
const menuPicks = ({ board, display, file, dir, unkeep, copy, call, pane, pick }: SubjectMenusDeps): Runners => ({
  display: (does) => display(does.subject),
  link: (does) => void window.open(does.href, '_blank', 'noreferrer'),
  file,
  dir,
  unkeep,
  copy,
  'open-with': (does, press) => {
    const write = openWithCall(board(), does)
    if (write) call(write, press)
  },
  action: (does, press) =>
    does.subject === 'card' && (does.verb === 'drive' || does.verb === 'brief')
      ? pane(does.id, does.verb === 'drive' ? 'tower/terminal' : 'tower/brief')
      : pick(does, press),
  added: pick,
  open: pick,
  go: pick,
})

/**
 * What the page adds to a subject's menu from where it draws the subject: groups listed ahead of the menu's own (what a
 * region tucked there), the menu's own lines those groups list already (`omit`), and the region its lines pin into.
 */
export type Beside = { first?: AsideGroup[], omit?: (line: MenuLine) => boolean, pinning?: Pinning }

/**
 * A line the page adds: `run` what picking it does; one without is said, not picked. `pin`: the id its row pins by
 * (`Pinning`'s `rows`). `icon` and `hint` are drawn as a subject's own lines draw theirs. @since 2.%NEXT:tower% for `icon`, `hint`
 */
export type AsideLine = { label: string, destructive?: boolean, run?: () => void, pin?: string, icon?: IconName, hint?: string }

/** A named group of lines beside a subject. */
export type AsideGroup = { label: string, lines: AsideLine[] }

/**
 * The region drawn beside a subject that its menu pins into: its id, the words its submenu is named by, what can be
 * pinned there that has no row of its own in the menu, in groups, each checked where the layout pins it, and the
 * regions there whose buttons the viewer keeps on screen or in the menu only (`screens`), each checked while on screen.
 * `rows`: what the menu's own rows pin there, each from a pin at its end, by the id the layout pins it by (`linePin`),
 * with who pinned it when it isn't the viewer (`by`), and the words the region goes by (`the head`). @since 2.204 for `rows`
 */
export type Pinning = {
  region: string,
  label: string,
  groups: { label?: string, pins: { pin: string, label: string, checked: boolean }[] }[],
  screens: { region: string, label: string, on: boolean }[],
  rows?: { to: string, pins: { pin: string, checked: boolean, by?: string }[] },
}

/** Each pin a row of the menu toggles, by its id, and the words of the region it pins into. */
type RowPins = { to: string, pins: Map<string, { pinned: boolean, by?: string }> }

/** A row's pin, where `rows` lets the row with `pin` pin into the region beside its subject. */
const pinOf = (rows: RowPins | undefined, pin: string | undefined) => {
  const row = rows && pin !== undefined ? rows.pins.get(pin) : undefined
  return row ? { pin: { pinned: row.pinned, to: rows!.to, ...(row.by && { by: row.by }) } } : {}
}

/** What a pin's checkbox in the menu is valued by, and a line the page adds: apart from every line's id. */
const PIN = 'pin '
const ASIDE = 'aside '
const SCREEN = 'screen '

/** Between a subject's key and the place it is drawn at, in a menu button's payload (`placedKey`). */
const PLACED = '\t'

/**
 * The payload of a ⋯ that opens the subject menu for `key` drawn at `place`, a region's own: the menu asks the page what
 * that place adds (`beside`). @since 2.184
 */
export const placedKey = (key: string, place: string) => `${key}${PLACED}${place}`

/** A line's icon as html: an extension's action its manifest's glyph, any other line its own icon; none where it names none. */
const iconHtml = (board: Board, l: MenuLine): string | undefined => {
  if (l.does.t !== 'added') return l.icon && ICON[l.icon]
  const glyph = glyphOf(board, l.does.action)
  return glyph && glyphHtml(glyph)
}

/** A line of `subjectMenu` as `<tower-menu>`'s data: a tick where it says what is open, its icon before its label, its hint under it. @since 2.203 */
export const menuItemOf = (board: Board, l: MenuLine) => {
  const icon = iconHtml(board, l)
  return {
    ...(l.open === undefined ? { value: l.id, label: l.label, ...(l.destructive && { destructive: true }) } : { type: 'checkbox' as const, value: l.id, label: l.label, checked: l.open, closeOnSelect: true }),
    ...(l.hint && { hint: l.hint }),
    ...(icon && { icon }),
  }
}

/** Groups as the SDK's menu data: each under its name, a line between groups. */
const separated = <G>(all: G[], item: (g: G) => object) => all.flatMap((g, n) => [...(n ? [{ type: 'separator' as const }] : []), item(g)])

/** A subject's menu as the SDK's menu data, less the lines `omit` says, and the groups that leaves empty; each row `rows` pins carries its pin. */
const itemsOf = (board: Board, m: SubjectMenu, omit: (line: MenuLine) => boolean, rows: RowPins | undefined) =>
  separated(m.groups.map((g) => ({ ...g, lines: g.lines.filter((l) => 'lines' in l || !omit(l)) })).filter((g) => g.lines.length), (g) => ({ type: 'group' as const, label: g.label, items: g.lines.map((l) => ('lines' in l ? { type: 'submenu' as const, label: l.label, items: l.lines.map((sub) => menuItemOf(board, sub)) } : { ...menuItemOf(board, l), ...pinOf(rows, linePin(l)) })) }))

/**
 * The submenu that pins a subject's lines into the region beside it, each checked where the layout pins it, and last
 * whether the buttons there are on screen. A check closes the menu, so the region is drawn again with the change, and the
 * menu opens next with its checks as they stand.
 */
const pinsItem = (p: Pinning) => ({
  type: 'submenu' as const,
  label: p.label,
  items: separated(
    [
      ...p.groups.map((g) => ({ label: g.label, items: g.pins.map(({ pin, label, checked }) => ({ value: `${PIN}${pin}`, label, checked })) })),
      { label: 'Show on screen', items: p.screens.map(({ region, label, on }) => ({ value: `${SCREEN}${region}`, label, checked: on })) },
    ].filter((g) => g.items.length),
    (g) => ({ type: 'group' as const, ...(g.label && { label: g.label }), items: g.items.map((i) => ({ type: 'checkbox' as const, ...i, closeOnSelect: true })) }),
  ),
})

/** Every line of a menu, its submenus' included, by id. */
const linesOf = (m: SubjectMenu) => new Map(m.groups.flatMap((g) => g.lines.flatMap((l) => ('lines' in l ? l.lines : [l]))).map((l) => [l.id, l]))

/**
 * The press picking `line` of the menu of the subject `key` makes: keyed by the line on that subject, so a second pick
 * is ignored while it is in flight, the subject's areas busy meanwhile.
 */
const linePress = (key: string, line: MenuLine): Press => ({ key: `menu ${key} ${line.id}`, marks: `tower-menu-area[payload="${CSS.escape(key)}"]` })

/**
 * Wire the renderer's one `subjectMenuHtml()` element outside anything that redraws. It is filled from
 * `subjectMenu` for the subject it opens for, as the board and the page's open views stand then, and a chosen line run
 * through the renderer's runners as its press (`linePress`). What the page draws where the menu opened adds to it (`beside`): its
 * groups first, and a submenu pinning lines into the region there, each toggled through `pin`. A payload names the
 * subject alone, or it and the place its ⋯ is drawn at (`placedKey`). Answers what runs a line pinned beside its subject. @since 2.184
 */
export function subjectMenus(menu: HTMLElement & { items: unknown }, deps: SubjectMenusDeps) {
  const { board, opened, origins, beside, pin, screen } = deps
  const runners = menuPicks(deps)
  const pick = (does: MenuPick, press: Press) => (runners[does.t] as (does: MenuPick, press: Press) => void)(does, press)
  let filled: { key: string; lines: Map<string, MenuLine>; aside: AsideLine[]; pinning?: Pinning; rows?: RowPins } = { key: '', lines: new Map(), aside: [] }

  menu.addEventListener('payloadchange', (e) => {
    const [key, place] = (e as CustomEvent<{ value: string }>).detail.value.split(PLACED)
    const m = subjectMenu(board(), key, { open: opened(), origins: origins(), held: deps.held })
    if (!m) {
      filled = { key, lines: new Map(), aside: [], pinning: undefined }
      menu.items = [{ value: '', label: 'This menu is no longer available', disabled: true }]
      return
    }
    const { first = [], omit = () => false, pinning } = beside(key, place, m)
    const aside = first.flatMap((g) => g.lines)
    const rows = pinning?.rows && { to: pinning.rows.to, pins: new Map(pinning.rows.pins.map((p) => [p.pin, { pinned: p.checked, by: p.by }])) }
    filled = { key, lines: linesOf(m), aside, pinning, rows }
    const asideItems = separated(first, (g) => ({
      type: 'group' as const,
      label: g.label,
      items: g.lines.map((l) => ({ value: `${ASIDE}${aside.indexOf(l)}`, label: l.label, ...(!l.run && { disabled: true }), ...(l.destructive && { destructive: true }), ...(l.hint && { hint: l.hint }), ...(l.icon && { icon: ICON[l.icon] }), ...pinOf(rows, l.pin) })),
    }))
    const pins = pinning && pinsItem(pinning)
    menu.items = [...asideItems, ...(asideItems.length ? [{ type: 'separator' as const }] : []), ...itemsOf(board(), m, omit, rows), ...(pins?.items.length ? [{ type: 'separator' as const }, pins] : [])]
  })

  const run = (e: Event) => {
    const value = (e as CustomEvent<{ value: string }>).detail.value
    if (value.startsWith(ASIDE)) return filled.aside[Number(value.slice(ASIDE.length))]?.run?.()
    const line = filled.lines.get(value)
    if (line) pick(line.does, linePress(filled.key, line))
  }
  menu.addEventListener('action', run)
  menu.addEventListener('pinchange', (e) => {
    const { value, pinned } = (e as CustomEvent<{ value: string, pinned: boolean }>).detail
    const id = value.startsWith(ASIDE) ? filled.aside[Number(value.slice(ASIDE.length))]?.pin : filled.lines.get(value) && linePin(filled.lines.get(value)!)
    const row = id === undefined ? undefined : filled.rows?.pins.get(id)
    if (!filled.pinning || id === undefined || !row) return e.preventDefault()
    filled.rows!.pins.set(id, { pinned })
    pin(filled.pinning.region, id, pinned)
  })
  menu.addEventListener('checkedchange', (e) => {
    const { value, checked } = (e as CustomEvent<{ value: string, checked: boolean }>).detail
    if (filled.pinning && value.startsWith(PIN)) return pin(filled.pinning.region, value.slice(PIN.length), checked)
    if (value.startsWith(SCREEN)) return screen(value.slice(SCREEN.length), checked)
    run(e)
  })
  return {
    /** Runs the line `id` of the menu of the subject `key` as picking it in the menu does: a line pinned beside its subject. */
    runLine: (key: string, id: string) => {
      const m = subjectMenu(board(), key, { open: opened(), origins: origins(), held: deps.held })
      const line = m && linesOf(m).get(id)
      if (line) pick(line.does, linePress(key, line))
    },
  }
}
