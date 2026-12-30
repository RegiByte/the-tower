/**
 * The tower's elements (`/lib-ui/`) checked in a real browser, through the playground's scenes
 * (`renderers/playground/`), each drawn alone in one frame over the whole window: `<tower-combobox>` redrawn through
 * the morph every 100 ms as a view redraws it, typing into it and choosing from it, its Enter and ⌘↵ kept from the page
 * while open and passed on while closed, one named by a label drawn apart (`labelledby`), one taking text typed
 * (`custom`) by Enter alone; `<tower-trigger-menu>` opened by `@` at a word's start and not inside one, narrowed by
 * typing, chosen by Enter without its form hearing it, closed by Escape; `<tower-menu>` opened by a right-click on a `<tower-menu-area>` and by Enter on a
 * `<tower-menu-button>`, its submenu, its action, its focus coming back and its subject said again on an opening for
 * the same one, and one opened from a button of the page's own by ↓ and ↑, typing, a checkbox item keeping it open, the hint of the item a key highlights in a tip beside it, as lines, or hidden;
 * an item's pin toggled by ⌥↩ with the menu open, said in a status and in the item's description;
 * `<tower-split>` stepped by its keys, its size written back and held as it narrows and widens, its grip naming its
 * sized pane; a worker's tab row in the scroll form, its edges faded as it scrolls and as its tabs come and go;
 * `<tower-dialog>` holding a frame, closed by an Escape pressed inside the frame (`passEscapeOut`);
 * a `<tower-menu>` inside a `<tower-dialog>`, one Escape closing the menu alone though its `openchange` bubbles
 * through the dialog, a second the dialog; and `<tower-popover>` beside a button redrawn the same way, opened by Enter and by a click, closed by Escape, its button
 * again, a press into a frame with no script, of another origin or of its own, and a press outside; `<tower-worker-card>`
 * opened on a name by keyboard focus and by the pointer resting on it, saying its worker's title and what it runs, Tab into it and Escape out, its Allow answering the
 * permission waited on and its action fired; `<tower-toolbar>` redrawn the same way, one tab stop
 * whose arrows move and wrap, its buttons' tips standing on the side its `data-tip-side` names, Tab leaving it and Shift+Tab coming back to the button focused last, Enter pressing it;
 * `<tower-collapsible>` redrawn the same way, folded
 * and unfolded by Enter and by a click on its button, folded from code with focus inside and unfolded from code; a plain
 * toast and one with an action standing in the window, still there past the time a toast leaves, its action's button
 * drawn from what `/lib` serves; `<tower-choice>` redrawn through the morph, one Tab stop whose arrow keys choose and
 * say it in `valuechange`, a press choosing too and reaching a page's click wiring; `<tower-listbox multiple>` redrawn
 * through the morph, one Tab stop whose arrows move without choosing, Space toggling, Shift with an arrow extending, a
 * press choosing, chosen runs joined into bands and a heading sticking to its top; `<tower-tabs>` in a column, its
 * arrow keys, Home and End moving focus and Enter or Space showing a tab, a tab set from outside showing with no event,
 * its framed panel keeping its page; the settings dialog, a wheel over a theme preview scrolling its Appearance tab
 * though the scene's root chains no scroll, as the tower page's doesn't, its terminal size's preview following the size
 * as it is typed, a face's name typed set by Enter alone; `tower/document` mounted outside the page, a button of the shared
 * region of actions beside each section, on its own section; a worker's brief at a phone's width, its earlier session's
 * fold drawn as it opens and let go as it closes, following its end
 * through a tool call opened, let go by a wheel up, counting the messages that arrive on its "N new" button, and
 * following again when it is pressed; a coordinator's brief with its messages, those it only acknowledged on a line
 * each, one opened drawn as a whole row, Messages naming four participants and "N more", a long name cut; a coordinator's brief of 300 turns following its end
 * with only the entries in view rendered, a turn arriving counting the lines of its own words alone, a turn far above found
 * by a search and copied with a selection, its first long prompt folded with its count of lines after the draws since; a page that imports `/lib/settings.js` alone drawing a working ring choice, the
 * library defining it; `<tower-markdown-editor>` redrawn through the morph, giving back its text byte for byte, what
 * is typed landing at the caret and firing `input`, one undo taking it back, the markers hidden off the caret's lines,
 * `value` set replacing the text with no event, `change` as the focus leaves, `readonly` keeping keys out, N, ? (Chrome
 * alone) and Escape pressed in the text typed into a field and running no command of the keymap, block markers
 * drawn off the caret and a task's box clicked changing one byte, the toolbar over a selection, lined up with where a selection of several lines starts, wrapping and unwrapping
 * it, `/` offering blocks narrowed by typing, written by Enter and indented as its line, closed by Escape, and not
 * offered with text after the caret, its table asking columns then rows, Escape stepping back; a table off the caret
 * drawn as a grid, a click on a cell putting the caret in its source; Enter continuing a list, and ending it on an
 * empty item; a block dragged to land under a paragraph set apart by a blank line; `<tower-zoom>` opened fitted,
 * zoomed in and out at the pointer by a plain wheel, turned by `r` and back by Shift+R, zoomed in by its slider's large step
 * and its arrow, out by `-`, its bar's buttons pressed, its bar still driving it once
 * taken out of the page and put back and its slider's range following the frame as it grows, and in Chrome its bar walked by Tab and the
 * toolbar's arrows; a phone-width page that follows the viewport, its root holding the viewport's measures and its
 * whole-screen dialog filling them, nothing left once stopped; each checked as it happens by the scene's own steps
 * (`playground.act`); a check failing fails the run.
 * Run it on every bump of the UI SDK, in both engines:
 *
 *   npm run tool:lib-ui -- chrome [--shots <dir>]    headless Chrome (`scripts/drive.ts`)
 *   npm run tool:lib-ui -- webkit [--shots <dir>]    WebKit (`scripts/webkit.ts`, macOS only)
 *
 *   npm run tool:lib-ui -- serve                     only serve the playground, alone, to look at it, until stopped
 *
 * This script serves the playground itself, with no tower behind it (`?alone`): the scenes in the default look only,
 * which the page says. Every theme the page is offered is drawn on a tower, the sandbox's at `/r/playground/`.
 *
 * `--shots` saves a PNG of the open combobox, the trigger menu's narrowed list, the menu with its submenu, the menu a button opened, the split, the
 * dialog holding a frame, the menu open inside a dialog, the open popover, the toolbar with a tip above it and below it, the unfolded collapsible, the toasts, the choice, the listbox, the tabs, the markdown editor with its toolbar and its slash list, a document outside the page, and the zoom zoomed by its slider, as `<dir>/<engine>-<name>.png`. The menu scene places its rows exactly
 * (`rowPoint`), and `?bare` puts its frame at the window's top left, so a right-click lands on a row in either engine
 * without reading the page first.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fontFile } from '../src/packages.ts'
import { designCss, fonts } from '../src/shared/design.ts'
import { clientModule, servedModule } from '../src/tower/served.ts'
import { rowPoint, SUBJECTS } from '../renderers/playground/scenes/menu.js'
import { POINTS } from '../renderers/playground/scenes/popover.js'
import { POINTS as CARD_POINTS } from '../renderers/playground/scenes/worker-card.js'
import { POINTS as FOLD_POINTS } from '../renderers/playground/scenes/collapsible.js'
import { POINTS as CHOICE_POINTS } from '../renderers/playground/scenes/choice.js'
import { POINTS as LISTBOX_POINTS } from '../renderers/playground/scenes/listbox.js'
import { POINTS as ZOOM_POINTS } from '../renderers/playground/scenes/zoom.js'
import { withPage } from './drive.ts'
import { freePort, sleep } from '../src/headless.ts'

const ENGINES = ['chrome', 'webkit'] as const
type Engine = (typeof ENGINES)[number]

/**
 * One step of the run, as both drivers take it. `tool:webkit` has no hover, so there a `hover` is a drag that stays on
 * its point (a click there, with moves), and `drag` is its `--drag`, whose moves carry `buttons` 0; `button` and
 * `chrome` (steps only Chrome runs, such as a shot taken mid-drag) are Chrome's alone.
 */
