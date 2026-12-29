/**
 * The keymap: every command a renderer runs from the keyboard, as data, with the chords that run it. The defaults live
 * here; the config's `keys` overrides them by command id (`docs/config.md`), and the board carries the result as
 * `board.keys`. A renderer maps each id it knows to what it does, matches keydowns with `commandOf`, and names chords
 * with `keysLabel` and `keyshortcuts`.
 *
 * A chord is modifiers (`Alt`, `Ctrl`, `Meta`, `Shift`) joined by `+`, then one key: a letter or digit (`J`, `1`),
 * matched by the physical key so ⌥'s composed characters on a Mac don't matter; a `KeyboardEvent.code` (`ArrowUp`,
 * `Escape`, `Slash`); or any other single character (`?`), matched by the character typed, Shift ignored. Modifiers
 * match exactly.
 *
 * Where a chord fires is its command's scope and what holds focus: `global` anywhere, but a chord without Alt, Ctrl or
 * Meta only while nothing types (a terminal or a text field would take it as typing); `terminal` with focus in a
 * terminal; `field` in a text field. ⌥ letters reach the tower from a terminal while xterm's `macOptionIsMeta` is off.
 * A default that fires in a terminal or a field types nothing worth keeping: ⌥ digits type `#` or `€` on some layouts,
 * ⌃ digits only legacy control bytes (⌃3 an Esc, ⌃4 a quit signal in a shell). macOS takes ⌃ with a digit for Mission
 * Control's "Switch to Desktop N" before a browser sees it, so the panes are on ⌃⇧ digits, which it leaves alone.
 */

import type { Board } from '../bridge/board.ts'
import { esc } from './format.ts'

export type Scope = 'global' | 'terminal' | 'field'

/** What holds focus when a key is pressed: a terminal, a text field (or an open dialog), or the page itself. */
export type Focus = 'terminal' | 'field' | 'page'

/** A worker's tab a command opens: `view`, the view that draws it; `name`, what renderers and a hash's short form call it. */
export type PaneOfCommand = { view: string; name: string }

/** `label`: the command's name, a few words, as a palette lists it; `does`: what it does, as the `?` sheet says it. `pane`: the tab it opens, for a command that opens one. */
export type Command = { id: string; label: string; scope: Scope; group: string; does: string; chords: readonly string[]; pane?: PaneOfCommand }

/** Each command id with its chords, as written in a canonical form (`chordOf`). */
export type Keys = Record<string, string[]>

/** The command each move between workers runs (`neighbours`' `prev`, `next` and `waiting`). */
export const MOVE_COMMAND = { prev: 'prev-worker', next: 'next-worker', waiting: 'next-waiting' } as const

