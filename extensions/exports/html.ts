import { createHash } from 'node:crypto'
import { Lexer } from 'marked'
import { palettes, type as faces } from '/lib/design.js'
import { markdownCss, markdownHtml } from '/lib/markdown.js'
import type { Asset } from './assets.ts'
import { handleOf, pathless, type Document } from './files.ts'
import type { history } from './history.ts'
import { message, speaker } from './markdown.ts'

type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]
type Chosen = { document: Document; text?: string }[]
export type Scheme = 'light' | 'dark'

/** What an HTML export is drawn from: the same projection as the Markdown export, that export's own text, and a look. */
export type HtmlExport = {
  callsign: string
  selected: History
  include: ReadonlySet<string>
  chosen: Chosen
  /** Each chosen image's bytes, as a data: URI, by handle. */
  images: ReadonlyMap<string, string>
  /** Each chosen markdown report's images as the reply lists them, by the report's handle. */
  assets: Readonly<Record<string, Asset[]>>
  /** The images inlined in each opted-in report, as data: URIs by ref, by the report's handle. */
  inlined: ReadonlyMap<string, ReadonlyMap<string, string>>
  /** The Markdown export of the same input, byte for byte: offered for download and shown raw. */
  markdown: string
  markdownName: string
  scheme: Scheme
  /** Token values to draw with, by CSS variable name without its dashes, already checked; the scheme's palette fills the rest. */
  tokens: Readonly<Record<string, string>>
}

const kebab = (name: string) => name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)

const COLOR = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\((?:[\sa-z0-9.,%/+-]|\((?:[\sa-z0-9.,%/+-])*\))*\)|[a-z]+)$/i
const FACES = /^(?:\s*(?:'[\p{L}\p{N}_ .-]+'|"[\p{L}\p{N}_ .-]+"|[a-z-]+)\s*)(?:,\s*(?:'[\p{L}\p{N}_ .-]+'|"[\p{L}\p{N}_ .-]+"|[a-z-]+)\s*)*$/iu
const LENGTH = /^-?\d*\.?\d+(px|rem|em|%)?$/

