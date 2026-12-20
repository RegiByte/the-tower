/**
 * Tells: fails on a side stripe in the repository's CSS, the tell the design rules name first (a bar down one side of a
 * box, `examples/extensions/tower-design`). It reads every stylesheet and every source that carries CSS under `src`,
 * `renderers`, `extensions` and `examples`, built output aside, and finds:
 *
 * - a side border (`border-left`, `-right`, `-inline-start`, `-inline-end`, or their `-width`) wider than 2px, or as
 *   wide as a variable says, or 2px in anything but `--line` or `--line-strong`: a quote's 2px rule in `--line` is
 *   allowed;
 * - an inset shadow offset sideways (`inset 3px 0 …`), the stripe drawn as a shadow.
 *
 *   npm run tool:tells     every stripe found, by file and line; exits 1 on any
 *
 * `PENDING` names the files a later pass fixes, skipped until it does: that pass deletes its entries.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const SCANNED = ['src', 'renderers', 'extensions', 'examples']
const SKIPPED_DIRS = new Set(['node_modules', 'out', 'dist'])
const EXTENSIONS = new Set(['.css', '.ts', '.js', '.html'])

/** The surfaces the next design pass covers (Tower 3D's panels, the phone, The Week), skipped until it lands. */
const PENDING = new Set([
  'extensions/tower3d/renderer/index.html',
  'extensions/tower3d/kaykit/index.html',
  'extensions/phone/renderer/phone.css',
  'renderers/week/week.css',
])

const SIDE_BORDER = /border-(?:left|right|inline-start|inline-end)(?:-width)?\s*:\s*([^;}]+)/g
const INSET_SIDEWAYS = /inset\s+(-?[\d.]+)px\s+0(?:px)?\b/g
const QUIET = /^\s*(?:0(?![.\d])|[01](?:\.\d+)?px\b|2px\s+solid\s+var\(--line(?:-strong)?\))/

/** Why a side border's value is a stripe, or nothing when it isn't one. */
function borderTell(value: string): string | undefined {
  if (/^\s*(?:none|0|inherit|initial|unset)\b/.test(value) || QUIET.test(value)) return undefined
  const width = /^\s*([\d.]+)px/.exec(value)
  if (width) return Number(width[1]) > 2 ? `a ${width[1]}px side border` : `a 2px side border in a colour`
  if (/^\s*(?:var|calc|round|max|min)\(/.test(value)) return 'a side border as wide as a variable says'
  return undefined
}

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) yield* files(full)
    } else if (EXTENSIONS.has(path.extname(name))) yield full
  }
}

type Tell = { file: string; line: number; why: string; text: string }

function tellsIn(file: string): Tell[] {
  const rel = path.relative(ROOT, file)
  if (PENDING.has(rel)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((text, i) => {
      const found = [
        ...[...text.matchAll(SIDE_BORDER)].flatMap((m) => borderTell(m[1]) ?? []),
        ...[...text.matchAll(INSET_SIDEWAYS)].filter((m) => Number(m[1]) !== 0).map((m) => `an inset shadow ${m[1]}px sideways`),
      ]
      return found.map((why) => ({ file: rel, line: i + 1, why, text: text.trim() }))
    })
}

const tells = SCANNED.flatMap((dir) => [...files(path.join(ROOT, dir))].flatMap(tellsIn))
for (const t of tells) console.log(`${t.file}:${t.line}  ${t.why}\n    ${t.text.length > 160 ? `${t.text.slice(0, 160)}…` : t.text}`)
if (tells.length) {
  console.log(`\n${tells.length} side stripe${tells.length === 1 ? '' : 's'}. Draw status as a lamp and a word, selection as a fill (--selected-fill), and a box that must shout with a full border.`)
  process.exit(1)
}
console.log('no side stripes')
