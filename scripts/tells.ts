/**
 * Tells: slips that reviews and the design rules keep catching, checked so a reviewer no longer has to. Each is a
 * pattern a machine finds without judgment, read one line at a time, so each checks a slip's common forms, not every
 * way to make it. Two now:
 *
 * Side stripes, the tell the design rules name first (a bar down one side of a box, `examples/extensions/tower-design`).
 * It reads every stylesheet and every source that carries CSS under `src`, `renderers`, `extensions` and `examples`,
 * built output aside, and finds:
 *
 * - a side border (`border-left`, `-right`, `-inline-start`, `-inline-end`, or their `-width`) wider than 2px, or as
 *   wide as a variable says, or 2px in anything but `--line` or `--line-strong`: a quote's 2px rule in `--line` is
 *   allowed;
 * - a side border's colour (`border-left-color` and the rest) other than `--line`, `--line-strong` or transparent,
 *   which turns that quote's rule into a stripe;
 * - a four-value `border-width` whose left or right side is wider than 1px and than its top and bottom;
 * - an inset `box-shadow` layer offset sideways and not down, `inset` first or last, in any unit or a variable.
 *
 * A declaration split over lines, or a stripe drawn by a pseudo-element's background, goes unseen.
 *
 * Stacked doc blocks: a `/**` block that closes on the line right above another opens. It comes of inserting a
 * declaration between another's doc and that declaration, or of leaving a removed one's doc behind: the declaration
 * under both then carries a doc written for something else, and the one it was written for has none. It reads every
 * `.ts`, `.js` and `.mjs` under those folders, `scripts` and `test`. A block that stands alone (`@typedef`,
 * `@callback`, `@import`) may sit above another.
 *
 *   npm run tool:tells     every tell found, by file and line; exits 1 on any
 *
 * `PENDING` names the files a later pass fixes, skipped until it does: that pass deletes its entries.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const SCANNED = ['src', 'renderers', 'extensions', 'examples']
const SKIPPED_DIRS = new Set(['node_modules', 'out', 'dist'])
const STYLED = new Set(['.css', '.ts', '.js', '.html'])
const CODE = new Set(['.ts', '.js', '.mjs'])

/** The files a later design pass covers, skipped until it lands: none now. */
const PENDING = new Set<string>()

const SIDE_BORDER = /border-(?:left|right|inline-start|inline-end)(?:-width)?\s*:\s*([^;}]+)/g
const SIDE_COLOUR = /border-(?:left|right|inline-start|inline-end)-color\s*:\s*([^;}]+)/g
const BORDER_WIDTHS = /border-width\s*:\s*([^;}]+)/g
const SHADOW = /box-shadow\s*:\s*([^;}]+)/g
const QUIET = /^\s*(?:0(?![.\d])|[01](?:\.\d+)?px\b|2px\s+solid\s+var\(--line(?:-strong)?\))/
const QUIET_COLOUR = /^\s*(?:var\(--line(?:-strong)?\)|transparent|inherit|initial|unset)\s*$/
const ZERO = /^-?0(?:\.0+)?(?:[a-z%]+)?$/

