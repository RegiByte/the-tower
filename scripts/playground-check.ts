/**
 * Every playground scene draws: the whole grid (`renderers/playground/`) served alone, as `tool:lib-ui` serves it, opened
 * once in headless Chrome. A scene fails when `playground.ready()` names one of its frames (its module failing to load
 * or to wire), when one of its frames throws or leaves a rejection unhandled (`playground.errors()`), or when one shows
 * a view that couldn't draw (`.view-failed`, which `src/shared/view-host.ts` draws in place of a view that threw). Each
 * failing scene is named with its errors and the frames that showed them; an error the page reports that no frame
 * claims fails the run too. A scene's fixture falling behind what its view reads is the slip it catches; what a scene's
 * steps check is `tool:lib-ui`'s.
 *
 * A scene's views are imported and mounted after it wires, so the frames are read once the page has gone quiet: no
 * request to the server unanswered, none sent and no failure new for `QUIET_MS`. A page that doesn't go quiet within
 * `SETTLE_MS` fails the run, so a slow machine fails it rather than reading the frames early.
 *
 *   npm run test:playground
 *
 * Alone, the grid is the default look in light and dark; the themes the extensions offer are drawn only on a tower
 * (a sandbox's `/r/playground/`).
 */
import { servePlayground } from './playground-serve.ts'
import { type Page, sleep, withPage } from '../src/headless.ts'

const READY_MS = 60_000
/** How long the page must stay quiet before its frames are read, and how long it has to get there. */
const QUIET_MS = 1_500
const SETTLE_MS = 30_000

type Failure = { scene: string; frame: string; error: string }

/** `playground.ready()`'s rejection, a message per frame failed, each `<scene> in <theme>, <scheme>: <error>`. */
const READY = `playground.ready().then(() => [], (err) => (err.errors ?? [err]).map((e) => e.message))`
const LABEL = /^(\S+) in (.+?, (?:light|dark)): ([\s\S]*)$/

/** Each view that couldn't draw, and each error a frame heard, with the frame's scene. */
const IN_FRAMES = `[
  ...playground.cells().flatMap(({ scene, theme, scheme }) =>
    [...playground.cell(scene, theme, scheme).querySelectorAll('.view-failed')].map((e) => ({ scene, frame: theme + ', ' + scheme, error: e.textContent.trim() }))),
  ...playground.errors().map(({ scene, theme, scheme, error }) => ({ scene, frame: theme + ', ' + scheme, error })),
]`

/**
 * Waits until nothing has changed for `QUIET_MS`: the server answered every request, and the page sent none and showed
 * no failure new. False when that never happened within `SETTLE_MS`.
 */
async function quiet(page: Page, open: () => number): Promise<boolean> {
  const look = async () => `${open()} ${page.requests.length} ${page.errors.length} ${((await page.eval(IN_FRAMES)) as unknown[]).length}`
  let last = await look()
  let since = Date.now()
  for (const end = Date.now() + SETTLE_MS; Date.now() < end; await sleep(250)) {
    const now = await look()
    if (now !== last || open() > 0) (last = now), (since = Date.now())
    else if (Date.now() - since >= QUIET_MS) return true
  }
  return false
}

async function failures(url: string, open: () => number): Promise<{ frames: number; failures: Failure[] }> {
  return withPage(url, { width: 1280, height: 800, platform: 'MacIntel' }, async (page) => {
    if ((await page.eval('typeof playground')) === 'undefined') return { frames: 0, failures: [{ scene: 'the playground', frame: 'the page', error: `the playground didn't start\n${page.errors.join('\n')}` }] }
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<string[]>((r) => (timer = setTimeout(() => r([`playground.ready() didn't settle in ${READY_MS / 1000} s`]), READY_MS)))
    const unready = (await Promise.race([page.eval(READY) as Promise<string[]>, late]).finally(() => clearTimeout(timer))).map((line): Failure => {
      const match = LABEL.exec(line)
      return match ? { scene: match[1]!, frame: match[2]!, error: match[3]! } : { scene: 'the playground', frame: 'the page', error: line }
    })
    const settled = await quiet(page, open)
    const restless: Failure[] = settled ? [] : [{ scene: 'the playground', frame: 'the page', error: `the page didn't go quiet for ${QUIET_MS / 1000} s within ${SETTLE_MS / 1000} s, so its views may not have drawn yet` }]
    const framed = [...unready, ...restless, ...((await page.eval(IN_FRAMES)) as Failure[])]
    const claimed = (text: string) => framed.some((f) => text.includes(f.error.split(" couldn't draw: ").at(-1)!))
    const unclaimed = page.errors.filter((text) => !claimed(text)).map((error): Failure => ({ scene: 'the playground', frame: 'the page', error }))
    return { frames: (await page.eval('playground.cells().length')) as number, failures: [...framed, ...unclaimed] }
  })
}

/** The failures by scene, then by error, each error with the frames that showed it. */
const report = (found: Failure[]) => {
  const scenes = new Map<string, Map<string, Set<string>>>()
  for (const { scene, frame, error } of found) {
    const errors = scenes.get(scene) ?? scenes.set(scene, new Map()).get(scene)!
    ;(errors.get(error) ?? errors.set(error, new Set()).get(error)!).add(frame)
  }
  return [...scenes].map(([scene, errors]) => `✖ ${scene}\n${[...errors].map(([error, frames]) => `    ${error.replace(/\n/g, '\n      ')}\n      in ${[...frames].join('; ')}`).join('\n')}`)
}

async function main() {
  const served = await servePlayground()
  const started = Date.now()
  try {
    const { frames, failures: found } = await failures(`${served.url}?alone`, served.open)
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    const lines = report(found)
    for (const line of lines) console.log(line)
    console.log(found.length ? `\nplayground: ${lines.length} failed, over ${frames} frames, in ${seconds} s` : `playground: every scene drew, ${frames} frames in ${seconds} s`)
    if (found.length) process.exitCode = 1
  } finally {
    served.close()
  }
}

await main().catch((err: Error) => {
  console.error(`✖ ${err.message}`)
  process.exitCode = 1
})
