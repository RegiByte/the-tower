import '/lib-ui/choice.js'
import '/lib-ui/combobox.js'
import '/lib-ui/listbox.js'
import '/lib-ui/menu.js'
import type { Board, Subject, directSubject, threadSubject } from '/lib/board.js'
import type { Tower } from '/lib/client.js'
import { palettes, type } from '/lib/design.js'
import { choiceHtml, comboboxHtml, listboxHtml, type ComboboxOption, type ListboxEntry } from '/lib/elements.js'
import { mediaTypeOf } from '/lib/files.js'
import { loop, timers } from '/lib/machine.js'
import { copyText, ICON, morphPanel, type CommandKit, type Mount } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { rowsOf } from '../history.ts'
import { keptName, picker, runsOf, tally, PARTS, type Asset, type Assets, type Bundle, type Load, type Loads, type Online, type Left, type BundleRequest, type Format, type Look, type Part, type Picker, type PickerEvent, type PickerEffect, type Run } from './selection.ts'

type Rows = ReturnType<typeof rowsOf>
type Row = Rows[number]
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
  new URLSearchParams(Object.entries(input).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]))).toString()

/** A ZIP preview's contents, said before Save: its text, how many files go with it, and the archive's size. */
const contentsOf = (bundle: Bundle) => `session.md and ${plural(bundle.files.length - 1, 'file')} · ${sizeOf(bundle.size)}`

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
  --xp-gap: var(--sp-m);
  container: export-picker / inline-size;
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-s);
  font-size: var(--fs-s);
  & .panes { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: var(--sp-l); }
  & [hidden] { display: none !important; }
  & button { font: inherit; }
  & .panes:has(> .pick[hidden]) { grid-template-columns: minmax(0, 1fr); }
  & .pick, & .preview { min-height: 0; display: flex; flex-direction: column; gap: var(--sp-s); }
  & .tools { display: flex; flex-wrap: wrap; gap: var(--sp-xs); align-items: center; }
  & .tools button[aria-pressed=true] { background: var(--selected-fill); }
  & .tools button { padding: var(--sp-2xs) var(--sp-s); }
  & input[type=search], & input[name=target] { flex: 1 1 7rem; min-width: 0; background: var(--panel); color: var(--ink); border: 1px solid var(--line-strong); border-radius: var(--radius-control); padding: var(--sp-xs) var(--sp-s); }
  & .found { color: var(--muted); font-size: var(--fs-xs); }
  & .banner { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-s); padding: 0 var(--sp-s); border-radius: var(--radius-control); background: color-mix(in oklab, var(--accent) 12%, var(--panel)); }
  & .runs { display: flex; gap: var(--sp-xs); overflow: hidden; }
  & .runs[data-open] { height: auto; max-height: 6.5rem; flex-wrap: wrap; overflow-y: auto; }
  & .runs .more { flex: none; border: 1px solid var(--line-strong); border-radius: var(--radius-pill); background: none; color: var(--ink); cursor: pointer; padding: 0 var(--sp-s); height: var(--control); }
  & .presets { display: none; }
  & :is(.runs, .banner) { box-sizing: border-box; height: calc(var(--control) + var(--sp-xs)); flex: none; }
  & .runs { align-items: center; }
  & .runs .hint { color: var(--muted); font-size: var(--fs-xs); white-space: nowrap; }
  & .run { flex: none; min-width: 0; display: inline-flex; align-items: center; max-width: 22rem; border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--panel-2); }
  & .run button { border: 0; background: none; color: var(--ink); cursor: pointer; padding: 0 var(--sp-s); border-radius: var(--radius-pill); height: calc(var(--control) - 2px); }
  & .run .go { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .run .go small { color: var(--muted); }
  & .run .drop { padding-inline: var(--sp-xs); color: var(--muted); display: inline-grid; place-items: center; }
  & .run button:hover { color: var(--ink); background: var(--hover); }
  & tower-listbox { flex: 1; min-height: 8rem; border: 1px solid var(--line); border-radius: var(--radius-control); }
  & .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--sp-s); align-items: center; }
  & .who { justify-self: start; padding: 0 var(--sp-xs); border-radius: var(--radius-s); background: var(--panel-2); color: var(--ink); font-size: var(--fs-xs); font-weight: 700; line-height: 1.6; white-space: nowrap; }
  & .who.peer { background: var(--offered); color: var(--on-offered); }
  & .lines { display: grid; min-width: 0; }
  & .lines > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .lines strong { font-weight: 700; }
  & .lines .said { color: var(--muted); }
  & .lines .failed { color: var(--broken-text); display: inline-flex; gap: var(--sp-2xs); align-items: center; }
  & .lines .none { color: var(--muted); font-style: italic; }
  & .meta { display: flex; gap: var(--sp-s); align-items: center; color: var(--muted); font-size: var(--fs-xs); white-space: nowrap; }
  & .meta span { display: inline-flex; align-items: center; gap: 2px; }
  & .meta .n { color: var(--muted); font-variant-numeric: tabular-nums; }
  & .icon { width: 12px; height: 12px; flex: none; }
  & .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  & .travel { display: flex; flex-wrap: wrap; gap: var(--sp-xs); align-items: center; }
  & .travel h3 { flex-basis: 100%; }
  & .travel .credit { margin-inline-start: auto; }
  & .travel h3, & .docs h3 { margin: 0 var(--sp-xs) 0 0; font-size: var(--fs-xs); color: var(--muted); font-weight: 700; }
  & .pill { display: inline-flex; gap: var(--sp-2xs); align-items: center; padding: 0 var(--sp-s); min-height: var(--control); border: 1px solid var(--line-strong); border-radius: var(--radius-pill); background: none; color: var(--ink); cursor: pointer; }
  & .pill small { color: var(--muted); font-variant-numeric: tabular-nums; }
  & .pill[aria-pressed=true] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  & .pill[aria-pressed=true] small { color: inherit; }
  & .pill:disabled { opacity: .5; cursor: default; }
  & .quiet { border: 0; background: none; color: var(--accent); cursor: pointer; padding: var(--sp-2xs) var(--sp-xs); text-decoration: underline; text-underline-offset: 2px; }
  & .docs { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; gap: var(--sp-xs); }
  & .shelf { min-height: 0; display: flex; flex-direction: column; gap: var(--sp-xs); }
  & .fold { display: inline-flex; align-items: center; gap: var(--sp-xs); border: 0; background: none; padding: var(--sp-2xs) 0; color: var(--muted); font-size: var(--fs-xs); font-weight: 700; cursor: pointer; }
  & .fold .icon { transition: rotate .15s; rotate: -90deg; }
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
  & .preview pre { flex: 1 1 8rem; min-height: 8rem; margin: 0; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-s) var(--sp-m); border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); color: var(--ink); font: var(--fs-xs)/1.5 var(--mono); transition: opacity .15s; }
  & .preview :is(pre, iframe)[aria-busy=true] { opacity: .6; }
  & .preview[data-refused] :is(pre, iframe) { opacity: .4; }
  & .preview .refusal { padding: var(--sp-xs) var(--sp-s); border-radius: var(--radius-control); border: 1px solid var(--broken-text); color: var(--broken-text); }
  & .preview iframe { flex: 1 1 8rem; min-height: 8rem; width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); transition: opacity .15s; }
  & .preview header .pill { min-height: calc(var(--control) - 2px); font-size: var(--fs-xs); }
  & .preview footer tower-choice { flex: none; margin-inline-end: auto; }
  & .doc { display: flex; flex-direction: column; min-width: 0; }
  & .doc .images { display: flex; flex-wrap: wrap; gap: var(--sp-xs); align-items: center; padding: var(--sp-2xs) var(--sp-s); color: var(--muted); font-size: var(--fs-xs); }
  & .doc .images .gone { color: var(--broken-text); }
  & .doc .images .info { color: var(--muted); }
  & .doc .images button { border: 1px solid var(--line-strong); border-radius: var(--radius-pill); background: none; color: var(--ink); cursor: pointer; padding: 0 var(--sp-s); min-height: 24px; font-size: var(--fs-xs); }
  & .doc .images button[aria-pressed=true] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  & .doc .images button:disabled { opacity: .5; cursor: default; }
  @media (pointer: coarse) { & .doc .images button { min-height: 32px; } }
  & .preview .empty { color: var(--muted); font: var(--fs-s)/1.5 var(--ui); }
  & .preview footer { display: flex; align-items: center; gap: var(--sp-s); flex-wrap: wrap; }
  & .preview footer span { flex-basis: 100%; color: var(--muted); font-size: var(--fs-xs); }
  & .back { display: none; align-self: start; align-items: center; gap: var(--sp-2xs); }
  & .bar { display: none; }
  & .problem:empty { display: none; }
  & .problem { color: var(--broken-text); }
  & > .none { margin: 0; color: var(--muted); }
}
@container export-picker (width < 44rem) {
  .export-picker {
    & .panes { grid-template-columns: minmax(0, 1fr); }
    & :where(.pick:not([hidden])) + .preview { display: none; }
    & .meta > span:not(.n) { display: none; }
    & .preset { display: none; }
    & .presets { display: inline-flex; }
    & .bar { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-s); position: sticky; bottom: 0; padding: var(--sp-s) var(--sp-m); border-radius: var(--radius-control); background: var(--primary); color: var(--on-primary); border: 0; cursor: pointer; min-height: calc(var(--control) + var(--sp-s)); }
    & .bar:disabled { opacity: .6; cursor: default; }
    &[data-sheet] .preview { display: flex; position: absolute; inset: 0; z-index: 3; overflow-y: auto; padding-inline: var(--sp-s); background: var(--panel); }
    &[data-sheet] .preview :is(pre, iframe) { flex: 1 0 auto; min-height: 55vh; min-height: 55dvh; }
    &[data-sheet] .cards { max-height: 40vh; max-height: 40dvh; }
    &[data-sheet] .preview footer { position: sticky; bottom: 0; z-index: 1; margin-top: auto; padding-block: var(--sp-s) calc(var(--sp-s) + env(safe-area-inset-bottom)); background: var(--panel); border-top: 1px solid var(--line); }
    &[data-sheet] .preview footer button { flex: 1; }
    &[data-sheet] .preview footer tower-choice { flex-basis: 100%; margin: 0; }
    &[data-sheet] .docs { flex: none; }
    &[data-sheet] .back { display: inline-flex; }
  }
}`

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

/** What was shown, as an icon and the word for it: a page, an image, any other file, an address, a link. */
const SHOWN_KINDS = {
  page: { icon: ICON.page, one: 'page shown', many: 'pages shown' },
  image: { icon: IMAGE, one: 'image shown', many: 'images shown' },
  file: { icon: ICON.doc, one: 'file shown', many: 'files shown' },
  url: { icon: ICON.globe, one: 'address shown', many: 'addresses shown' },
  link: { icon: ICON.remote, one: 'link shown', many: 'links shown' },
}
const showingKind = (s: Row['showings'][number]): keyof typeof SHOWN_KINDS => {
  if (s.kind !== 'file') return s.kind
  const type = mediaTypeOf(s.target)
  return type === 'text/html' ? 'page' : type.startsWith('image/') ? 'image' : 'file'
}
/** A count drawn as its icon and number, its words read out in place of the icon. */
const countHtml = (icon: string, n: number, one: string, many: string) =>
  `<span title="${plural(n, one, many)}">${icon}${n}<span class="sr"> ${n === 1 ? one : many}, </span></span>`
const documentIcon = (d: Document) => (d.kind === 'html' ? ICON.page : d.kind === 'image' ? IMAGE : ICON.doc)

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const when = (at: number) => new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** A row's markup: who asked, the prompt and the answer each on a line, what it did and when. Read whole by a screen reader. */
const rowHtml = (row: Row) => {
  const said = row.failed
    ? `<span class="failed">${ICON.warn}Turn failed</span>`
    : row.answer === undefined ? '<span class="none">No answer recorded</span>' : `<span class="said">${esc(excerpt(plainText(row.answer), 200))}</span>`
  const shown = [...Map.groupBy(row.showings, showingKind)].map(([kind, items]) => {
    const { icon, one, many } = SHOWN_KINDS[kind]
    return countHtml(icon, items.length, one, many)
  }).join('')
  const tools = row.tools ? countHtml(ICON.shell, row.tools, 'tool call', 'tool calls') : ''
  const peers = row.sent ? countHtml(ICON.thread, row.sent, 'message sent', 'messages sent') : ''
  return `<span class="row"><span class="who${row.from ? ' peer' : ''}">${esc(row.from ?? 'You')}</span>` +
    `<span class="lines"><strong>${esc(excerpt(plainText(row.prompt), 200))}</strong>${said}</span>` +
    `<span class="meta">${tools}${peers}${shown}<time datetime="${new Date(row.startedAt).toISOString()}" title="${esc(new Date(row.startedAt).toLocaleString())}"><span class="sr">at </span>${clock(row.startedAt)}<span class="sr">, </span></time><span class="n"><span aria-hidden="true">#</span><span class="sr">turn </span>${row.n}</span></span></span>`
}