/** Why a side border's value is a stripe, or nothing when it isn't one. */
function borderTell(value: string): string | undefined {
  if (/^\s*(?:none|0|inherit|initial|unset)\b/.test(value) || QUIET.test(value)) return undefined
  const width = /^\s*([\d.]+)px/.exec(value)
  if (width) return Number(width[1]) > 2 ? `a ${width[1]}px side border` : `a 2px side border in a colour`
  if (/^\s*(?:var|calc|round|max|min)\(/.test(value)) return 'a side border as wide as a variable says'
  return undefined
}

/** The space-separated parts of a value, a function call with its arguments one part. */
function parts(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let part = ''
  for (const c of value.trim()) {
    if (c === '(') depth++
    if (c === ')') depth--
    if (/\s/.test(c) && depth === 0) {
      if (part) out.push(part)
      part = ''
    } else part += c
  }
  return part ? [...out, part] : out
}

/** The comma-separated layers of a `box-shadow`, commas inside a function call kept. */
function layers(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let layer = ''
  for (const c of value) {
    if (c === '(') depth++
    if (c === ')') depth--
    if (c === ',' && depth === 0) {
      out.push(layer)
      layer = ''
    } else layer += c
  }
  return [...out, layer]
}

const isLength = (part: string) => /^-?[\d.]/.test(part) || /^(?:var|calc|round|max|min)\(/.test(part)

/** Why a `box-shadow` draws a stripe: an inset layer offset sideways and not down, in any unit or as a variable says. */
function shadowTell(value: string): string | undefined {
  for (const layer of layers(value)) {
    const p = parts(layer)
    if (!p.includes('inset')) continue
    const [x, y] = p.filter((q) => q !== 'inset' && isLength(q))
    if (x !== undefined && !ZERO.test(x) && (y === undefined ? false : ZERO.test(y))) return `an inset shadow ${x} sideways`
  }
  return undefined
}

/** Why a four-value `border-width` draws a stripe: a left or right side wider than 1px and wider than the others. */
function widthsTell(value: string): string | undefined {
  const p = parts(value)
  if (p.length !== 4) return undefined
  const px = p.map((q) => (/^[\d.]+px$/.test(q) ? Number.parseFloat(q) : ZERO.test(q) ? 0 : Number.NaN))
  const [top, right, bottom, left] = px
  const side = Math.max(right, left)
  return side > 1 && side > Math.max(top, bottom) ? `a side border ${side}px wide in a border-width` : undefined
}

/** Why a side border's colour is a stripe: any colour but the line's, which turns a quote's rule into a stripe. */
const colourTell = (value: string) => (QUIET_COLOUR.test(value) ? undefined : 'a side border in a colour')

const DOC_OPENS = /^\s*\/\*\*(?!\*)/
const DOC_CLOSES = /\*\/\s*$/
const STANDS_ALONE = /@(?:typedef|callback|import)\b/
/** A doc that closes with code after it on its line, as an inline tag on an array item: no block above a declaration. */
const CLOSES_INLINE = /\*\/(?!\s*$)/

function* files(dir: string, extensions: Set<string>): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) yield* files(full, extensions)
    } else if (extensions.has(path.extname(name))) yield full
  }
}

type Tell = { file: string; line: number; why: string; text: string }

function stripesIn(file: string): Tell[] {
  const rel = path.relative(ROOT, file)
  if (PENDING.has(rel)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((text, i) => {
      const found = [
        ...[...text.matchAll(SIDE_BORDER)].flatMap((m) => borderTell(m[1]) ?? []),
        ...[...text.matchAll(SIDE_COLOUR)].flatMap((m) => colourTell(m[1]) ?? []),
        ...[...text.matchAll(BORDER_WIDTHS)].flatMap((m) => widthsTell(m[1]) ?? []),
        ...[...text.matchAll(SHADOW)].flatMap((m) => shadowTell(m[1]) ?? []),
      ]
      return found.map((why) => ({ file: rel, line: i + 1, why, text: text.trim() }))
    })
}

/** Each doc block that opens on the line right under another's close, the one above not a block that stands alone. */
function stackedIn(file: string): Tell[] {
  const rel = path.relative(ROOT, file)
  const lines = readFileSync(file, 'utf8').split('\n')
  const found: Tell[] = []
  let opened: number | undefined
  lines.forEach((text, i) => {
    if (opened === undefined && DOC_OPENS.test(text) && !CLOSES_INLINE.test(text)) opened = i
    if (opened === undefined || !DOC_CLOSES.test(text)) return
    const next = lines[i + 1] ?? ''
    if (DOC_OPENS.test(next) && !STANDS_ALONE.test(lines.slice(opened, i + 1).join('\n')))
      found.push({ file: rel, line: i + 2, why: 'a doc block right under another', text: next.trim() })
    opened = undefined
  })
  return found
}

const report = (tells: Tell[], fix: string) => {
  for (const t of tells) console.log(`${t.file}:${t.line}  ${t.why}\n    ${t.text.length > 160 ? `${t.text.slice(0, 160)}…` : t.text}`)
  if (tells.length) console.log(`\n${fix}\n`)
}

const stripes = SCANNED.flatMap((dir) => [...files(path.join(ROOT, dir), STYLED)].flatMap(stripesIn))
const stacked = [...SCANNED, 'scripts', 'test'].flatMap((dir) => [...files(path.join(ROOT, dir), CODE)].flatMap(stackedIn))
report(stripes, `${stripes.length} side stripe${stripes.length === 1 ? '' : 's'}. Draw status as a lamp and a word, selection as a fill (--selected-fill), and a box that must shout with a full border.`)
report(stacked, `${stacked.length} stacked doc block${stacked.length === 1 ? '' : 's'}. The declaration under them carries a doc written for another: move each doc onto the declaration it describes, merge the two into one block when both describe it, or delete a removed declaration's leftover.`)
if (stripes.length || stacked.length) process.exit(1)
console.log('no side stripes, no stacked doc blocks')
