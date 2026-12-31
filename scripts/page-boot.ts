/**
 * The tower page boots: `/` opened in headless Chrome over a tower alone, its first board arrives and it draws the
 * sidebar's floor under its sign and the skyline's building under the welcome a system with no workers yet shows; a
 * click on the folded floor's sign unfolds it to its drafts tray, counting the one item kept. No page error, unhandled
 * rejection, console error or failed load on the way, and no more requests, nor modules among them, than its budgets
 * (`BOOT_REQUESTS`). CI runs it beside Tower 3D's boot.
 *
 * Then, over a second system holding one worker the host stopped mid-turn, its card opened on its Reviews tab: every
 * module loads once on the page. A served module and the file it re-exports are one instance (`pressing`, `drawPanel`);
 * a press through `/lib/view.js` holds a request open, and a click on the Reviews tab's Resolve, a control of the same
 * identity wired through the reviews client's own import, is ignored, sending nothing; and no file below `src/` or package is fetched twice, at its URL or at its hashed one.
 *
 *   npm run test:page-boot
 *
 * The tower runs alone (`scripts/tower-alone.ts`) over a throwaway system root holding one project, its hub an empty
 * directory, and one draft kept in its collection, with the quota probe off: no host, terms or sessions, so the board
 * says the host is down and the page draws that. The second root adds a session log, its hub a git repository.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { libraryUrls, SERVER_ONLY } from '../src/tower/served.ts'
import { withPage } from './drive.ts'
import { withTower } from './tower-alone.ts'

const DRAWN_MS = 15_000

/**
 * What the page may request from its load to its floor unfolded, each about a quarter over what was measured: in all,
 * and the modules (`.js`) among them, each counted once. Counts, never time: a timing gate flakes on a shared runner.
 */
const BOOT_REQUESTS = { all: 290, modules: 250 }

type Requested = { all: number; modules: number }

const requestedOf = (urls: string[]): Requested => ({ all: urls.length, modules: new Set(urls.map((url) => new URL(url).pathname).filter((p) => p.endsWith('.js'))).size })

/** Each count over its budget, in words that say what grew. */
const requestProblems = (requested: Requested) =>
  (Object.keys(BOOT_REQUESTS) as (keyof Requested)[]).flatMap((kind) =>
    requested[kind] > BOOT_REQUESTS[kind]
      ? [`the boot requested ${requested[kind]} ${kind === 'all' ? 'URLs' : 'modules'}, over its budget of ${BOOT_REQUESTS[kind]}: if the growth is deliberate, raise BOOT_REQUESTS in scripts/page-boot.ts in this PR`]
      : [],
  )

function seed(root: string) {
  const hub = path.join(root, 'lab')
  const drafts = path.join(root, 'collections', 'lab', 'drafts')
  mkdirSync(hub)
  mkdirSync(drafts, { recursive: true })
  writeFileSync(path.join(drafts, '20261004T150000Z-a-kept-prompt.md'), '# A kept prompt\n\nStarts a worker later.\n')
  return {
    runtimes: { claude: { argv: ['claude'] } },
    projects: { lab: { name: 'lab', hub, repos: [] } },
    collections: { drafts: { label: 'Drafts', description: 'Prompts kept for later.' } },
    extensions: { quota: { off: true } },
  }
}

/** In the page: waits up to DRAWN_MS for every selector to match. */
const until = (...css: string[]) => `(async () => {
  const drawn = () => ${JSON.stringify(css)}.every((s) => document.querySelector(s))
  for (const end = Date.now() + ${DRAWN_MS}; !drawn() && Date.now() < end;) await new Promise((r) => setTimeout(r, 50))
})()`

/** In the page: the middle of the floor's fold button. */
const FOLD = `(() => { const r = document.querySelector('#floors .floor [data-floor-fold]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`

/** In the page: what it drew. */
const DRAWN = `({
  floors: document.querySelectorAll('#floors .floor').length,
  floor: document.querySelector('#floors .floor .sign .name')?.textContent ?? null,
  buildings: document.querySelectorAll('[data-view="tower/skyline"] .city .building').length,
  welcome: !!document.querySelector('[data-view="tower/skyline"] .welcome'),
})`