/** Every command a key can run, with its words and its default chords. */
export const COMMANDS = [
  { id: 'prev-worker', label: 'Previous worker', scope: 'global', group: 'Move', chords: ['Alt+ArrowUp'], does: "previous worker on duty, in the sidebar's order: the top floor first, each floor's crews in order" },
  { id: 'next-worker', label: 'Next worker', scope: 'global', group: 'Move', chords: ['Alt+ArrowDown'], does: "next worker on duty, in the sidebar's order" },
  { id: 'next-waiting', label: 'Next worker or request', scope: 'global', group: 'Move', chords: ['Alt+J', 'N'], does: 'visit workers waiting on you first, with questions at the front, then requests' },
  { id: 'home', label: 'Skyline', scope: 'global', group: 'Move', chords: ['Escape'], does: 'back to the skyline' },
  { id: 'sidebar', label: 'Sidebar', scope: 'global', group: 'Page', chords: ['Meta+B'], does: 'hide or show the sidebar' },
  { id: 'palette', label: 'Command palette', scope: 'global', group: 'Page', chords: ['Meta+K'], does: 'the command palette: go to a worker, a floor, a shelf entry or a draft, or run a command or what the selected worker offers, by typing' },
  { id: 'note-passage', label: 'Note the picked passage', scope: 'global', group: 'Page', chords: ['Alt+Meta+M'], does: 'open the first view on the passage picked in a document' },
  { id: 'scheme', label: 'Light or dark', scope: 'global', group: 'Page', chords: [], does: 'the other scheme than the one drawn now, kept for this browser as the settings\' Scheme is; System stays a choice there' },
  { id: 'settings', label: 'Settings…', scope: 'global', group: 'Page', chords: [], does: 'the settings: every one in one place, a tab each for appearance, accessibility, alerts, layout and extensions' },
  { id: 'theme', label: 'Theme…', scope: 'global', group: 'Page', chords: [], does: 'the settings at Appearance: every theme drawn on real parts, to use on this screen or make the tower\'s, the scheme and the type' },
  { id: 'help', label: 'Keys and statuses', scope: 'global', group: 'Page', chords: ['?'], does: 'this sheet: the keys and what the statuses mean' },
  { id: 'spawn', label: 'New worker', scope: 'global', group: 'Page', chords: [], does: 'the new-worker form, on the floor in focus, or on the text of the kept item, document or answer in focus to start a worker on it' },
  { id: 'send-home', label: 'Send home or let go', scope: 'global', group: 'Page', chords: ['Alt+W'], does: 'send the selected worker home, with every worker under it that runs, or let it go when it is stranded, asked first' },
  { id: 'spawn-pick', label: 'New worker on a floor', scope: 'global', group: 'Page', chords: [], does: "the floors, to pick one by typing its name, then the new-worker form on it; the selected worker's floor comes first" },
  { id: 'pane-terminal', label: 'Terminal', scope: 'global', group: 'Panes', chords: ['Ctrl+Shift+1'], does: "the selected worker's terminal, focused", pane: { view: 'tower/terminal', name: 'screen' } },
  { id: 'pane-brief', label: 'Brief', scope: 'global', group: 'Panes', chords: ['Ctrl+Shift+2'], does: "the selected worker's brief", pane: { view: 'tower/brief', name: 'brief' } },
  { id: 'pane-changes', label: 'Changes', scope: 'global', group: 'Panes', chords: ['Ctrl+Shift+3'], does: "the selected worker's changes", pane: { view: 'tower/changes', name: 'changes' } },
  { id: 'shell-here', label: 'Shell here', scope: 'global', group: 'Panes', chords: ['Meta+J', 'Ctrl+Backquote'], does: "a shell in the selected worker's directory, focused: the one open there, or a new one; from any shell, hides the dock and goes back to the worker's terminal" },
  { id: 'leave-terminal', label: 'Leave the terminal', scope: 'terminal', group: 'Terminal', chords: ['Alt+Escape'], does: 'leave the terminal: focus goes back to where it was before it, or to the worker bar' },
  { id: 'newline', label: 'New line', scope: 'terminal', group: 'Terminal', chords: ['Shift+Enter'], does: "a new line in a worker's prompt (Enter in a shell)" },
  { id: 'delete-word', label: 'Delete a word', scope: 'terminal', group: 'Terminal', chords: ['Ctrl+Backspace'], does: 'delete the word before the cursor, as ⌥⌫ does' },
  { id: 'delete-to-start', label: 'Delete to the start', scope: 'terminal', group: 'Terminal', chords: ['Meta+Backspace'], does: 'delete to the start of the line' },
  { id: 'delete-to-end', label: 'Delete to the end', scope: 'terminal', group: 'Terminal', chords: ['Meta+Delete'], does: 'delete to the end of the line' },
  { id: 'line-start', label: 'Start of the line', scope: 'terminal', group: 'Terminal', chords: ['Meta+ArrowLeft'], does: 'go to the start of the line' },
  { id: 'line-end', label: 'End of the line', scope: 'terminal', group: 'Terminal', chords: ['Meta+ArrowRight'], does: 'go to the end of the line' },
  { id: 'word-left', label: 'Word left', scope: 'terminal', group: 'Terminal', chords: ['Alt+ArrowLeft'], does: 'go back one word' },
  { id: 'word-right', label: 'Word right', scope: 'terminal', group: 'Terminal', chords: ['Alt+ArrowRight'], does: 'go forward one word' },
  { id: 'save-draft', label: 'Save the draft', scope: 'field', group: 'Fields', chords: ['Meta+S', 'Ctrl+S'], does: 'save the open draft' },
  { id: 'submit', label: 'Start or add', scope: 'field', group: 'Fields', chords: ['Meta+Enter', 'Ctrl+Enter'], does: 'start a session from the open draft or the new session dialog; add a review note' },
  { id: 'start-again', label: 'Start and stay', scope: 'field', group: 'Fields', chords: ['Meta+Alt+Enter', 'Ctrl+Alt+Enter'], does: 'start a worker from the new-worker form and keep the form open on the same choices, its prompt emptied' },
  { id: 'cancel-pick', label: 'Drop the picked lines', scope: 'field', group: 'Fields', chords: ['Escape'], does: 'drop the lines picked for a review note' },
] as const satisfies readonly Command[]