type Step =
  | { eval: string }
  | { click: [number, number] }
  | { rclick: [number, number] }
  | { wheel: [number, number, number] }
  | { hover: [number, number] }
  | { button: 'down' | 'up' }
  | { drag: [[number, number], [number, number]] }
  | { key: string }
  | { wait: number }
  | { shot: string }
  | { chrome: Step[] }

/** The mouse resting at `from` and the left button pressed there. */
const grab = (from: [number, number]): Step[] => [{ hover: from }, { wait: 200 }, { button: 'down' }]

/** The mouse moved from `from` to `to` in ten steps. */
const glide = (from: [number, number], to: [number, number]): Step[] =>
  Array.from({ length: 10 }, (_, i): Step => ({ hover: [from[0] + ((to[0] - from[0]) * (i + 1)) / 10, from[1] + ((to[1] - from[1]) * (i + 1)) / 10] }))

const PLAYGROUND = path.join(import.meta.dirname, '..', 'renderers', 'playground')

/** A scene drawn alone in the default look, its frame over the whole window. */
const sceneUrl = (base: string, scene: string) => `${base}?alone&bare&scene=${scene}&scheme=light`

/** A scene's step, in its one frame: what it returned. */
const act = (scene: string, step: string, ...args: unknown[]): Step => ({
  eval: `playground.act(${[scene, step, ...args].map((a) => JSON.stringify(a)).join(', ')}).then((r) => r[0].value)`,
})

const READY: Step = { eval: `new Promise((ready) => { const look = () => (window.playground ? ready(playground.ready()) : setTimeout(look, 50)); look() })` }

const COMBOBOX = (shots: (name: string) => Step[]): Step[] => {
  const c = (step: string, ...args: unknown[]) => act('combobox', step, ...args)
  return [
    READY,
    c('start'),
    c('focus'),
    { key: 'p' },
    { wait: 300 },
    { key: 'e' },
    { wait: 1200 },
    { key: 'a' },
    { wait: 1200 },
    c('typing', 'pea', ['Peach', 'Pear']),
    ...shots('combobox'),
    { key: 'Enter' },
    { wait: 500 },
    c('picked', 'peach'),
    { key: 'Meta+Enter' },
    { wait: 300 },
    c('keys', { value: 'peach', open: false, out: 1 }),
    { key: 'z' },
    { key: 'z' },
    { wait: 500 },
    { key: 'Enter' },
    { key: 'Meta+Enter' },
    { wait: 300 },
    c('keys', { value: 'peach', text: 'Peachzz', open: true, out: 1 }),
    { key: 'Escape' },
    { wait: 500 },
    c('keys', { value: 'peach', text: 'Peach', open: false, out: 1 }),
    c('selectAll'),
    { key: 'p' },
    { key: 'l' },
    { key: 'u' },
    { wait: 500 },
    { key: 'Meta+Enter' },
    { wait: 500 },
    c('keys', { value: 'plum', text: 'Plum', open: false, out: 1 }),
    c('focusTyped'),
    ...[...'mine'].map((key) => ({ key })),
    { wait: 500 },
    { key: 'Enter' },
    { wait: 500 },
    c('typed', { value: 'mine', text: 'mine', open: false }),
    c('focusTyped'),
    ...[...'cla'].map((key) => ({ key })),
    { wait: 500 },
    { key: 'Enter' },
    { wait: 500 },
    c('typed', { value: 'cla', text: 'cla', open: false }),
    c('focusTyped'),
    ...[...'cla'].map((key) => ({ key })),
    { wait: 500 },
    { key: 'ArrowDown' },
    { key: 'Enter' },
    { wait: 500 },
    c('typed', { value: 'claude-a', text: 'claude-a', open: false }),
    c('focusTyped'),
    ...[...'claude-b'].map((key) => ({ key })),
    { wait: 500 },
    { key: 'Enter' },
    { wait: 500 },
    c('typed', { value: 'claude-b', text: 'claude-b', open: false }),
    { key: 'z' },
    { key: 'z' },
    { wait: 500 },
    { key: 'Escape' },
    { wait: 500 },
    c('typed', { value: 'claude-b', text: 'claude-b', open: false }),
    c('focusTyped'),
    ...[...'other'].map((key) => ({ key })),
    { wait: 500 },
    { key: 'Tab' },
    { wait: 500 },
    c('typed', { value: 'claude-b', text: 'claude-b', open: false }),
    c('labelled'),
    c('stop'),
    c('ownAttributes'),
    c('errors'),
  ]
}

const MENU = (shots: (name: string) => Step[]): Step[] => {
  const m = (step: string, ...args: unknown[]) => act('menu', step, ...args)
  return [
    READY,
    m('start'),
    m('hints', 'lines'),
    { rclick: rowPoint(1) },
    { wait: 500 },
    m('menuAt', SUBJECTS[1]!.id, rowPoint(1), 'Open'),
    m('iconsLined', ['Open', 'Message', 'Export', 'Send home']),
    m('hints', ''),
    { key: 'ArrowDown' },
    { key: 'Alt+Enter' },
    { wait: 200 },
    m('pinned', `${SUBJECTS[1]!.id}/message`, true),
    { key: 'ArrowDown' },
    { key: 'Alt+Enter' },
    { wait: 200 },
    m('pinned', `${SUBJECTS[1]!.id}/export`, false),
    { key: 'ArrowDown' },
    { key: 'Alt+Enter' },
    { wait: 300 },
    m('altEnterOnUnpinnable', `${SUBJECTS[1]!.id}/send home`),
    { key: 'ArrowUp' },
    ...shots('pins'),
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    { key: 'ArrowRight' },
    { wait: 500 },
    m('submenu', ['Drafts', 'Reviews']),
    ...shots('menu'),
    { key: 'Enter' },
    { wait: 500 },
    m('acted', `${SUBJECTS[1]!.id}/drafts`),
    m('focusButton', 0),
    { key: 'Enter' },
    { wait: 500 },
    m('menuAt', SUBJECTS[0]!.id, null, 'New worker'),
    m('anchored', 0),
    m('iconsLined', ['New worker']),
    ...shots('button'),
    { key: 'Escape' },
    { wait: 500 },
    m('closedTo', 0),
    { key: 'Enter' },
    { wait: 500 },
    { key: 'End' },
    { key: 'Enter' },
    { wait: 500 },
    m('checked', `${SUBJECTS[0]!.id}/open-here`),
    { rclick: rowPoint(3) },
    { wait: 500 },
    m('menuAt', SUBJECTS[3]!.id, rowPoint(3), 'Open'),
    { rclick: rowPoint(2) },
    { wait: 500 },
    m('menuAt', SUBJECTS[2]!.id, rowPoint(2), 'Open'),
    m('openAt', 1),
    { wait: 500 },
    m('menuAt', SUBJECTS[1]!.id, null, 'Open'),
    { key: 'Escape' },
    { wait: 300 },
    m('said'),
    m('openAt', 1),
    { wait: 500 },
    m('saidAgain', SUBJECTS[1]!.id),
    { key: 'Escape' },
    { wait: 300 },
    m('focusMore'),
    { key: 'ArrowDown' },
    { wait: 500 },
    m('moreOpen', 'Stats'),
    m('moreHint', false),
    m('moreTip', '3 this week'),
    ...shots('more'),
    { key: 'ArrowDown' },
    { wait: 200 },
    m('moreTip', null),
    m('hints', 'lines'),
    { key: 'ArrowUp' },
    { wait: 200 },
    m('moreHint', true),
    m('moreTip', null),
    ...shots('more-hint-lines'),
    m('hints', 'hide'),
    m('moreHint', false),
    ...shots('more-hidden-hints'),
    m('hints', ''),
    { key: 'l' },
    { wait: 200 },
    m('moreOpen', 'Learning center'),
    { key: 'Escape' },
    { wait: 500 },
    m('moreClosed'),
    { key: 'ArrowUp' },
    { wait: 500 },
    m('moreOpen', 'Stats'),
    { key: 'Enter' },
    { wait: 300 },
    m('moreChecked'),
    { key: 'Escape' },
    { wait: 500 },
    m('moreClosed'),
    { key: 'ArrowDown' },
    { wait: 500 },
    m('moreOpen', 'Stats'),
    m('moreRadio', 'roomy'),
    { key: 't' },
    { wait: 200 },
    m('moreOpen', 'Tight'),
    { key: 'Enter' },
    { wait: 300 },
    m('moreChose', 'tight'),
    m('moreRadio', 'tight'),
    { key: 'Escape' },
    { wait: 500 },
    m('moreClosed'),
    m('stop'),
    m('ownAttributes'),
    m('errors'),
  ]
}