/** Whether a token's value is one an export inlines: a colour, a list of font families or a plain length, nothing that loads or escapes its declaration. */
export const safeToken = (value: string) => !/url\(|@|;|\{|\}|\\/i.test(value) && (COLOR.test(value) || FACES.test(value) || LENGTH.test(value))

/** The design tokens an export draws with, by CSS variable name: every palette entry that is a plain colour, and the three faces. */
export const TOKEN_NAMES: ReadonlySet<string> = new Set([...Object.keys(palettes.light).filter((k) => COLOR.test(palettes.light[k as keyof typeof palettes.light])), ...Object.keys(faces)].map(kebab))

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const stamp = (at: number) => new Date(at).toISOString()
const pre = (text: string) => `<pre class="plain"><code>${esc(text)}</code></pre>`

const SCRIPT = `for (const b of document.querySelectorAll('[data-copy-code]')) b.addEventListener('click', () => navigator.clipboard.writeText(b.closest('figure.code').querySelector('code').textContent))
const mark = () => {
  const pane = (location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)))?.closest('.pane')) || document.getElementById('brief')
  for (const a of document.querySelectorAll('nav.tabs a')) {
    const on = a.hash === '#' + pane.id
    a.setAttribute('aria-current', String(on))
    if (on) a.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
addEventListener('hashchange', mark); mark()`

const CSS = `
:root { --sp-xs: 4px; --sp-s: 6px; --sp-m: 8px; --sp-l: 12px; --sp-xl: 16px; --fs-xs: .6875rem; --fs-s: .75rem; --fs-m: .8125rem; --fs-l: .875rem; --radius: 4px; --radius-control: 4px; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--wall); color: var(--ink); font: 400 15px/1.55 var(--ui); }
header, main { max-width: 860px; margin: 0 auto; padding: 0 16px; }
header { padding-top: 24px; }
main { padding-bottom: 64px; }
h1 { font: 900 1.6rem/1.2 var(--display); margin: 0 0 4px; }
h2 { font: 800 1.1rem/1.3 var(--display); margin: 0; }
h3 { font: 800 .85rem/1.3 var(--display); letter-spacing: .04em; text-transform: uppercase; color: var(--muted); margin: 12px 0 4px; }
a { color: var(--accent); }
.meta, .gap { color: var(--muted); font-size: .85rem; }
.gap { text-align: center; margin: 16px 0; }
.hint { color: var(--muted); font-weight: 400; }
.pane, .turn { scroll-margin-top: 64px; }
.turn { background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 12px 16px; margin: 12px 0; }
.turn:target { outline: 2px solid var(--accent); }
.said.peer h3::after { content: ' · peer'; color: var(--accent); }
details { margin: 8px 0; }
details > summary { cursor: pointer; color: var(--muted); font-size: .85rem; }
.step { border-left: 2px solid var(--line); padding-left: 10px; margin: 8px 0; }
.shown { margin: 8px 0; }
.shown a { display: inline-block; padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; background: var(--panel-2); text-decoration: none; margin: 2px 4px 2px 0; }
pre.plain { background: var(--sunk); padding: 8px 10px; border-radius: 4px; overflow: auto; font: 400 .8rem/1.5 var(--mono); white-space: pre-wrap; }
nav.tabs { position: sticky; top: 0; z-index: 1; background: var(--wall); border-bottom: 1px solid var(--line); margin: 12px 0 0; }
nav.tabs div { max-width: 860px; margin: 0 auto; padding: 8px 16px 0; display: flex; gap: 4px; overflow-x: auto; }
nav.tabs a { flex: none; padding: 6px 12px; border: 1px solid var(--line); border-bottom: 0; border-radius: 4px 4px 0 0; background: var(--panel-2); text-decoration: none; white-space: nowrap; font-size: .9rem; }
.pane { padding-top: 12px; }
body:has(.pane:target) .pane:not(:target), body:not(:has(.pane:target)) .pane:not(#brief) { display: none; }
.doc, #markdown { background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 12px 16px; margin-top: 12px; }
.doc img.inlined, .md img.inlined { max-width: 100%; height: auto; display: block; }
.image-ref { display: inline-block; padding: 1px 8px; border: 1px dashed var(--line-strong); border-radius: 4px; color: var(--muted); font-size: .85em; }
@media print { nav.tabs { display: none; } .pane { display: block !important; } }
`

/** Turn numbers as runs: `1, 4–6`. */
const runsOf = (ns: number[]) => {
  const runs: [number, number][] = []
  for (const n of ns) {
    const last = runs.at(-1)
    if (last && last[1] + 1 === n) last[1] = n
    else runs.push([n, n])
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')
}

const plural = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's')

const stepHtml = (step: Step, include: ReadonlySet<string>): string => {
  const when = include.has('timing') ? ` · <time>${stamp(step.at)}</time>` : ''
  switch (step.t) {
    case 'text':
      return include.has('words') ? `<div class="step"><h3>Intermediate words${when}</h3>${words(step.text)}</div>` : ''
    case 'sent':
      return include.has('peers') ? `<div class="step"><h3>Message to ${esc(speaker(step.to.callsign))}${when}</h3>${words(step.text)}</div>` : ''
    case 'tool':
      return include.has('tools') ? `<div class="step"><h3>Tool · ${esc(step.outcome)}${when}</h3>${pre([step.tool, step.line].filter(Boolean).join(' '))}</div>` : ''
    case 'shown': {
      if (!include.has('shown')) return ''
      const title = step.title && pathless(step.title) ? esc(step.title) : 'untitled'
      return `<div class="step"><h3>Shown ${esc(step.kind)}${when}</h3><p>${title}</p></div>`
    }
  }
}

const turnHtml = ({ n, turn, from }: History[number], worker: string, include: ReadonlySet<string>, chosen: ReadonlyMap<string, Document>) => {
  const timing = include.has('timing')
  const parts: string[] = []
  if (include.has('prompts')) parts.push(`<section class="said${from ? ' peer' : ''}"><h3>${esc(from ? speaker(from) : 'User')}</h3>${words(turn.prompt)}</section>`)
  const docs = [...new Set(turn.steps.flatMap((s) => s.t === 'shown' && s.kind === 'file' && chosen.has(handleOf(s.target)) ? [handleOf(s.target)] : []))]
  if (docs.length) parts.push(`<p class="shown">Shown: ${docs.map((h) => `<a href="#doc-${h}">${named(chosen.get(h)!)}</a>`).join('')}</p>`)
  const steps = turn.steps.map((s) => stepHtml(s, include)).filter(Boolean)
  if (steps.length) parts.push(`<details><summary>${plural(steps.length, 'step')}</summary>${steps.join('')}</details>`)
  if (include.has('answers')) {
    const when = timing && turn.answeredAt !== undefined ? ` · <time>${stamp(turn.answeredAt)}</time>` : ''
    const body = turn.error !== undefined ? (turn.answer !== undefined ? words(turn.answer) : '') + `<p><strong>Turn failed</strong></p>${pre(turn.error)}`
      : turn.answer !== undefined ? words(turn.answer) : '<p class="meta">No answer recorded.</p>'
    parts.push(`<section class="said worker"><h3>${esc(worker)}${when}</h3>${body}</section>`)
  }
  if (!parts.length) parts.push('<p class="meta">No activity in the selected categories.</p>')
  return `<article class="turn" id="turn-${n}"><h2>Turn ${n}${timing ? ` · <time>${stamp(turn.startedAt)}</time>` : ''}</h2>${parts.join('')}</article>`
}

/** A document as the user saw it named: its title, its file and folder hint beside it in muted type; the hint alone when it had no title. */
const named = (d: Document) => {
  const title = d.titles.find(pathless)
  return title === undefined ? esc(d.where) : `${esc(title)} <span class="hint">· ${esc(d.where)}</span>`
}

/** Text `message` escaped, as it reads: an image's alt and ref are drawn again from it. */
const unescaped = (s: string) => s.replace(/&lt;/g, '<').replace(/&#33;/g, '!')

type Image = { alt: string; ref: string }

/**
 * Words drawn as the Brief's are, each image in them, outside code, drawn by `image`: `message` escapes every image so
 * none loads, and each escaped one is swapped for a placeholder no text holds, then drawn in its place.
 */
const drawn = (text: string, image: (i: Image) => string) => {
  const escaped = message(text.replace(/[\uE000\uE001]/g, '\uFFFD'))
  const images: string[] = []
  let out = '', i = 0
  for (let at = escaped.indexOf('&#33;['); at >= 0; at = escaped.indexOf('&#33;[', i)) {
    out += escaped.slice(i, at)
    const [token] = Lexer.lexInline('!' + escaped.slice(at + 5))
    if (token?.type === 'image') {
      out += `\uE000${images.push(image({ alt: unescaped(token.text), ref: unescaped(token.href) })) - 1}\uE001`
      i = at + 4 + token.raw.length
    } else {
      out += '&#33;['
      i = at + 6
    }
  }
  return `<div class="md">${markdownHtml(out + escaped.slice(i)).replace(/\uE000(\d+)\uE001/g, (_, n) => images[Number(n)])}</div>`
}

/** An image an export doesn't carry, named where it stood: its alt, its ref, and why. */
const placeholder = ({ alt, ref }: Image, why: string) =>
  `<span class="image-ref">Image${alt ? ` “${esc(alt)}”` : ''} · <code>${esc(ref)}</code> · ${esc(why)}</span>`

const words = (text: string) => drawn(text, (i) => placeholder(i, 'not included'))

const STATES: Record<Asset['state'], string> = {
  available: 'not included', missing: 'missing', refused: 'the tower would not read it', remote: 'an address elsewhere, never fetched', outside: 'outside the folders the report was shown with',
}

/** A report's words, each chosen image drawn in place of its ref as a data: URI, every other one a placeholder saying why. */
export const reportHtml = (text: string, uris: ReadonlyMap<string, string>, assets: readonly Asset[]) => {
  const states = new Map(assets.map((a) => [a.ref, a.state]))
  return drawn(text, (i) => uris.has(i.ref)
    ? `<img class="inlined" src="${uris.get(i.ref)}" alt="${esc(i.alt)}">`
    : placeholder(i, STATES[states.get(i.ref) ?? 'available']))
}

const docHtml = ({ document: d, text }: Chosen[number], x: HtmlExport) => {
  const turns = [...new Set(d.showings.map((s) => s.n))]
  const facts = [d.kind, 'shown ' + plural(d.showings.length, 'time'), ...(d.size === undefined ? [] : [d.size + ' bytes']),
    ...(d.state === 'changed' ? ['modified after it was shown: this is the file as it is now'] : [])]
  const titles = d.titles.filter(pathless)
  const back = turns.map((n) => `<a href="#turn-${n}">Back to turn ${n}</a>`).join(' · ')
  const uris = x.inlined.get(d.handle) ?? new Map<string, string>()
  const body = d.kind === 'markdown' ? reportHtml(text!, uris, x.assets[d.handle] ?? [])
    : d.kind === 'text' ? pre(text!.replace(/\n$/, ''))
      : d.kind === 'image' && x.images.has(d.handle) ? `<img class="inlined" src="${x.images.get(d.handle)}" alt="${esc(titles.at(-1) ?? d.name)}">`
        : `<p class="meta">Not embedded: the tower reads only the types it knows for an export.</p>`
  return `<section class="pane doc" id="doc-${d.handle}"><h2>${named(d)}</h2><p class="meta">${esc(facts.join(' · '))}${titles.length > 1 ? ` · also shown as ${titles.slice(1).map((t) => `“${esc(t)}”`).join(', ')}` : ''}</p><p>${back}</p>${body}</section>`
}

const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64')

/** A self-contained page of the selection: nothing it holds loads anything, and its one script only enhances. */
export const html = (x: HtmlExport): string => {
  const worker = speaker(x.callsign)
  const chosen = new Map(x.chosen.map((c) => [c.document.handle, c.document]))
  const turns: string[] = []
  for (const [i, entry] of x.selected.entries()) {
    const prev = x.selected[i - 1]
    if (prev && prev.n + 1 !== entry.n) turns.push(`<p class="gap">${prev.n + 1 === entry.n - 1 ? `Turn ${prev.n + 1}` : `Turns ${prev.n + 1}–${entry.n - 1}`} omitted.</p>`)
    turns.push(turnHtml(entry, worker, x.include, chosen))
  }
  const tabs = [`<a href="#brief">Brief</a>`, ...x.chosen.map(({ document: d }) => `<a href="#doc-${d.handle}">${named(d)}</a>`), `<a href="#markdown">Markdown</a>`]
  const panes = ['brief', ...x.chosen.map((c) => 'doc-' + c.document.handle), 'markdown']
  const current = `body:not(:has(.pane:target)) nav.tabs a[href="#brief"], ${panes.map((id) => `body:has(#${id}:target) nav.tabs a[href="#${id}"]`).join(', ')} { background: var(--panel); color: var(--ink); font-weight: 700; }`
  const vars = { ...Object.fromEntries(Object.entries({ ...palettes[x.scheme], ...faces }).map(([k, v]) => [kebab(k), v])), ...x.tokens }
  const root = `:root { color-scheme: ${x.scheme}; ${Object.entries(vars).map(([k, v]) => `--${k}: ${v};`).join(' ')} }`
  const hash = createHash('sha256').update(SCRIPT).digest('base64')
  const csp = `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'`
  const range = x.selected.length ? `${plural(x.selected.length, 'turn')}: ${runsOf(x.selected.map((e) => e.n))}` : 'no turns'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(worker)} · Tower session</title>
<style>${root}${CSS}${current}${markdownCss}</style>
</head>
<body>
<header>
<h1>${esc(worker)} · Tower session</h1>
<p class="meta">${esc(range)}</p>
</header>
<nav class="tabs" aria-label="Sections"><div>${tabs.join('')}</div></nav>
<main>
<section class="pane" id="brief">
${turns.join('\n')}
</section>
${x.chosen.map((c) => docHtml(c, x)).join('\n')}
<section class="pane" id="markdown"><h2>Markdown</h2><p><a download="${esc(x.markdownName)}" href="data:text/markdown;charset=utf-8;base64,${base64(x.markdown)}">Download the Markdown of this export</a></p><details><summary>Show the Markdown</summary>${pre(x.markdown)}</details></section>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`
}