export type CommandId = (typeof COMMANDS)[number]['id']

/** The commands that open a worker's tab, each with its view and name: every table of panes derives from these. @since 1.157 */
export const PANES = (COMMANDS as readonly Command[]).flatMap((c) => (c.pane ? [{ command: c.id, ...c.pane }] : []))

const COMMAND = new Map<string, Command>(COMMANDS.map((c) => [c.id, c]))

/** A command's chords in `keys`: a table of chords by its command reads this. @since 1.159 */
export const chordsOf = (keys: Keys, id: string): string[] => keys[id] ?? []

/** The ids the keymap no longer has, each with the id that holds its chords now: a config naming one is refused, with the line to write. */
const RETIRED: Record<string, string> = { 'pane-reviews': 'reviews/thread' }

/** A worker's tab with a place among the panes: `command`, what opens it; `name`, for the panes a hash's short form calls by one. @since 1.159 */
export type BoardPane = { command: string; view: string; name?: string; label: string; does: string }

/**
 * Every pane on the board: those of the keymap, whether or not they are bound or their view runs, then each view of a
 * started extension that is a worker's tab (`on` holds `card`, `scales` holds `pane`) with a chord bound in `keys`. A
 * chord on such a view is all it declares. Whether a worker has that tab is the renderer's to find when it opens it.
 * @since 1.159
 */
export const panesOf = ({ extensions, keys }: Pick<Board, 'extensions' | 'keys'>): BoardPane[] => {
  const own = PANES.map((p): BoardPane => ({ ...p, label: COMMAND.get(p.command)!.label, does: COMMAND.get(p.command)!.does }))
  const added = extensions
    .filter((e) => e.state === 'started')
    .flatMap((e) => e.views)
    .filter((v) => v.on.includes('card') && v.scales.includes('pane') && keys[v.id]?.length && !own.some((p) => p.view === v.id))
    .map((v): BoardPane => ({ command: v.id, view: v.id, label: v.words.label, does: v.words.hint ?? v.words.label }))
  return [...own, ...added]
}

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Meta'] as const
type Modifier = (typeof MODIFIERS)[number]

/** A chord parsed: its modifiers, and the key either by `code` or by the `char` it types. */
type Chord = { mods: ReadonlySet<Modifier>; code?: string; char?: string }

const NAMED_CODES = [
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', 'Enter', 'Tab', 'Space', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown',
  'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Backquote', 'Comma', 'Period', 'Slash',
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
]
const CODE = /^(Key[A-Z]|Digit[0-9])$/

const codeOfKey = (key: string): string | undefined =>
  /^[A-Za-z]$/.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : CODE.test(key) || NAMED_CODES.includes(key) ? key : undefined