const SPLIT = (shots: (name: string) => Step[]): Step[] => {
  const s = (step: string, ...args: unknown[]) => act('split', step, ...args)
  return [
    READY,
    s('start'),
    { wait: 300 },
    s('sized', 'files', 160, []),
    s('sized', 'log', 60, []),
    s('focus', 'files'),
    { key: 'ArrowRight' },
    { wait: 500 },
    s('sized', 'files', 184, [184]),
    { key: 'Shift+ArrowRight' },
    { wait: 500 },
    s('sized', 'files', 298, [184, 298]),
    s('focus', 'log'),
    { key: 'ArrowUp' },
    { wait: 500 },
    s('sized', 'log', 84, [84]),
    s('width', 360),
    { wait: 500 },
    s('sized', 'files', 238, [184, 298]),
    s('width', 420),
    { wait: 500 },
    s('sized', 'files', 298, [184, 298]),
    ...shots('split'),
    s('stop'),
    s('ownAttributes'),
    s('errors'),
  ]
}

const ESCAPE_OUT = (shots: (name: string) => Step[]): Step[] => {
  const e = (step: string, ...args: unknown[]) => act('escape-out', step, ...args)
  return [READY, e('open'), { wait: 300 }, e('opened'), ...shots('escape-out'), { key: 'Escape' }, { wait: 500 }, e('closed'),
    e('openNative', true), { wait: 300 }, { key: 'Escape' }, { wait: 500 }, e('askedNative', true),
    e('openNative', false), { wait: 300 }, { key: 'Escape' }, { wait: 500 }, e('askedNative', false)]
}

const MENU_IN_DIALOG = (shots: (name: string) => Step[]): Step[] => {
  const d = (step: string, ...args: unknown[]) => act('menu-in-dialog', step, ...args)
  return [READY, d('open'), { wait: 300 }, d('focusMenu'), { key: 'Enter' }, { wait: 300 }, d('menuOpen'), ...shots('menu-in-dialog'),
    { key: 'Escape' }, { wait: 500 }, d('menuClosed'), { key: 'Escape' }, { wait: 500 }, d('dialogClosed')]
}

const POPOVER = (shots: (name: string) => Step[]): Step[] => {
  const p = (step: string, ...args: unknown[]) => act('popover', step, ...args)
  return [
    READY,
    p('start'),
    p('focusButton'),
    { key: 'Enter' },
    { wait: 500 },
    p('opened', 'trigger-press'),
    ...shots('popover'),
    p('redraw'),
    { wait: 300 },
    p('opened', 'trigger-press'),
    { key: 'Escape' },
    { wait: 500 },
    p('closed', ['escape-key'], true),
    { click: POINTS.button },
    { wait: 500 },
    p('opened', 'trigger-press'),
    { click: POINTS.button },
    { wait: 500 },
    p('closed', ['trigger-press'], true),
    { click: POINTS.button },
    { wait: 500 },
    p('opened', 'trigger-press'),
    { click: POINTS.frame },
    { wait: 500 },
    // Headless Chrome driven over CDP (159 on) also delivers the press to the frame's element in this page, as the frame
    // is of another origin, so the popover closes on it as on a press outside, before the window's blur. The frame of
    // this page's origin below takes the press alone, so it checks the blur path in either engine.
    p('closed', ['window-blur', 'focus-out', 'outside-press'], false),
    { click: POINTS.button },
    { wait: 500 },
    p('opened', 'trigger-press'),
    { click: POINTS.ownFrame },
    { wait: 500 },
    p('closed', ['window-blur', 'focus-out'], false),
    { click: POINTS.button },
    { wait: 500 },
    p('opened', 'trigger-press'),
    { click: POINTS.empty },
    { wait: 500 },
    p('closed', ['outside-press'], false),
    p('drawAnew'),
    { wait: 300 },
    p('bound'),
    p('focusButton'),
    { key: 'Enter' },
    { wait: 500 },
    p('opened', 'trigger-press'),
    { key: 'Escape' },
    { wait: 500 },
    p('closed', ['escape-key'], true),
    p('stop'),
    p('ownAttributes'),
    p('errors'),
  ]
}

const POPOVER_SHEET = (shots: (name: string) => Step[]): Step[] => {
  const p = (step: string, ...args: unknown[]) => act('popover-sheet', step, ...args)
  return [
    READY,
    p('openOuter'),
    { wait: 500 },
    p('focusChip', 'callsign'),
    { key: 'Enter' },
    { wait: 500 },
    p('presents', 'callsign', 'popover'),
    { key: 'n' },
    { key: 'o' },
    { key: 'Escape' },
    { wait: 500 },
    p('closedTo', 'callsign'),
    p('focusChip', 'where'),
    { key: 'Enter' },
    { wait: 700 },
    p('presents', 'where', 'sheet'),
    ...shots('popover-sheet'),
    { key: 'x' },
    { key: 'Escape' },
    { wait: 700 },
    p('closedTo', 'where'),
    p('values', { callsign: 'no', name: 'x' }),
    p('said', ['where opened', 'where closed']),
    { key: 'Escape' },
    { wait: 700 },
    p('outerClosed'),
  ]
}

const COLLAPSIBLE = (shots: (name: string) => Step[]): Step[] => {
  const f = (step: string, ...args: unknown[]) => act('collapsible', step, ...args)
  return [
    READY,
    f('start'),
    { wait: 300 },
    f('closed', null, false),
    f('focusButton'),
    { key: 'Enter' },
    { wait: 500 },
    f('opened', 'trigger-press'),
    ...shots('collapsible'),
    f('redraw'),
    { wait: 300 },
    f('opened', 'trigger-press'),
    { key: 'Enter' },
    { wait: 500 },
    f('closed', 'trigger-press', true),
    { click: FOLD_POINTS.button },
    { wait: 500 },
    f('opened', 'trigger-press'),
    f('focusInside'),
    f('setOpen', false),
    { wait: 500 },
    f('closed', null, true),
    f('setOpen', true),
    { wait: 500 },
    f('opened', null),
    { click: FOLD_POINTS.button },
    { wait: 500 },
    f('closed', 'trigger-press', true),
    f('stop'),
    f('ownAttributes'),
    f('errors'),
  ]
}

