/**
 * A headless Chrome driven over CDP, one page per run: a fresh profile and a free debugging port each time (a reused
 * profile restores old tabs; a port still held attaches to an old browser), what the page says heard as it happens,
 * audio muted, and a load that stalls waited for only so long. `tower look` renders a page with it, and the repository's browser scripts (`scripts/drive.ts`) drive one.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { platform } from './platform.ts'

/** The Chrome to start: CHROME, else the platform's usual install. */
export const chromePath = (): string => process.env.CHROME ?? platform().chrome

/** A network to emulate: the latency added to every request, and the download rate. */
export type Throttle = { latencyMs: number; downKbps: number }

export const freePort = () => new Promise<number>((resolve, reject) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number }
    server.close(() => resolve(port))
  }).on('error', reject)
})

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** How long a cold Chrome may take to open its first page: a busy CI runner has taken over 10 s. */
const START_MS = 30_000

/**
 * How long a page may take to fire its load event before the run goes on with what it drew: a request that never
 * answers (a stalled image or API call) holds the event back forever.
 */
const LOAD_MS = 15_000

/** A load event that never came: how long it was waited for, and the requests still unanswered then. */
export type Stall = { afterMs: number; open: string[] }

/** A browser being started: its process, and the last lines it wrote to stderr, for saying why it failed. */
type Started = { child: ChildProcess; said: string[]; failed?: Error }

const startChrome = (args: string[]): Started => {
  // Chrome exits on EOF on fd 3, even when SIGKILL skips withPage's finally. CDP commands still use the page socket.
  const child = spawn(chromePath(), ['--remote-debugging-pipe', ...args], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
  const started: Started = { child, said: [] }
  child.once('error', (err) => (started.failed = err))
  child.stderr!.on('data', (chunk) => (started.said.push(...String(chunk).split('\n').filter(Boolean)), started.said.splice(0, started.said.length - 20)))
  return started
}

const lastWords = ({ said }: Started) => (said.length ? `; its last stderr lines:\n  ${said.join('\n  ')}` : '; it wrote nothing to stderr')

async function pageSocket(port: number, chrome: Started): Promise<string> {
  const deadline = Date.now() + START_MS
  while (Date.now() < deadline) {
    if (chrome.failed) throw chrome.failed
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

/**
 * What the page said, as it said it: a console call (`log`, `warning`, `error`, …), an uncaught error or rejection
 * (`exception`, always an `error`), or the browser's own log, such as a resource that failed to load (`log`).
 */
export type Heard = { source: 'console' | 'exception' | 'log'; level: string; text: string }

/** A heard error as `errors` holds it. */
export const errorLine = ({ source, text }: Heard) => `page ${source === 'exception' ? 'error' : source}: ${text}`

/** The code of the error `withPage` throws when the page itself fails to load (no server, no such file). */
export const NOT_LOADED = 'not-loaded'

/** What makes Chrome startable, for an error that it isn't. */
export const CHROME_FIX = 'install Google Chrome, or set CHROME to a Chrome or Chromium binary'

/** A page in headless Chrome: evaluate in it (awaited, by value), save a PNG of it with its DOM, or move the mouse to a point. */
export type Page = {
  eval(expression: string): Promise<unknown>
  frameEval(expression: string): Promise<unknown>
  shot(file: string): Promise<void>
  /** A PNG of one region of the page, in CSS pixels from its top left, at the page's scale. */
  clip(file: string, rect: { x: number; y: number; width: number; height: number }): Promise<void>
  /** A PNG of the page from its top, the viewport's width and `height` CSS pixels tall, below the fold included. */
  tall(file: string, height: number): Promise<void>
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
  /** Everything the page said so far, in order, errors and the rest. */
  heard: Heard[]
  /** The url of every request the page has sent, in the order it sent them, each added when sent, not when answered. */
  requests: string[]
  /** Set when the load event never came within `LOAD_MS`, and the page was used as it was drawn then. */
  stall?: Stall
}

/**
 * A mouse for the page's media queries, `(hover: hover)` and `(pointer: fine)`, as the driver's pointer is one: headless
 * Chrome reads the machine's input devices, and a server without a mouse would otherwise answer none, so a page would
 * draw for a touch screen in CI and for a desktop on a laptop.
 */
const MOUSE = '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'

/**
 * Opens `url` in a fresh headless Chrome, runs `use` on it, and closes everything after. Each thing the page says goes
 * to `hear` as it happens.
 * `flags` are Chrome's own, after the driver's. `scale` is the device pixel ratio: 2 draws as a retina display does.
 * `throttle` emulates its network from before the navigation; `touch`, a finger for a pointer; `platform`, what
 * `navigator.platform` says, which CodeMirror reads to pick its Mod key.
 */
export async function withPage<T>(url: string, { width = 1280, height = 800, scale = 1, scheme, motion, touch = false, timezone, platform, throttle, flags = [], hear }: { width?: number; height?: number; scale?: number; scheme?: string; motion?: string; touch?: boolean; timezone?: string; platform?: string; throttle?: Throttle; flags?: string[]; hear?: (heard: Heard) => void }, use: (page: Page) => Promise<T>): Promise<T> {
  const port = await freePort()
  const profile = mkdtempSync(path.join(os.tmpdir(), 'tower-drive-'))
  const started = startChrome([
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', ...(touch ? [] : [MOUSE]), ...flags, 'about:blank',
  ])
  const chrome = started.child
  try {
    const cdp = connect(await pageSocket(port, started))
    await cdp.opened
    const errors: string[] = []
    const heard: Heard[] = []
    const report = (said: Heard) => {
      heard.push(said)
      if (said.level === 'error') errors.push(errorLine(said))
      hear?.(said)
    }
    cdp.on('Runtime.exceptionThrown', (p) => report({ source: 'exception', level: 'error', text: describe(p.exceptionDetails) }))
    cdp.on('Runtime.consoleAPICalled', (p) => report({ source: 'console', level: p.type, text: p.args.map((a: any) => a.value ?? a.description).join(' ') }))
    cdp.on('Log.entryAdded', (p) => p.entry.level !== 'verbose' && !p.entry.url?.endsWith('/favicon.ico') && report({ source: 'log', level: p.entry.level, text: `${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ''}` }))
    const requests: string[] = []
    const open = new Map<string, string>()
    cdp.on('Network.requestWillBeSent', (p) => (requests.push(p.request.url), open.set(p.requestId, p.request.url)))
    cdp.on('Network.loadingFinished', (p) => open.delete(p.requestId))
    cdp.on('Network.loadingFailed', (p) => open.delete(p.requestId))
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
    const loaded = new Promise<true>((resolve) => cdp.on('Page.loadEventFired', () => resolve(true)))
    const { errorText } = await cdp.send('Page.navigate', { url })
    if (errorText) throw Object.assign(new Error(`${url} did not load: ${errorText}`), { code: NOT_LOADED })
    const stall: Stall | undefined = (await Promise.race([loaded, sleep(LOAD_MS)])) ? undefined : { afterMs: LOAD_MS, open: [...open.values()] }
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
      heard,
      requests,
      ...(stall && { stall }),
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
      async tall(file, tallness) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: tallness, scale: 1 } })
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
