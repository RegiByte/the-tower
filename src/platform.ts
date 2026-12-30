/**
 * The platforms the tower runs on and the little each does its own way (decision `platforms`): macOS, WSL 2, and
 * plain Linux. The rest of the tower uses the same primitives: `ps`, `lsof`, PTYs, sockets and file watches.
 */
import { execFile, spawn } from 'node:child_process'
import { readFile, readlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { linuxMemory, macMemory, type Memory } from './bridge/memory.ts'
import { withoutParentSession } from './shared/env.ts'

export type Platform = {
  name: string
  /** The `ps` flag that prints a process's environment after its command: BSD's `-E`, procps's `e`. */
  psEnvironment: string
  /** What installs a command-line tool the tower needs, for the doctor's fix. */
  installs: (tool: string) => string
  /** What brings git up to the version the tower needs, for the doctor's fix. */
  newerGit: string
  /** Opens a URL in the user's browser. */
  openUrl: (url: string) => Promise<void>
  /** Reveals `target` in the desktop's file manager, selecting it where supported. */
  reveal: (target: string) => Promise<void>
  /** A running process's working directory; rejects when it can't be read. */
  cwdOf: (pid: number) => Promise<string>
  /**
   * Draws the image at `file` as a PNG at `out`, its longer side at most `px` and never larger than the image; absent
   * where the platform has no thumbnailer the tower can count on.
   */
  drawThumbnail?: (file: string, out: string, px: number) => Promise<void>
  /** The machine's memory and the kernel's level of pressure on it. */
  memory: () => Promise<Memory>
  /** Where Chrome usually is, a path or a command on the PATH, for headless pages (`src/headless.ts`). */
  chrome: string
}

const run = promisify(execFile)

/**
 * Starts a desktop opener without waiting for its application to close. Explorer's exit status does not indicate
 * success, and xdg-open can run the application in the foreground.
 */
const startDesktop = (file: string, args: string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'ignore', detached: true, env: withoutParentSession(process.env) })
    child.once('error', reject)
    child.once('spawn', () => (child.unref(), resolve()))
  })

/** Outside a UTF-8 locale lsof escapes every non-ASCII byte of a path. */
const LSOF_LOCALE = 'en_US.UTF-8'

/** `lsof -Fn` prints a `p<pid>` line, an `f<fd>` line, then an `n<path>` line. */
const lsofCwd = async (pid: number): Promise<string> => {
  const { stdout } = await run('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { env: { ...withoutParentSession(process.env), LC_ALL: LSOF_LOCALE } })
  const line = stdout.split('\n').find((l) => l.startsWith('n'))
  if (line === undefined) throw new Error(`lsof names no working directory for pid ${pid}`)
  return line.slice(1)
}

const MACOS: Platform = {
  name: 'macOS',
  psEnvironment: '-E',
  installs: () => 'xcode-select --install',
  newerGit: 'brew install git, or update the Command Line Tools: xcode-select --install',
  openUrl: async (url) => void (await run('open', [url])),
  reveal: async (target) => void (await run('open', ['-R', target])),
  cwdOf: lsofCwd,
  memory: async () => {
    const [sysctl, vmStat] = await Promise.all([run('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level', 'vm.swapusage']), run('vm_stat')])
    return macMemory(sysctl.stdout, vmStat.stdout, os.totalmem())
  },
  chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  drawThumbnail: async (file, out, px) => {
    const { stdout } = await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file])
    const sides = [...stdout.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1]))
    if (sides.length !== 2) throw new Error(`sips read no size of ${file}: ${stdout.trim()}`)
    await run('sips', [...(Math.max(...sides) > px ? ['-Z', String(px)] : []), '-s', 'format', 'png', file, '--out', out])
  },
}

/** A kernel built without pressure stall information has no such file. */
const noPressureFile = (err: NodeJS.ErrnoException): undefined => {
  if (err.code === 'ENOENT') return undefined
  throw err
}

const linuxTools = {
  psEnvironment: 'e',
  installs: (tool) => `sudo apt install ${tool}`,
  newerGit: 'sudo add-apt-repository ppa:git-core/ppa && sudo apt install git',
  cwdOf: (pid: number) => readlink(`/proc/${pid}/cwd`),
  memory: async () => linuxMemory(await readFile('/proc/meminfo', 'utf8'), await readFile('/proc/pressure/memory', 'utf8').catch(noPressureFile)),
  chrome: 'google-chrome',
} satisfies Pick<Platform, 'psEnvironment' | 'installs' | 'newerGit' | 'cwdOf' | 'memory' | 'chrome'>

const WSL: Platform = {
  ...linuxTools,
  name: 'WSL',
  openUrl: (url) => startDesktop('explorer.exe', [url]),
  reveal: async (target) => startDesktop('explorer.exe', [`/select,${(await run('wslpath', ['-w', target])).stdout.trim()}`]),
}

const openDesktop = async (target: string): Promise<void> => {
  try {
    await startDesktop('xdg-open', [target])
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('xdg-open is missing: install xdg-utils and run from a Linux desktop session, or use npm run setup -- --no-open on a headless machine', { cause: err })
    }
    throw err
  }
}

export const LINUX: Platform = {
  ...linuxTools,
  name: 'Linux',
  openUrl: openDesktop,
  reveal: (target) => openDesktop(path.dirname(target)),
}

/** WSL's kernels name themselves `…-microsoft-standard-WSL2`. */
const isWsl = (): boolean => /microsoft/i.test(os.release())

/** The platform the tower runs on here, `undefined` on one it doesn't run on, which the doctor fails. */
export const detected = (): Platform | undefined => (process.platform === 'darwin' ? MACOS : process.platform === 'linux' ? (isWsl() ? WSL : LINUX) : undefined)

/** The platform the tower runs on here; on any other, only the doctor runs. */
export const platform = (): Platform => {
  const here = detected()
  if (here === undefined) throw new Error(`${process.platform} (${os.release()}): the tower runs on macOS, WSL 2, and Linux, as tower doctor says`)
  return here
}
