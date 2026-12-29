/**
 * `tower look`: a page rendered once in headless Chrome (`src/headless.ts`) before a worker shows it, answering a
 * picture of it, its size, and everything it said to the console. It renders files and loopback URLs only: a page runs
 * its JavaScript, and a worker looks at what it wrote or serves itself, never at a page on another host.
 */
import { existsSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { CliError } from './cli-error.ts'
import { usageLine } from './cli-verbs.ts'
import { CHROME_FIX, chromePath, NOT_LOADED, sleep, withPage, type Heard, type Stall } from './headless.ts'
import { plural } from './shared/format.ts'

/** How long a page may keep drawing after its load event, its fonts and two frames: a chart that animates in. */
const SETTLE_MS = 500

/** How long its fonts are waited for: a font request that never answers holds `document.fonts.ready` back forever. */
const FONTS_MS = 2000

/** The tallest picture taken, in CSS pixels: past it the picture shows the top and says how much is left out. */
const TALLEST = 4000

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/** The URL to render for what a worker named: a file, or an http(s) URL on this machine's loopback. */
export const lookable = (target: string): string => {
  if (/^https?:\/\//.test(target)) {
    const { hostname } = new URL(target)
    if (!LOOPBACK.has(hostname)) throw new CliError(`${target} is not on this machine: tower look renders files and loopback URLs only`, 'save the page to a file, or serve it on 127.0.0.1, and look at that')
    return target
  }
  const file = path.resolve(target.startsWith('file://') ? fileURLToPath(target) : target)
  if (!existsSync(file)) throw new CliError(`No file at ${file}`)
  return pathToFileURL(file).href
}

const sizeOf = (value: string): { width: number; height: number } => {
  const [width, height] = value.split('x').map(Number)
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0)) throw new CliError(`--size takes <width>x<height>, such as 390x844: not "${value}"`)
  return { width, height }
}

/** Where a picture goes unless `--shot` names a file: a fresh name under the machine's temporary folder. */
const shotIn = (url: string): string => {
  const dir = path.join(os.tmpdir(), 'tower-look')
  mkdirSync(dir, { recursive: true })
  const { pathname } = new URL(url)
  const name = path.basename(pathname, path.extname(pathname)) || 'page'
  return path.join(dir, `${name}-${Date.now()}.png`)
}

const heardLine = ({ source, level, text }: Heard): string => `  ${level}  ${source}: ${text}`

const SETTLED = `Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, ${FONTS_MS}))]).then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))`
const MEASURED = '[document.documentElement.scrollWidth, document.documentElement.scrollHeight]'

/** The lines `tower look` prints of one render. */
/** What a stalled load says: the picture and the console are of the page as it was drawn when the wait ended. */
const stallLines = ({ afterMs, open }: Stall): string[] => [
  `The load event never came in ${afterMs / 1000} s: what follows is the page as drawn then, ${open.length ? `with ${plural(open.length, 'request')} still unanswered:` : 'with no request left open.'}`,
  ...open.map((url) => `  ${url}`),
]

const lookLines = (url: string, window: { width: number; height: number }, shot: string, page: { width: number; height: number }, heard: Heard[], stall: Stall | undefined): string[] => {
  const errors = heard.filter((h) => h.level === 'error').length
  return [
    `Looked at ${url} in a ${window.width}x${window.height} window.`,
    ...(stall ? stallLines(stall) : []),
    `Shot: ${shot}${page.height > TALLEST ? ` (the top ${TALLEST} px of ${page.height})` : ''}`,
    `Page: ${page.width}x${page.height}${page.width > window.width ? `, wider than the window: something overflows sideways` : ''}`,
    heard.length ? `Heard ${plural(heard.length, 'message')}${errors ? `, ${plural(errors, 'error')}` : ''}:` : 'Heard nothing on the console.',
    ...heard.map(heardLine),
  ]
}

export const look = async (args: string[]): Promise<void> => {
  const parsed = (() => {
    try {
      return parseArgs({ args, allowPositionals: true, options: { size: { type: 'string', default: '1280x800' }, shot: { type: 'string' } } })
    } catch (err) {
      throw new CliError(`${(err as Error).message}. ${usageLine('look')}`)
    }
  })()
  const [target, ...extra] = parsed.positionals
  if (!target || extra.length) throw new CliError(usageLine('look'))
  const url = lookable(target)
  const window = sizeOf(parsed.values.size)
  const shot = parsed.values.shot === undefined ? shotIn(url) : path.resolve(parsed.values.shot)
  try {
    const lines = await withPage(url, window, async (page) => {
      await page.eval(SETTLED)
      await sleep(SETTLE_MS)
      const [width, height] = (await page.eval(MEASURED)) as [number, number]
      await page.tall(shot, Math.min(Math.max(height, window.height), TALLEST))
      return lookLines(url, window, shot, { width, height }, page.heard, page.stall)
    })
    console.log(lines.join('\n'))
  } catch (err) {
    const failed = err as NodeJS.ErrnoException
    if (failed.code === 'ENOENT' && failed.path === chromePath()) throw new CliError(`No Chrome at ${chromePath()}: tower look renders the page in headless Chrome`, CHROME_FIX)
    if (failed.code === NOT_LOADED) throw new CliError(failed.message)
    throw err
  }
}
