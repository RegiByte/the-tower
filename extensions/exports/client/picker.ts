import '/lib-ui/choice.js'
import '/lib-ui/combobox.js'
import '/lib-ui/picker.js'
import { markdownCss, markdownHtml } from '/lib/markdown.js'
import '/lib-ui/menu.js'
import type { Board, Subject, directSubject, threadSubject } from '/lib/board.js'
import type { Tower } from '/lib/client.js'
import { palettes, type } from '/lib/design.js'
import { choiceHtml, comboboxHtml, pickable, type PickOption, type ComboboxOption } from '/lib/elements.js'
import { loop, timers } from '/lib/machine.js'
import { copyText, ICON, runtimeIcon, morphPanel, type CommandKit, type Mount } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { rowsOf } from '../history.ts'
import { keptName, picker, runsOf, tally, PARTS, type Asset, type Assets, type Bundle, type Load, type Loads, type Online, type Left, type BundleRequest, type Format, type Look, type Part, type Picker, type PickerEvent, type PickerEffect, type Ledger, type Source } from './selection.ts'

type Rows = ReturnType<typeof rowsOf>
type Index = { worker: string; session: string; callsign: string; digest: string; rows: Rows }
type MessageTarget = ReturnType<typeof threadSubject | typeof directSubject>
type Target = { kind: 'card'; value: { id: string } }
  | { kind: 'conversation'; value: { card: string; id: string } }

/** A file shown by the worker, or a kept item, as `exports/documents` lists it. */
type Document = {
  handle: string
  kind: 'markdown' | 'image' | 'text' | 'html' | 'other'
  mediaType: string
  name: string
  where: string
  titles: string[]
  showings: { n: number; at: number }[]
  state: 'current' | 'changed' | 'missing' | 'unreadable'
  problem?: string
  selectable: boolean
  thumbnail?: string
  kept?: { project: string; collection: string; id: string; tag: string; by?: string }
}

/** The pills' words, in the order of `PARTS`, and the parts that travel at first. */
const LABELS: Record<Part, string> = { prompts: 'Prompts', words: 'Words', answers: 'Answers', peers: 'Runtime sends', tools: 'Tools', timing: 'Timing', shown: 'Shown' }
const FIRST: Part[] = ['prompts', 'words', 'answers']
/** Each format's name on its buttons, and the type its file is saved with. */
const FORMAT: Record<Format, { name: string; type: string }> = {
  markdown: { name: 'Markdown', type: 'text/markdown;charset=utf-8' },
  html: { name: 'HTML', type: 'text/html;charset=utf-8' },
  zip: { name: 'ZIP', type: 'application/zip' },
}

/** A size as the picker says it, to a tenth of the unit. */
const sizeOf = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** A ZIP's request as the `exports/zip` read's query: every value a string, a field left out absent. */
const zipQuery = (input: BundleRequest & { seal?: string; at: number }) =>
  new URLSearchParams(Object.entries(input).flatMap(([name, value]) => (value === undefined ? [] : [[name, Array.isArray(value) ? value.join(" ") : String(value)]]))).toString()


/** Whether the viewer chooses with a finger, where no Shift key makes a run. */
const TOUCH = matchMedia('(pointer: coarse)').matches
/** Whether a save goes to the share sheet, which holds Save to Files among the apps: on a touch screen that shares files. */
const SHARES = TOUCH && typeof navigator.canShare === 'function'

/** Where `tower.store` keeps the format the viewer last chose, which the picker opens in. */
const FORMAT_KEY = 'exports.format'

/**
 * The design tokens an HTML export takes, named as the design's variables are: the palette's colours, its shadows left
 * out, and the faces.
 */
const TOKENS = [...Object.entries(palettes.light).filter(([, value]) => CSS.supports('color', value)).map(([name]) => name), ...Object.keys(type)]
  .map((name) => name.replace(/[A-Z0-9]/g, (c) => '-' + c.toLowerCase()))
/** The page's look as it draws now: the scheme drawn, each token's computed value, and the zone and locale its times are read in. */
const lookOf = (scheme: Look['scheme']): Look => {
  const css = getComputedStyle(document.documentElement)
  const tokens = Object.fromEntries(TOKENS.map((name) => [name, css.getPropertyValue('--' + name).trim()]).filter(([, value]) => value))
  const { timeZone, locale } = Intl.DateTimeFormat().resolvedOptions()
  return { scheme, tokens, zone: timeZone, locale }
}