/** A chord read from its text, or what is wrong with the text. */
const parse = (text: unknown): Chord | string => {
  if (typeof text !== 'string' || !text) return `${JSON.stringify(text)} is no chord: write one such as "Alt+J", "Meta+B" or "?"`
  const parts = text === '+' ? ['+'] : text.endsWith('++') ? [...text.slice(0, -2).split('+'), '+'] : text.split('+')
  const key = parts.pop()!
  const mods = new Set<Modifier>()
  for (const mod of parts) {
    if (!MODIFIERS.includes(mod as Modifier)) return `"${text}": "${mod}" is no modifier: they are ${MODIFIERS.join(', ')}`
    if (mods.has(mod as Modifier)) return `"${text}" holds ${mod} twice`
    mods.add(mod as Modifier)
  }
  const code = codeOfKey(key)
  if (code) return { mods, code }
  if ([...key].length !== 1 || /\s/.test(key))
    return `"${text}": "${key}" is no key: name a letter, a digit, a KeyboardEvent.code (${NAMED_CODES.slice(0, 6).join(', ')}, …) or one character such as "?"`
  if (mods.has('Alt')) return `"${text}": ⌥ changes the character typed on a Mac: name the key instead, such as "Alt+Slash"`
  mods.delete('Shift')
  return { mods, char: key }
}

/** What is wrong with `text` as a chord, `undefined` when it is one. */
export const chordProblem = (text: unknown): string | undefined => {
  const parsed = parse(text)
  return typeof parsed === 'string' ? parsed : undefined
}

/** A chord's text in its one form: modifiers in ⌃⌥⇧⌘ order, a letter or digit by itself. */
const textOf = (c: Chord): string =>
  [...MODIFIERS.filter((m) => c.mods.has(m)), c.char ?? c.code!.replace(/^(Key|Digit)/, '')].join('+')

/** Where a chord of a command may fire. */
const reach = (scope: Scope, c: Chord): Focus[] =>
  scope === 'global' ? (c.mods.has('Alt') || c.mods.has('Ctrl') || c.mods.has('Meta') ? ['page', 'terminal', 'field'] : ['page']) : [scope]

export type KeysProblem = { level: 'fail' | 'warn'; at: string; problem: string }

/**
 * What is wrong with the config's `keys`, each problem at its path below `keys`: a value that is no chord, a list of
 * them or null (a fail), an id the keymap no longer has (a fail naming the line to write, or saying to remove it when
 * the id holding its chords now is set), an id no command has (a warn: it is ignored), a chord bound twice where both
 * may fire (a fail at the override that makes it so, as the config writes it).
 */