type Drawn = { floors: number; floor: string | null; buildings: number; welcome: boolean }

/** In the page: whether the click unfolded the floor, and the drafts its tray counts. */
const UNFOLDED = `({
  unfolded: document.querySelector('#floors .floor [data-floor-fold]')?.getAttribute('aria-expanded') === 'true',
  drafts: document.querySelector('#floors .floor [data-view="drafts/tray"] .tray')?.textContent.match(/(\\d+) in drafts/)?.[1] ?? null,
})`

type Unfolded = { unfolded: boolean; drafts: string | null }

/** What a booted page fails to show, in words. */
const problems = (d: Drawn, { unfolded, drafts }: Unfolded, requested: Requested, errors: string[]) => [
  ...(d.floors === 1 && d.floor === 'lab' ? [] : [`the sidebar drew ${d.floors} floors${d.floor ? ` (first ${d.floor})` : ''}, not the floor lab`]),
  ...(unfolded ? [] : ["a click on the floor's sign left it folded"]),
  ...(!unfolded || drafts === '1' ? [] : [`the unfolded floor counts ${drafts ?? 'no'} drafts, not the one kept`]),
  ...(d.buildings === 1 ? [] : [`the skyline drew ${d.buildings} buildings, not one`]),
  ...(d.welcome ? [] : ['no welcome on the skyline']),
  ...requestProblems(requested),
  ...errors,
]

const WORKER = '20261009-224645-4080'

/** The first system with one worker the host stopped mid-turn (a recorded log), in a hub with a review thread to write on. */
function seedWorker(root: string) {
  const config = seed(root)
  const hub = path.join(root, 'lab')
  execFileSync('git', ['init', '-q', '-b', 'main', hub])
  execFileSync('git', ['-C', hub, '-c', 'user.name=page-boot', '-c', 'user.email=page-boot@localhost', 'commit', '-q', '--allow-empty', '-m', 'first'])
  const [header, ...events] = readFileSync(path.join(import.meta.dirname, '..', 'test', 'fixtures', 'host-stopped-mid-turn.jsonl'), 'utf8').trim().split('\n')
  const opened = { ...JSON.parse(header!), id: WORKER, cwd: hub, startedAt: Date.now() - 1000 }
  writeFileSync(path.join(root, 'sessions', `${WORKER}.jsonl`), [JSON.stringify(opened), ...events].join('\n') + '\n')
  return config
}

/** Opens the main checkout's review round with one note from the user, so the Reviews tab draws a Resolve. */
async function openRound(url: string) {
  const res = await fetch(`${url}/reviews/note`, { method: 'POST', headers: { origin: url, 'content-type': 'application/json' }, body: JSON.stringify({ project: 'lab', on: 'main', body: 'A note to resolve.' }) })
  if (!res.ok) throw new Error(`reviews/note refused the round page-boot opens: ${res.status} ${await res.text()}`)
}

/** In the page: what says each module loaded once, with the card view and the Reviews tab mounted. */
const ONCE = `(async () => {
  const same = async (served, file, name) => (await import(served))[name] === (await import(file))[name]
  const identical = { pressing: await same('/lib/view.js', '/shared/press.js', 'pressing'), drawPanel: await same('/lib/view.js', '/shared/panel-kit.js', 'drawPanel') }
  const library = await Promise.allSettled(${JSON.stringify(libraryUrls())}.map((url) => import(url)))
  const unloaded = ${JSON.stringify(libraryUrls())}.filter((_, n) => library[n].status === 'rejected')
  const add = document.querySelector('[data-view="reviews/thread"] [data-resolve]')
  const twin = add.cloneNode(true)
  twin.hidden = true
  document.body.append(twin)
  const { pressing } = await import('/lib/view.js')
  let release
  const held = pressing(twin, () => new Promise((r) => (release = r)))
  await fetch('/config?before-press')
  add.click()
  const busy = add.getAttribute('aria-busy') === 'true'
  await fetch('/config?pressed')
  await fetch('/config?after-press')
  release()
  await held
  twin.remove()
  const fetched = performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((p) => /^\\/(shared|src|vendor)\\//.test(p)).map((p) => p.replace(/\\.[0-9a-f]{10}\\.js$/, '.js'))
  return { identical, unloaded, busy, fetched: fetched.length, twice: [...new Set(fetched.filter((p, i) => fetched.indexOf(p) !== i))] }
})()`

