/**
 * A headless Chrome driven over CDP (`src/headless.ts`), for checking renderers: page errors printed as they happen.
 * Steps run in order:
 *
 *   npm run drive -- <url> [--size 1280x800] [--scheme light|dark] [--motion reduce] [--touch] [--throttle 40,20000] [--flag=<chrome flag>]… step…
 *     --touch         a finger for a pointer, from before the navigation: `(pointer: coarse)` and `(hover: none)` match,
 *                     --hover positions the finger, --down left touches, --hover moves it and --up left lifts it
 *     --throttle <latencyMs>,<downKbps>   emulate a slower network from before the navigation: the latency added to
 *                     every request and the download rate in kilobits a second (40,20000 is 40 ms and 20 Mbit/s)
 *     --flag=<f>      pass a flag of Chrome's own, after the driver's; repeat for several (--flag=--lang=pt-BR). Write it
 *                     with =, since every Chrome flag starts with -- and a value after a space that does is refused
 *     --eval '<js>'   evaluate in the page, awaited; prints the result as JSON (fails the run on a throw)
 *     --frame-eval '<js>'   like --eval in the first child frame, including a sandboxed renderer. Use --wait for a frame the page adds later.
 *     --shot <file>   save a PNG of the page, DOM panels included
 *     --wait <ms>     wait in real time
 *     --hover <css>   move the mouse to the middle of the first element the selector finds, as a real pointer would
 *     --wheel <dy>    turn the mouse wheel where the pointer is (after --hover), 100 a notch: --wheel=-100 scrolls up
 *     --down <b>      press a mouse button where the pointer is: left or right, with any of Meta+, Ctrl+, Alt+, Shift+
 *                     before it (Shift+left); a --hover while it is held drags
 *     --up <b>        let it go: a --down and an --up on the same spot click, twice within half a second a double-click
 *     --key <chord>   press a key on the focused element as a real keyboard would: a key name (a space for Space) with any of Meta+, Ctrl+,
 *                     Alt+, Shift+ before it (Meta+Backspace, Shift+Enter, Alt+ArrowLeft, Ctrl+c)
 *     --type <text>   type text into the focused element
 *     --drop <file>   drag a file from outside the browser and drop it where the pointer is (after --hover), as Finder would
 *     --choose <file> pick this file in the next file chooser the page opens (a click on an `<input type=file>` or a button
 *                     that clicks one), as the dialog would; several before the click pick several
 *
 *   npm run drive -- 'http://127.0.0.1:4399/r/tower3d/?board=busy&seed=1' \
 *     --eval 'tower3d.ready()' --eval 'tower3d.capture()' --eval 'tower3d.step(60).counts' --shot /tmp/busy.png
 *
 * A microphone reading a WAV file, for checking capture: getUserMedia resolves without a prompt and the page hears the file
 * on a loop.
 *
 *   npm run drive -- <url> --flag=--use-fake-device-for-media-stream --flag=--use-file-for-fake-audio-capture=/tmp/voice.wav \
 *     --flag=--use-fake-ui-for-media-stream --flag=--disable-features=AudioServiceSandbox --eval '…'
 *
 * Chrome is found at CHROME, else the platform's usual install.
 */
import { parseArgs } from 'node:util'
import { errorLine, sleep, withPage as withHeadlessPage, type Page, type Throttle } from '../src/headless.ts'

const STEPS = ['eval', 'frame-eval', 'shot', 'wait', 'hover', 'wheel', 'down', 'up', 'key', 'type', 'drop', 'choose'] as const
type Step = { kind: (typeof STEPS)[number]; value: string }

function parse(argv: string[]) {
  const { values, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: { size: { type: 'string', default: '1280x800' }, scheme: { type: 'string' }, motion: { type: 'string' }, touch: { type: 'boolean' }, throttle: { type: 'string' }, flag: { type: 'string', multiple: true, default: [] }, ...Object.fromEntries(STEPS.map((s) => [s, { type: 'string', multiple: true }])) },
  })
  const url = tokens.find((t) => t.kind === 'positional')?.value
  if (!url) throw new Error('usage: npm run drive -- <url> [--size WxH] [--scheme light|dark] [--motion reduce] [--touch] [--throttle latencyMs,downKbps] [--flag=chromeFlag]… [--eval js | --frame-eval js | --shot file | --wait ms | --hover css | --wheel dy | --down b | --up b | --key chord | --type text | --drop file | --choose file]…')
  const steps: Step[] = tokens.flatMap((t) => (t.kind === 'option' && (STEPS as readonly string[]).includes(t.name) ? [{ kind: t.name as Step['kind'], value: t.value! }] : []))
  const [width, height] = values.size.split('x').map(Number)
  return { url, steps, width, height, scheme: values.scheme, motion: values.motion, touch: values.touch === true, flags: values.flag, throttle: values.throttle === undefined ? undefined : throttleOf(values.throttle) }
}

const throttleOf = (value: string): Throttle => {
  const [latencyMs, downKbps] = value.split(',').map(Number)
  if (!(latencyMs >= 0 && downKbps > 0)) throw new Error(`--throttle takes <latencyMs>,<downKbps>, such as 40,20000: not "${value}"`)
  return { latencyMs, downKbps }
}

/** `src/headless.ts`'s page, its errors printed to stderr as they happen, and a stalled load before it is used. */
export const withPage = <T>(url: string, options: Omit<Parameters<typeof withHeadlessPage>[1], 'hear'>, use: (page: Page) => Promise<T>): Promise<T> =>
  withHeadlessPage(url, { ...options, hear: (heard) => heard.level === 'error' && console.error(errorLine(heard)) }, (page) => {
    if (page.stall) console.error(`page load: no load event in ${page.stall.afterMs / 1000} s, going on as drawn; still open: ${page.stall.open.join(', ') || 'none'}`)
    return use(page)
  })

async function main() {
  const { url, steps, width, height, scheme, motion, touch, flags, throttle } = parse(process.argv.slice(2))
  await withPage(url, { width, height, scheme, motion, touch, flags, throttle }, async (page) => {
    for (const step of steps) {
      if (step.kind === 'wait') await sleep(Number(step.value))
      if (step.kind === 'shot') (await page.shot(step.value), console.log(`shot: ${step.value}`))
      if (step.kind === 'eval') console.log(JSON.stringify(await page.eval(step.value)))
      if (step.kind === 'frame-eval') console.log(JSON.stringify(await page.frameEval(step.value)))
      if (step.kind === 'wheel') await page.wheel(Number(step.value))
      if (step.kind === 'down' || step.kind === 'up') await page.press(step.value, step.kind === 'down')
      if (step.kind === 'key') await page.key(step.value)
      if (step.kind === 'type') await page.type(step.value)
      if (step.kind === 'drop') await page.drop(step.value)
      if (step.kind === 'choose') await page.choose(step.value)
      if (step.kind === 'hover') {
        const at = (await page.eval(`(() => { const r = document.querySelector(${JSON.stringify(step.value)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)) as [number, number]
        await page.mouse(...at)
      }
    }
  })
}

if (import.meta.main) {
  await main().catch((err: Error) => {
    console.error(err.message)
    process.exitCode = 1
  })
}