export const keysProblems = (overrides: unknown, extensionIds: readonly string[]): KeysProblem[] => {
  if (typeof overrides !== 'object' || overrides === null || Array.isArray(overrides))
    return [{ level: 'fail', at: '', problem: 'takes an object of command ids, each a chord, a list of chords or null' }]
  const entries = Object.entries(overrides)
  const shape = entries.flatMap(([id, value]): KeysProblem[] => {
    if (Object.hasOwn(RETIRED, id))
      return [{ level: 'fail', at: `.${id}`, problem: Object.hasOwn(overrides, RETIRED[id]) ? `went at 2.0, and "${RETIRED[id]}" is set: remove it` : `went at 2.0: write "${RETIRED[id]}": ${JSON.stringify(value)} instead` }]
    if (isAddedId(id) && !extensionIds.includes(id))
      return [{ level: 'warn', at: `.${id}`, problem: `no extension the tower runs declares a command or view "${id}"${extensionIds.length ? `: they are ${extensionIds.join(', ')}` : ''}` }]
    if (!COMMAND.has(id) && !isAddedId(id)) return [{ level: 'warn', at: `.${id}`, problem: `no command is called "${id}": they are ${COMMANDS.map((c) => c.id).join(', ')}, or an extension's <cap>/<name>` }]
    if (value === null || typeof value === 'string') return typeof value === 'string' && typeof parse(value) === 'string' ? [{ level: 'fail', at: `.${id}`, problem: parse(value) as string }] : []
    if (!Array.isArray(value)) return [{ level: 'fail', at: `.${id}`, problem: 'takes a chord, a list of chords or null' }]
    return value.flatMap((chord, n) => {
      const parsed = parse(chord)
      return typeof parsed === 'string' ? [{ level: 'fail' as const, at: `.${id}[${n}]`, problem: parsed }] : []
    })
  })
  if (shape.some((p) => p.level === 'fail')) return shape
  const written = overrides as Record<string, string | string[] | null>
  const keys = keymapOf(written)
  const added = Object.entries(written).filter(([id]) => extensionIds.includes(id)).map(([id, value]) => ({ id, scope: 'global' as const, chords: asList(value).map((t) => textOf(parse(t) as Chord)) }))
  const bound = [...COMMANDS.map((c) => ({ id: c.id, scope: c.scope, chords: keys[c.id] })), ...added].flatMap((c) =>
    c.chords.map((text) => ({ id: c.id, text, focus: reach(c.scope, parse(text) as Chord) })),
  )
  const pairs = (same: (a: string, b: string) => boolean) =>
    bound.flatMap((a, i) => bound.slice(i + 1).filter((b) => b.id !== a.id && same(a.text, b.text) && a.focus.some((f) => b.focus.includes(f))).map((b) => [a, b] as const))
  const at = (a: { id: string }, b: { id: string }) => (Object.hasOwn(written, a.id) ? [a.id, b.id] : [b.id, a.id])
  return [
    ...shape,
    ...pairs((a, b) => a === b).map(([a, b]): KeysProblem => {
      const [id, other] = at(a, b)
      return { level: 'fail', at: `.${id}`, problem: `${a.text} is bound to ${other} as well, where both may fire: rebind ${other} too, or set it to null` }
    }),
    ...pairs(sameOnUs).map(([a, b]): KeysProblem => {
      const [id, other] = at(a, b)
      return { level: 'warn', at: `.${id}`, problem: `${a.text} and ${b.text} (${other}) are one key on a US layout, where only the command listed first in the keymap runs` }
    }),
  ]
}

/** The key and Shift that type each character on a US layout. */
const US_SHIFTED: Record<string, string> = {
  '!': 'Digit1', '@': 'Digit2', '#': 'Digit3', $: 'Digit4', '%': 'Digit5', '^': 'Digit6', '&': 'Digit7', '*': 'Digit8', '(': 'Digit9', ')': 'Digit0',
  _: 'Minus', '+': 'Equal', '{': 'BracketLeft', '}': 'BracketRight', '|': 'Backslash', ':': 'Semicolon', '"': 'Quote', '~': 'Backquote', '<': 'Comma', '>': 'Period', '?': 'Slash',
}
const US_PLAIN: Record<string, string> = {
  '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', '`': 'Backquote', ',': 'Comma', '.': 'Period', '/': 'Slash',
}

/** Whether a character chord and a key chord press the same key on a US layout: the check can't know the user's. */
const sameOnUs = (a: string, b: string): boolean => {
  const [x, y] = [parse(a) as Chord, parse(b) as Chord]
  const [char, code] = x.char && y.code ? [x, y] : y.char && x.code ? [y, x] : []
  if (!char || !code) return false
  const shift = US_SHIFTED[char.char!] === code.code! ? true : US_PLAIN[char.char!] === code.code! ? false : undefined
  return shift !== undefined && code.mods.has('Shift') === shift && MODIFIERS.every((m) => m === 'Shift' || char.mods.has(m) === code.mods.has(m))
}

const asList = (value: string | string[] | null): string[] => (value === null ? [] : typeof value === 'string' ? [value] : value)