/** The timeline's entries: each conversation under a heading, then its turns. */
const entries = (rows: Rows): ListboxEntry[] => rows.flatMap((row, i): ListboxEntry[] => {
  const prev = rows[i - 1]
  const heading = !prev || prev.session !== row.session ? 'Session' : prev.conversation !== row.conversation ? 'Conversation' : ''
  const option = { value: String(row.n), label: row.prompt.slice(0, 80), html: rowHtml(row) }
  return heading ? [{ heading: `${heading} · ${when(row.startedAt)}` }, option] : [option]
})

const runHtml = (run: Run, rows: Rows) => {
  const count = run.last - run.first + 1
  const open = excerpt(plainText(rows[run.first - 1].prompt), 28)
  const words = count === 1 ? `“${esc(open)}”` : `“${esc(open)}” → “${esc(excerpt(plainText(rows[run.last - 1].prompt), 28))}”`
  const size = `<small>${plural(count, 'turn')} ·</small>`
  const name = count === 1 ? `turn ${run.first}` : `turns ${run.first} to ${run.last}`
  return `<span class="run"><button type="button" class="go" data-go="${run.first}" title="Go to ${name}">${size} ${words}</button>` +
    `<button type="button" class="drop" data-drop="${run.first}-${run.last}" aria-label="Remove ${name}">${ICON.close}</button></span>`
}