const CHOICE = (shots: (name: string) => Step[]): Step[] => {
  const c = (step: string, ...args: unknown[]) => act('choice', step, ...args)
  return [
    READY,
    c('start'),
    c('focusBefore'),
    c('chosen', 'm'),
    c('oneStop'),
    { key: 'Tab' },
    { wait: 200 },
    c('focused', 'm'),
    { key: 'ArrowRight' },
    { wait: 300 },
    c('chosen', 'l', 'list-navigation'),
    c('focused', 'l'),
    c('oneStop'),
    { key: 'ArrowRight' },
    { wait: 300 },
    c('chosen', 's', 'list-navigation'),
    { key: 'ArrowLeft' },
    { wait: 300 },
    c('chosen', 'l', 'list-navigation'),
    { key: 'ArrowLeft' },
    { wait: 300 },
    c('chosen', 'm', 'list-navigation'),
    ...shots('choice'),
    { key: 'Tab' },
    { wait: 200 },
    c('focused', 'after'),
    { key: 'Shift+Tab' },
    { wait: 200 },
    c('focused', 'm'),
    { click: CHOICE_POINTS.small },
    { wait: 300 },
    c('chosen', 's', 'item-press'),
    c('clicks', ['s']),
    c('icons'),
    c('stop'),
    c('ownAttributes'),
    c('errors'),
  ]
}

const LISTBOX = (shots: (name: string) => Step[]): Step[] => {
  const l = (step: string, ...args: unknown[]) => act('listbox', step, ...args)
  return [
    READY,
    l('start'),
    l('focusBefore'),
    l('chosen', ['3', '4', '5', '9']),
    l('bands'),
    l('oneStop'),
    { key: 'Tab' },
    { wait: 200 },
    l('focused', '3'),
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    { wait: 300 },
    l('focused', '6'),
    l('chosen', ['3', '4', '5', '9']),
    { key: ' ' },
    { wait: 300 },
    l('chosen', ['3', '4', '5', '6', '9'], 'item-press'),
    { key: 'Shift+ArrowDown' },
    { wait: 300 },
    l('focused', '7'),
    l('chosen', ['3', '4', '5', '6', '7', '9'], 'list-navigation'),
    l('bands'),
    l('oneStop'),
    ...shots('listbox'),
    { key: 'Tab' },
    { wait: 200 },
    l('focused', 'after'),
    { key: 'Shift+Tab' },
    { wait: 200 },
    l('focused', '7'),
    { click: LISTBOX_POINTS.first },
    { wait: 300 },
    l('chosen', ['1', '3', '4', '5', '6', '7', '9'], 'item-press'),
    l('stop'),
    l('sticky'),
    l('ownAttributes'),
    l('errors'),
  ]
}

const TOASTS = (shots: (name: string) => Step[]): Step[] => {
  const t = (step: string, ...args: unknown[]) => act('toasts', step, ...args)
  return [READY, t('visible'), ...shots('toasts'), { wait: 4500 }, t('visible')]
}

const TABS = (shots: (name: string) => Step[]): Step[] => {
  const t = (step: string, ...args: unknown[]) => act('tabs', step, ...args)
  return [
    READY,
    t('focusBefore'),
    t('shown', 'look', null),
    { key: 'Tab' },
    { wait: 200 },
    t('focused', 'look'),
    { key: 'ArrowDown' },
    { wait: 300 },
    t('focused', 'frame'),
    t('shown', 'look', null),
    { key: 'Enter' },
    { wait: 300 },
    t('shown', 'frame', ['frame', 'item-press']),
    t('sameFrame'),
    ...shots('tabs'),
    { key: 'End' },
    { wait: 200 },
    t('focused', 'alerts'),
    { key: ' ' },
    { wait: 300 },
    t('shown', 'alerts', ['alerts', 'item-press']),
    t('choiceInPanel'),
    { key: 'Home' },
    { wait: 200 },
    t('focused', 'look'),
    { key: 'Enter' },
    { wait: 300 },
    t('shown', 'look', ['look', 'item-press']),
    { key: 'Tab' },
    { wait: 200 },
    t('focused', 'inside'),
    t('openAt', 'frame'),
    { wait: 300 },
    t('shown', 'frame', ['look', 'item-press']),
    t('sameFrame'),
    t('addTab'),
    { wait: 200 },
    t('sameFrame'),
    t('row'),
    t('ownAttributes'),
    t('errors'),
  ]
}

const SETTINGS = (shots: (name: string) => Step[]): Step[] => {
  const t = (step: string, ...args: unknown[]) => act('settings', step, ...args)
  return [
    READY,
    t('ready'),
    t('sidebar'),
    t('rows', 'extensions', ['tidy', 'every']),
    t('rows', 'alerts', ['chime', 'pace']),
    t('choices', 'alerts', 'chime', [['soft', null], ['bright', null], ['none', null]]),
    t('choices', 'alerts', 'pace', [['Calm', 'Every ten minutes.'], ['Busy', 'Every minute.']]),
    t('floorSet'),
    t('refuse'),
    t('clear'),
    t('choose'),
    t('displayAt', 'alerts'),
    t('focusTab'),
    { key: 'ArrowDown' },
    { wait: 200 },
    { key: 'Enter' },
    { wait: 300 },
    t('shown', 'layout'),
    ...shots('settings'),
    t('docSides', ['left', 'right']),
    t('focusDocSide', 'contents'),
    { key: 'ArrowRight' },
    { wait: 200 },
    t('docSides', ['right', 'right']),
    t('focusDocSide', 'gutter'),
    { key: 'ArrowLeft' },
    { wait: 200 },
    t('docSides', ['right', 'left']),
    ...shots('settings-documents'),
    t('focusTermSize'),
    { key: '1' },
    { wait: 100 },
    t('termPreview', 9, 13),
    { key: '8' },
    { wait: 100 },
    t('termPreview', 18, 13),
    t('focusFace', 'mono'),
    { key: 'Q' },
    { key: 'Enter' },
    { wait: 200 },
    t('face', 'mono', 'Q'),
    { key: 'Z' },
    { key: 'Tab' },
    { wait: 200 },
    t('face', 'mono', 'Q'),
    t('focusFace', 'mono'),
    { key: 'Backspace' },
    { key: 'Tab' },
    { wait: 200 },
    t('face', 'mono', 'Q'),
    t('focusFace', 'mono'),
    { key: 'Backspace' },
    { key: 'Enter' },
    { wait: 200 },
    t('face', 'mono', ''),
    { eval: `playground.act('settings', 'previewAt', 380, 300).then((r) => (window.previewTop = r[0].value))` },
    { wheel: [380, 300, 2] },
    { wait: 500 },
    { eval: `playground.act('settings', 'scrolledFrom', window.previewTop).then((r) => r[0].value)` },
    t('errors'),
  ]
}

const TOOLBAR = (shots: (name: string) => Step[]): Step[] => {
  const t = (step: string, ...args: unknown[]) => act('toolbar', step, ...args)
  return [
    READY,
    t('start'),
    t('drawn'),
    t('focusBefore'),
    { key: 'Tab' },
    { wait: 300 },
    t('at', 'Ask'),
    t('tipStands', 'top'),
    ...shots('toolbar-tip-top'),
    t('tipSide', 'bottom'),
    { key: 'ArrowRight' },
    { wait: 300 },
    t('at', 'Listen'),
    t('tipStands', 'bottom'),
    ...shots('toolbar'),
    { key: 'ArrowRight' },
    { key: 'ArrowRight' },
    { wait: 300 },
    t('at', 'Ask'),
    { key: 'ArrowLeft' },
    { wait: 300 },
    t('at', 'Summarize'),
    { key: 'Tab' },
    { wait: 300 },
    t('at', 'after'),
    { key: 'Shift+Tab' },
    { wait: 300 },
    t('at', 'Summarize'),
    { key: 'Enter' },
    { wait: 300 },
    { eval: `playground.act('toolbar', 'pressed').then((r) => { const p = r[0].value; if (p.at(-1) !== 'Summarize') throw new Error('Enter should press Summarize: ' + JSON.stringify(p)); return p })` },
    t('stop'),
    { eval: `playground.act('toolbar', 'errors').then((r) => { if (r[0].value.length) throw new Error(JSON.stringify(r[0].value)); return r[0].value })` },
  ]
}

