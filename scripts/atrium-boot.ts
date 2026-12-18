/**
 * The example renderer boots: `examples/extensions/atrium` opened in headless Chrome over a tower alone, as a config
 * that adds it serves it. It draws the floor and its one worker; a click on the worker opens it, with its tabs and its
 * terminal drawn and its time written; a press on the tab of the `files` example, whose view positions its own element,
 * fills the tabs' place with it. The page pins the version its manifest requires. No page error, unhandled rejection, console error or failed load on the way.
 *
 *   npm run test:atrium-boot
 *
 * The tower runs alone (`scripts/tower-alone.ts`), with no host: the worker is a recorded log of one the host stopped,
 * whose terminal is its last screen, read from the log.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withPage } from './drive.ts'
import { withTower } from './tower-alone.ts'

const REPO = path.join(import.meta.dirname, '..')
const WORKER = '20261009-224645-4080'
const DRAWN_MS = 15_000
const example = (id: string) => ({ path: path.join(REPO, 'examples', 'extensions', id) })

function seed(root: string) {
  const hub = path.join(root, 'lab')
  mkdirSync(hub)
  const [header, ...events] = readFileSync(path.join(REPO, 'test', 'fixtures', 'host-stopped-mid-turn.jsonl'), 'utf8').trim().split('\n')
  const opened = { ...JSON.parse(header!), id: WORKER, cwd: hub, startedAt: Date.now() - 1000 }
  writeFileSync(path.join(root, 'sessions', `${WORKER}.jsonl`), [JSON.stringify(opened), ...events].join('\n') + '\n')
  return {
    runtimes: { claude: { argv: ['claude'] } },
    projects: { lab: { name: 'lab', hub, repos: [] } },
    extensions: { quota: { off: true }, atrium: example('atrium'), files: example('files') },
  }
}

/** In the page: waits up to DRAWN_MS for `css` to match, and answers whether it does. */
const drawn = (css: string) => `(async () => {
  const find = () => document.querySelector(${JSON.stringify(css)})
  for (const end = Date.now() + ${DRAWN_MS}; !find() && Date.now() < end;) await new Promise((r) => setTimeout(r, 50))
  return Boolean(find())
})()`

const LINK = `#floors a[href="#${WORKER}"]`

/** What a booted page draws, in the order it is looked for, each by the selector that finds it. */
const PARTS = {
  'the worker on its floor': LINK,
  'the worker view': '#worker [data-view="tower/card"]',
  'the Brief tab': '[data-holds="tabs"] [data-tab="tower/brief"]',
  "an extension's tab, Reviews": '[data-holds="tabs"] [data-tab="reviews/thread"]',
  'the tab of an example extension, Files': '[data-tab="files/explorer"]',
  'the terminal': '[data-view="tower/terminal"] .xterm-screen',
  "the worker's time": `${LINK} [data-since]:not(:empty)`,
}

const FILES = '[data-tab="files/explorer"]'
const FILES_VIEW = '[data-view="files/explorer"]'

/** In the page: why the tab of the `files` example, pressed, isn't filled by its view; `undefined` when it is. */
const unfilled = `(async () => {
  document.querySelector(${JSON.stringify(FILES)}).click()
  if (!(await ${drawn(`${FILES_VIEW} .fx`)})) return "it never drew the files tab's view"
  const height = (el) => Math.round(el.getBoundingClientRect().height)
  const view = document.querySelector(${JSON.stringify(FILES_VIEW)})
  const [has, room] = [height(view), height(view.closest('[data-holds="views"]'))]
  return has > 0 && has === room ? undefined : "the files tab's view is " + has + ' px high, in a place of ' + room
})()`

/** Why the version the page pins at `/tower.js?v=` isn't the one its manifest requires; `undefined` when it is. */
const mispinned = () => {
  const { path: dir } = example('atrium')
  const required = JSON.parse(readFileSync(path.join(dir, 'extension.json'), 'utf8')).requires.tower
  const pinned = /\/tower\.js\?v=([\d.]+)/.exec(readFileSync(path.join(dir, 'client', 'index.html'), 'utf8'))?.[1]
  return pinned === required ? undefined : `index.html pins /tower.js at ${pinned}, and extension.json requires ${required}: move both`
}

await withTower('atrium-boot', seed, async (url) => {
  const { missing, errors } = await withPage(`${url}/r/atrium/`, {}, async (page) => {
    const missing: string[] = []
    for (const [what, css] of Object.entries(PARTS)) {
      if (!(await page.eval(drawn(css)))) missing.push(`it never drew ${what}`)
      else if (css === LINK) await page.eval(`document.querySelector(${JSON.stringify(LINK)}).click()`)
    }
    const blank = missing.length ? undefined : await page.eval(unfilled)
    if (blank) missing.push(String(blank))
    return { missing, errors: page.errors }
  })
  const failed = [mispinned() ?? [], missing, errors].flat()
  if (failed.length) throw new Error(`the example renderer did not boot clean:\n  ${failed.join('\n  ')}`)
  console.log(`drawn: ${Object.keys(PARTS).join(', ')}, the Files view filling its tab`)
}).catch((err: Error) => {
  console.error(err.message)
  process.exitCode = 1
})
