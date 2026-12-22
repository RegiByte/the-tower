import { createHash } from 'node:crypto'
import { palettes, type as faces } from '/lib/design.js'
import { markdownCss, markdownHtml } from '/lib/markdown.js'
import { scanned, type Asset, type Image } from './assets.ts'
import type { Embedding, LeftBehind } from './embed.ts'
import { handleOf, keptAs, pathless, type Document } from './files.ts'
import type { history } from './history.ts'
import { speaker } from './markdown.ts'
import { label, type Section } from './sections.ts'

import { timeline, type Letter } from './messages.ts'
type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]
type Chosen = { document: Document; text?: string }[]
export type Scheme = 'light' | 'dark'

/** What an HTML export is drawn from: the same projection as the Markdown export, that export's own text, and a look. */
export type HtmlExport = {
  full: boolean
  sections: Section[]
  title: string
  chosen: Chosen
  /** Each chosen image's bytes, as a data: URI, by handle. */
  images: ReadonlyMap<string, string>
  /** Each chosen markdown report's images as the reply lists them, by the report's handle. */
  assets: Readonly<Record<string, Asset[]>>
  /** The images inlined in each opted-in report, as data: URIs by ref, by the report's handle. */
  inlined: ReadonlyMap<string, ReadonlyMap<string, string>>
  /** Each chosen page as embedded, by its handle. */
  pages: ReadonlyMap<string, Embedding>
  /** Why a chosen page's files stayed behind when the sender didn't choose, by its handle. */
  left: Readonly<Record<string, LeftBehind>>
  /** The Markdown export of the same input, byte for byte: offered for download and shown raw. */
  markdown: string
  markdownName: string
  /** Who wrote the prompts that no peer sent: the user's name, or `User`. */
  user: string
  /** The time zone and locale every moment is written in, already checked (`clockOf` throws on either). */
  zone: string
  locale: string
  scheme: Scheme
  /** What the header holds under the title, as HTML: the export's own markup, never a sender's text unescaped. */
  lead: string[]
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
const pre = (text: string) => `<pre class="plain"><code>${esc(text)}</code></pre>`

/**
 * How an export writes a moment, in the sender's zone and locale as a reader says it: `day` a turn's start (`Dec 18,
 * 12:16 AM`), `time` a moment the reader can place by the turn's day, `exact` a step's, to the second. Throws a
 * `RangeError` on a zone or locale Intl doesn't know.
 */
export const clockOf = (locale: string, zone: string) => {
  const at = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...options })
  const day = at({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const time = at({ hour: 'numeric', minute: '2-digit' })
  const exact = at({ hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const date = at({ year: 'numeric', month: 'short', day: 'numeric' })
  const dayKey = at({ year: 'numeric', month: 'numeric', day: 'numeric' })
  const tag = (at: number, text: string) => `<time datetime="${new Date(at).toISOString()}">${esc(text)}</time>`
  return {
    day: (at: number) => tag(at, day.format(at)),
    exact: (at: number) => tag(at, exact.format(at)),
    /** A moment after `since`: its time alone on the same day, else its day too. */
    after: (since: number, at: number) => tag(at, (dayKey.format(since) === dayKey.format(at) ? time : day).format(at)),
    /** The days from `first` to `last`, and the zone the times are in: `Dec 18, 2026 · GMT-3`. */
    span: (first: number, last: number) => `${esc(date.formatRange(first, last))} · times in ${esc(at({ timeZoneName: 'short' }).formatToParts(first).find((p) => p.type === 'timeZoneName')!.value)}`,
  }
}
type Clock = ReturnType<typeof clockOf>

const SCRIPT = `document.documentElement.classList.add('js')
for (const b of document.querySelectorAll('[data-copy-code]')) b.addEventListener('click', () => navigator.clipboard.writeText(b.closest('figure.code').querySelector('code').textContent))
const nav = document.querySelector('nav.toc')
const mark = () => {
  let id = ''
  try { id = decodeURIComponent(location.hash.slice(1)) } catch {}
  const pane = (id && document.getElementById(id)?.closest('.pane')) || document.getElementById('brief')
  for (const a of nav.querySelectorAll('a')) {
    const on = a.hash === '#' + pane.id
    a.setAttribute('aria-current', String(on))
    if (on && (a.offsetTop < nav.scrollTop || a.offsetTop + a.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTop = a.offsetTop - nav.clientHeight / 3
  }
}
addEventListener('hashchange', mark); mark()`

const CSS = `
:root { --sp-xs: 4px; --sp-s: 6px; --sp-m: 8px; --sp-l: 12px; --sp-xl: 16px; --fs-xs: .6875rem; --fs-s: .75rem; --fs-m: .8125rem; --fs-l: .875rem; --radius: 4px; --radius-control: 4px;
  --soft-line: color-mix(in srgb, var(--line) 55%, transparent); --measure: 46rem; }
* { box-sizing: border-box; }
html { scroll-padding-top: 16px; }
body { margin: 0; padding: 0 16px; background: var(--wall); color: var(--ink); font: 400 15px/1.6 var(--ui);
  display: grid; grid-template-columns: minmax(0, var(--measure)); justify-content: center; grid-template-areas: "head" "nav" "main"; }
body > header { grid-area: head; padding: 24px 0 12px; }
nav.toc { grid-area: nav; }
main { grid-area: main; min-width: 0; padding-bottom: 64px; }
h1 { font: 900 1.5rem/1.2 var(--display); margin: 0 0 6px; overflow-wrap: anywhere; }
h2 { font: 800 1.15rem/1.3 var(--display); margin: 0; overflow-wrap: anywhere; }
a { color: var(--accent); }
.credit { color: var(--muted); font-size: .8125rem; margin: 0 0 4px; }
.meta, .gap { color: var(--muted); font-size: .8125rem; margin: 0; }
.gap { text-align: center; margin: 20px 0; }
nav.toc ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
nav.toc a { display: block; padding: 4px 10px; border: 1px solid var(--soft-line); border-radius: 6px; color: var(--ink); text-decoration: none; font-size: .875rem; line-height: 1.35; overflow-wrap: anywhere; }
nav.toc a:hover { background: var(--panel); }
nav.toc .file { display: none; }
.pane { padding-top: 8px; }
body:has(.pane:target) .pane:not(:target), body:not(:has(.pane:target)) .pane:not(#brief) { display: none; }
.turn { position: relative; background: var(--panel); border: 1px solid var(--soft-line); border-radius: 10px; padding: 14px 20px 16px; margin: 0 0 14px; }
.turn:target { border-color: var(--accent); }
.turn > a.n { position: absolute; top: 14px; right: 16px; color: var(--muted); font-size: .75rem; text-decoration: none; }
.turn > a.n:hover { color: var(--accent); }
.who { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; margin: 0 40px 6px 0; color: var(--muted); font-size: .8125rem; }
.who strong { color: var(--ink); font-size: .875rem; }
.who .peer { color: var(--accent); font-size: .75rem; }
.step + .said, .said + .step, .said + .said, .said + .shown, .shown + details, .said + details, details + .said { margin-top: 14px; }
.said.prompt > .md { background: color-mix(in srgb, var(--accent) 8%, var(--panel-2)); border-radius: 8px; padding: 10px 14px; }
.said .md h1 { font-size: 1.1em; } .said .md h2 { font-size: 1.04em; } .said .md :is(h3, h4, h5, h6) { font-size: 1em; }
details { margin: 8px 0; }
details > summary { cursor: pointer; color: var(--muted); font-size: .85rem; }
.step { border-left: 2px solid var(--line); padding-left: 10px; margin: 8px 0; }
.step h3 { font: 800 .85rem/1.3 var(--display); letter-spacing: .04em; text-transform: uppercase; color: var(--muted); margin: 12px 0 4px; }
.shown { margin: 8px 0; color: var(--muted); font-size: .8125rem; }
.shown a { display: inline-block; padding: 2px 10px; border: 1px solid var(--soft-line); border-radius: 999px; background: var(--panel-2); text-decoration: none; margin: 2px 4px 2px 0; font-size: .875rem; }
pre.plain { background: var(--sunk); padding: 8px 10px; border-radius: 4px; overflow: auto; font: 400 .8rem/1.5 var(--mono); white-space: pre-wrap; }
.doc > .meta { margin-top: 4px; }
.sheet { background: var(--panel); border: 1px solid var(--soft-line); border-radius: 10px; padding: 16px 20px; margin-top: 14px; }
.sheet.page { padding: 0; overflow: hidden; }
.sheet.page iframe { display: block; width: 100%; height: 80vh; border: 0; background: #fff; }
.about { margin: 10px 0 0; color: var(--muted); font-size: .8125rem; }
.about h3 { font: 700 .8125rem/1.3 var(--ui); color: var(--ink); margin: 10px 0 2px; }
.about p { margin: 8px 0 0; }
.about ul { margin: 0; padding-left: 18px; }
.about li { overflow-wrap: anywhere; }
.doc img.inlined, .md img.inlined { max-width: 100%; height: auto; display: block; }
.image-ref { display: inline-block; padding: 1px 8px; border: 1px dashed var(--line-strong); border-radius: 4px; color: var(--muted); font-size: .85em; }
html:not(.js) [data-copy-code] { display: none; }
@media (min-width: 1100px) {
  body { padding: 0 32px; grid-template-columns: 17rem minmax(0, var(--measure)); grid-template-rows: auto 1fr; grid-template-areas: "head main" "nav main"; column-gap: 48px; justify-content: center; }
  body > header { padding: 32px 0 20px; }
  main { padding-top: 24px; }
  nav.toc { position: sticky; top: 0; align-self: start; max-height: 100vh; overflow-y: auto; padding-bottom: 24px; }
  nav.toc ol { flex-direction: column; gap: 2px; }
  nav.toc a { border: 0; padding: 6px 10px; }
  nav.toc .file { display: block; color: var(--muted); font-size: .75rem; font-weight: 400; margin-top: 1px; }
  .pane.wide { width: max(100%, min(72rem, calc(50vw + 10rem))); max-width: none; }
}
@media (min-width: 1800px) {
  :root { --measure: 60rem; }
  .md > :is(p, ul, ol, blockquote, h1, h2, h3, h4, h5, h6) { max-width: 46rem; }
  .pane.wide { width: max(100%, min(84rem, calc(50vw + 17rem))); }
}
@media print { nav.toc { display: none; } body { display: block; } .pane { display: block !important; } }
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

const stepHtml = (step: Step, include: ReadonlySet<string>, clock: Clock): string => {
  const when = include.has('timing') ? ` · ${clock.exact(step.at)}` : ''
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

/** Who spoke, and when if the export carries times. */
const who = (name: string, when: string, mark = '') => `<p class="who"><strong>${esc(name)}</strong>${mark}${when}</p>`

const postWith = (images: ReadonlyMap<string, string>) => (m: Letter) => m.notice ? `<p class="meta">${esc(m.heading)} · ${esc(m.notice)}</p>` : `<section class="said">${who(m.heading, '')}${reportHtml(m.text, images, [])}${m.notes.length ? `<p class="meta">${m.notes.map(esc).join(' · ')}</p>` : ''}</section>`

/** Steps stay visible in a message timeline so the reader can follow the order of events. */
const turnHtml = (i: number, x: Section & { user: string; prefix: string }, clock: Clock, chosen: ReadonlyMap<string, Document>, post: ReturnType<typeof postWith>) => {
  const { n, turn, from } = x.selected[i]
  const line = timeline(x.mail, x.selected, i)
  const { include } = x
  const timing = include.has('timing')
  const prompted = include.has('prompts')
  const parts = line.before.map(post)
  if (prompted) parts.push(`<section class="said prompt">${who(from ? speaker(from) : x.user, timing ? clock.day(turn.startedAt) : '', from ? '<span class="peer">peer</span>' : '')}${words(turn.prompt)}</section>`)
  const docs = [...new Set(turn.steps.flatMap((s) => s.t === 'shown' && s.kind === 'file' && chosen.has(handleOf(s.target)) ? [handleOf(s.target)] : []))]
  if (docs.length) parts.push(`<p class="shown">Shown ${docs.map((h) => `<a href="#doc-${h}">${titleOf(chosen.get(h)!)}</a>`).join('')}</p>`)
  const steps = line.steps.map((s) => 't' in s ? stepHtml(s, include, clock) : post(s)).filter(Boolean)
  if (x.mail.lines.length) parts.push(...steps)
  else if (steps.length) parts.push(`<details><summary>${plural(steps.length, 'step')}</summary>${steps.join('')}</details>`)
  if (include.has('answers')) {
    const at = turn.answeredAt
    const when = !timing || at === undefined ? '' : prompted ? clock.after(turn.startedAt, at) : clock.day(at)
    const body = turn.error !== undefined ? (turn.answer !== undefined ? words(turn.answer) : '') + `<p><strong>Turn failed</strong></p>${pre(turn.error)}`
      : turn.answer !== undefined ? words(turn.answer) : '<p class="meta">No answer recorded.</p>'
    parts.push(`<section class="said answer">${who(speaker(x.callsign), when)}${body}</section>`)
  }
  parts.push(...line.after.map(post))
  if (!parts.length) parts.push('<p class="meta">No activity in the selected categories.</p>')
  return `<article class="turn" id="turn-${x.prefix}${n}" aria-label="Turn ${n}"><a class="n" href="#turn-${x.prefix}${n}">#${n}</a>${parts.join('')}</article>`
}

/**
 * Words drawn as the Brief's are, each image in them, outside code, drawn by `image` in its place. A placeholder that
 * lands inside a tag (a link's title or address) is dropped: only text between tags becomes an image.
 */
const drawn = (text: string, image: (i: Image) => string) => {
  const { text: escaped, images } = scanned(text)
  const parts = markdownHtml(escaped).split(/(<[^>]*>)/)
  return `<div class="md">${parts.map((part, k) => part.replace(/\uE000(\d+)\uE001/g, (_, n) => (k % 2 ? '' : image(images[Number(n)])))).join('')}</div>`
}

/** An image an export doesn't carry, named where it stood: its alt, its ref, and why. */
const placeholder = ({ alt, ref }: Image, why: string) =>
  `<span class="image-ref">Image${alt ? ` “${esc(alt)}”` : ''} · <code>${esc(ref)}</code> · ${esc(why)}</span>`

const words = (text: string) => drawn(text, (i) => placeholder(i, 'not included'))

const STATES: Record<Asset['state'], string> = {
  available: 'not included', missing: 'missing', refused: "refused: not a png, jpeg, gif or webp file of at most 20 MB in the report's folder", remote: 'an address elsewhere, never fetched', outside: 'outside the folders the report was shown with',
}

/** A report's words, each chosen image drawn in place of its ref as a data: URI, every other one a placeholder saying why. */
export const reportHtml = (text: string, uris: ReadonlyMap<string, string>, assets: readonly Asset[]) => {
  const states = new Map(assets.map((a) => [a.ref, a.state]))
  return drawn(text, (i) => uris.has(i.ref)
    ? `<img class="inlined" src="${uris.get(i.ref)}" alt="${esc(i.alt)}">`
    : placeholder(i, STATES[states.get(i.ref) ?? 'available']))
}

/** A document's title as shown, its file and folder hint alone when it had none. */
const titleOf = (d: Document) => esc(d.titles.find(pathless) ?? d.where)

const docHtml = ({ document: d, text }: Chosen[number], x: HtmlExport) => {
  const prefix = x.sections.length === 1 ? '' : (x.sections.findIndex((s) => s.selected.some(({ turn }) =>
    turn.steps.some((step) => step.t === 'shown' && step.target === d.target))) + 1) + '-'
  const turns = [...new Set(d.showings.map((s) => s.n))]
  const titles = d.titles.filter(pathless)
  const times = d.showings.length > turns.length ? ' ' + plural(d.showings.length, 'time') : ''
  const facts = [...(titles.length ? [esc(d.where)] : []), esc(d.kind), ...(d.size === undefined ? [] : [d.size + ' bytes']),
    d.kept ? esc(keptAs(d.kept)) : `shown${times} in ${turns.map((n) => `<a href="#turn-${prefix}${n}">#${n}</a>`).join(', ')}`,
    ...(titles.length > 1 ? [`also shown as ${titles.slice(1).map((t) => `“${esc(t)}”`).join(', ')}`] : []),
    ...(d.kind === 'html' && x.pages.get(d.handle)!.lost.length ? [lostLine(x.pages.get(d.handle)!)] : []),
    ...(d.state === 'changed' ? ['modified after it was shown: this is the file as it is now'] : [])]
  const uris = x.inlined.get(d.handle) ?? new Map<string, string>()
  const body = d.kind === 'markdown' ? reportHtml(text!, uris, x.assets[d.handle] ?? [])
    : d.kind === 'text' ? pre(text!.replace(/\n$/, ''))
      : d.kind === 'image' && x.images.has(d.handle) ? `<img class="inlined" src="${x.images.get(d.handle)}" alt="${esc(titles.at(-1) ?? d.name)}">`
        : d.kind === 'image' ? `<p class="meta">Not embedded: its bytes are no png, jpeg, gif, webp or avif image.</p>`
        : d.kind === 'html' ? frameOf(x.pages.get(d.handle)!, titleOf(d))
        : `<p class="meta">Not embedded: the tower reads only the types it knows for an export.</p>`
  const about = d.kind === 'html' ? aboutOf(x.pages.get(d.handle)!, x.left[d.handle]) : ''
  return `<section class="pane doc${d.kind === 'markdown' ? '' : ' wide'}" id="doc-${d.handle}"><h2>${titleOf(d)}</h2><p class="meta">${facts.join(' · ')}</p><div class="sheet${d.kind === 'html' ? ' page' : ''}">${body}</div>${about}</section>`
}

/**
 * A page in a frame of its own: its text as `srcdoc`, so it inherits this document's policy and loads nothing; sandboxed
 * to scripts alone, at an origin of its own, so it can't reach this document, navigate it, open windows or store
 * anything. It loads when its pane is first shown.
 */
const frameOf = (page: Embedding, title: string) =>
  `<iframe sandbox="allow-scripts" loading="lazy" title="${title}" srcdoc="${esc(page.html)}"></iframe>`

/** What a page's facts line says when it goes without files it loads: how many, and where they are named. */
const lostLine = (page: Embedding) => `${plural(page.lost.length, 'file')} it loads left out, named in About this export below`

const listOf = (title: string, items: readonly string[]) => items.length ? `<h3>${title}</h3><ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''

/**
 * What the export did with a page, folded under its frame so nothing covers the page: each file it goes without and why,
 * what its scripts load while running, what it loads online, and what else the export changed; none when there is
 * nothing to say.
 */
const aboutOf = (page: Embedding, left: LeftBehind | undefined) => {
  const parts = [
    left ? `<p>Its files were left out: they don’t fit in the ${left.limit / 1024 / 1024} MB an export carries in all.</p>` : '',
    listOf('Left out', page.lost),
    listOf('Loads while running, and nothing here answers', page.loads),
    listOf('Loads online when this export is opened', page.online.map((o) => o.ref)),
    listOf('Also', page.notes),
  ].filter(Boolean)
  return parts.length ? `<details class="about"><summary>About this export</summary>${parts.join('')}</details>` : ''
}

/** A document's entry in the navigation: its title, wrapping, its file beneath when the title isn't the file. */
const entryOf = (d: Document) => `<span class="title">${titleOf(d)}</span>${d.titles.some(pathless) ? `<span class="file">${esc(d.where)}</span>` : ''}`

/**
 * The export's policy: nothing loads, and only its own script runs. Each embedded page's scripts are named by hash, and
 * its inline handlers too with `'unsafe-hashes'`, since a page's frame inherits this policy and runs only what it names;
 * with pages, the `data:` fonts and media they were given may load, and each exact `https:` origin a page loads a
 * script, stylesheet, font, image or media file from, under that kind's directive alone. No wildcard, no `http:`, no
 * `'unsafe-inline'` script, no eval, and `connect-src` stays closed. An export without pages, or whose pages load
 * nothing elsewhere, names no host.
 */
export const policyOf = (pages: ReadonlyMap<string, Embedding>) => {
  const own = `'sha256-${createHash('sha256').update(SCRIPT).digest('base64')}'`
  const embedded = [...pages.values()]
  const scripts = [...new Set(embedded.flatMap((p) => p.scripts))]
  const handlers = [...new Set(embedded.flatMap((p) => p.handlers))]
  const origins = (directive: string) => [...new Set(embedded.flatMap((p) => p.online.filter((o) => o.directive === directive).map((o) => o.origin)))].sort()
  const sources = (directive: string, base: string[]) => `${directive} ${[...base, ...origins(directive)].join(' ')};`
  const media = pages.size ? ` ${sources('font-src', ['data:'])} ${sources('media-src', ['data:'])}` : ''
  const scriptSrc = [own, ...scripts, ...(handlers.length ? ["'unsafe-hashes'", ...handlers] : [])]
  return `default-src 'none'; ${sources('img-src', ['data:'])}${media} ${sources('style-src', ["'unsafe-inline'"])} ${sources('script-src', scriptSrc)} base-uri 'none'; form-action 'none'`
}

const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64')

/** A self-contained page of the selection: nothing it holds loads anything, and its one script only enhances. */
export const html = (x: HtmlExport): string => {
  const many = x.sections.length > 1
  const first = x.sections[0]
  const clock = clockOf(x.locale, x.zone)
  const chosen = new Map(x.chosen.map((c) => [c.document.handle, c.document]))
  const attachments = new Map<string, string>()
  for (const { document: d } of x.chosen) {
    const uri = x.images.get(d.handle)
    if (uri && d.kept?.collection === 'comms.attachments') attachments.set(x.full ? d.target : d.name, uri)
  }
  const post = postWith(attachments)
  const turns: string[] = []
  if (many) turns.push('<h2>Contents</h2><ol>' + x.sections.map((s) => '<li>' + esc(label(s)) + '</li>').join('') + '</ol>')
  for (const [index, section] of x.sections.entries()) {
    if (many) turns.push(`<h2>${index + 1}. ${esc(label(section))}</h2>`)
    for (const [i, entry] of section.selected.entries()) {
      const prev = section.selected[i - 1]
      if (prev && prev.n + 1 !== entry.n) turns.push(`<p class="gap">${prev.n + 1 === entry.n - 1 ? `Turn ${prev.n + 1}` : `Turns ${prev.n + 1}–${entry.n - 1}`} omitted.</p>`)
      turns.push(turnHtml(i, { ...section, user: x.user, prefix: many ? (index + 1) + "-" : "" }, clock, chosen, post))
    }
    if (!section.selected.length) turns.push(...section.mail.lines.map(post))
    for (const [root, thread] of section.mail.threads) {
      if (thread.length) turns.push(`<details><summary>Thread m${root} · ${plural(thread.length, 'message')}</summary>${thread.map(post).join('')}</details>`)
    }
  }
  const entries = [`<a href="#brief">${many ? 'Contents' : first.selected.length ? 'Brief' : 'Messages'}</a>`, ...x.chosen.map(({ document: d }) => `<a href="#doc-${d.handle}">${entryOf(d)}</a>`), `<a href="#markdown">Markdown</a>`]
  const panes = ['brief', ...x.chosen.map((c) => 'doc-' + c.document.handle), 'markdown']
  const current = `body:not(:has(.pane:target)) nav.toc a[href="#brief"], ${panes.map((id) => `body:has(#${id}:target) nav.toc a[href="#${id}"]`).join(', ')} { background: var(--panel); border-color: var(--line); font-weight: 700; }`
  const vars = { ...Object.fromEntries(Object.entries({ ...palettes[x.scheme], ...faces }).map(([k, v]) => [kebab(k), v])), ...x.tokens }
  const root = `:root { color-scheme: ${x.scheme}; ${Object.entries(vars).map(([k, v]) => `--${k}: ${v};`).join(' ')} }`
  const csp = policyOf(x.pages)
  const range = many ? plural(x.sections.length, 'source') : first.selected.length ? `${plural(first.selected.length, 'turn')}: ${runsOf(first.selected.map((e) => e.n))}` : plural(first.mail.lines.length, 'message')
  const span = !many && first.include.has('timing') && first.selected.length ? ` · ${clock.span(first.selected[0].turn.startedAt, first.selected.at(-1)!.turn.startedAt)}` : ''
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${esc(csp)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(x.title)}</title>
<style>${root}${CSS}${current}${markdownCss}</style>
</head>
<body>
<header>
<h1>${esc(x.title)}</h1>
${x.lead.map((line) => line + '\n').join('')}<p class="meta">${esc(range)}${span}</p>
</header>
<nav class="toc" aria-label="Sections"><ol>${entries.map((e) => `<li>${e}</li>`).join('')}</ol></nav>
<main>
<section class="pane" id="brief">
${turns.join('\n')}
</section>
${x.chosen.map((c) => docHtml(c, x)).join('\n')}
<section class="pane wide" id="markdown"><h2>Markdown</h2><p class="meta">This export as Markdown, byte for byte.</p><div class="sheet"><p><a download="${esc(x.markdownName)}" href="data:text/markdown;charset=utf-8;base64,${base64(x.markdown)}">Download ${esc(x.markdownName)}</a></p><details><summary>Show the Markdown</summary>${pre(x.markdown)}</details></div></section>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`
}