const DEFINED = (): Step[] => {
  const d = (step: string, ...args: unknown[]) => act('defined', step, ...args)
  return [READY, d('drawn', 'once'), d('focus'), { key: 'ArrowRight' }, { wait: 300 }, d('chose', 'remind')]
}

const BRIEF = (shots: (name: string) => Step[]): Step[] => {
  const b = (step: string, ...args: unknown[]) => act('brief', step, ...args)
  return [
    READY,
    b('closed'),
    b('openFold'),
    b('closeFold'),
    b('openFold'),
    b('closeFold'),
    b('following'),
    b('openLast'),
    b('following'),
    { wheel: [195, 260, -4] },
    { wait: 300 },
    b('add'),
    b('reading', 5),
    ...shots('brief'),
    { click: [195, 502] },
    { wait: 300 },
    b('following'),
  ]
}

const BRIEF_MESSAGES = (shots: (name: string) => Step[]): Step[] => {
  const b = (step: string, ...args: unknown[]) => act('brief-messages', step, ...args)
  return [READY, b('everything'), b('openAcked'), ...shots('brief-messages-everything'), b('choose', 'messages'), b('messages'), ...shots('brief-messages-messages'), b('more'), b('choose', 'everything'), b('everything')]
}

const BRIEF_LONG = (shots: (name: string) => Step[]): Step[] => {
  const b = (step: string, ...args: unknown[]) => act('brief-long', step, ...args)
  return [READY, b('following'), b('add'), b('add'), b('following'), ...shots('brief-long'), b('findAndCopy'), b('topFolded'), b('add'), b('jump'), b('following'), b('steadyUp'), b('hiddenDraw'), b('steadyUp')]
}

/** In the markdown editor's scene: the first task's box, and the toolbar's Bold over the paragraph's first word selected. */
const TASK_BOX: [number, number] = [35, 336]
const BOLD: [number, number] = [47, 94]
/** In the markdown editor's scene, the document reset: the grips by the quote, the paragraph and the checked task, and where each is dropped (the top of the text, its end, above the first task). */
const QUOTE_GRIP: [number, number] = [20, 222]
const PARAGRAPH_GRIP: [number, number] = [20, 126]
const DONE_GRIP: [number, number] = [20, 357]
const TEXT_TOP: [number, number] = [200, 68]
const TEXT_END: [number, number] = [200, 441]
const FIRST_TASK: [number, number] = [200, 331]
/** The search panel's Whole word switch. */
const WHOLE_WORD: [number, number] = [754, 70]
const TEXT_PARAGRAPH = 'Some **bold** words, *emphasis*, `code` and a [link](https://example.com).'
/** In the markdown editor's scene, the document reset: the table grid's cell "2". */
const TABLE_CELL: [number, number] = [94, 289]
/** In the markdown editor's scene, `MERGE` set: the intro line's grip, and the end of the text, below the last paragraph. */
const INTRO_GRIP: [number, number] = [20, 126]
const MERGE_END: [number, number] = [200, 300]
const MERGE = '# Title\n\nIntro line\n- a\n- b\n\nLast paragraph'
const COLUMNS = ['1 column', '2 columns', '3 columns', '4 columns', '5 columns']
const ROWS = ['1 row', '2 rows', '3 rows', '4 rows', '5 rows']
/** Every slash command, in the order offered. */
const SLASH_LABELS = ['Heading 1', 'Heading 2', 'Heading 3', 'Bulleted list', 'Numbered list', 'Task', 'Quote', 'Code block', 'Table', 'Divider']