/** A document's name on its card: the first title it was shown with that holds no path, as a refusal names it. */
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

/** The hosts an HTML export's pages load from when it is opened, in the order first listed. */
const hostsOf = (online: Online) => [...new Set(Object.values(online).flat().map((ref) => new URL(ref).host))]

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

const html = (index: Index | undefined) => `<style>${style}</style>
  <div class="panes">
  <section class="pick" aria-label="Choose turns"${index ? '' : ' hidden'}>
    <div class="tools">
      <button type="button" name="turns" aria-pressed="true">Turns</button>
      <button type="button" name="thread" aria-pressed="false">Thread</button>
      <button type="button" name="direct" aria-pressed="false">Direct conversation</button>
    </div>
    <div class="tools" hidden id="xp-target">
      <input name="target" aria-label="Message number or participant">
    </div>
    <div class="tools" id="xp-turns">
      <input type="search" placeholder="Find a turn…" aria-label="Find a turn: Up and Down step through the matches, Enter goes there"><span class="found" aria-live="polite"></span>
      <button type="button" name="all" class="preset">Whole worker</button><button type="button" name="conversation" class="preset">This conversation</button>
      <button type="button" name="through">Select range</button><button type="button" name="clear" class="preset">Clear</button>
      <tower-menu-button for="xp-presets" payload="presets" label="More ways to choose" class="presets" data-owned="children"><button type="button">Choose…</button></tower-menu-button>
    </div>
    <div class="banner" role="status" hidden><span>Tap the last turn of the range</span><button type="button" name="cancel">Cancel</button></div>
    <div class="runs" aria-label="Chosen turns"></div>
    ${listboxHtml({ label: index ? `Turns of ${index.callsign}` : 'Turns', multiple: true, value: [], options: entries(index?.rows ?? []) })}
    <button type="button" class="bar" name="sheet"></button>
    <tower-menu id="xp-presets" data-owned="children"></tower-menu>
  </section>
  <section class="preview" aria-label="What is written">
    <button type="button" class="back" name="back">${ICON.back} Back to the turns</button>
    <div class="travel" role="group" aria-label="What travels"><h3>What travels</h3></div>
    <section class="docs" aria-label="Documents">
      <header><button type="button" class="fold" name="fold" aria-expanded="false" aria-controls="xp-docs"></button><button type="button" class="quiet" name="browse">Browse all shown by this worker</button><button type="button" class="quiet" name="adding" aria-expanded="false">Add from a collection…</button></header>
      <div class="shelf" id="xp-docs" hidden><div class="adding" role="group" aria-label="Add from a collection" hidden></div><div class="cards"></div><span class="note"></span></div>
    </section>
    <header><h3 class="label">Preview · exactly what is written</h3><button type="button" class="pill" name="source" aria-pressed="false" hidden>Source</button></header>
    <div class="refusal" role="alert" hidden></div>
    <pre tabindex="0"></pre>
    <!-- Nothing runs in it, so the same origin lends the document no power, as in a document frame (src/shared/view-frame.ts). -->
    <iframe sandbox="allow-same-origin" title="Preview of the HTML export" hidden></iframe>
    <footer><span class="review">Review for sensitive text before sharing.</span>${choiceHtml({ label: 'Format', value: 'markdown', options: [{ value: 'markdown', label: 'Markdown' }, { value: 'html', label: 'HTML' }, { value: 'zip', label: 'ZIP' }] })}<button type="button" name="copy">Copy Markdown</button><button type="button" name="save">Save Markdown</button></footer>
  </section>
  </div>
  <div role="status" class="problem"></div>`