/** Each command's chords: the defaults, those the config's `keys` names replaced. Ids no command has are left out. */
export const keymapOf = (overrides: Record<string, string | string[] | null>): Keys =>
  Object.fromEntries(COMMANDS.map((c) => [c.id, (Object.hasOwn(overrides, c.id) ? asList(overrides[c.id]) : c.chords).map((t) => textOf(parse(t) as Chord))]))

/** Whether `id` names an extension's command or view, `<cap>/<name>`, beside the keymap's own ids. */
export const isAddedId = (id: string): boolean => /^[a-z][a-z0-9]*(-[a-z0-9]+)*\/[a-z][a-z0-9.-]*$/.test(id)

/** An extension's command or view with the chords its manifest gives it by default. */
export type AddedDefaults = { cap: string; id: string; path: string; chords: string[] }

/** A default chord an extension's manifest gave that was dropped: `path` where the manifest gives it. */
export type DroppedKey = { cap: string; path: string; problem: string }

/**
 * The chords of extensions' commands and views (D5): each the config's `keys` for its id when set there, which always
 * wins, else its manifest's defaults. A default is dropped where it would fire with a chord the keymap binds, one a
 * renderer keeps for itself (`keeps`, its `renderer.json`), one the config set for another extension, or another
 * extension's default, the two then both dropped, so load order never decides. Every chord of an extension is global.
 */
export const addedKeys = (
  added: AddedDefaults[],
  written: Record<string, string | string[] | null>,
  core: Keys,
  keeps: readonly string[],
): { keys: Keys; dropped: DroppedKey[] } => {
  const canonical = (t: string) => textOf(parse(t) as Chord)
  const set = added.filter((a) => Object.hasOwn(written, a.id))
  const fromConfig = Object.fromEntries(set.map((a) => [a.id, asList(written[a.id]).map(canonical)]))
  const taken = [
    ...COMMANDS.flatMap((c) => (core[c.id] ?? []).map((text) => ({ by: `the keymap's ${c.id}`, text, focus: reach(c.scope, parse(text) as Chord) }))),
    ...keeps.filter((t) => !chordProblem(t)).map((t) => ({ by: 'a renderer, which keeps it', text: canonical(t), focus: ['page', 'terminal', 'field'] as Focus[] })),
    ...set.flatMap((a) => fromConfig[a.id].map((text) => ({ by: `${a.id}, as the config's keys set it`, text, focus: reach('global', parse(text) as Chord) }))),
  ]
  const defaults = added.filter((a) => !Object.hasOwn(written, a.id)).flatMap((a) => a.chords.map((t) => ({ a, text: canonical(t), focus: reach('global', parse(canonical(t)) as Chord) })))
  const meets = (x: { text: string; focus: Focus[] }, y: { text: string; focus: Focus[] }) => x.text === y.text && x.focus.some((f) => y.focus.includes(f))
  const dropped: DroppedKey[] = []
  const kept = defaults.filter((d) => {
    const core = taken.find((t) => meets(t, d))
    const other = defaults.find((o) => o.a.cap !== d.a.cap && meets(o, d))
    const by = core?.by ?? (other && `${other.a.id}'s default`)
    if (by) dropped.push({ cap: d.a.cap, path: d.a.path, problem: `${d.text}, ${d.a.id}'s default, is dropped: ${by} has it. Set keys."${d.a.id}" in the config to bind it` })
    return !by
  })
  const keys = Object.fromEntries(added.map((a) => [a.id, fromConfig[a.id] ?? kept.filter((d) => d.a === a).map((d) => d.text)]))
  return { keys, dropped }
}

/** The command an extension's chord runs, `<cap>/<name>`, for a key press with `focus` where it is, by `keys`. */
export const addedCommandOf = (keys: Keys, e: KeyPress, focus: Focus): string | undefined =>
  Object.keys(keys).find((id) => isAddedId(id) && keys[id].some((text) => {
    const chord = parse(text) as Chord
    return reach('global', chord).includes(focus) && matches(chord, e)
  }))