const MARKDOWN_EDITOR = (shots: (name: string) => Step[]): Step[] => {
  const m = (step: string, ...args: unknown[]) => act('markdown-editor', step, ...args)
  return [
    READY,
    m('untouched'),
    m('focus'),
    m('appended'),
    { key: 'Meta+z' },
    { wait: 300 },
    m('undone'),
    m('start'),
    m('focus'),
    { key: 'h' },
    { key: 'i' },
    { wait: 500 },
    m('typed', 'hi'),
    m('previewed'),
    { key: 'Meta+z' },
    { wait: 300 },
    m('undone'),
    ...shots('markdown-editor'),
    { key: 'x' },
    { wait: 300 },
    m('typed', 'x'),
    m('focusAfter'),
    { wait: 300 },
    m('changed', 1),
    m('replace', 'Replaced'),
    m('focus'),
    m('focusAfter'),
    { wait: 300 },
    { eval: `playground.act('markdown-editor', 'events').then((r) => { const n = r[0].value.filter((e) => e.t === 'change').length; if (n !== 1) throw new Error('a focus leaving with nothing typed should fire no change: ' + n); return n })` },
    m('focus'),
    m('lock', true),
    { eval: `playground.act('markdown-editor', 'focused').then((r) => { if (!r[0].value) throw new Error('the focus should stay in the editor made readonly, or the key below reaches nothing'); return r[0].value })` },
    { key: 'q' },
    { wait: 300 },
    { eval: `playground.act('markdown-editor', 'value').then((r) => { if (r[0].value !== 'Replaced') throw new Error('readonly should keep keys out: ' + JSON.stringify(r[0].value)); return r[0].value })` },
    m('lock', false),
    m('reset'),
    m('focus'),
    m('blocks'),
    m('taskBox', TASK_BOX),
    { click: TASK_BOX },
    { wait: 300 },
    m('toggled'),
    { key: 'Meta+z' },
    { wait: 300 },
    m('undone'),
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    ...Array.from({ length: 4 }, (): Step => ({ key: 'Shift+ArrowRight' })),
    { wait: 300 },
    m('formatButton', 'Bold', BOLD),
    ...shots('markdown-editor-toolbar'),
    { click: BOLD },
    { wait: 300 },
    m('formatted', '**Some**'),
    m('formatButton', 'Bold', BOLD),
    { click: BOLD },
    { wait: 300 },
    m('undone'),
    { key: 'ArrowRight' },
    { key: 'Shift+ArrowDown' },
    { key: 'Shift+ArrowDown' },
    { wait: 300 },
    m('anchored'),
    { key: 'Meta+ArrowDown' },
    { key: 'Enter' },
    { key: '/' },
    { wait: 200 },
    m('slash', SLASH_LABELS),
    ...shots('markdown-editor-slash'),
    { key: 'q' },
    { key: 'u' },
    { wait: 200 },
    m('slash', ['Quote']),
    { key: 'Enter' },
    { wait: 200 },
    m('slash', null),
    m('ends', '```\n> '),
    { key: 'Enter' },
    { key: '/' },
    { key: 'Escape' },
    { key: 'h' },
    { wait: 200 },
    m('slash', null),
    m('ends', '\n/h'),
    { key: 'Home' },
    { key: '/' },
    { wait: 200 },
    m('slash', null),
    { key: 'End' },
    { key: 'Enter' },
    ...[...'/div'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '\n//h\n***\n'),
    ...[' ', ' ', ...'/code'].map((key): Step => ({ key })),
    { wait: 200 },
    m('slash', ['Code block']),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '***\n  ```\n  \n  ```'),
    m('reset'),
    m('focus'),
    { key: 'Meta+ArrowDown' },
    { key: 'Enter' },
    ...[...'/tab'].map((key): Step => ({ key })),
    { wait: 200 },
    m('slash', ['Table']),
    { key: 'Enter' },
    { wait: 200 },
    m('slash', COLUMNS, 'Slash/Table/Columns', '1 column'),
    { key: 'ArrowDown' },
    { key: 'Enter' },
    { wait: 200 },
    m('slash', ROWS, 'Slash/Table/Columns/Rows', '1 row'),
    { key: 'ArrowDown' },
    ...shots('markdown-editor-table-rows'),
    { key: 'Escape' },
    { wait: 200 },
    m('slash', COLUMNS, 'Slash/Table/Columns', '2 columns'),
    { key: 'Escape' },
    { wait: 200 },
    m('slash', ['Table'], '', 'Table'),
    { key: 'Enter' },
    { key: 'ArrowDown' },
    { key: 'Enter' },
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    { key: 'Enter' },
    { wait: 200 },
    m('slash', null),
    m('ends', '```\n| Column | Column |\n| --- | --- |\n|  |  |\n|  |  |\n|  |  |'),
    { key: 'x' },
    { wait: 200 },
    m('ends', '| --- | --- |\n| x |  |\n|  |  |\n|  |  |'),
    { key: 'Meta+ArrowDown' },
    { key: 'Enter' },
    ...[...'/tab'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { key: 'Escape' },
    { key: 'Escape' },
    { key: 'Escape' },
    { wait: 200 },
    m('slash', null),
    m('ends', '\n/tab'),
    m('reset'),
    m('focus'),
    { key: 'Meta+ArrowDown' },
    { key: 'Enter' },
    ...[...'- foo'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '```\n- foo\n- '),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '```\n- foo\n'),
    { key: 'Enter' },
    ...[...'3. x'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '- foo\n\n3. x\n4. '),
    { key: 'Enter' },
    { key: 'Enter' },
    ...[...'- [ ] t'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { wait: 200 },
    m('ends', '3. x\n\n- [ ] t\n- [ ] '),
    m('reset'),
    m('grid', [['a', 'b'], ['1', '2']]),
    m('cell', '2', TABLE_CELL),
    { click: TABLE_CELL },
    { wait: 300 },
    m('grid', null),
    { key: '9' },
    { wait: 200 },
    m('has', '| 92 |'),
    m('reset'),
    m('focus'),
    { key: 'ArrowDown' },
    { key: 'ArrowDown' },
    ...Array.from({ length: 4 }, (): Step => ({ key: 'Shift+ArrowRight' })),
    { key: 'Meta+b' },
    { wait: 200 },
    m('has', '**Some**'),
    m('chord', 'b', true),
    { key: 'Meta+i' },
    { key: 'Meta+e' },
    { wait: 200 },
    m('has', '***`Some`***'),
    m('chord', 'i', true),
    m('chord', 'e', true),
    { key: 'Meta+k' },
    m('chord', 'k', false),
    m('reset'),
    m('focus'),
    { key: 'N' },
    { key: 'Escape' },
    { wait: 200 },
    m('stayed', ['N', 'Escape'], 'N'),
    // `tool:webkit` has no key code for `?`.
    { chrome: [{ key: '?' }, { wait: 200 }, m('stayed', ['?'], 'N?')] },
    m('reset'),
    m('focus'),
    { key: 'Meta+f' },
    { wait: 300 },
    m('find', { field: 'search', count: '', pressed: [] }),
    ...[...'one'].map((key): Step => ({ key })),
    { key: 'Enter' },
    { wait: 200 },
    m('find', { field: 'search', count: '1 of 2', pressed: [] }),
    ...shots('markdown-editor-find'),
    { click: WHOLE_WORD },
    { wait: 200 },
    m('find', { count: '1 of 1', pressed: ['wholeWord'] }),
    m('replaceField'),
    ...[...'two'].map((key): Step => ({ key })),
    { key: 'Meta+Enter' },
    { wait: 200 },
    m('has', '- two\n'),
    m('has', '- [x] done'),
    { key: 'Escape' },
    { wait: 200 },
    m('find', null),
    m('reset'),
    { chrome: [...grab(QUOTE_GRIP), ...glide(QUOTE_GRIP, TEXT_TOP), ...shots('markdown-editor-drag'), { button: 'up' }, m('reset')] },
    { hover: QUOTE_GRIP },
    { wait: 200 },
    m('grip', 'a quote', QUOTE_GRIP),
    { drag: [QUOTE_GRIP, TEXT_TOP] },
    { wait: 300 },
    m('moved', '> a quote', '\n\n', '# Notes'),
    m('focus'),
    { key: 'Meta+z' },
    { wait: 300 },
    m('undone'),
    m('reset'),
    { hover: PARAGRAPH_GRIP },
    { wait: 200 },
    m('grip', 'Some', PARAGRAPH_GRIP),
    { drag: [PARAGRAPH_GRIP, TEXT_END] },
    { wait: 300 },
    m('moved', TEXT_PARAGRAPH, '\n\n', null),
    m('reset'),
    { hover: DONE_GRIP },
    { wait: 200 },
    m('grip', 'done', DONE_GRIP),
    { drag: [DONE_GRIP, FIRST_TASK] },
    { wait: 300 },
    m('moved', '- [x] done', '\n', '- [ ] a task'),
    m('replace', MERGE),
    { hover: INTRO_GRIP },
    { wait: 200 },
    m('grip', 'Intro', INTRO_GRIP),
    { drag: [INTRO_GRIP, MERGE_END] },
    { wait: 300 },
    m('is', '# Title\n\n- a\n- b\n\nLast paragraph\n\nIntro line'),
    m('stop'),
    { eval: `playground.act('markdown-editor', 'errors').then((r) => { if (r[0].value.length) throw new Error(JSON.stringify(r[0].value)); return r[0].value })` },
  ]
}

/** The scenes checked, each on a page of its own, with its steps. */
const DOCUMENT = (shots: (name: string) => Step[]): Step[] => {
  const d = (step: string, ...args: unknown[]) => act('document', step, ...args)
  return [READY, d('ready'), d('subjects'), ...shots('document')]
}

/**
 * `<tower-trigger-menu>`: `@` typed at a word's start opens the list above the caret, a letter narrows it, ↓ moves the
 * highlight and Enter chooses without the form hearing it; Enter again sends; Escape closes a list and keeps the text;
 * an `@` inside a word opens nothing, and Enter sends a message ending in an `@word` no item matches; a keyword finds
 * its item, listed after the items whose label matches and leading its hint, so Enter takes the label's match.
 */