/** The turns chosen as the picker opens: none from a worker, since a slice is picked from it, else the conversation pressed. */
const initial = (target: Target, rows: Rows) => {
  if (target.kind === 'card') return [] as Rows
  return rows.filter((r) => r.conversation === target.value.id)
}

/** A worker's turns, as `exports/turns` lists them. */
const readTurns = (tower: Tower, session: string) => tower.call('exports/turns' as never, { session } as never) as Promise<Index>

/** What the picker opens with: `picked`, the numbers of the turns chosen first. */
type Options = { picked?: number[] }

/**
 * A thread or direct conversation opens on its own subject. A worker or Brief conversation opens
 * the picker (`exports/picker`) over the page on the worker, its turns
 * read first. The turns chosen first: none on a worker, since a slice is picked from it, else the conversation's.
 */
export async function openPicker({ tower, target, kit }: { tower: Tower; target: Target | MessageTarget; kit: CommandKit }) {
  if (target.kind === 'thread' || target.kind === 'direct') return kit.display(target, { view: 'exports/picker' })
  const id = target.kind === 'card' ? target.value.id : target.value.card
  const { rows } = await readTurns(tower, id)
  const chosen = initial(target, rows)
  kit.display(`card:${id}`, { view: 'exports/picker', options: { picked: chosen.map((r) => r.n) } satisfies Options })
}

/**
 * `exports/picker` over the page: a message source or turns to choose from, what travels, the preview and the format, then
 * Copy or Save. Its options name the turns chosen first, and choose them again when handed while it is open.
 */