/** Every command at its default chords. */
export const DEFAULT_KEYS: Keys = keymapOf({})

/** The parts of a keydown a chord depends on. */
export type KeyPress = { code: string; key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }

const HELD: Record<Modifier, keyof KeyPress> = { Ctrl: 'ctrlKey', Alt: 'altKey', Shift: 'shiftKey', Meta: 'metaKey' }

const matches = (c: Chord, e: KeyPress): boolean =>
  (c.char ? e.key === c.char : e.code === c.code) && MODIFIERS.every((m) => (c.char && m === 'Shift') || c.mods.has(m) === e[HELD[m]])

const firstOf = (commands: readonly Command[], keys: Keys, e: KeyPress, focus: Focus): string | undefined =>
  commands.find((c) => keys[c.id]?.some((text) => {
    const chord = parse(text) as Chord
    return reach(c.scope, chord).includes(focus) && matches(chord, e)
  }))?.id

/** A keydown's first target as read here: an element of any realm, so a frame's element passes too. */
type Target = { isContentEditable?: boolean; tagName?: string }

/**
 * Whether the key press `e` went to something that takes typing: a text field, a select, or editable content such as
 * an element's contenteditable surface. The composed path's first target is the element itself even inside a shadow
 * root, where `target` and `document.activeElement` are only its host. A renderer matches such a key as `field`.
 * @since 2.59
 */
export const typedInto = (e: { composedPath(): unknown[] }): boolean => {
  const el = e.composedPath()[0] as Target | undefined
  return Boolean(el?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName ?? ''))
}

/** The command a key press runs with `focus` where it is, by `keys` (`board.keys`). */
export const commandOf = (keys: Keys, e: KeyPress, focus: Focus): string | undefined => firstOf(COMMANDS, keys, e, focus)

const GLOBAL_COMMANDS = COMMANDS.filter((c) => c.scope === 'global')

/**
 * The command a key pressed in a framed page runs: a global one alone, so no frame starts a session or types into a
 * terminal. `focus` is `field` when the key's target took typing, `page` otherwise.
 */
export const frameCommandOf = (keys: Keys, e: KeyPress, focus: Exclude<Focus, 'terminal'>): string | undefined => firstOf(GLOBAL_COMMANDS, keys, e, focus)

const KEY_LABEL: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Enter: '⏎', Tab: '⇥', Backspace: '⌫', Delete: '⌦', Space: 'Space',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/',
}
const MOD_LABEL: Record<Modifier, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' }

/** A chord as a Mac names it: `⌥↓`, `⌘B`, `Esc`. */
export const chordLabel = (text: string): string => {
  const c = parse(text) as Chord
  const key = c.char ?? KEY_LABEL[c.code!] ?? c.code!.replace(/^(Key|Digit)/, '')
  return MODIFIERS.filter((m) => c.mods.has(m)).map((m) => MOD_LABEL[m]).join('') + key
}

/** A command's chords as a Mac names them, ` · ` between: what a tooltip or a key cap shows. Empty when unbound. */
export const keysLabel = (keys: Keys, id: string): string => (keys[id] ?? []).map(chordLabel).join(' · ')

const ARIA_MOD: Record<Modifier, string> = { Ctrl: 'Control', Alt: 'Alt', Shift: 'Shift', Meta: 'Meta' }
const ARIA_KEY: Record<string, string> = { Space: 'Space', ...Object.fromEntries(Object.entries(KEY_LABEL).filter(([code]) => !/^(Arrow|Escape|Enter|Tab|Backspace|Delete|Space)/.test(code))) }