const TRIGGER_MENU = (shots: (name: string) => Step[]): Step[] => {
  const t = (step: string, ...args: unknown[]) => act('trigger-menu', step, ...args)
  return [
    READY,
    t('focus'),
    t('insert', 'Ask @'),
    { wait: 300 },
    t('listing', ['HERMES-43', 'HOLMES-42', 'ODIN-07'], 'HERMES-43'),
    { key: 't' },
    { wait: 300 },
    t('listing', ['TYR-12'], 'TYR-12'),
    { key: 'Backspace' },
    { wait: 300 },
    t('listing', ['HERMES-43', 'HOLMES-42', 'ODIN-07'], 'HERMES-43'),
    { key: 'o' },
    { wait: 300 },
    t('listing', ['HOLMES-42', 'ODIN-07', 'HERMES-43'], 'HOLMES-42'),
    { key: 'ArrowDown' },
    { wait: 200 },
    t('listing', ['HOLMES-42', 'ODIN-07', 'HERMES-43'], 'ODIN-07'),
    ...shots('trigger-menu'),
    { key: 'Enter' },
    { wait: 300 },
    t('closed', 'Ask @ODIN-07 ', []),
    { key: 'Enter' },
    { wait: 200 },
    t('closed', '', ['Ask @ODIN-07 ']),
    t('insert', 'hi @'),
    { wait: 300 },
    { key: 'Escape' },
    { wait: 300 },
    t('closed', 'hi @', ['Ask @ODIN-07 ']),
    t('insert', ' mail a@'),
    { wait: 300 },
    t('closed', 'hi @ mail a@', ['Ask @ODIN-07 ']),
    { key: 'Enter' },
    { wait: 200 },
    t('insert', 'bump to @node-24'),
    { wait: 300 },
    { key: 'Enter' },
    { wait: 300 },
    t('closed', '', ['Ask @ODIN-07 ', 'hi @ mail a@', 'bump to @node-24']),
    t('insert', 'See #'),
    { wait: 300 },
    t('listing', ['releases', 'review'], 'releases'),
    t('insert', 'rev'),
    { wait: 300 },
    t('listing', ['review'], 'review'),
    { key: 'Tab' },
    { wait: 300 },
    t('closed', 'See #review ', ['Ask @ODIN-07 ', 'hi @ mail a@', 'bump to @node-24']),
    t('insert', 'and @rev'),
    { wait: 300 },
    t('listing', ['HERMES-43', 'HOLMES-42'], 'HERMES-43'),
    t('hinted', 'HOLMES-42', 'reviewer · the-tower'),
    { key: 'Backspace' },
    { key: 'Backspace' },
    { key: 'Backspace' },
    { key: 'h' },
    { wait: 300 },
    t('hinted', 'HOLMES-42', 'the-tower'),
    { key: 'Escape' },
    { wait: 300 },
    t('closed', 'See #review and @h', ['Ask @ODIN-07 ', 'hi @ mail a@', 'bump to @node-24']),
    t('insert', ' @odin'),
    { wait: 300 },
    t('listing', ['ODIN-07', 'HERMES-43'], 'ODIN-07'),
    t('hinted', 'HERMES-43', 'reviews ODIN-07 · the-tower'),
    { key: 'Enter' },
    { wait: 300 },
    t('closed', 'See #review and @h @ODIN-07 ', ['Ask @ODIN-07 ', 'hi @ mail a@', 'bump to @node-24']),
  ]
}

/** The worker's panes' tabs in the scroll form: the fades at the crowded row's edges follow its scroll and its tabs. */
const CARD_HEAD = (shots: (name: string) => Step[]): Step[] => {
  const c = (step: string, ...args: unknown[]) => act('card-head', step, ...args)
  return [
    READY,
    c('scrollForm'),
    { wait: 300 },
    c('edges', ['after']),
    c('scrollTo', 'end'),
    { wait: 300 },
    c('edges', ['before']),
    ...shots('card-head'),
    c('scrollTo', 'start'),
    { wait: 300 },
    c('edges', ['after']),
    c('shrink'),
    c('shrink'),
    { wait: 300 },
    c('edges', []),
    c('redraw'),
    { wait: 300 },
    c('edges', []),
    c('widenFixed', 40),
    { wait: 300 },
    c('edges', ['after']),
    c('scrollTo', 'end'),
    { wait: 300 },
    c('edges', ['before']),
    c('widenFixed', 80),
    { wait: 300 },
    c('edges', ['before', 'after']),
    c('scrollTo', 'start'),
    c('grow'),
    c('grow'),
    { wait: 300 },
    c('edges', ['after']),
  ]
}

/**
 * `<tower-worker-card>`: keyboard focus on a mention opens HUGIN-02's card after its delay, saying its role, whose work
 * it reviews and who hired it, and on the author takes it
 * over for ODIN-07's, which holds the form answering its permission, and a worker the board no longer holds takes it
 * over with no form, saying it went home as its floor's archive has it, and one neither holds says its conversation is
 * gone; Tab moves into the card and Escape closes it, focus back on the name; Allow sends one `ask/answer`
 * for the call waited on, and with the card open again, its form goes once the board says nothing waits; Open fires
 * `act` and closes the card, for the went-home worker on its latest session. In Chrome, the pointer resting on a name opens its card too. Safari's Tab skips buttons
 * unless the viewer asks it not to, so a key is pressed in the scene's frame, which makes its focus the keyboard's, and
 * the step moves it to the name, as Option+Tab would.
 */
const WORKER_CARD = (shots: (name: string) => Step[]): Step[] => {
  const w = (step: string, ...args: unknown[]) => act('worker-card', step, ...args)
  return [
    READY,
    w('focusName', 'author'),
    { key: 'ArrowDown' },
    w('focusName', 'mention'),
    { wait: 1000 },
    w('opened', 'HUGIN-02', 'trigger-focus', false),
    w('titled', 'Worker card look'),
    w('relations', ['reviewer', 'reviews ODIN-07'], 'hired by ODIN-07'),
    w('runs', 'Codex · gpt-5.5 · medium'),
    w('focusName', 'author'),
    { wait: 1000 },
    w('opened', 'ODIN-07', 'trigger-focus', true),
    w('titled', 'Run the checks before pushing.'),
    w('runs', 'Claude Code · opus 4.7 · high'),
    ...shots('worker-card'),
    w('focusName', 'gone'),
    { wait: 1000 },
    w('wentHome', 'TYR-12'),
    w('titled', null),
    ...shots('worker-card-gone'),
    w('focusName', 'lost'),
    { wait: 1000 },
    w('stray'),
    w('focusName', 'author'),
    { wait: 1000 },
    w('opened', 'ODIN-07', 'trigger-focus', true),
    { key: 'Tab' },
    { wait: 200 },
    w('inside'),
    { key: 'Escape' },
    { wait: 500 },
    w('closed', 'author', 'escape-key'),
    w('press', '[data-answer="allow"]'),
    { wait: 100 },
    w('answered'),
    w('focusName', 'mention'),
    { wait: 1000 },
    w('focusName', 'author'),
    { wait: 1000 },
    w('opened', 'ODIN-07', 'trigger-focus', true),
    w('moved'),
    w('press', '[data-wc-act="open"]'),
    w('acted', 'open', 'key-odin-07', 's-odin'),
    w('focusName', 'gone'),
    { wait: 1000 },
    w('press', '[data-wc-act="open"]'),
    w('acted', 'open', 'key-tyr-12', 's-tyr-2'),
    { chrome: [{ hover: CARD_POINTS.mention }, { wait: 1000 }, w('opened', 'HUGIN-02', 'trigger-hover', false)] },
    w('errors'),
  ]
}

const ZOOM = (shots: (name: string) => Step[]): Step[] => {
  const z = (step: string, ...args: unknown[]) => act('zoom', step, ...args)
  const [x, y] = ZOOM_POINTS.centre
  return [
    READY,
    z('fitted'),
    z('mark'),
    { wheel: [x, y, -1] },
    { wait: 300 },
    z('changed', 'larger'),
    { wheel: [x, y, 1] },
    { wait: 300 },
    z('changed', 'smaller'),
    z('focusFrame'),
    { key: 'r' },
    { wait: 200 },
    z('turnedFit'),
    { key: 'Shift+R' },
    { wait: 200 },
    z('fitted'),
    z('focusSlider'),
    z('mark'),
    { key: 'Shift+ArrowRight' },
    { wait: 200 },
    z('changed', 'larger'),
    { key: 'ArrowRight' },
    { wait: 200 },
    z('changed', 'larger'),
    ...shots('zoom'),
    z('focusFrame'),
    { key: '-' },
    { wait: 200 },
    z('changed', 'smaller'),
    z('bar'),
    z('reattach'),
    z('grown'),
    { chrome: [z('focusFrame'), { key: 'Tab' }, z('focused', 'Zoom out'), { key: 'Tab' }, z('focused', 'Zoom'), { key: 'Tab' }, z('focused', 'Zoom in'), { key: 'Tab' }, z('focused', 'Fit'), { key: 'ArrowRight' }, z('focused', 'Actual size'), z('mark'), { key: 'Enter' }, { wait: 200 }, z('ownSize')] },
    z('errors'),
  ]
}