type Once = { identical: Record<string, boolean>; unloaded: string[]; busy: boolean; fetched: number; twice: string[] }

/**
 * The resolves the page sent between the two marker requests ONCE fetches around its click, the second after a round trip
 * to the tower that follows the click. The page's requests reach the driver in the order it sent them, so a resolve the
 * click sends within that round trip is counted; one sent later is not.
 */
async function resolvesDuringPress(requests: string[]) {
  const at = (marker: string) => requests.findIndex((url) => url.endsWith(`/config?${marker}`))
  for (const end = Date.now() + DRAWN_MS; at('after-press') < 0; await new Promise((r) => setTimeout(r, 20))) {
    if (Date.now() > end) throw new Error(`the driver saw no /config?after-press request after the click on the Reviews tab's Resolve: waited ${DRAWN_MS} ms`)
  }
  return requests.slice(at('before-press'), at('after-press')).filter((url) => new URL(url).pathname.endsWith('/resolve')).length
}

/** What a page loading each module once fails to show, in words. */
const onceProblems = (o: Once, resolves: number, errors: string[]) => [
  ...Object.entries(o.identical).flatMap(([name, same]) => (same ? [] : [`${name} is two instances: the library's is not its file's`])),
  ...(o.unloaded.join() === SERVER_ONLY.join() ? [] : [`the library modules a browser couldn't load are ${o.unloaded.join(', ') || 'none'}, not ${SERVER_ONLY.join(', ')} alone`]),
  ...(o.busy ? [] : ["the Reviews tab's Resolve isn't busy while a control of its identity is pressed through /lib/view.js"]),
  ...(resolves === 0 ? [] : [`the Reviews tab's Resolve sent ${resolves} resolve(s) while a control of its identity was in flight`]),
  ...(o.fetched ? [] : ['the page fetched no /shared/, /src/ or /vendor/ module']),
  ...o.twice.map((url) => `${url} was fetched twice`),
  ...errors,
]

/** The second check: one worker's card on its Reviews tab, every module loaded once. */
async function once() {
  await withTower('page-once', seedWorker, async (url) => {
    await openRound(url)
    const { result, resolves, errors } = await withPage(`${url}/#v/tower/card/${encodeURIComponent(`card:${WORKER}`)};reviews/thread`, {}, async (page) => {
      await page.eval(until('[data-view="tower/card"]', '[data-view="reviews/thread"] [data-resolve]'))
      const result = (await page.eval(ONCE)) as Once
      return { result, resolves: await resolvesDuringPress(page.requests), errors: page.errors }
    })
    console.log(`loaded once: ${JSON.stringify({ ...result, resolves })}`)
    const failed = onceProblems(result, resolves, errors)
    if (failed.length) throw new Error(`the tower page did not load each module once:\n  ${failed.join('\n  ')}`)
  })
}

async function main() {
  await withTower('page-boot', seed, async (url) => {
    const started = Date.now()
    const { drawn, tray, requested, errors } = await withPage(`${url}/`, {}, async (page) => {
      await page.eval(until('#floors .floor .sign', '[data-view="tower/skyline"] .city .building'))
      const drawn = (await page.eval(DRAWN)) as Drawn
      if (drawn.floors) {
        await page.mouse(...((await page.eval(FOLD)) as [number, number]))
        await page.press('left', true)
        await page.press('left', false)
        await page.eval(until('#floors .floor [data-view="drafts/tray"] .tray'))
      }
      return { drawn, tray: (await page.eval(UNFOLDED)) as Unfolded, requested: requestedOf(page.requests), errors: page.errors }
    })
    console.log(`drawn in ${Date.now() - started} ms: ${JSON.stringify({ ...drawn, ...tray, requested })}`)
    const failed = problems(drawn, tray, requested, errors)
    if (failed.length) throw new Error(`the tower page did not boot clean:\n  ${failed.join('\n  ')}`)
  })
}

await main().then(once).catch((err: Error) => {
  console.error(err.message)
  process.exitCode = 1
})
