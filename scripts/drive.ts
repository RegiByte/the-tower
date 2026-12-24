/**
 * A headless Chrome driven over CDP, for checking renderers: a fresh profile and a free debugging port per run (a
 * reused profile restores old tabs; a port still held attaches to an old browser), page errors printed as they
 * happen, audio muted. Steps run in order:
 *
 *   npm run drive -- <url> [--size 1280x800] [--scheme light|dark] [--motion reduce] [--touch] [--throttle 40,20000] step…
 *     --touch         a finger for a pointer, from before the navigation: `(pointer: coarse)` and `(hover: none)` match,
 *                     --hover positions the finger, --down left touches, --hover moves it and --up left lifts it
 *     --throttle <latencyMs>,<downKbps>   emulate a slower network from before the navigation: the latency added to
 *                     every request and the download rate in kilobits a second (40,20000 is 40 ms and 20 Mbit/s)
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
 * Chrome is found at CHROME, else the macOS default install.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const STEPS = ['eval', 'frame-eval', 'shot', 'wait', 'hover', 'wheel', 'down', 'up', 'key', 'type', 'drop', 'choose'] as const
type Step = { kind: (typeof STEPS)[number]; value: string }

function parse(argv: string[]) {
  const { values, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: { size: { type: 'string', default: '1280x800' }, scheme: { type: 'string' }, motion: { type: 'string' }, touch: { type: 'boolean' }, throttle: { type: 'string' }, ...Object.fromEntries(STEPS.map((s) => [s, { type: 'string', multiple: true }])) },
  })
  const url = tokens.find((t) => t.kind === 'positional')?.value
  if (!url) throw new Error('usage: npm run drive -- <url> [--size WxH] [--scheme light|dark] [--motion reduce] [--touch] [--throttle latencyMs,downKbps] [--eval js | --frame-eval js | --shot file | --wait ms | --hover css | --wheel dy | --down b | --up b | --key chord | --type text | --drop file | --choose file]…')
  const steps: Step[] = tokens.flatMap((t) => (t.kind === 'option' && (STEPS as readonly string[]).includes(t.name) ? [{ kind: t.name as Step['kind'], value: t.value! }] : []))
  const [width, height] = values.size.split('x').map(Number)
  return { url, steps, width, height, scheme: values.scheme, motion: values.motion, touch: values.touch === true, throttle: values.throttle === undefined ? undefined : throttleOf(values.throttle) }
}

/** A network to emulate: the latency added to every request, and the download rate. */
export type Throttle = { latencyMs: number; downKbps: number }

const throttleOf = (value: string): Throttle => {
  const [latencyMs, downKbps] = value.split(',').map(Number)
  if (!(latencyMs >= 0 && downKbps > 0)) throw new Error(`--throttle takes <latencyMs>,<downKbps>, such as 40,20000: not "${value}"`)
  return { latencyMs, downKbps }
}

export const freePort = () => new Promise<number>((resolve, reject) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number }
    server.close(() => resolve(port))
  }).on('error', reject)
})

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** How long a cold Chrome may take to open its first page: a busy CI runner has taken over 10 s. */
const START_MS = 30_000

/** A browser being started: its process, and the last lines it wrote to stderr, for saying why it failed. */
type Started = { child: ChildProcess; said: string[] }

const startChrome = (args: string[]): Started => {
  // Chrome exits on EOF on fd 3, even when SIGKILL skips withPage's finally. CDP commands still use the page socket.
  const child = spawn(CHROME, ['--remote-debugging-pipe', ...args], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
  const said: string[] = []
  child.stderr!.on('data', (chunk) => (said.push(...String(chunk).split('\n').filter(Boolean)), said.splice(0, said.length - 20)))
  return { child, said }
}

const lastWords = ({ said }: Started) => (said.length ? `; its last stderr lines:\n  ${said.join('\n  ')}` : '; it wrote nothing to stderr')

async function pageSocket(port: number, chrome: Started): Promise<string> {
  const deadline = Date.now() + START_MS
  while (Date.now() < deadline) {
    const { exitCode, signalCode } = chrome.child
    if (exitCode !== null || signalCode !== null) throw new Error(`Chrome exited (${signalCode ?? exitCode}) before opening a page${lastWords(chrome)}`)
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>, () => [])
    const page = targets.find((t) => t.type === 'page')
    if (page) return page.webSocketDebuggerUrl
    await sleep(100)
  }
  throw new Error(`Chrome did not open a page on port ${port} in ${START_MS / 1000} s${lastWords(chrome)}`)
}