const style = `
.export-picker {
  container: export-picker / inline-size;
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-s);
  font-size: var(--fs-s);
  & [hidden] { display: none !important; }
  & button { font: inherit; }
  & .quiet { border: 0; background: none; color: var(--accent); cursor: pointer; padding: var(--sp-2xs) var(--sp-xs); text-decoration: underline; text-underline-offset: 2px; }
  & .docs { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; gap: var(--sp-xs); }
  & .shelf { min-height: 0; display: flex; flex-direction: column; gap: var(--sp-xs); }
  & .fold { display: inline-flex; align-items: center; gap: var(--sp-xs); border: 0; background: none; padding: var(--sp-2xs) 0; color: var(--muted); font-size: var(--fs-xs); font-weight: 700; cursor: pointer; }
  & .fold .icon { rotate: -90deg; }
  & .fold[aria-expanded=true] .icon { rotate: 0deg; }
  & .fold:hover { color: var(--ink); }
  & .docs header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: var(--sp-s); }
  & .docs .note { color: var(--muted); }
  & .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: var(--sp-xs); min-height: 0; max-height: 18rem; grid-auto-rows: max-content; overflow-y: auto; scrollbar-width: thin; }
  & .cards:empty { display: none; }
  & .card { min-width: 0; display: grid; grid-template-columns: 2rem minmax(0, 1fr) auto; grid-template-rows: auto auto; column-gap: var(--sp-s); align-items: center; text-align: start; padding: var(--sp-xs) var(--sp-s); border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel); color: var(--ink); cursor: pointer; }
  & .card[aria-pressed=true] { border-color: var(--accent); background: color-mix(in oklab, var(--accent) 18%, var(--panel)); }
  & .card:disabled { cursor: default; }
  & .card.outside { cursor: default; grid-template-rows: auto auto auto; }
  & .card.outside :is(.thumb, strong) { opacity: .6; }
  & .card .adds { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: var(--sp-2xs); padding-top: var(--sp-2xs); }
  & .card .adds button { border: 1px solid var(--line-strong); border-radius: var(--radius-pill); background: none; color: var(--ink); cursor: pointer; padding: 0 var(--sp-s); min-height: 24px; font-size: var(--fs-xs); }
  @media (pointer: coarse) { & .card .adds button { min-height: 32px; } }
  & .card .adds button:hover { background: var(--hover); }
  & .card:disabled :is(.thumb, strong) { opacity: .6; }
  & .card .thumb { grid-row: 1 / 3; width: 2rem; height: 2rem; display: grid; place-items: center; border-radius: var(--radius-s); background: var(--panel-2); overflow: hidden; color: var(--muted); }
  & .card .thumb img { width: 100%; height: 100%; object-fit: cover; }
  & .card .thumb .icon { width: 16px; height: 16px; }
  & .card strong, & .card small { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .card small { grid-column: 2 / 4; color: var(--muted); font-size: var(--fs-xs); }
  & .badge { font-size: var(--fs-xs); padding: 0 var(--sp-xs); border-radius: var(--radius-s); background: var(--panel-2); color: var(--muted); white-space: nowrap; }
  & .badge.changed { color: var(--working-text); }
  & .badge:is(.missing, .unreadable) { color: var(--broken-text); }
  & .preview header { display: flex; align-items: center; gap: var(--sp-s); }
  & .preview header h3 { margin: 0; font-size: var(--fs-xs); color: var(--muted); font-weight: 700; flex: 1; }
  & .preview pre { flex: 1 1 8rem; min-height: 8rem; margin: 0; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-s) var(--sp-m); border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); color: var(--ink); font: var(--fs-xs)/1.5 var(--mono); }
  & .preview :is(.read, pre, iframe)[aria-busy=true] { opacity: .6; }
  & .preview[data-refused] :is(.read, pre, iframe) { opacity: .4; }
  & .refusal { padding: var(--sp-xs) var(--sp-s); border-radius: var(--radius-control); border: 1px solid var(--broken-text); color: var(--broken-text); }
  & .preview iframe { flex: 1 1 8rem; min-height: 8rem; width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); }
  & .doc { display: flex; flex-direction: column; min-width: 0; }
  & .doc .images { display: flex; flex-wrap: wrap; gap: var(--sp-xs); align-items: center; padding: var(--sp-2xs) var(--sp-s); color: var(--muted); font-size: var(--fs-xs); }
  & .doc .images .gone { color: var(--broken-text); }
  & .doc .images .info { color: var(--muted); }
  & .doc .images button { border: 1px solid var(--line-strong); border-radius: var(--radius-pill); background: none; color: var(--ink); cursor: pointer; padding: 0 var(--sp-s); min-height: 24px; font-size: var(--fs-xs); }
  & .doc .images button[aria-pressed=true] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  & .doc .images button:disabled { opacity: .5; cursor: default; }
  @media (pointer: coarse) { & .doc .images button { min-height: 32px; } }
  & .panes { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 39%) minmax(0, 1fr); gap: var(--sp-m); }
  & .pick, & .ledger, & .read { overflow: auto; overflow-wrap: anywhere; padding: var(--sp-xs); }
  & .preview { display: contents; }
  & .panes { grid-template-rows: auto auto auto minmax(0, 1fr); row-gap: var(--sp-xs); }
  & .panes tower-picker { grid-area: 1 / 1 / 2 / -1; margin-bottom: var(--sp-xs); }
  & .pick { grid-area: 2 / 1 / -1 / 2; }
  & .preview > header { grid-area: 2 / 2; }
  & input[name=title] { grid-area: 3 / 2; }
  & .preview > :is(.read,pre,iframe) { grid-area: 4 / 2; min-height: 0; max-height: 100%; }
  & .read { font-size: var(--fs-m); }
  & .xp-head { display: none; }
  & input[name=title] { text-overflow: ellipsis; }
  & .read > h1:first-child { display: none; }
  & .read :is(h3,h4) { font: 650 var(--fs-m)/1.4 var(--ui); margin-bottom: var(--sp-xs); }
  & .read p { margin-top: var(--sp-xs); }
  & input[name=title]::placeholder { color: var(--ink); opacity: 1; }
  & input[name=title][data-empty]::placeholder { color: var(--muted); }
  & input[name=title] { width: 100%; min-width: 0; padding: var(--sp-xs); background: transparent; border: none; color: inherit; font: 700 var(--fs-l)/1.4 var(--ui); }
  & tower-picker { display: block; background: var(--panel-2); border-radius: var(--radius-control); padding: var(--sp-xs); }
  & :where(.xp-row,.xp-bar,footer,.xp-item) { display: flex; align-items: center; gap: var(--sp-xs); }
  & :is(.xp-bar,.xp-row) { flex-wrap: wrap; padding-block: var(--sp-2xs); }
  & :is(.xp-row,.xp-item):hover { background: var(--hover); }
  & .xp-row:has([aria-current=true]) { background: var(--selected-fill); }
  & .xp-row { border-radius: var(--radius-control); }
  & :is(.xp-row,.xp-bar) button { border: 0; background: none; cursor: pointer; color: var(--accent); padding: var(--sp-xs); }
  & .xp-row [data-select] { color: inherit; min-width: 0; display: flex; gap: var(--sp-xs); align-items: center; flex: 1; }
  & .xp-row strong, & .xp-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: start; }
  & .xp-row strong, & .xp-item div, & .xp-bar > span, & .summary { flex: 1; min-width: 0; }
  & .xp-item { padding: var(--sp-xs); cursor: pointer; }
  & .xp-item span { display: block; }
  & input[type=checkbox] { accent-color: var(--primary); }
  & input[type=number] { width: 4.5em; }
  & :is(time,small,.xp-bar > span,.summary) { color: var(--muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  & .xp-options { display: grid; gap: var(--sp-xs); padding: var(--sp-s); }
  & .xp-options label { display: flex; align-items: center; gap: var(--sp-xs); }
  & .xp-details { margin-top: var(--sp-s); }
  & footer, & .ledger { border-top: 1px solid var(--line); padding-top: var(--sp-s); }
  & footer { flex-wrap: wrap; }
  & .summary { overflow-wrap: anywhere; min-width: min(100%, 16rem); }
  & .summary strong { color: var(--ink); }
  & .ledger { max-height: 30%; }
  & .ledger p { margin: var(--sp-xs) 0; }
  & .ledger label { margin-inline-end: var(--sp-m); }
  & .switch { display: none; }
  & button:hover:not(:disabled, .primary, .secondary, [aria-pressed=true]) { background-color: var(--hover); color: var(--ink); }
  & button:disabled { opacity: .55; }
  & .problem:empty { display: none; }
  & .problem { color: var(--broken-text); }
  @media (hover:hover) { & .xp-row:not(:hover,:focus-within) [data-more] { opacity: 0; } }
  @media (pointer:coarse) { & :is(footer button, [data-more], [data-remove], tower-choice [data-slot="segmented-control-item"]) { min-height: 44px; min-width: 44px; } }
}
@container export-picker (width < 44rem) {
  .export-picker {
    & .panes { display: flex; flex-direction: column; }
    & .switch, & .xp-head { display: block; }
    & .preview > header { order: 1; }
    & input[name=title] { order: 2; }
    & .preview > :is(.read,pre,iframe) { order: 3; flex: 1; }
    & .pick { flex: 1; }
    &:not([data-preview]) input[name=title] { display: none; }
    &:not([data-preview]) .preview, &[data-preview] .pick { display: none; }
    & .summary { flex-basis: 100%; }
    & footer { display: grid; grid-template-columns: 1fr auto; }
    & footer > :is(.summary,tower-choice) { grid-column: 1 / -1; }
    & footer > button { justify-self: end; min-height: 44px; }
    & footer > .primary { grid-column: 2; }
    & .format-hint { display: none; }
  }
}
${markdownCss}
`
const excerpt = (s: string, size: number) => {
  const flat = s.replace(/\s+/g, ' ').trim()
  return flat.length > size ? flat.slice(0, size - 1) + '…' : flat
}
/**
 * Markdown read as plain words, for a line that shows a glimpse of it: fences, table rules, markers and emphasis gone.
 * Emphasis is taken only at word edges, so names, globs and operators stay; `__name__` with no space inside is a
 * Python name, never emphasis.
 */