const COMPOSER = (): Step[] => [
  READY,
  act('composer', 'checkToolRow'),
  act('composer', 'checkSubject'),
  act('composer', 'focus'),
  { key: 'a' },
  { key: 'Enter' },
  { key: 'Meta+Enter' },
  act('composer', 'check'),
  act('composer', 'focusStart'),
  { key: 'Meta+Enter' },
  act('composer', 'checkStart'),
  act('composer', 'focusTool'),
  { key: 'Enter' },
  act('composer', 'checkTool'),
]

const PICKER = (): Step[] => [
  READY,
  act('picker', 'focus'),
  { key: 'ArrowDown' },
  { key: 'Enter' },
  { key: 'Enter' },
  { key: 'k' },
  { key: 'Enter' },
  { key: 'Escape' },
  { key: 'ArrowLeft' },
  { key: 'Backspace' },
  act('picker', 'check'),
]

/** `followViewport`: the root holds the viewport's measures, the whole-screen dialog fills it, and stopping clears them. */
const VIEWPORT = (shots: (name: string) => Step[]): Step[] => {
  const v = (step: string, ...args: unknown[]) => act('viewport', step, ...args)
  return [READY, v('follows'), v('fills'), ...shots('viewport'), v('stop'), v('follows'), v('fills'), v('errors')]
}

const RUNS = { viewport: VIEWPORT, picker: PICKER, composer: COMPOSER, combobox: COMBOBOX, 'trigger-menu': TRIGGER_MENU, menu: MENU, split: SPLIT, 'escape-out': ESCAPE_OUT, 'menu-in-dialog': MENU_IN_DIALOG, popover: POPOVER, 'popover-sheet': POPOVER_SHEET, 'worker-card': WORKER_CARD, 'card-head': CARD_HEAD, toolbar: TOOLBAR, collapsible: COLLAPSIBLE, toasts: TOASTS, choice: CHOICE, listbox: LISTBOX, tabs: TABS, 'markdown-editor': MARKDOWN_EDITOR, settings: SETTINGS, document: DOCUMENT, defined: DEFINED, brief: BRIEF, 'brief-messages': BRIEF_MESSAGES, 'brief-long': BRIEF_LONG, zoom: ZOOM }

/** Serves the playground, the design and every module it reaches. */
async function serve() {
  const server = createServer(async (req, res) => {
    const url = (req.url ?? '/').split('?')[0]!
    try {
      const own = path.join(PLAYGROUND, url === '/' ? 'index.html' : url)
      if (own.startsWith(PLAYGROUND + path.sep) && existsSync(own) && statSync(own).isFile())
        return res.writeHead(200, { 'content-type': own.endsWith('.html') ? 'text/html' : 'text/javascript' }).end(readFileSync(own))
      if (url === '/design.css') return res.writeHead(200, { 'content-type': 'text/css' }).end(designCss())
      const font = fonts.find((f) => url === `/fonts/${f.file}`)
      if (font) return res.writeHead(200, { 'content-type': 'font/woff2' }).end(readFileSync(fontFile(font)))
      if (url === '/x/comms/home.js' || url === '/x/inbox/inbox.js') {
        const [, , extension, file] = url.split('/')
        return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await clientModule(path.resolve('extensions', extension!, 'client', file!.replace('.js', '.ts'))))
      }
      const module = servedModule(url)
      if (!module) return res.writeHead(404).end()
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(await module)
    } catch (err) {
      res.writeHead(500).end(String(err))
    }
  })
  const port = await freePort()
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() }
}

/**
 * Runs the steps in headless Chrome, a failed check throwing. The page says it is on a Mac wherever Chrome runs, as the
 * tower only runs on one: the chords pressed are the Mac's, ⌘ for CodeMirror's Mod.
 */
async function inChrome(url: string, steps: Step[]) {
  await withPage(url, { width: 900, height: 600, scale: 2, platform: 'MacIntel' }, async (page) => {
    const run = async (steps: Step[]) => {
      for (const step of steps) {
        if ('eval' in step) console.log(`✔ ${step.eval}  ${JSON.stringify(await page.eval(step.eval))}`)
        else if ('click' in step) {
          await page.mouse(...step.click)
          await page.press('left', true)
          await page.press('left', false)
        } else if ('rclick' in step) {
          await page.mouse(...step.rclick)
          await page.press('right', true)
          await page.press('right', false)
        } else if ('wheel' in step) {
          const [x, y, notches] = step.wheel
          await page.mouse(x, y)
          await page.wheel(notches * 100)
        } else if ('hover' in step) await page.mouse(...step.hover)
        else if ('button' in step) await page.press('left', step.button === 'down')
        else if ('drag' in step) await run([...grab(step.drag[0]), ...glide(...step.drag), { button: 'up' }])
        else if ('key' in step) await page.key(step.key)
        else if ('wait' in step) await sleep(step.wait)
        else if ('chrome' in step) await run(step.chrome)
        else await page.shot(step.shot)
      }
    }
    await run(steps)
    if (page.errors.length) throw new Error(`the page reported ${page.errors.length} errors`)
  })
}

/** Runs the steps in WebKit through `tool:webkit`, which fails at the first check that throws. */
async function inWebKit(url: string, steps: Step[]) {
  const args = steps.flatMap((step): string[] =>
    'chrome' in step || 'button' in step ? []
    : 'hover' in step ? ['--drag', [...step.hover, ...step.hover].join(',')]
    : 'drag' in step ? ['--drag', step.drag.flat().join(',')]
    : 'eval' in step ? ['--eval', step.eval]
    : 'click' in step ? ['--click', step.click.join(',')]
    : 'rclick' in step ? ['--rclick', step.rclick.join(',')]
    : 'wheel' in step ? ['--wheel', step.wheel.join(',')]
    : 'key' in step ? ['--key', step.key === ' ' ? 'Space' : step.key]
    : 'wait' in step ? ['--wait', String(step.wait)]
    : ['--shot', step.shot],
  )
  const child = spawn(process.execPath, ['--import', 'tsx', path.join(import.meta.dirname, 'webkit.ts'), url, '--size', '900x600', ...args], { stdio: 'inherit' })
  const code = await new Promise<number | null>((r) => child.once('exit', r))
  if (code !== 0) throw new Error(`the WebKit run exited with ${code}`)
}

async function main() {
  const [engine, flag, dir] = process.argv.slice(2) as [Engine | 'serve', string | undefined, string | undefined]
  if (engine === 'serve') return console.log(`${(await serve()).url}?alone`)
  if (!ENGINES.includes(engine) || (flag && (flag !== '--shots' || !dir))) throw new Error(`usage: tsx scripts/lib-ui-check.ts ${ENGINES.join('|')} [--shots <dir>]`)
  const shots = (name: string): Step[] => (dir ? [{ shot: path.resolve(dir, `${engine}-${name}.png`) }] : [])
  const served = await serve()
  try {
    for (const [scene, steps] of Object.entries(RUNS)) await (engine === 'chrome' ? inChrome : inWebKit)(sceneUrl(served.url, scene), steps(shots))
    console.log(`\n${engine}: every check passed`)
  } finally {
    served.close()
  }
}

await main().catch((err: Error) => {
  console.error(`✖ ${err.message}`)
  process.exitCode = 1
})