/** One CDP connection: `send` answers with the command's result; `on` hears events by method. */
function connect(url: string) {
  const ws = new WebSocket(url)
  let next = 0
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  const listeners = new Map<string, ((params: any) => void)[]>()
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(String(e.data))
    if (msg.id === undefined) return listeners.get(msg.method)?.forEach((fn) => fn(msg.params))
    const p = pending.get(msg.id)!
    pending.delete(msg.id)
    if (msg.error) p.reject(new Error(`${msg.error.message}`))
    else p.resolve(msg.result)
  })
  const opened = new Promise<void>((resolve, reject) => (ws.addEventListener('open', () => resolve()), ws.addEventListener('error', () => reject(new Error(`no CDP at ${url}`)))))
  return {
    opened,
    send: (method: string, params: object = {}, sessionId?: string) => new Promise<any>((resolve, reject) => {
      const id = ++next
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params, sessionId }))
    }),
    on: (method: string, fn: (params: any) => void) => listeners.set(method, [...(listeners.get(method) ?? []), fn]),
    close: () => ws.close(),
  }
}

/** CDP's modifier bits, and the keys a chord can name beyond a single character: [code, keyCode, the text it types]. */
const MODIFIERS: Record<string, number> = { Alt: 1, Ctrl: 2, Meta: 4, Shift: 8 }
const KEYS: Record<string, [string, number, string?]> = {
  Enter: ['Enter', 13, '\r'], Backspace: ['Backspace', 8], Delete: ['Delete', 46], Tab: ['Tab', 9], Escape: ['Escape', 27],
  ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40],
  Home: ['Home', 36], End: ['End', 35],
  ' ': ['Space', 32, ' '], '?': ['Slash', 191, '?'], '/': ['Slash', 191, '/'], '`': ['Backquote', 192, '`'],
  '.': ['Period', 190, '.'], '-': ['Minus', 189, '-'], '[': ['BracketLeft', 219, '['], ']': ['BracketRight', 221, ']'],
  ...Object.fromEntries([...'0123456789'].map((d) => [d, [`Digit${d}`, 48 + Number(d), d] as [string, number, string]])),
}