const plainText = (markdown: string) =>
  markdown
    .replace(/^[ \t]*(```|~~~).*$/gm, '')
    .replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/gm, '')
    .replace(/^[ \t]*\|(.*?)\|?[ \t]*$/gm, (_, cells: string) => cells.split('|').map((c) => c.trim()).filter(Boolean).join(' · '))
    .replace(/^[ \t]*(?:#{1,6}|[-*+]|\d+[.)]|>)[ \t]+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(?<=^|[\s(\["'])(\*\*|__|\*|_)(?=[^\s*_])((?:(?!\1).)+?)(?<=[^\s*_])\1(?=$|[\s)\].,;:!?"'])(?!\.\w)/gm, (match, mark: string, words: string) => (mark === '__' && !/\s/.test(words) ? match : words))
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

const IMAGE = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.5" cy="6" r="1.3"/><path d="m2 12 4-4 3 3 2-2 3 3"/></svg>'
const documentIcon = (d: Document) => (d.kind === 'html' ? ICON.page : d.kind === 'image' ? IMAGE : ICON.doc)

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const titleOf = (d: Document) => d.titles.find((t) => !/[\\/]/.test(t)) ?? d.name
/** The turns that showed a document, each once, in order. */
const turnsOf = (d: Document) => [...new Set(d.showings.map((s) => s.n))]
/** `turn 4`, or `turns 3, 6`. */
const turnsWord = (ns: number[]) => `${ns.length === 1 ? 'turn' : 'turns'} ${ns.join(', ')}`
/** Where a document was shown, or a kept item kept, said as the card says it. */
const shownIn = (d: Document) => (d.kept ? `kept in ${d.kept.collection} as ${d.kept.tag}` : `shown ${d.showings.length}× · ${turnsWord(turnsOf(d))}`)

/** The project the core's reads name a tower-wide collection by. */
const TOWER_WIDE = '_tower'

/** The floors whose kept items can be added, and the tower-wide collections when there are any, as the chooser offers them. */
const floorsOf = (board: Board) => [
  ...board.floors.map((f) => ({ value: f.id, label: f.name })),
  ...(board.collections.length ? [{ value: TOWER_WIDE, label: 'Tower-wide' }] : []),
]

/** A floor's kept items as the chooser lists them: by collection, each by its title when read, else its tag. */
const keptOptions = (board: Board, floor: string, titles: ReadonlyMap<string, string>): ComboboxOption[] => {
  const collections = floor === TOWER_WIDE ? board.collections : board.floors.find((f) => f.id === floor)?.collections ?? []
  return collections.filter((c) => c.items.length).map((c) => ({
    type: 'group', label: c.label,
    items: c.items.map((i) => {
      const name = keptName({ project: floor, collection: c.id, id: i.id })
      return { value: name, label: titles.get(name) ?? i.tag, keywords: [i.tag, i.id] }
    }),
  }))
}
const BADGE = { current: 'Current copy', changed: 'Changed since shown', missing: 'Missing', unreadable: 'Can’t be read' }

/**
 * A browsed document none of whose showings is in the chosen turns, which adding one of them would make choosable: it
 * can't be chosen, so it is no button, and each turn that showed it is a button that adds that turn.
 */
const outsideCardHtml = (d: Document) => {
  const thumb = d.thumbnail && d.state !== 'missing' ? `<img src="${esc(d.thumbnail)}" alt="" loading="lazy">` : documentIcon(d)
  const title = titleOf(d)
  const turns = turnsOf(d)
  return `<div class="card outside" data-outside="${esc(d.handle)}" role="group" aria-label="${esc(`${title}, shown in ${turnsWord(turns)}, outside the chosen turns`)}" title="${esc(d.where)}">` +
    `<span class="thumb">${thumb}</span><strong>${esc(title)}</strong><span class="badge">Not in these turns</span>` +
    `<small>Shown in ${turnsWord(turns)}</small>` +
    `<span class="adds">${turns.map((n) => `<button type="button" data-add="${n}" aria-label="Add turn ${n} to the chosen turns">Add turn ${n}</button>`).join('')}</span></div>`
}

const cardHtml = (d: Document, chosen: boolean) => {
  const thumb = d.thumbnail && d.state !== 'missing' ? `<img src="${esc(d.thumbnail)}" alt="" loading="lazy">` : documentIcon(d)
  const title = titleOf(d)
  const unsupported = (d.state === 'current' || d.state === 'changed') && !d.selectable
  const badge = unsupported ? `<span class="badge">Can’t export yet</span>` : `<span class="badge ${d.state}">${BADGE[d.state]}</span>`
  return `<button type="button" class="card" data-doc="${esc(d.handle)}" aria-pressed="${chosen}"${d.selectable ? '' : ' disabled'} title="${esc(d.problem ?? d.where)}">` +
    `<span class="thumb">${thumb}</span><strong>${esc(title)}</strong>${badge}<small>${esc(d.problem ?? (d.where !== d.name ? `${d.where} · ${shownIn(d)}` : shownIn(d)))}</small></button>`
}

/** Why an image of a report can't go along, by its state. */
const UNAVAILABLE: Record<Exclude<Asset['state'], 'available'>, string> = {
  missing: 'missing',
  refused: 'drawn as a placeholder',
  remote: 'on the web, not included',
  outside: 'outside the report’s folder',
}

/** Why a file a page loads doesn't go along, by its state: one on the web loads online when the page is opened from a ZIP. */
const PAGE_UNAVAILABLE: Record<Exclude<Asset['state'], 'available'>, string> = {
  missing: 'missing',
  refused: 'the tower won’t read it',
  remote: 'loads online',
  outside: 'outside the page’s folder',
}

/** What a reason says of a file that doesn't go along: its words, and whether the page loses it (else it is information: a page's file elsewhere). */
type Missed = { why: string; lost: boolean }

/** A report's image that can't go along, by its state. */
const reportMissed = (a: Asset): Missed => ({ why: UNAVAILABLE[a.state as keyof typeof UNAVAILABLE], lost: true })

/** A page's file that can't go along in a ZIP: a path from the root names the address the page was shown at. */
const zipMissed = (a: Asset): Missed => ({
  why: a.reason ?? (a.state === 'outside' && a.ref.startsWith('/') ? 'a path from the tower’s root, not carried' : PAGE_UNAVAILABLE[a.state as keyof typeof PAGE_UNAVAILABLE]),
  lost: a.state !== 'remote',
})

/** The tower's own files an HTML export carries into a page that names them. */
const CARRIED_FROM_TOWER = new Set(['/design.css'])

/**
 * A page's file that can't go along in an HTML export: one elsewhere loads online when the export lists it so (`online`,
 * the page's addresses it loads), else nothing; none for the tower's files it carries.
 */
const htmlMissed = (online: readonly string[]) => (a: Asset): Missed | undefined =>
  a.state === 'outside' && CARRIED_FROM_TOWER.has(a.ref.replace(/[?#].*$/, '')) ? undefined
    : a.state === 'remote' ? { why: online.includes(a.ref) ? 'loads online' : 'loads nothing in this file', lost: false } : zipMissed(a)

/** Why a page's files are off until Include is pressed, by why the tower left them. */
const LEFT: Record<Left[string]['reason'], (left: Left[string]) => string> = {
  'too-large': ({ limit }) => `Off: doesn’t fit in the ${limit / 1024 / 1024} MB an export carries in all`,
}

/**
 * A chosen report's images, or a chosen page's files, under its card, as the preview listed them: how many, each that
 * can't go along named with why (`missed` says it, and whether it is lost: a page's files elsewhere and what its scripts
 * load while running are drawn as information, not as a loss), and where the format takes them how much the rest hold
 * and a toggle that takes them along.
 */
const filesHtml = (d: Document, files: Asset[], loads: Load[], missed: (a: Asset) => Missed | undefined, takes: boolean, on: boolean, can: boolean, left?: Left[string]) => {
  const page = d.kind === 'html'
  const gone = [...Map.groupBy(files.filter((a) => a.state !== 'available').flatMap((a) => {
    const m = missed(a)
    return m ? [{ a, m }] : []
  }), ({ m }) => `${m.lost} ${m.why}`)]
    .map(([, refs]) => `<span class="${refs[0].m.lost ? 'gone' : 'info'}">${esc(refs.map(({ a }) => a.ref).join(', '))} · ${esc(refs[0].m.why)}</span>`).join('')
  const running = loads.length
    ? `<span class="info" title="No export can carry what a script fetches or builds while it runs">Loads while running: ${esc(loads.map((l) => `${l.kind} in ${l.file === 'page' ? 'the page' : l.file}:${l.line}`).join(', '))}</span>`
    : ''
  const size = takes && can ? ` · ${sizeOf(files.reduce((sum, a) => sum + (a.state === 'available' ? a.size ?? 0 : 0), 0))}` : ''
  const toggle = takes
    ? `<button type="button" data-images="${esc(d.handle)}" aria-pressed="${on}" aria-label="Include the ${page ? 'files' : 'images'} of ${esc(titleOf(d))}"${can ? '' : ' disabled'}>Include</button>`
    : ''
  const carriable = files.filter((a) => a.state === 'available').length
  const count = page ? (carriable ? plural(carriable, 'file') : 'No files to carry') : plural(files.length, 'image')
  const off = takes && can && !on && left ? `<span class="gone">${esc(LEFT[left.reason](left))}</span>` : ''
  return `<div class="images"><span>${count}${size}</span>${gone}${running}${off}${toggle}</div>`
}

/**
 * Every link in the HTML preview that would leave its document loses its href, its title saying why, so nothing pressed
 * in the preview takes it elsewhere; a `#fragment` link, which moves between the export's sections, stays. Written into the
 * document, not heard: WebKit calls no listener inside a frame where nothing runs. A smaller rule than a document
 * frame's (`writeLinks` and `contain` in src/shared/view-frame.ts, which the tower serves no extension): the export is
 * the tower's own HTML, which holds no `<base>`, nested frame or SVG link, and whose policy lets nothing load.
 */
const keepLinksIn = (doc: globalThis.Document) => {
  for (const a of doc.querySelectorAll('a[href], area[href]')) {
    if (a.getAttribute('href')!.startsWith('#')) continue
    a.removeAttribute('href')
    a.setAttribute('title', 'Links open from the saved file, not the preview.')
  }
}

const html = `<style>${style}</style>
  <div class="xp-head">
    <div class="switch">${choiceHtml({ label: 'Show', value: 'contents', options: [{ value: 'contents', label: 'Contents' }, { value: 'preview', label: 'Preview' }] })}</div>
  </div>
  <tower-menu id="xp-menu" data-owned="children"></tower-menu>
  <div class="panes">
  <input name="title" aria-label="Export title" placeholder="Export title">
  <tower-picker data-owned="children" label="Add a source" placeholder="Add a worker, thread or conversation" title="Add a worker, thread or private conversation"></tower-picker>
  <section class="pick" aria-label="Sources">
    <div class="xp-list"></div>
    <div class="xp-details"></div>
    <section class="docs" aria-label="Documents">
      <header><button type="button" class="fold" name="fold" aria-expanded="false" aria-controls="xp-docs"></button><button type="button" class="quiet" name="browse">Browse all shown by this worker</button><button type="button" class="quiet" name="adding" aria-expanded="false">Add from a collection…</button></header>
      <div class="shelf" id="xp-docs" hidden><div class="adding" role="group" aria-label="Add from a collection" hidden></div><div class="cards"></div><span class="note"></span></div>
    </section>

  </section>
  <section class="preview" aria-label="What is written">
    <header><h3 class="label"></h3>${choiceHtml({ label: 'Preview', value: 'read', options: [{ value: 'read', label: 'Read' }, { value: 'source', label: 'Source' }] })}</header>
    <div class="read md" tabindex="0"></div>
    <pre tabindex="0"></pre>
    <iframe sandbox="allow-same-origin" title="Preview of the HTML export" hidden></iframe>
  </section>
  </div>
  <div role="status" class="problem"></div>
  <div class="refusal" role="alert" hidden></div>
  <section class="ledger" aria-label="What leaves the tower" hidden>
    <div class="report"></div>
    <label><input type="checkbox" name="paths"> Write full paths for carried and shown files</label>
    <label><input type="checkbox" name="attribution" checked> Include attribution</label>
  </section>
  <footer>
    <div class="summary"><strong>Leaves the tower</strong> <span></span> <button class="quiet" name="review" aria-expanded="false">Review all</button></div>
    <small class="format-hint"></small>
    ${choiceHtml({ label: 'Format', value: 'markdown', options: [{ value: 'markdown', label: 'Markdown' }, { value: 'html', label: 'HTML' }, { value: 'zip', label: 'ZIP' }] })}
    <button class="secondary" name="copy">Copy</button><button class="primary" name="save"></button>
  </footer>`

type Entry = Source<Document>
const summaryOf = (l: Ledger) => {
  const sum = (key: 'turns' | 'messages' | 'private' | 'omitted') => l.sources.reduce((n, s) => n + s[key], 0)
  const sites = new Set(l.documents.flatMap(d => d.sites))
  const paths = new Set(l.sources.flatMap(s => s.paths))
  const files = l.documents.filter(d => d.carried).length
  return [
    sum('private') && plural(sum('private'), 'private message'),
    sites.size && `Loads from ${plural(sites.size, 'site')} when opened`,
    paths.size && plural(paths.size, 'possible local path'),
    sum('turns') && plural(sum('turns'), 'turn'), sum('messages') > sum('private') && plural(sum('messages'), 'message'),
    sum('omitted') && `${sum('omitted')} omitted`, files && plural(files, 'file'), l.attribution?.user ? 'your name' : l.attribution && 'attribution', sizeOf(l.bytes)
  ].filter(Boolean).join(' · ')
}

const reportOf = (l: Ledger) => [
  ...l.sources.filter(s => s.private).map(s => `<p><strong>${plural(s.private, 'private message')} · ${esc(s.label)}</strong></p>`),
  ...l.sources.map(s => {
    const counts = [
      s.turns && plural(s.turns, 'turn'),
      s.tools && plural(s.tools, 'tool'),
      s.messages && `${plural(s.messages, 'message')} (${sizeOf(s.messageBytes)}${s.private ? ', ' + s.private + ' private' : ''})`,
      s.omitted && `${s.omitted} omitted`,
      s.participants.length && `${plural(s.participants.length, 'participant')} · ${s.participants.join(', ')}`,
    ]
    return `<p><strong>${esc(s.label)}</strong> · ${esc(s.categories.join(', '))} · ${esc(counts.filter(Boolean).join(' · '))}
      ${s.paths.length ? `<br>Possible local paths · ${esc(s.paths.join(', '))}` : ''}
      ${s.shortenedPaths.length ? `<br>${plural(s.shortenedPaths.length, 'path')} written as file names` : ''}</p>`
  }),
  ...l.documents.filter(d => d.carried).map(d => `<p><strong>${esc(d.name)}</strong> · ${d.attachment ? 'attachment · ' : ''}${esc(d.kind)} · ${esc(d.sources.map(i => l.sources[i].label).join(', '))} · ${d.bytes === undefined ? 'included' : sizeOf(d.bytes)}
    ${d.sites.length ? ` · Reaches ${esc(d.sites.join(', '))} when opened` : ''}</p>`),
  l.attribution ? `<div>${markdownHtml(l.attribution.line)}Time zone · ${esc(l.attribution.zone)}</div>` : '<p>Attribution stays in the tower.</p>',
  ...l.documents.filter(d => !d.carried).map(d => `<p>${esc(d.name)} · file contents stay in the tower.</p>`),
].join('')

/** A worker's turns, as `exports/turns` lists them. */
const readTurns = (tower: Tower, session: string) => tower.call('exports/turns' as never, { session } as never) as Promise<Index>

/** What the picker opens with: `picked`, the numbers of the turns chosen first. */
type Options = { worker?: string; conversation?: string; picked?: number[] }

export function openPicker({ target, kit }: { target: Target | MessageTarget; kit: CommandKit }) {
  if (target.kind === 'thread' || target.kind === 'direct') return kit.display(target, { view: 'exports/picker' })
  const options = target.kind === 'card' ? { worker: target.value.id } : { worker: target.value.card, conversation: target.value.id }
  kit.display('board', { view: 'exports/picker', options })
}

/**
 * `exports/picker` over the page: a message source or turns to choose from, what travels, the preview and the format, then
 * Copy or Save. Its options name the turns chosen first, and choose them again when handed while it is open.
 */
export const mount: Mount = async (host, { tower, board: first, subject, options }) => {
  const on = (subject.kind === 'board' ? { kind: 'card', value: { id: (options as Options).worker } } : subject) as MessageTarget | { kind: 'card'; value: { id: string } }
  const session = on.kind === 'thread' ? `m${on.value.root}` : on.kind === 'direct' ? `@user,@${on.value.worker}` : on.value.id
  const root = host.appendChild(document.createElement('div'))
  root.className = 'export-picker'
  const [remembered, { last }] = await Promise.all([
    tower.store.get(FORMAT_KEY), tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts'),
  ])
  root.innerHTML = html
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const button = (name: string) => $<HTMLButtonElement>(`button[name="${name}"]`)
  const problem = $('.problem')
  const refusal = $('.refusal')
  const text = $('pre')
  const frame = $<HTMLIFrameElement>('iframe')
  const search = root.querySelector('tower-picker')!
  const menu = root.querySelector('tower-menu')!
  const title = $<HTMLInputElement>('[name=title]')
  const steps = picker<Document>()
  const format = $('footer tower-choice')
  let board = first
  const current = () => machine.state().sources.find(r => r.key === machine.state().active)
  const change = (sources: Entry[], active = machine.state().active) => machine.dispatch({ type: 'sources', sources, active })
  const patch = (r: Entry, fields: Partial<Entry>) => change(machine.state().sources.map(row => row === r ? { ...row, ...fields } : row))
  const threads = (q: string) => tower.get(`messaging/threads?limit=${Number.MAX_SAFE_INTEGER}&q=${encodeURIComponent(q)}` as 'messaging/threads')
  const thread = async (n: string) => {
    const page = (after: number) => tower.get(`messaging/thread/${n}?after=${after}&limit=500` as 'messaging/thread/<m>')
    const first = await page(0)
    let chunk = first.messages
    const messages = [...chunk]
    while (chunk.length === 500) {
      chunk = (await page(chunk.at(-1)!.n)).messages
      messages.push(...chunk)
    }
    return { ...first, messages }
  }
  const archives = () => Promise.all(board.floors.filter(f => f.archived).map(f => tower.get(`archive/${f.id}` as 'archive/<project>')))
  const conversations = async () => {
    const all = await threads('')
    const roots = all.threads.filter(t => t.home.startsWith('inbox:'))
    const names = new Map(roots.flatMap(t => t.participants.map(p => [p.w, p.name] as const)))
    names.set('user', 'You')
    const byRoot = new Map(roots.map(t => [t.root, t]))
    const pairs = new Map<string, { id: string; label: string; size: number; lastAt: string }>()
    // Only peers reached by the root form a pair. Later replies can add participants.
    for (let i = 0; i < roots.length; i += 700) {
      const ids = roots.slice(i, i + 700).map(t => t.root).join(',')
      const { locations } = await tower.get(`messaging/locations?ids=${ids}` as 'messaging/locations')
      for (const { root, home, peers } of locations) {
        const { size, lastAt } = byRoot.get(root)!
        const owner = home.slice(6)
        for (const peer of peers) {
          const pair = [owner, peer].sort()
          const id = pair.join(',')
          if (pair[1] === 'user') pair.reverse()
          const previous = pairs.get(id)
          pairs.set(id, {
            id, label: pair.map(w => names.get(w)).join(' and '),
            size: (previous?.size ?? 0) + size, lastAt: previous?.lastAt ?? lastAt,
          })
        }
      }
    }
    const direct = [...pairs.values()].map(({ id, label, size, lastAt }) => ({
      id, label, hint: plural(size, 'message') + ' · ' + new Date(lastAt).toLocaleDateString(),
    }))
    return { all, direct }
  }
  let nearby: ReturnType<typeof conversations> | undefined
  let past: ReturnType<typeof archives> | undefined
  search.search = async q => {
    const history = past ??= archives()
    const current = nearby ??= conversations()
    history.catch(() => { if (past === history) past = undefined })
    current.catch(() => { if (nearby === current) nearby = undefined })
    const [archive, { all, direct }, result] = await Promise.all([history, current, q ? threads(q) : undefined])
    return pickable(q, { board, now: Date.now(), archive: archive.flat(), threads: result ?? all, nearby: all, direct, kinds: ['thread','worker','direct'] })
  }
  const readDocs = async (r: Entry) => {
    const find = () => machine.state().sources.find(x => x.added === r.added)
    try {
      const { documents } = await tower.call('exports/documents' as never, { session: r.session, digest: r.digest, ...(r.added.length && { documents: r.added.join(',') }) } as never) as { documents: Document[] }
      const row = find()
      if (!row) return
      const added = documents.filter(d => d.kept && r.added.includes(keptName(d.kept)) && !row.documents.some(x => x.handle === d.handle))
      patch(row, { documents, documentsProblem: undefined, picks: new Set([...row.picks, ...added.map(d => d.handle)]) })
    } catch (err) {
      const row = find()
      if (row) patch(row, { documentsProblem: (err as Error).message })
    }
  }
  const selection = (rows: Entry['rows'], initial?: Options) =>
    new Set(rows.filter(t => initial?.conversation ? t.conversation === initial.conversation : !initial?.picked || initial.picked.includes(t.n)).map(t => t.n))
  const load = async (r: Entry) => {
    // A new addition gets its own empty rows array, retained across option changes until the read completes.
    const pending = () => machine.state().sources.find(x => x.rows === r.rows && x.loading)
    try {
      let loaded: Entry = { ...r, loading: false }
      if (r.kind === 'worker') {
        const index = await readTurns(tower, r.session)
        const row = pending()
        if (!row) return
        loaded = { ...loaded, key: 'worker:' + index.worker, label: index.callsign, runtime: r.runtime ?? board.floors.flatMap(f => f.cards).find(c => c.id === r.session)?.runtime, digest: index.digest, rows: index.rows, picked: selection(index.rows, row.initial), initial: undefined }
      } else if (r.kind === 'thread') {
        const { messages, names, home } = await thread(r.session.slice(1))
        loaded = { ...loaded, label: messages[0].text.split(/\r?\n/)[0] || 'Thread ' + r.key, home: names[home] ?? home, letters: messages, picked: new Set(messages.map(m => m.n)) }
      } else {
        const [worker, peer] = r.session.split(',')
        const query = new URLSearchParams({ worker, with: peer, after: '0', limit: '1' })
        const { messages } = await tower.get(`messaging/activity?${query}` as 'messaging/activity')
        const m = messages[0]
        if (!m) throw new Error('No direct messages between these participants.')
        loaded = { ...loaded, letters: [m], label: r.label === r.session ? 'You and ' + (m.author.w === 'user' ? m.reached.find(p => p.w === peer.slice(1))!.name : m.author.name) : r.label }
      }
      const row = pending()
      if (!row) return
      change(machine.state().sources.map(x => x === row ? loaded : x), current() === row ? loaded.key : machine.state().active)
      if (r.kind === 'worker') void readDocs(loaded)
    } catch (err) {
      const row = pending()
      if (row) patch(row, { loading: false, error: (err as Error).message })
    }
  }
  type Choice = { initial?: Options; runtime?: string; key: string; session: string; label: string; kind: Entry['kind'] }
  const add = (choices: Choice[]) => {
    const sources = machine.state().sources
    const fresh: Entry[] = choices.filter(c => !sources.some(r => r.key === c.key)).map(c => ({
      ...c, loading: true, rows: [], letters: [], picked: new Set(), include: new Set(FIRST), mail: new Set(),
      documents: [], picks: new Set(), added: [], browsing: false, shelf: false,
    }))
    if (!fresh.length) return
    change([...sources, ...fresh], fresh.at(-1)!.key)
    fresh.forEach(r => void load(r))
  }
  const remove = (key: string) => {
    const rows = machine.state().sources
    const i = rows.findIndex(r => r.key === key)
    const rest = rows.filter(r => r.key !== key)
    change(rest, (rest[i] ?? rest.at(-1))?.key ?? '')
  }
  search.addEventListener('pick', e => {
    const detail = (e as CustomEvent<{ add: PickOption[]; remove: PickOption[] }>).detail
    detail.remove.forEach(o => remove(o.key))
    add(detail.add.map(o => ({ key: o.key, label: o.label, runtime: o.kind === 'worker' ? o.runtime : undefined, kind: o.kind as Entry['kind'], session: o.kind === 'worker' ? o.session : o.kind === 'thread' ? o.key : '@' + o.id.split(',').join(',@') })))
  })
  const machine = loop<Picker<Document>, PickerEvent<Document>, PickerEffect<Document>>({
    state: {
      sources: [], active: '', title: '', full: false, images: new Set(), alone: new Set(), format: remembered === 'html' || remembered === 'zip' ? remembered : 'markdown', attributed: true, source: false, preview: { t: 'idle' },
    },
    handlers: steps.handlers,
    execute: {
      ...timers(),
      draw: () => draw(),
      fetchPreview: ({ key, request }, dispatch) => {
        tower.call(`exports/${request.format === 'zip' ? 'bundle' : request.format}` as never, request.input as never).then(
          (reply) => {
            const { ledger, text, seal, at, assets, loads, online, included, left, filename, files, size } = reply as { ledger: Ledger; text: string; seal?: string; at: number; assets: Assets; loads: Loads; online?: Online; included?: string[]; left?: Left } & Bundle
            dispatch({ type: 'previewed', ledger, key, text, assets, loads, online: online ?? {}, included: included ?? [], left: left ?? {}, seal, at, ...(request.format === 'zip' && { bundle: { filename, files, size } }) })
          },
          (err: Error) => dispatch({ type: 'previewFailed', key, message: err.message }))
      },
      remember: ({ format }) => void tower.store.set(FORMAT_KEY, format),
      fetchDocuments: () => machine.state().sources.filter(r => r.digest).forEach(r => void readDocs(r)),
      save: ({ key, request, seal, at }, dispatch) => {
        const failed = (err: Error & { code?: string }) => dispatch({ type: 'saveFailed', key, code: err.code, message: err.message })
        if (request.format === 'zip') {
          tower.blob(`exports/zip?${zipQuery({ ...request.input, seal, at })}`).then((bytes) => dispatch({ type: 'savedBundle', key, bytes }), failed)
          return
        }
        tower.call(`exports/${request.format}` as never, { ...request.input, seal, at } as never).then(
          (reply) => {
            const { text, filename } = reply as { text: string; filename: string }
            dispatch({ type: 'saved', key, text, filename })
          },
          failed)
      },
      /**
       * Runs once the save's round trip has checked the text against the preview, outside the press's user activation:
       * Chrome, WebKit (Tower.app's download delegate included) and iOS Safari download a blob link clicked from script
       * without one, so the check can sit between the press and the file. The share sheet needs the press's activation,
       * which lapses a few seconds after it: a file it refuses for that waits for another press (`held`), and one the
       * viewer dismisses is no failure.
       */
      download: ({ key, format, filename, body }, dispatch) => {
        const file = new File([body], filename, { type: FORMAT[format].type })
        if (SHARES && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file] }).catch((err: Error) => {
            if (err.name === 'NotAllowedError') dispatch({ type: 'held', key, format, filename, body })
            else if (err.name !== 'AbortError') dispatch({ type: 'shareFailed', message: err.message })
          })
          return
        }
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([body], { type: FORMAT[format].type }))
        link.download = filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
      },
    },
  })

  /** The text the frame's document was made from, whose address is revoked when another replaces it or the picker closes. */
  let framedText: string | undefined
  frame.addEventListener('load', () => keepLinksIn(frame.contentDocument!))

  const count = (r: Entry) => r.loading ? 'Reading…' : r.error ? 'Unavailable' : r.kind === 'direct' ? 'Private' :
    `${r.picked.size} of ${plural(r.kind === 'worker' ? r.rows.length : r.letters.length, r.kind === 'worker' ? 'turn' : 'message')}`
  const listHtml = (sources: Entry[]) => sources.length < 2 ? '' : `<div class="xp-bar"><span>${sources.length} sources · in reading order</span><button data-sort>By time</button></div>` +
    sources.map((r, i) => `<div class="xp-row">
      <button data-select="${i}" aria-current="${r === current()}" title="${esc(r.label)}" aria-label="${r.kind === 'thread' ? esc(r.key) + ', ' : ''}${esc(r.label)}, ${count(r)}">
      ${i+1} ${r.kind === 'thread' ? ICON.thread + '<code>' + esc(r.key) + '</code>' : r.kind === 'worker' ? r.runtime ? runtimeIcon(r.runtime) : ICON.person : ICON.lock}
      <strong>${esc(r.label)} <small>${esc(r.home ?? '')}</small></strong><small>${count(r)}</small></button>
      <button data-more="${i}" aria-label="More for ${esc(r.kind === 'thread' ? r.key : r.label)}">⋯</button></div>`).join('')

  const expanded = new Set<string>()
  const optionsOpen = new Set<string>()
  const details = (r: Entry, state: Picker<Document>) => {
    const worker = r.kind === 'worker'
    const counts = tally(steps.chosenTurns(r))
    const messages = !worker || r.mail.has('messages')
    const opts: [string, string, boolean][] = []
    if (worker) {
      for (const k of PARTS) opts.push([k, LABELS[k] + ' · ' + counts[k], r.include.has(k)])
      opts.push(['messages', 'Messages', messages])
    }
    if (messages) {
      if (worker) opts.push(['dms','Direct messages · private',r.mail.has('dms')])
      opts.push(['attachments','Attachments',r.mail.has('attachments')])
      if (state.format === 'zip') opts.push(['artifacts','Linked documents',r.mail.has('artifacts')])
    }
    const remove = state.sources.length === 1 ? '<button data-remove>Remove</button>' : ''
    const name = r.kind === 'thread' && r.home ? r.key + ', from ' + r.home : r.label
    const head = remove ? `<div class="xp-bar"><span><strong>${esc(name)}</strong> · ${count(r)}</span>${remove}</div>` : ''
    if (r.loading || r.error) return head + esc(r.error ? r.error + ' Save goes without this source.' : '')
    const open = expanded.has(r.key)
    const long = r.rows.length > 20
    const limit = open ? Infinity : long ? 0 : 6
    const rows = worker ? r.rows : r.kind === 'thread' ? r.letters : []
    const runs = runsOf(r.picked)
    const travel = opts.filter(([k,,yes]) => yes && (!(PARTS as readonly string[]).includes(k) || counts[k as Part])).map(([,label]) => label.split(' · ')[0])
    const summary = worker ? travel.map((label, i) => i ? label.toLowerCase() : label).join(', ')
      : [r.kind === 'thread' ? 'Held at ' + clock(Date.parse(r.letters.at(-1)!.at)) : 'Whole private conversation', ['messages', ...travel].join(', ').toLowerCase()].join(' · ')
    return head + `<div class="xp-bar"><span>${summary}</span>
      <button data-options aria-expanded="${optionsOpen.has(r.key)}">What travels</button></div>
      ${optionsOpen.has(r.key) ? `<div class="xp-options">${opts.map(([k,label,on]) => `<label><input type="checkbox" data-option="${k}" ${on ? 'checked' : ''}>${label}</label>`).join('')}</div>` : ''}
      ${r.newer?.length ? `<button data-new>Include ${plural(r.newer.length,'new message')}</button>` : ''}
      ${rows.length ? `<div class="xp-bar">${long ? `Turns <input type="number" min="1" max="${rows.length}" aria-label="First turn" value="${runs[0]?.first ?? 1}"> to <input type="number" min="1" max="${rows.length}" aria-label="Last turn" value="${runs.at(-1)?.last ?? rows.length}"><button data-range>Apply</button>` : ''}
      <button data-all>All</button><button data-clear>Clear</button></div>` : worker ? 'No saved turns. Add another source.' : ''}
      ${rows.slice(0,limit).map(t => {
        const prompt = 'prompt' in t ? t.prompt : t.author.name
        const answer = 'prompt' in t ? t.answer ?? '' : t.text
        return `<label class="xp-item"><input type="checkbox" data-item="${t.n}" ${r.picked.has(t.n) ? 'checked' : ''}>
          <div><span title="${esc(prompt)}">${esc(prompt)}</span><small><span title="${esc(answer)}">${esc(excerpt(plainText(answer),120))}</span></small></div>
          <time>${clock('startedAt' in t ? t.startedAt : Date.parse(t.at))} · ${worker ? '#' : 'm'}${t.n}</time></label>`
      }).join('')}
      ${rows.length > (long ? 0 : 6) ? `<button data-expand aria-expanded="${open}">${open ? 'Show fewer' : long ? 'One by one' : plural(rows.length - 6, worker ? 'more turn' : 'more message')}</button>` : ''}`
  }

  let focusSave = true
  let drawn: string | undefined
  function draw() {
    if (!root.isConnected) return
    const state = machine.state()
    const { preview, sources } = state
    const r = current()
    const keys = JSON.stringify(sources.map(x => x.key))
    if (search.getAttribute('chosen') !== keys) search.setAttribute('chosen', keys)
    morphPanel($('.xp-list'), listHtml(sources))
    morphPanel($('.xp-details'), r ? details(r, state) : 'Search, or paste thread numbers, to add a source.')
    for (const box of root.querySelectorAll<HTMLInputElement>('.xp-details input[type=checkbox]')) box.checked = box.defaultChecked
    $('.docs').hidden = r?.kind !== 'worker'
    if (r?.kind === 'worker') {

      const docs = steps.offered(r)
      const imaged = new Set(steps.imaged(state).map((d) => d.handle))
      const assets = steps.assetsOf(state)
      const loads = steps.loadsOf(state)
      const online = steps.onlineOf(state)
      const going = new Set(steps.selected(r).map((d) => d.handle))
      morphPanel($('.cards'), docs.map((d) => {
        if (!steps.inTurns(r, d) && d.selectable) return outsideCardHtml(d)
        const card = cardHtml(d, d.selectable && r.picks.has(d.handle))
        const files = going.has(d.handle) ? assets[d.handle] : undefined
        const running = going.has(d.handle) ? loads[d.handle] : undefined
        if (!files && !running) return card
        const missed = d.kind !== 'html' ? reportMissed : state.format === 'html' ? htmlMissed(online[d.handle] ?? []) : zipMissed
        return `<div class="doc">${card}${filesHtml(d, files ?? [], running ?? [], missed, steps.takesFiles(state.format, d), imaged.has(d.handle), steps.imageable(files), steps.leftOf(state)[d.handle])}</div>`
      }).join(''))
      const kept = docs.filter((d) => d.kept).length
      $('.docs .note').textContent = r.documentsProblem ?? (docs.length ? '' : r.browsing ? 'This worker showed and kept no documents.' : 'No documents were shown in these turns, and none kept.')
      button('browse').textContent = r.browsing ? 'Only those shown in these turns' : 'Browse all shown by this worker'
      const fold = button('fold')
      fold.innerHTML = !docs.length ? `${ICON.caret}Documents` : `${ICON.caret}Documents · ${docs.length - kept} shown${r.browsing ? ' by this worker' : ''}${kept ? ` · ${kept} kept` : ''} · ${going.size} chosen`
      fold.setAttribute('aria-expanded', String(r.shelf))
      $('.shelf').hidden = !r.shelf
      button('browse').hidden = !r.shelf
      button('adding').hidden = !r.shelf
    }
    const name = FORMAT[state.format].name
    format.setAttribute('value', state.format)
    const ready = preview.t === 'ready'
    const reason = ready ? '' : steps.emptyThread(state) ? 'Choose a message in each thread or remove the empty thread.' : preview.t === 'refused' ? 'Resolve the preview error first.' : preview.t === 'idle' && !sources.some(x => x.loading) ? 'Choose a source and content to export.' : 'Counting what leaves…'
    const empty = sources.length === 0
    title.toggleAttribute('data-empty', empty)
    const summary = empty ? 'Nothing yet' : ready ? summaryOf(preview.ledger) : reason
    const line = $('.summary span')
    if (line.textContent !== summary) {
      line.setAttribute('aria-live', ready ? 'polite' : 'off')
      line.textContent = summary
    }
    if (ready) {
      title.placeholder = preview.ledger.title
      title.title = preview.ledger.title
      morphPanel($('.report'), reportOf(preview.ledger))
    } else {
      $('.report').textContent = reason
      if (preview.t === 'idle') {
        title.placeholder = 'Export title'
        title.title = ''
      }
    }
    $('.format-hint').textContent = state.format === 'markdown' ? 'Markdown names images' : state.format === 'html' ? 'Images inline' : 'Images in assets/'
    button('copy').disabled = !ready
    button('copy').hidden = state.format === 'zip'
    button('save').title = button('copy').title = reason
    const held = heldNow()
    button('save').disabled = !ready || !!state.saving
    if (focusSave && ready) {
      focusSave = false
      if (!root.contains(document.activeElement)) button('save').focus()
    }
    const skipped = sources.filter(x => !steps.spec(x)).length
    button('save').textContent = held ? `Share ${held.filename}` : state.saving ? 'Writing…' : `${SHARES ? 'Share' : 'Save'} ${name}${ready && skipped ? ' without ' + skipped : ''}`
    const shown = preview.t === 'idle' || preview.t === 'closed' ? undefined : preview.text
    const framed = state.format === 'html' && !state.source && shown !== undefined
    frame.hidden = !framed
    const read = $('.read')
    const busy = preview.t === 'stale' || preview.t === 'fetching'
    for (const surface of [read, text, frame]) surface.setAttribute('aria-busy', String(busy))
    read.hidden = framed || state.source || shown === undefined
    text.hidden = empty || framed || !read.hidden
    if (!read.hidden && drawn !== shown) {
      read.innerHTML = markdownHtml(shown!)
      drawn = shown
    }
    if (shown === undefined) text.textContent = reason
    else if (framed) {
      if (framedText !== shown) {
        if (frame.src) URL.revokeObjectURL(frame.src)
        frame.src = URL.createObjectURL(new Blob([shown], { type: FORMAT.html.type }))
        framedText = shown
      }
    } else if (text.textContent !== shown) text.textContent = shown
    const notice = preview.t === 'ready' || preview.t === 'stale' || preview.t === 'fetching' ? preview.notice : undefined
    problem.textContent = preview.t === 'refused' ? '' : (state.saveProblem ?? notice ?? '')
    /** A refused request writes nothing: the text still shown is the last one written, dimmed and said to be so. */
    const stale = preview.t === 'refused' && shown !== undefined
    $('.preview').toggleAttribute('data-refused', stale)
    const pages = state.format === 'html' && steps.travelling(state).some((d) => d.kind === 'html')
    $('.preview .label').textContent = stale ? 'Preview · last good, not what would be written' : state.format === 'zip' ? 'Preview · session.md, exactly as written'
      : pages ? 'Preview · exactly what is written · scripts run in the saved file' : 'Preview · exactly what is written'
    refusal.hidden = preview.t !== 'refused'
    if (preview.t === 'refused' && refusal.dataset.message !== preview.message) {
      refusal.dataset.message = preview.message
      refusal.textContent = preview.message
      refusal.insertAdjacentHTML('beforeend', ' <button type="button" class="quiet" name="retry">Try again</button>')
    }
  }

  const toggle = <T,>(set: Set<T>, key: T) => {
    const next = new Set(set)
    if (!next.delete(key)) next.add(key)
    return next
  }
  const focusRow = () => ($<HTMLElement>('[aria-current=true][data-select]') ?? $<HTMLElement>('[data-options]') ?? search.box).focus()
  const reorder = (i: number, action: string) => {
    const rows = [...machine.state().sources]
    if (action === 'remove') remove(rows[i].key)
    else {
      const j = i + (action === 'up' ? -1 : 1)
      if (!rows[j]) return
      const [moved] = rows.splice(i, 1)
      rows.splice(j, 0, moved)
      change(rows, moved.key)
    }
    focusRow()
  }
  let menuIndex = 0
  menu.addEventListener('action', e => reorder(menuIndex, (e as CustomEvent).detail.value))
  $('.xp-list').onclick = e => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    const rows = machine.state().sources
    const d = b.dataset
    if (d.sort !== undefined) {
      const at = (r: Entry) => r.rows[0]?.startedAt ?? (r.letters.length ? Date.parse(r.letters[0].at) : Infinity)
      change([...rows].sort((a,b) => at(a) - at(b)))
    } else if (d.select !== undefined) change(rows, rows[+d.select].key)
    else if (d.more !== undefined) {
      menuIndex = +d.more
      menu.items = [
        { value: 'up', label: 'Move up ⌥↑', disabled: !menuIndex },
        { value: 'down', label: 'Move down ⌥↓', disabled: menuIndex === rows.length - 1 },
        { value: 'remove', label: 'Remove ⌫' },
      ]
      void menu.openAt(d.more, b)
    }
  }
  $('.xp-list').onkeydown = e => {
    const i = (e.target as HTMLElement).dataset.select
    if (!i) return
    const action = e.key === 'Backspace' ? 'remove' : e.altKey && (e.key === 'ArrowUp' ? 'up' : e.key === 'ArrowDown' && 'down')
    if (!action) return
    e.preventDefault()
    reorder(+i, action)
  }
  $('.xp-details').onclick = e => {
    const d = (e.target as HTMLElement).dataset
    const r = current()
    if (!r) return
    const rows = r.kind === 'worker' ? r.rows : r.letters
    if (d.remove !== undefined) { remove(r.key); focusRow() }
    if (d.item) {
      const n = +d.item
      const picked = toggle(r.picked, n)
      if (e.shiftKey && r.anchor !== undefined) {
        for (const t of rows) if (t.n >= Math.min(n, r.anchor) && t.n <= Math.max(n, r.anchor)) picked.add(t.n)
      }
      patch(r, { picked, anchor: n })
    }
    if (d.option) {
      const key = d.option as Part
      patch(r, PARTS.includes(key) ? { include: toggle(r.include, key) } : { mail: toggle(r.mail, key) })
    }
    if (d.all !== undefined) patch(r, { picked: new Set(rows.map(t => t.n)) })
    if (d.clear !== undefined) patch(r, { picked: new Set() })
    if (d.range !== undefined) {
      const [a,b] = [...root.querySelectorAll<HTMLInputElement>('.xp-details input[type=number]')].map(x => x.valueAsNumber)
      if (a >= 1 && b <= rows.length && a <= b) patch(r, { picked: new Set(rows.filter(t => t.n >= a && t.n <= b).map(t => t.n)) })
      else problem.textContent = 'Choose a valid range in ascending order.'
    }
    if (d.new !== undefined && r.newer) patch(r, { letters: [...r.letters,...r.newer], picked: new Set([...r.picked,...r.newer.map(t => t.n)]), newer: undefined })
    const set = d.expand !== undefined ? expanded : d.options !== undefined ? optionsOpen : undefined
    if (set) {
      if (!set.delete(r.key)) set.add(r.key)
      draw()
    }
  }
  title.oninput = () => machine.dispatch({ type: 'title', value: title.value })
  button('review').onclick = () => {
    const ledger = $('.ledger')
    ledger.hidden = !ledger.hidden
    button('review').setAttribute('aria-expanded', String(!ledger.hidden))
    button('review').textContent = ledger.hidden ? 'Review all' : 'Close review'
  }
  $('[name=paths]').onchange = () => machine.dispatch({ type: 'paths' })
  $('[name=attribution]').onchange = () => machine.dispatch({ type: 'attribution' })
  $('.preview tower-choice').addEventListener('valuechange', () => machine.dispatch({ type: 'source' }))
  $('.switch tower-choice').addEventListener('valuechange', e => root.toggleAttribute('data-preview', (e as CustomEvent).detail.value === 'preview'))
  button('fold').onclick = () => patch(current()!, { shelf: !current()!.shelf })
  button('browse').onclick = () => patch(current()!, { browsing: !current()!.browsing })
  $('.cards').onclick = (e) => {
    const add = (e.target as Element).closest<HTMLElement>('[data-add]')
    if (add) {
      const handle = add.closest<HTMLElement>('[data-outside]')!.dataset.outside!
      patch(current()!, { picked: new Set([...current()!.picked, Number(add.dataset.add)]) })
      root.querySelector<HTMLElement>(`[data-doc="${CSS.escape(handle)}"]`)?.focus()
      return
    }
    const images = (e.target as Element).closest<HTMLElement>('[data-images]')
    if (images) {
      machine.dispatch({ type: 'images', handle: images.dataset.images! })
      root.querySelector<HTMLElement>(`[data-images="${CSS.escape(images.dataset.images!)}"]`)?.focus()
      return
    }
    const card = (e.target as Element).closest<HTMLElement>('[data-doc]')
    if (!card) return
    const handle = card.dataset.doc!
    patch(current()!, { picks: toggle(current()!.picks, handle) })
    root.querySelector<HTMLElement>(`[data-doc="${CSS.escape(handle)}"]`)?.focus()
  }
  /**
   * The chooser of a kept item from anywhere in the tower: a floor, the worker's at first, then one of its items, which
   * joins the documents chosen. The board it lists is the one the page has now; titles are read per floor as it opens.
   */
  const adding = $('.adding')
  const titles = new Map<string, string>()
  let floor: string | undefined
  const drawChooser = () => {
    if (adding.hidden) return
    floor ??= board.floors.find((f) => f.cards.some((c) => c.id === session))?.id ?? board.floors[0]?.id ?? TOWER_WIDE
    const options = keptOptions(board, floor, titles)
    adding.innerHTML = choiceHtml({ label: 'Floor', value: floor, options: floorsOf(board) }) +
      comboboxHtml({ place: 'export', name: 'kept', label: 'Item from a collection', placeholder: 'Search collections…', empty: options.length ? 'No matching items' : 'These collections are empty', options })
  }
  const readTitles = async (on: string) => {
    const collections = on === TOWER_WIDE ? board.collections : board.floors.find((f) => f.id === on)?.collections ?? []
    await Promise.all(collections.filter((c) => c.items.length).map(async (c) => {
      const list = await tower.get(`titles/collection/${on}/${c.id}` as 'titles/collection/<project>/<collection>')
      for (const h of list) titles.set(keptName({ project: on, collection: c.id, id: h.id }), h.title)
    }))
    if (on === floor) drawChooser()
  }
  button('adding').onclick = () => {
    adding.hidden = !adding.hidden
    button('adding').setAttribute('aria-expanded', String(!adding.hidden))
    drawChooser()
    if (!adding.hidden && floor) readTitles(floor).catch((err: Error) => (problem.textContent = err.message))
  }
  adding.addEventListener('valuechange', (e) => {
    const { value } = (e as CustomEvent<{ value: string | null }>).detail
    if ((e.target as Element).localName === 'tower-choice') {
      floor = value!
      drawChooser()
      readTitles(floor).catch((err: Error) => (problem.textContent = err.message))
      return
    }
    if (value === null) return
    e.preventDefault()
    const row = current()!
    const listed = row.documents.find(d => d.kept && keptName(d.kept) === value)
    if (listed) patch(row, { picks: new Set([...row.picks, listed.handle]) })
    else {
      patch(row, { added: [...row.added, value] })
      void readDocs(current()!)
    }
  })
  button('copy').onclick = async () => {
    const preview = machine.state().preview
    if (preview.t !== 'ready') return
    try {
      await copyText(preview.text)
      problem.textContent = `${FORMAT[machine.state().format].name} copied`
    } catch (err) {
      problem.textContent = (err as Error).message
    }
  }
  /** The file the share sheet waits on a press for, while the preview is still the one it was saved from. */
  function heldNow() {
    const { held, preview } = machine.state()
    return held && preview.t === 'ready' && preview.key === held.key ? held : undefined
  }
  button('save').onclick = () => machine.dispatch({ type: heldNow() ? 'share' : 'save' })
  format.addEventListener('valuechange', (e) => machine.dispatch({ type: 'format', format: (e as CustomEvent<{ value: Format }>).detail.value }))
  /** The page's look is read as it opens and again whenever the viewer's appearance, the scheme or the themes change, so the HTML follows it. */
  const relook = () => machine.dispatch({ type: 'look', look: lookOf(tower.scheme()) })
  const looks = [tower.prefs.on(relook), tower.onScheme(relook), tower.onThemes(relook)]
  refusal.onclick = (e) => (e.target as Element).closest('[name="retry"]') && machine.dispatch({ type: 'retry' })

  relook()
  const key = on.kind === 'thread' ? session : on.kind === 'direct' ? 'direct:' + [on.value.worker, 'user'].sort().join(',') : 'worker:' + session
  if (session) add([{ initial: options as Options, key, session, kind: on.kind === 'card' ? 'worker' : on.kind, label: session }])
  else search.box.focus()
  const unwatch = tower.messaging(last, msg => {
    if (msg.t !== 'fact') return void (problem.textContent = msg.message)
    const f = msg.fact
    nearby = undefined
    if (f.t !== 'reply') return
    const row = machine.state().sources.find(r => r.key === 'm' + f.root)
    if (!row) return
    void thread(row.session.slice(1)).then(({ messages }) => {
      const r = machine.state().sources.find(x => x.key === row.key)
      if (!r || r.loading || r.error) return
      const newer = messages.slice(r.letters.length)
      if (newer.length > (r.newer?.length ?? 0)) patch(r, { newer })
    }, (err: Error) => { problem.textContent = err.message })
  })
  return {
    update(next: Board, _: Subject) { board = next },
    options(next: Record<string, unknown>) {
      const id = (next as Options).worker ?? session
      const row = machine.state().sources.find(r => r.session === id)
      if (!row) add([{ initial: next as Options, key: 'worker:' + id, session: id, kind: 'worker', label: id }])
      if (row) {
        const initial = next as Options
        const fields = row.loading ? { initial } : { picked: selection(row.rows, initial) }
        change(machine.state().sources.map(x => x === row ? { ...row, ...fields } : x), row.key)
      }
    },
    close() {
      machine.dispatch({ type: 'closed' })
      unwatch()
      for (const off of looks) off()
      if (frame.src) URL.revokeObjectURL(frame.src)
      root.remove()
    },
  }
}