export const mount: Mount = async (host, { tower, board: first, subject, options }) => {
  const on = subject as MessageTarget | { kind: 'card'; value: { id: string } }
  const index = on.kind === 'card' ? await readTurns(tower, on.value.id) : undefined
  const rows = index?.rows ?? []
  const session = on.kind === 'thread' ? `m${on.value.root}` : on.kind === 'direct' ? `@user,@${on.value.worker}` : on.value.id
  const digest = index?.digest
  const root = host.appendChild(document.createElement('div'))
  root.className = 'export-picker'
  /** The turns `options` names that the worker has. */
  const pickedIn = (o: Record<string, unknown>) => rows.filter((r) => (o as Options).picked?.includes(r.n))
  const chosen = pickedIn(options)
  const remembered = await tower.store.get(FORMAT_KEY)
  root.innerHTML = html(index)
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const button = (name: string) => $<HTMLButtonElement>(`button[name="${name}"]`)
  const list = $<HTMLElementTagNameMap['tower-listbox']>('tower-listbox')
  const problem = $('.problem')
  const refusal = $('.refusal')
  const text = $('pre')
  const frame = $<HTMLIFrameElement>('iframe')
  const format = $<HTMLElementTagNameMap['tower-choice']>('tower-choice')
  const steps = picker<Document>({ session, digest, turns: rows })
  const machine = loop<Picker<Document>, PickerEvent<Document>, PickerEffect<Document>>({
    state: {
      selection: { picked: new Set(chosen.map((r) => r.n)), anchor: chosen.length === 1 ? chosen[0].n : undefined, through: false },
      include: new Set(FIRST), picks: new Set(), images: new Set(), alone: new Set(), format: remembered === 'html' ? 'html' : 'markdown', attributed: true, source: false, documents: [], added: [], browsing: false, shelf: false, runsOpen: false, preview: { t: 'idle' },
    },
    handlers: steps.handlers,
    execute: {
      ...timers(),
      draw: () => draw(),
      fetchPreview: ({ key, request }, dispatch) => {
        tower.call(`exports/${request.format === 'zip' ? 'bundle' : request.format}` as never, request.input as never).then(
          (reply) => {
            const { text, seal, at, assets, loads, online, included, left, filename, files, size } = reply as { text: string; seal?: string; at: number; assets: Assets; loads: Loads; online?: Online; included?: string[]; left?: Left } & Bundle
            dispatch({ type: 'previewed', key, text, assets, loads, online: online ?? {}, included: included ?? [], left: left ?? {}, seal, at, ...(request.format === 'zip' && { bundle: { filename, files, size } }) })
          },
          (err: Error) => dispatch({ type: 'previewFailed', key, message: err.message }))
      },
      remember: ({ format }) => void tower.store.set(FORMAT_KEY, format),
      fetchDocuments: ({ added }, dispatch) => {
        if (!index) return
        tower.call('exports/documents' as never, { session, digest, ...(added.length && { documents: added.join(',') }) } as never).then(
          (reply) => dispatch({ type: 'documents', documents: (reply as { documents: Document[] }).documents }),
          (err: Error) => dispatch({ type: 'documentsFailed', message: err.message }))
      },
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

  let focusSave = !index
  function draw() {
    if (!root.isConnected) return
    const state = machine.state()
    const { selection, preview } = state
    const standalone = !!state.target
    $('#xp-target').hidden = !standalone
    $('#xp-turns').hidden = standalone
    list.hidden = standalone
    $('.docs').hidden = standalone
    button('back').textContent = standalone ? 'Back to messages' : 'Back to the turns'
    button('turns').setAttribute('aria-pressed', String(!standalone))
    button('thread').setAttribute('aria-pressed', String(standalone && state.target!.startsWith('m')))
    button('direct').setAttribute('aria-pressed', String(standalone && state.target!.startsWith('@')))
    const counts = tally(steps.chosenTurns(state))
    const sent = steps.parts(state)
    list.setAttribute('value', JSON.stringify([...selection.picked].sort((a, b) => a - b).map(String)))
    $('.banner').hidden = standalone || !selection.through
    $('.runs').hidden = standalone || selection.through
    button('through').disabled = selection.anchor === undefined
    button('through').setAttribute('aria-pressed', String(selection.through))
    button('conversation').disabled = selection.anchor === undefined
    button('clear').disabled = !selection.picked.size
    $('.runs').innerHTML = selection.picked.size
      ? runsOf(selection.picked).map((run) => runHtml(run, rows)).join('') + '<button type="button" class="more" name="more"></button>'
      : `<span class="hint">${TOUCH ? 'Tap a turn to choose it · Select range for a run' : 'Press a turn to choose it · Shift or Select range for a run'}</span>`
    fitRuns()
    const mail = (key: string, label: string) => `<button type="button" class="pill" data-mail="${key}" aria-pressed="${state.mail?.has(key) ?? false}">${label}</button>`
    const messages = standalone || state.mail?.has('messages')
    morphPanel($('.travel'), '<h3>What travels</h3>' + (standalone ? '' : PARTS.map((key) => {
      const count = counts[key]
      return `<button type="button" class="pill" data-part="${key}" aria-pressed="${sent.includes(key)}"${count ? '' : ' disabled'}>${LABELS[key]}${key === 'timing' ? '' : ` <small>${count}</small>`}</button>`
    }).join('') + '<button type="button" class="quiet" name="everything">All turn parts</button>' + mail('messages', 'Messages')) +
      (messages && !standalone ? mail('dms', 'Include DMs') : '') +
      (messages ? mail('attachments', 'Attachments') : '') +
      (messages && state.format === 'zip' ? mail('artifacts', 'Linked documents') : '') +
      `<button type="button" class="pill credit" name="attribution" aria-pressed="${state.attributed}" title="A line under the title: exported from the tower, its version, by you, when, and where to get it">Attribution</button>`)
    const docs = steps.offered(state)
    const imaged = new Set(steps.imaged(state).map((d) => d.handle))
    const assets = steps.assetsOf(state)
    const loads = steps.loadsOf(state)
    const online = steps.onlineOf(state)
    const going = new Set(steps.travelling(state).map((d) => d.handle))
    morphPanel($('.cards'), docs.map((d) => {
      if (!steps.inTurns(state, d) && d.selectable) return outsideCardHtml(d)
      const card = cardHtml(d, d.selectable && state.picks.has(d.handle))
      const files = going.has(d.handle) ? assets[d.handle] : undefined
      const running = going.has(d.handle) ? loads[d.handle] : undefined
      if (!files && !running) return card
      const missed = d.kind !== 'html' ? reportMissed : state.format === 'html' ? htmlMissed(online[d.handle] ?? []) : zipMissed
      return `<div class="doc">${card}${filesHtml(d, files ?? [], running ?? [], missed, steps.takesFiles(state.format, d), imaged.has(d.handle), steps.imageable(files), steps.leftOf(state)[d.handle])}</div>`
    }).join(''))
    const kept = docs.filter((d) => d.kept).length
    $('.docs .note').textContent = state.documentsProblem ?? (docs.length ? '' : state.browsing ? 'This worker showed and kept no documents.' : 'No documents were shown in these turns, and none kept.')
    button('browse').textContent = state.browsing ? 'Only those shown in these turns' : 'Browse all shown by this worker'
    const fold = button('fold')
    fold.innerHTML = `${ICON.caret}Documents · ${docs.length - kept} shown${state.browsing ? ' by this worker' : ''}${kept ? ` · ${kept} kept` : ''} · ${going.size} chosen`
    fold.setAttribute('aria-expanded', String(state.shelf))
    $('.shelf').hidden = !state.shelf
    button('browse').hidden = !state.shelf
    button('adding').hidden = !state.shelf
    button('sheet').innerHTML = `<span>${plural(selection.picked.size, 'turn')} · ${plural(going.size, 'document')}</span><span>Preview</span>`
    if (standalone) button('sheet').textContent = 'Preview messages'
    button('sheet').disabled = !standalone && !selection.picked.size
    const name = FORMAT[state.format].name
    format.setAttribute('value', state.format)
    button('copy').disabled = preview.t !== 'ready'
    button('copy').textContent = `Copy ${name}`
    // A ZIP's text points at files a clipboard can't hold.
    button('copy').hidden = state.format === 'zip'
    const held = heldNow()
    button('save').disabled = preview.t !== 'ready' || state.saving !== undefined
    if (focusSave && preview.t === 'ready') {
      focusSave = false
      if (document.activeElement?.contains(root)) button('save').focus()
    }
    button('save').textContent = held ? `Share ${held.filename}` : state.saving ? (SHARES ? 'Writing…' : 'Saving…') : SHARES ? `Share ${name}…` : `Save ${name}`
    button('source').hidden = state.format !== 'html'
    button('source').setAttribute('aria-pressed', String(state.source))
    const shown = preview.t === 'idle' || preview.t === 'closed' ? undefined : preview.text
    const framed = state.format === 'html' && !state.source && shown !== undefined
    frame.hidden = !framed
    text.hidden = framed
    for (const el of [text, frame]) el.toggleAttribute('aria-busy', preview.t === 'stale' || preview.t === 'fetching')
    if (preview.t === 'idle' && standalone) text.textContent = target.placeholder
    else if (preview.t === 'idle') text.innerHTML = `<span class="empty">${selection.picked.size ? 'Choose at least one part to travel.' : 'Choose turns on the left to see what will be written.'}</span>`
    else if (shown === undefined) text.innerHTML = `<span class="empty">${preview.t === 'refused' ? 'Nothing is written while the export is refused.' : 'Writing the preview…'}</span>`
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
    const bundle = preview.t === 'ready' ? preview.bundle : undefined
    const hosts = state.format === 'html' ? hostsOf(steps.onlineOf(state)) : []
    const loadsFrom = hosts.length ? `This export loads from ${hosts.join(', ')} when opened · ` : ''
    $('.preview .review').textContent = `${bundle ? contentsOf(bundle) + ' · ' : ''}${loadsFrom}Review for sensitive text before sharing.`
    refusal.hidden = preview.t !== 'refused'
    if (preview.t === 'refused' && refusal.dataset.message !== preview.message) {
      refusal.dataset.message = preview.message
      refusal.textContent = preview.message
      refusal.insertAdjacentHTML('beforeend', ' <button type="button" class="quiet" name="retry">Try again</button>')
    }
  }

  /**
   * The list's own change goes to the selection, which writes its value back once the list is done with its event. While
   * a range waits for its end the list's change is refused, so the press ends the range instead of toggling one turn.
   */
  list.addEventListener('valuechange', (e) => {
    if (machine.state().selection.through) e.preventDefault()
    const { value } = (e as CustomEvent<{ value: string[] }>).detail
    queueMicrotask(() => machine.dispatch({ type: 'change', picked: new Set(value.map(Number)) }))
  })
  const target = $<HTMLInputElement>('input[name=target]')
  const setTarget = (value: string) => machine.dispatch({ type: 'target', value })
  if (index) {
    button('turns').onclick = () => setTarget('')
    button('thread').onclick = () => {
      target.value = ''
      target.placeholder = 'Message number, e.g. m42'
      setTarget('m')
      target.focus()
    }
    button('direct').onclick = () => {
      target.value = ''
      target.placeholder = `Conversation with ${index.callsign} · enter @user or @callsign`
      setTarget('@' + index.worker + ',@')
      target.focus()
    }
    target.oninput = () => {
      const word = target.value.trim()
      setTarget(machine.state().target?.startsWith('m') ? 'm' + word.replace(/^m/, '') : '@' + index.worker + ',@' + word.replace(/^@/, ''))
    }
  }
  button('all').onclick = () => machine.dispatch({ type: 'replace', picked: new Set(rows.map((r) => r.n)) })
  button('clear').onclick = () => machine.dispatch({ type: 'replace', picked: new Set() })
  button('conversation').onclick = () => {
    const anchor = rows[machine.state().selection.anchor! - 1]
    const picked = new Set(rows.filter((r) => r.session === anchor.session && r.conversation === anchor.conversation).map((r) => r.n))
    machine.dispatch({ type: 'replace', picked })
  }
  button('through').onclick = () => machine.dispatch({ type: 'through' })
  button('cancel').onclick = () => machine.dispatch({ type: 'through' })
  $('.runs').onclick = (e) => {
    if ((e.target as Element).closest('[name="more"]')) {
      machine.dispatch({ type: 'runs' })
      button('more').focus()
      return
    }
    const go = (e.target as Element).closest<HTMLElement>('[data-go]')
    const drop = (e.target as Element).closest<HTMLElement>('[data-drop]')
    if (go) list.focusOn(go.dataset.go!)
    if (drop) {
      const [first, last] = drop.dataset.drop!.split('-').map(Number)
      machine.dispatch({ type: 'remove', first, last })
      list.api?.focus()
    }
  }
  $('.travel').onclick = (e) => {
    const option = (e.target as Element).closest<HTMLElement>('[data-mail]')?.dataset.mail
    if (option) return machine.dispatch({ type: 'mail', key: option })
    const pill = (e.target as Element).closest<HTMLElement>('[data-part]')
    const named = (e.target as Element).closest<HTMLElement>('[name="everything"], [name="attribution"]')?.getAttribute('name')
    if (pill) machine.dispatch({ type: 'part', part: pill.dataset.part as Part })
    else if (named === 'everything') machine.dispatch({ type: 'everything' })
    else if (named === 'attribution') machine.dispatch({ type: 'attribution' })
    else return
    root.querySelector<HTMLElement>(pill ? `[data-part="${pill.dataset.part}"]` : `[name="${named}"]`)?.focus()
  }
  $('.cards').onclick = (e) => {
    const add = (e.target as Element).closest<HTMLElement>('[data-add]')
    if (add) {
      const handle = add.closest<HTMLElement>('[data-outside]')!.dataset.outside!
      machine.dispatch({ type: 'addTurn', n: Number(add.dataset.add) })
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
    machine.dispatch({ type: 'document', handle })
    root.querySelector<HTMLElement>(`[data-doc="${CSS.escape(handle)}"]`)?.focus()
  }
  button('fold').onclick = () => machine.dispatch({ type: 'shelf' })
  button('browse').onclick = () => machine.dispatch({ type: 'browse' })

  /**
   * The chooser of a kept item from anywhere in the tower: a floor, the worker's at first, then one of its items, which
   * joins the documents chosen. The board it lists is the one the page has now; titles are read per floor as it opens.
   */
  let board: Board = first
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
    machine.dispatch({ type: 'addKept', name: value })
  })
  /**
   * As many run chips as fit on one line, the rest counted on a button that shows them all, wrapped. Whether they all
   * fit is measured here and told to the machine, which closes an open row with nothing left to fold.
   */
  function fitRuns() {
    const box = $('.runs')
    const more = box.querySelector<HTMLButtonElement>('.more')
    if (!more) return
    const open = machine.state().runsOpen
    const chips = [...box.querySelectorAll<HTMLElement>('.run')]
    box.removeAttribute('data-open')
    for (const chip of chips) chip.hidden = false
    more.hidden = false
    more.textContent = `+${chips.length} more`
    const edge = box.getBoundingClientRect().right - more.offsetWidth - 8
    const first = chips.findIndex((chip, i) => i > 0 && chip.getBoundingClientRect().right > edge)
    const hidden = first < 0 ? [] : chips.slice(first)
    if (!hidden.length) {
      more.hidden = true
      if (open) queueMicrotask(() => machine.dispatch({ type: 'runsFit', fits: true }))
      return
    }
    box.toggleAttribute('data-open', open)
    more.setAttribute('aria-expanded', String(open))
    if (open) {
      more.textContent = 'Fewer'
      more.setAttribute('aria-label', 'Show fewer runs')
      return
    }
    for (const chip of hidden) chip.hidden = true
    more.textContent = `+${hidden.length} more`
    more.setAttribute('aria-label', `Show ${plural(hidden.length, 'more run')}`)
  }
  const fitting = new ResizeObserver(() => fitRuns())
  fitting.observe($('.runs'))
  const presets = $<HTMLElementTagNameMap['tower-menu']>('#xp-presets')
  presets.addEventListener('payloadchange', () => {
    presets.items = [
      { value: 'all', label: 'Whole worker' },
      { value: 'conversation', label: 'This conversation', disabled: button('conversation').disabled },
      { value: 'clear', label: 'Clear', disabled: button('clear').disabled },
    ]
  })
  presets.addEventListener('action', (e) => button((e as CustomEvent<{ value: string }>).detail.value).click())

  const search = $<HTMLInputElement>('input[type=search]')
  const found = $('.found')
  let cursor = -1
  const matches = () => {
    const query = search.value.toLowerCase().trim()
    return query ? rows.filter((r) => [r.prompt, r.answer, r.from, ...r.words].some((w) => w?.toLowerCase().includes(query))) : []
  }
  const seek = (step: number) => {
    const hits = matches()
    if (!search.value.trim()) return void (found.textContent = '')
    if (!hits.length) return void (found.textContent = 'No match')
    cursor = (cursor + step + hits.length) % hits.length
    list.reveal(String(hits[cursor].n))
    found.textContent = `${cursor + 1} of ${hits.length}`
  }
  search.oninput = () => { cursor = -1; seek(1) }
  /** Up and Down step through the matches; Enter goes to the one shown, to choose it there. */
  search.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      seek(e.key === 'ArrowDown' ? 1 : -1)
    } else if (e.key === 'Enter' && cursor >= 0) {
      e.preventDefault()
      list.focusOn(String(matches()[cursor].n))
    }
  }

  let listScroll = 0
  const scroller = () => list.querySelector<HTMLElement>('[data-slot="listbox"]')!
  button('sheet').onclick = () => {
    listScroll = scroller().scrollTop
    root.toggleAttribute('data-sheet', true)
    $('.pick').inert = true
    button('back').focus()
  }
  const closeSheet = () => {
    root.removeAttribute('data-sheet')
    $('.pick').inert = false
    scroller().scrollTop = listScroll
    button('sheet').focus()
  }
  button('back').onclick = closeSheet

  button('copy').onclick = async () => {
    const preview = machine.state().preview
    if (preview.t !== 'ready') return
    try {
      await copyText(preview.text)
      found.textContent = `${FORMAT[machine.state().format].name} copied`
    } catch (err) {
      found.textContent = (err as Error).message
    }
  }
  /** The file the share sheet waits on a press for, while the preview is still the one it was saved from. */
  function heldNow() {
    const { held, preview } = machine.state()
    return held && preview.t === 'ready' && preview.key === held.key ? held : undefined
  }
  button('save').onclick = () => machine.dispatch({ type: heldNow() ? 'share' : 'save' })
  button('source').onclick = () => machine.dispatch({ type: 'source' })
  format.addEventListener('valuechange', (e) => machine.dispatch({ type: 'format', format: (e as CustomEvent<{ value: Format }>).detail.value }))
  /** The page's look is read as it opens and again whenever the viewer's appearance, the scheme or the themes change, so the HTML follows it. */
  const relook = () => machine.dispatch({ type: 'look', look: lookOf(tower.scheme()) })
  const looks = [tower.prefs.on(relook), tower.onScheme(relook), tower.onThemes(relook)]
  refusal.onclick = (e) => (e.target as Element).closest('[name="retry"]') && machine.dispatch({ type: 'retry' })

  /**
   * Escape leaves a range waiting for its end, then the preview's step on a narrow screen, before it reaches the region
   * the picker is in, which closes it.
   */
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    if (machine.state().selection.through) machine.dispatch({ type: 'through' })
    else if (root.hasAttribute('data-sheet')) closeSheet()
    else return
    e.preventDefault()
  })
  relook()
  if (!index) setTarget(session)
  else machine.dispatch({ type: 'opened' })
  const start = chosen[0] ?? rows.at(-1)
  if (start) requestAnimationFrame(() => list.reveal(String(start.n)))
  else if (index) {
    button('turns').disabled = true
    target.placeholder = 'Message number, e.g. m42'
    setTarget('m')
  }
  return {
    update(next: Board, _: Subject) {
      board = next
    },
    /** Chooses the turns `next` names, as a press of Export on a conversation or a turn while the picker is open. */
    options(next: Record<string, unknown>) {
      const picked = pickedIn(next)
      if (!picked.length) return
      setTarget('')
      machine.dispatch({ type: 'replace', picked: new Set(picked.map((r) => r.n)) })
      list.reveal(String(picked[0].n))
    },
    close() {
      machine.dispatch({ type: 'closed' })
      fitting.disconnect()
      for (const off of looks) off()
      if (frame.src) URL.revokeObjectURL(frame.src)
      root.remove()
    },
  }
}
