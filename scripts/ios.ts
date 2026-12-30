/**
 * Real iOS Safari in the iOS Simulator, for checking the phone renderer where Chrome and WebKit on the Mac differ from
 * the phone: Safari's toolbar and its tint, the software keyboard and the visual viewport, touch. Each verb is one call:
 *
 *   npm run tool:ios -- boot                  create the caller's own device if it has none, boot it and wait until it
 *                                             is ready, with the software keyboard: it turns Simulator.app's "Connect
 *                                             Hardware Keyboard" off for every device, and leaves it off
 *   npm run tool:ios -- open <url>            clear Safari's caches, open the url in Safari, wait for its first draw
 *   npm run tool:ios -- shot <file>           save a PNG of the screen: 1206x2622 px for 402x874 pt, Safari's bars included
 *   npm run tool:ios -- appearance light|dark
 *   npm run tool:ios -- tap <x> <y>
 *   npm run tool:ios -- swipe <x> <y> <x2> <y2> [seconds]          one finger, 0.4 s by default
 *   npm run tool:ios -- pinch <x> <y> <scale> [radius]             two fingers about x,y: above 1 zooms in, below out
 *   npm run tool:ios -- type <text>           type into the focused field on the software keyboard
 *   npm run tool:ios -- at <x> <y>            the element at a point: its label, role and frame
 *   npm run tool:ios -- read <port>           print what a temporary readout in the page sends, until stopped
 *   npm run tool:ios -- shutdown              shut the device down, and delete it if this tool created it
 *
 * Coordinates are points (a shot's pixels divided by 3). `at` is the way to find a button: AXe sees web content only
 * at a point, never as a tree.
 *
 * The device: every verb acts on the caller's own device, `tower-<CALLSIGN>` (the callsign of the worker running it,
 * also inside `npm run -s sandbox -- run`: `caller.ts`), an
 * iPhone 17 on the newest iOS runtime that has one, created by `boot` when missing. Workers checking in parallel each
 * get their own device, so none shares Safari's state with another or stops another's device. `--name <name>` picks
 * `tower-<name>` instead; `--udid <udid>` picks any existing device, which `boot` doesn't create. `shutdown` deletes
 * a device only when its name starts with `tower-`; any other device it only shuts down, so shut down only a device
 * you booted. Stop what you started: `shutdown` before going home.
 *
 * Safari keeps the renderer's modules across loads (the tower serves them with no cache headers), so `open` terminates
 * Safari and removes its three cache folders every time. It then waits until Safari's toolbar shows its reload
 * button (labelled `refresh`; `Close` while loading) and a second more for the page to draw from the board; the first
 * `openurl` after a boot can return having opened nothing, so it asks again when no load finishes in 20 s. A page that
 * draws later than that second: shoot first, then tap. The first keyboard shows a "slide to type" tip: tap its
 * Continue (about 200,810). A tap at y about 60 is the status bar.
 *
 * `read` is for state no shot shows (innerHeight, the visual viewport): add a temporary readout to the page, never
 * committed, that sends values to the port every second, and run `read` in the background with its PID saved:
 *
 *   setInterval(() => fetch('http://127.0.0.1:4799/?' + new URLSearchParams({ h: innerHeight,
 *     vv: visualViewport.height }), { mode: 'no-cors' }), 1000)
 *   npm run -s tool:ios -- read 4799 > read.log & echo $! > read.pid   …   kill $(cat read.pid)
 *
 * Gestures: AXe does one-finger taps and swipes, typing, and two-finger pinches (`pinch` zooms Safari's page as a real
 * pinch does). Anything else AXe offers is `axe <verb> --udid <udid>` directly (`axe help gesture`: double-tap, rotate,
 * two-finger swipes); `boot` prints the udid. Needs Xcode's iOS Simulator runtime and AXe
 * (`brew install cameroncooke/axe/axe`).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { callerCallsign } from './caller.ts'

const SAFARI = 'com.apple.mobilesafari'
const SAFARI_CACHES = ['com.apple.WebKit.Networking', 'com.apple.safari', 'com.apple.mobilesafari']
const DEVICE_TYPE = 'com.apple.CoreSimulator.SimDeviceType.iPhone-17'
const OWN_PREFIX = 'tower-'
const SAFARI_RELOAD = 'refresh'
const LOAD_WAIT = 20_000
const SETTLE = 1000

type Device = { udid: string; name: string; state: string }
type Runtime = { identifier: string; version: string; platform: string; isAvailable: boolean; supportedDeviceTypes: { identifier: string }[] }

const fail = (message: string): never => {
  console.error(`tool:ios: ${message}`)
  process.exit(1)
}

const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: 'pipe' })

const axe = (...args: string[]) => {
  const run = spawnSync('axe', args, { encoding: 'utf8' })
  if (run.error && 'code' in run.error && run.error.code === 'ENOENT') fail('AXe is missing: brew install cameroncooke/axe/axe')
  if (run.status !== 0) fail(`axe ${args[0]} failed: ${(run.stderr || run.stdout).trim()}`)
  return run.stdout
}

const devices = (): Device[] =>
  Object.values(JSON.parse(simctl('list', 'devices', '--json')).devices as Record<string, Device[]>).flat()

const callsign = async () => (await callerCallsign()) ?? fail('no tower worker runs this, so no callsign names its device: pass --name <name> or --udid <udid>')

const newestRuntime = () => {
  const runtimes = (JSON.parse(simctl('list', 'runtimes', '--json')).runtimes as Runtime[]).filter(
    (r) => r.platform === 'iOS' && r.isAvailable && r.supportedDeviceTypes.some((t) => t.identifier === DEVICE_TYPE),
  )
  runtimes.sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }))
  return runtimes.at(-1) ?? fail('no iOS runtime with an iPhone 17: xcodebuild -downloadPlatform iOS')
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { udid: { type: 'string' }, name: { type: 'string' } },
})
const [verb, ...args] = positionals

const chosen = async (): Promise<{ name: string; udid?: string }> => {
  if (options.udid) {
    const device = devices().find((d) => d.udid === options.udid) ?? fail(`no device ${options.udid}: xcrun simctl list devices`)
    return device
  }
  const name = OWN_PREFIX + (options.name ?? (await callsign()))
  return { name, udid: devices().find((d) => d.name === name)?.udid }
}

const device = async () => {
  const { name, udid } = await chosen()
  const booted = udid && devices().find((d) => d.udid === udid)?.state === 'Booted'
  return booted ? udid : fail(`${name} isn't booted: npm run tool:ios -- boot`)
}

const numbers = (count: number, usage: string) => {
  const given = args.slice(0, count).map(Number)
  if (given.length < count || given.some(Number.isNaN)) fail(`usage: npm run tool:ios -- ${usage}`)
  return given
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Element = { AXLabel: string | null; children?: Element[] }

const labels = (element: Element): string[] => [element.AXLabel ?? '', ...(element.children ?? []).flatMap(labels)]

const loaded = (udid: string) =>
  (JSON.parse(axe('describe-ui', '--minimal-keys', '--udid', udid)) as Element[]).flatMap(labels).includes(SAFARI_RELOAD)

const loads = async (udid: string, url: string) => {
  const run = spawnSync('xcrun', ['simctl', 'openurl', udid, url], { timeout: 60_000 })
  if (run.status !== 0) return false
  for (const started = Date.now(); Date.now() - started < LOAD_WAIT; await sleep(400)) if (loaded(udid)) return true
  return false
}

const openurl = async (udid: string, url: string) => {
  for (let attempt = 1; attempt <= 3; attempt++) if (await loads(udid, url)) return
  fail(`Safari didn't load ${url} after three tries: is the device booted (npm run tool:ios -- boot), and the url served?`)
}

const verbs: Record<string, () => void | Promise<void>> = {
  boot: async () => {
    const picked = await chosen()
    const udid = picked.udid ?? simctl('create', picked.name, DEVICE_TYPE, newestRuntime().identifier).trim()
    if (!picked.udid) console.log(`created ${picked.name} ${udid}`)
    execFileSync('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false'])
    simctl('bootstatus', udid, '-b')
    console.log(`booted ${picked.name} ${udid}`)
  },
  shutdown: async () => {
    const { name, udid = fail(`no device ${name}`) } = await chosen()
    if (devices().find((d) => d.udid === udid)?.state !== 'Shutdown') simctl('shutdown', udid)
    if (name.startsWith(OWN_PREFIX)) {
      simctl('delete', udid)
      console.log(`deleted ${name} ${udid}`)
    } else console.log(`shut down ${name} ${udid}`)
  },
  open: async () => {
    const [url] = args
    if (!url) fail('usage: npm run tool:ios -- open <url>')
    const udid = await device()
    const data = simctl('get_app_container', udid, SAFARI, 'data').trim()
    spawnSync('xcrun', ['simctl', 'terminate', udid, SAFARI])
    for (const cache of SAFARI_CACHES) rmSync(path.join(data, 'Library', 'Caches', cache), { recursive: true, force: true })
    await openurl(udid, url)
    await sleep(SETTLE)
  },
  shot: async () => {
    const [file] = args
    if (!file) fail('usage: npm run tool:ios -- shot <file>')
    simctl('io', await device(), 'screenshot', file)
  },
  appearance: async () => {
    const [scheme] = args
    if (scheme !== 'light' && scheme !== 'dark') fail('usage: npm run tool:ios -- appearance light|dark')
    simctl('ui', await device(), 'appearance', scheme)
  },
  tap: async () => {
    const [x, y] = numbers(2, 'tap <x> <y>')
    axe('tap', '-x', `${x}`, '-y', `${y}`, '--udid', await device())
  },
  swipe: async () => {
    const [x, y, x2, y2] = numbers(4, 'swipe <x> <y> <x2> <y2> [seconds]')
    const seconds = args[4] ?? '0.4'
    axe('swipe', '--start-x', `${x}`, '--start-y', `${y}`, '--end-x', `${x2}`, '--end-y', `${y2}`, '--duration', seconds, '--udid', await device())
  },
  pinch: async () => {
    const [x, y, scale] = numbers(3, 'pinch <x> <y> <scale> [radius]')
    const radius = args[3] ? ['--radius', args[3]] : []
    axe('gesture', 'pinch', '-x', `${x}`, '-y', `${y}`, '--scale', `${scale}`, ...radius, '--udid', await device())
  },
  type: async () => {
    const [text] = args
    if (text === undefined) fail('usage: npm run tool:ios -- type <text>')
    axe('type', text, '--udid', await device())
  },
  at: async () => {
    const [x, y] = numbers(2, 'at <x> <y>')
    const element = JSON.parse(axe('describe-ui', '--point', `${x},${y}`, '--minimal-keys', '--udid', await device()))
    const { x: left, y: top, width, height } = element.frame
    console.log(`${JSON.stringify(element.AXLabel ?? '')} ${element.role} at ${left},${top} ${width}x${height}`)
  },
  read: () => {
    const [port] = numbers(1, 'read <port>')
    createServer((request, response) => {
      const query = new URL(request.url ?? '/', 'http://readout').searchParams
      console.log([...query].map(([key, value]) => `${key}=${value}`).join(' '))
      response.writeHead(204, { 'access-control-allow-origin': '*' }).end()
    }).listen(port, '127.0.0.1')
  },
}

const run = verbs[verb ?? ''] ?? fail(`usage: npm run tool:ios -- ${Object.keys(verbs).join('|')} …  (the header of scripts/ios.ts)`)
await run()