/** The keyDown of a chord such as `Meta+Backspace`; a plain character types itself unless Meta or Ctrl is held. */
const keyDown = (chord: string) => {
  const parts = chord.split('+')
  const key = parts.pop()!
  const modifiers = parts.reduce((bits, m) => bits | MODIFIERS[m], 0)
  const [code, keyCode, typed] = KEYS[key] ?? [`Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0), key]
  const text = modifiers & (MODIFIERS.Meta | MODIFIERS.Ctrl) ? undefined : typed
  return { type: text === undefined ? 'rawKeyDown' : 'keyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers, ...(text && { text }) }
}

/** A mouse button such as `Shift+left`: CDP's button name, the `buttons` bit it holds down, and the modifier bits. */
const button = (chord: string) => {
  const parts = chord.split('+')
  const name = parts.pop()!
  return { button: name, bit: ({ left: 1, right: 2 } as Record<string, number>)[name], modifiers: parts.reduce((bits, m) => bits | MODIFIERS[m], 0) }
}

const describe = (details: any) => details.exception?.description ?? details.text

/** A page in headless Chrome: evaluate in it (awaited, by value), save a PNG of it with its DOM, or move the mouse to a point. */
export type Page = {
  eval(expression: string): Promise<unknown>
  frameEval(expression: string): Promise<unknown>
  shot(file: string): Promise<void>
  /** A PNG of one region of the page, in CSS pixels from its top left, at the page's scale. */
  clip(file: string, rect: { x: number; y: number; width: number; height: number }): Promise<void>
  mouse(x: number, y: number): Promise<void>
  /** At the pointer, where `mouse` last moved it. */
  wheel(deltaY: number): Promise<void>
  /** A button (`button`'s chord) pressed or let go at the pointer. */
  press(chord: string, down: boolean): Promise<void>
  key(chord: string): Promise<void>
  type(text: string): Promise<void>
  /** A file from outside the browser dragged in and dropped at the pointer. */
  drop(file: string): Promise<void>
  /** A file the next file chooser the page opens picks, beside any chosen before it. */
  choose(file: string): Promise<void>
  /** Every page error, unhandled rejection and console error so far, as printed. */
  errors: string[]
  /** The url of every request the page has sent, in the order it sent them, each added when sent, not when answered. */
  requests: string[]
}

/**
 * Opens `url` in a fresh headless Chrome, runs `use` on it, and closes everything after. Page errors go to stderr.
 * `flags` are Chrome's own, after the driver's. `scale` is the device pixel ratio: 2 draws as a retina display does.
 * `throttle` emulates its network from before the navigation; `touch`, a finger for a pointer; `platform`, what
 * `navigator.platform` says, which CodeMirror reads to pick its Mod key.
 */
export async function withPage<T>(url: string, { width = 1280, height = 800, scale = 1, scheme, motion, touch = false, timezone, platform, throttle, flags = [] }: { width?: number; height?: number; scale?: number; scheme?: string; motion?: string; touch?: boolean; timezone?: string; platform?: string; throttle?: Throttle; flags?: string[] }, use: (page: Page) => Promise<T>): Promise<T> {
  const port = await freePort()
  const profile = mkdtempSync(path.join(os.tmpdir(), 'tower-drive-'))
  const started = startChrome([
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', ...flags, 'about:blank',
  ])
  const chrome = started.child
  try {
    const cdp = connect(await pageSocket(port, started))
    await cdp.opened
    const errors: string[] = []
    const report = (line: string) => (errors.push(line), console.error(line))
    cdp.on('Runtime.exceptionThrown', (p) => report(`page error: ${describe(p.exceptionDetails)}`))
    cdp.on('Runtime.consoleAPICalled', (p) => p.type === 'error' && report(`page console: ${p.args.map((a: any) => a.value ?? a.description).join(' ')}`))
    cdp.on('Log.entryAdded', (p) => p.entry.level === 'error' && !p.entry.url?.endsWith('/favicon.ico') && report(`page log: ${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ''}`))
    const requests: string[] = []
    cdp.on('Network.requestWillBeSent', (p) => requests.push(p.request.url))
    await cdp.send('Network.enable')
    const contexts = new Map<string, string>()
    cdp.on('Runtime.executionContextCreated', ({ context }) => {
      if (context.auxData?.isDefault) contexts.set(context.auxData.frameId, context.uniqueId)
    })
    cdp.on('Runtime.executionContextDestroyed', ({ executionContextUniqueId }) => {
      for (const [frame, id] of contexts) if (id === executionContextUniqueId) contexts.delete(frame)
    })
    cdp.on('Runtime.executionContextsCleared', () => contexts.clear())
    await cdp.send('Runtime.enable')
    await cdp.send('Log.enable')
    await cdp.send('Page.enable')
    const chosen: string[] = []
    cdp.on('Page.fileChooserOpened', ({ backendNodeId }) => void cdp.send('DOM.setFileInputFiles', { files: chosen.splice(0), backendNodeId }))
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
    const features = [scheme && { name: 'prefers-color-scheme', value: scheme }, motion && { name: 'prefers-reduced-motion', value: motion }].filter(Boolean)
    if (features.length) await cdp.send('Emulation.setEmulatedMedia', { features })
    if (touch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    if (timezone) await cdp.send('Emulation.setTimezoneOverride', { timezoneId: timezone })
    if (platform) await cdp.send('Emulation.setUserAgentOverride', { userAgent: (await cdp.send('Browser.getVersion')).userAgent, platform })
    if (throttle) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: throttle.latencyMs, downloadThroughput: (throttle.downKbps * 1000) / 8, uploadThroughput: -1 })
    }
    const loaded = new Promise((resolve) => cdp.on('Page.loadEventFired', resolve))
    await cdp.send('Page.navigate', { url })
    await loaded
    let pointer = { x: 0, y: 0 }
    let buttons = 0
    /** The last press, so a second on the same spot within half a second counts as a double-click, as a real mouse's does. */
    let lastPress = { x: -1, y: -1, at: 0, count: 0 }
    const evaluate = async (expression: string, { sessionId, uniqueContextId }: { sessionId?: string; uniqueContextId?: string }) => {
      const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, uniqueContextId }, sessionId)
      if (r.exceptionDetails) throw new Error(`${expression}\n  threw: ${describe(r.exceptionDetails)}`)
      return r.result.value ?? null
    }
    const result = await use({
      errors,
      requests,
      eval: (expression) => evaluate(expression, {}),
      async frameEval(expression) {
        const { root } = await cdp.send('DOM.getDocument')
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'iframe,frame' })
        if (!nodeId) throw new Error('--frame-eval needs a child frame')
        const { node } = await cdp.send('DOM.describeNode', { nodeId })
        const uniqueContextId = contexts.get(node.frameId)
        if (uniqueContextId) return evaluate(expression, { uniqueContextId })
        // A cross-process frame has its own target and evaluates in that target's default world.
        const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'iframe' }] })
        const target = targetInfos.find((t: { targetId: string }) => t.targetId === node.frameId)
        if (!target) throw new Error('--frame-eval needs a loaded frame. Try --wait before evaluating.')
        const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
        try {
          return await evaluate(expression, { sessionId })
        } finally {
          await cdp.send('Target.detachFromTarget', { sessionId })
        }
      },
      async shot(file) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(file, Buffer.from(data, 'base64'))
      },
      async clip(file, rect) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...rect, scale: 1 } })
        writeFileSync(file, Buffer.from(data, 'base64'))
      },
      async mouse(x, y) {
        pointer = { x, y }
        if (touch) {
          if (buttons & 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pointer] })
          return
        }
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons, ...(buttons & 1 && { button: 'left' }) })
      },
      async wheel(deltaY) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...pointer, deltaX: 0, deltaY })
      },
      async press(chord, down) {
        const b = button(chord)
        buttons = down ? buttons | b.bit : buttons & ~b.bit
        if (touch && b.button === 'left') {
          await cdp.send('Input.dispatchTouchEvent', { type: down ? 'touchStart' : 'touchEnd', touchPoints: down ? [pointer] : [], modifiers: b.modifiers })
          return
        }
        if (down) {
          const again = pointer.x === lastPress.x && pointer.y === lastPress.y && Date.now() - lastPress.at < 500
          lastPress = { ...pointer, at: Date.now(), count: again ? lastPress.count + 1 : 1 }
        }
        await cdp.send('Input.dispatchMouseEvent', { type: down ? 'mousePressed' : 'mouseReleased', ...pointer, button: b.button, buttons, modifiers: b.modifiers, clickCount: lastPress.count })
      },
      async key(chord) {
        const down = keyDown(chord)
        await cdp.send('Input.dispatchKeyEvent', down)
        await cdp.send('Input.dispatchKeyEvent', { ...down, type: 'keyUp', text: undefined })
      },
      async type(text) {
        await cdp.send('Input.insertText', { text })
      },
      async drop(file) {
        const data = { items: [], files: [path.resolve(file)], dragOperationsMask: 1 }
        for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, ...pointer, data })
      },
      async choose(file) {
        if (!chosen.length) await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true })
        chosen.push(path.resolve(file))
      },
    })
    cdp.close()
    return result
  } finally {
    if (chrome.exitCode === null) await new Promise((resolve) => (chrome.once('exit', resolve), chrome.kill()))
    // Chrome's helper processes can still be writing to the profile after the browser's own exit.
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
}

async function main() {
  const { url, steps, width, height, scheme, motion, touch, throttle } = parse(process.argv.slice(2))
  await withPage(url, { width, height, scheme, motion, touch, throttle }, async (page) => {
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