/** A command's chords as `aria-keyshortcuts` takes them: `Alt+ArrowDown Meta+B`. */
export const keyshortcuts = (keys: Keys, id: string): string =>
  (keys[id] ?? [])
    .map((text) => {
      const c = parse(text) as Chord
      const key = c.char ?? ARIA_KEY[c.code!] ?? c.code!.replace(/^(Key|Digit)/, '')
      return [...MODIFIERS.filter((m) => c.mods.has(m)).map((m) => ARIA_MOD[m]), key].join('+')
    })
    .join(' ')

const isPlain = (text: string): boolean => {
  const { mods } = parse(text) as Chord
  return !mods.has('Alt') && !mods.has('Ctrl') && !mods.has('Meta')
}

/** Where a command's chords work, in words: a global chord without ⌥, ⌃ or ⌘ is typing in a terminal or a field. */
const whereOf = (c: Pick<Command, 'scope'>, chords: string[]): string => {
  if (c.scope === 'terminal') return 'in a terminal'
  if (c.scope === 'field') return 'in a text field'
  const plain = chords.filter(isPlain)
  if (!plain.length) return 'anywhere, a terminal too'
  if (plain.length === chords.length) return 'outside a terminal or a text field'
  return `${plain.map(chordLabel).join(' and ')} outside a terminal or a text field`
}

/**
 * A command's chords as a tip names them, saying where a global chord without ⌥, ⌃ or ⌘ fires: `⌘B`, `Esc outside a
 * terminal or a text field`, `⌥J · N, N outside a terminal or a text field`. Empty when unbound.
 */
export const keysHint = (keys: Keys, id: string): string => {
  const chords = keys[id] ?? []
  const c = COMMAND.get(id) ?? (isAddedId(id) ? { scope: 'global' as const } : undefined)
  if (!c || c.scope !== 'global' || !chords.some(isPlain)) return keysLabel(keys, id)
  return `${keysLabel(keys, id)}${chords.every(isPlain) ? ' ' : ', '}${whereOf(c, chords)}`
}

/** A row of the keys sheet: `pane`, whether it opens a tab. */
type SheetRow = { group: string; pane: boolean; html: string }

const rowHtml = (scoped: Pick<Command, 'scope' | 'does'>, chords: string[]) =>
  `<span class="chords">${chords.map((t) => `<kbd>${esc(chordLabel(t))}</kbd>`).join(' ')}</span><span>${esc(scoped.does)} <small>· ${esc(whereOf(scoped, chords))}</small></span>`

const commandRows = (keys: Keys): SheetRow[] =>
  COMMANDS.filter((c) => chordsOf(keys, c.id).length).map((c) => ({ group: c.group, pane: 'pane' in c, html: rowHtml(c, chordsOf(keys, c.id)) }))

/** Rows as a sheet, each group headed by an `<h3>`, in the order they first appear. Rows are pairs of spans for a two-column grid, the chords' `.chords`. */
const sheetHtml = (rows: SheetRow[]): string =>
  [...new Set(rows.map((r) => r.group))].map((group) => `<h3 class="eyebrow">${esc(group)}</h3>${rows.filter((r) => r.group === group).map((r) => r.html).join('')}`).join('')

/** The keymap's keys as a sheet, grouped, each row a command's chords and what it does with where it works; unbound commands are left out. */
export const keymapSheetHtml = (keys: Keys): string => sheetHtml(commandRows(keys))

/** The keymap's sheet with a row for each of `panes` the keymap has none for, after its own panes: `panes` from `panesOf`. @since 1.159 */
export const paneSheetHtml = (keys: Keys, panes: readonly BoardPane[]): string => {
  const rows = commandRows(keys)
  const added = panes.filter((p) => !p.name && keys[p.command]?.length).map((p): SheetRow => ({ group: 'Panes', pane: true, html: rowHtml({ scope: 'global', does: p.does }, keys[p.command]) }))
  return sheetHtml(rows.toSpliced(rows.findLastIndex((r) => r.pane) + 1, 0, ...added))
}
