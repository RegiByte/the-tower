/**
 * `tower doctor`: what this machine and system need for the tower to run, each checked, with one fix for each that
 * fails. It changes nothing. A `fail` stops the tower from working; a `warn` leaves it working with less, or names
 * what `tower up` or a first worker will do.
 */
import { execFile } from 'node:child_process'
import { accessSync, constants, existsSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { daemons, startedPid, type Daemon, type Holder } from './machine.ts'
import { resolve, type Accepted } from './bridge/extensions.ts'
import { discover } from './extensions.ts'
import { runProcess } from './run.ts'
import { API_VERSION, isApiError, type ApiError } from './shared/api.ts'
import type { Check, RunResult } from './shared/extensions.ts'
import { extensionLine, PROBLEM_FIX, problemLine } from './shared/extension-words.ts'
import { CLAUDE_TESTED, releaseRange, type TestedRange } from './shared/claude.ts'
import { CODEX_TESTED } from './shared/codex.ts'
import { OPENCODE_TESTED } from './shared/opencode.ts'
import { configProblems } from './config-check.ts'
import { ConfigError, commandNames, configuredRuntimes, editorArgv, resolveCommand, towerPort, type Config, type Runtime } from './shared/model.ts'
import { withoutParentSession } from './shared/env.ts'
import type { SystemPaths } from './shared/model.ts'
import type { Reads } from './shared/shelf-page.ts'
import { readConfig } from './system.ts'
import { detected, LINUX } from './platform.ts'
import { CHROME_FIX, chromePath } from './headless.ts'

export type Verdict = { level: 'ok' | 'warn' | 'fail'; what: string; fix?: string }

/** Node's type stripping, which the `tower` command runs on, prints no ExperimentalWarning from 24.3 on, and `importFresh` (extension loading) works from 24.12. */
const NODE_MINIMUM = [24, 12]

/** `git merge-tree --write-tree`, which the landing check runs, came in git 2.38. */
const GIT_MINIMUM = [2, 38]

type Ran = { code: number; stdout: string; stderr: string }

/** A command run to its end in `env`, whatever it exits with; `undefined` when it isn't on the PATH. */
const ranIn = async (env: NodeJS.ProcessEnv, file: string, args: string[]): Promise<Ran | undefined> => {
  try {
    const { stdout, stderr } = await promisify(execFile)(file, args, { encoding: 'utf8', env })
    return { code: 0, stdout, stderr }
  } catch (err) {
    const failed = err as NodeJS.ErrnoException & { code: number | string; stdout: string; stderr: string }
    if (failed.code === 'ENOENT') return undefined
    if (typeof failed.code !== 'number') throw err
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr }
  }
}

const ran = (file: string, args: string[]): Promise<Ran | undefined> => ranIn(process.env, file, args)

/** On a platform the tower doesn't run on, the platform's own check fails first and names the fix that matters. */
const installs = (tool: string): string => detected()?.installs(tool) ?? `install ${tool}`

/** Whether `tower look` can start Chrome: a warning when not, since only that verb needs it. */
const chrome = async (): Promise<Verdict> => {
  const run = await ran(chromePath(), ['--version'])
  return run?.code === 0
    ? { level: 'ok', what: `${run.stdout.trim()} (tower look)` }
    : { level: 'warn', what: `no Chrome runs at ${chromePath()}: tower look can't render pages`, fix: CHROME_FIX }
}

const supported = (): Verdict => {
  const here = detected()
  return here
    ? { level: 'ok', what: here === LINUX ? 'Linux (best effort, not a guarantee; report issues so they can be fixed)' : here.name }
    : { level: 'fail', what: `${process.platform}: the tower runs on macOS, WSL 2, and Linux`, fix: 'run it on macOS, WSL 2, or Linux (decision platforms)' }
}

const node = (): Verdict => {
  const [major, minor] = process.versions.node.split('.').map(Number)
  const [wantMajor, wantMinor] = NODE_MINIMUM
  return major > wantMajor || (major === wantMajor && minor >= wantMinor)
    ? { level: 'ok', what: `node ${process.versions.node}` }
    : { level: 'fail', what: `node ${process.versions.node}, below ${NODE_MINIMUM.join('.')}`, fix: `install Node ${NODE_MINIMUM.join('.')} or later (nvm install 24)` }
}

const onPath = async (command: string, args: string[], fix: string): Promise<Verdict> => {
  const run = await ran(command, args)
  return run ? { level: 'ok', what: `${command} ${(run.stdout || run.stderr).split('\n')[0].trim()}` } : { level: 'fail', what: `${command} is not on the PATH`, fix }
}

const gitVersion = async (): Promise<Verdict> => {
  const run = await ran('git', ['--version'])
  if (!run) return { level: 'fail', what: 'git is not on the PATH', fix: installs('git') }
  const what = run.stdout.trim()
  const [major, minor] = (/(\d+)\.(\d+)/.exec(what) ?? []).slice(1).map(Number)
  const [wantMajor, wantMinor] = GIT_MINIMUM
  return major > wantMajor || (major === wantMajor && minor >= wantMinor)
    ? { level: 'ok', what }
    : { level: 'fail', what: `${what}, older than ${GIT_MINIMUM.join('.')}`, fix: detected()?.newerGit ?? 'install a newer git' }
}

/**
 * A binary the config's `runtimes.<runtime>.argv` starts: `file`, the binary one or more of its commands name, checked
 * alone (a command's own arguments may not be valid beside `--version` or `auth status`), in the config's `env` over the
 * scrubbed environment, as the host builds it. `names`: the commands that start it, none for a single command's array.
 */
type Binary = { runtime: Runtime; file: string; names: string[]; env: NodeJS.ProcessEnv }

/** Each distinct binary the config's `runtimes.<runtime>.argv` commands start, so one under several names is checked once. */
const binariesOf = (config: Config, runtime: Runtime): Binary[] => {
  const byFile = new Map<string, string[]>()
  for (const name of commandNames(config, runtime) ?? [undefined]) {
    const [file] = resolveCommand(config, runtime, name)
    byFile.set(file, [...(byFile.get(file) ?? []), ...(name === undefined ? [] : [name])])
  }
  const env = withoutParentSession({ ...process.env, ...config.env })
  return [...byFile].map(([file, names]) => ({ runtime, file, names, env }))
}

/** How a line names a binary: itself, and the commands that start it when `argv` names several. */
const binaryLabel = ({ runtime, file, names }: Binary): string => (names.length ? `${file} (${names.map((n) => `runtimes.${runtime}.argv.${n}`).join(', ')})` : file)

/** What installs each runtime. */
const INSTALL: Record<Runtime, string> = {
  claude: 'install Claude Code (https://docs.claude.com/en/docs/claude-code/setup)',
  opencode: `install opencode ${OPENCODE_TESTED.highest} (https://opencode.ai)`,
  codex: `install Codex CLI ${CODEX_TESTED.highest} (https://github.com/openai/codex)`,
}

const missing = (binary: Binary): Verdict => ({
  level: 'fail',
  what: `${binaryLabel(binary)}: ${binary.file} ${binary.file.includes('/') ? 'does not exist' : 'is not on the PATH'}`,
  fix: `${INSTALL[binary.runtime]}, or fix runtimes.${binary.runtime}.argv${binary.names.length ? `.${binary.names[0]}` : ''} in the config`,
})

/**
 * A binary's version as its `--version` printed it (`version`), against the runtime's `tested` range. `update`: the fix
 * for one older than the range; `runs`: what the binary should be, said when its version can't be placed.
 */
const versionVerdict = (binary: Binary, version: string, tested: TestedRange, update: string, runs: string): Verdict => {
  const label = binaryLabel(binary)
  const range = `${tested.lowest} to ${tested.highest}`
  switch (releaseRange(tested, version)) {
    case 'tested':
      return { level: 'ok', what: `${label} ${version}, tested (${range})` }
    case 'below':
      return { level: 'fail', what: `${label} ${version}, older than the tower was tested with (${range})`, fix: update }
    case 'above':
      return { level: 'warn', what: `${label} ${version}, newer than the tower was tested with (${range}): the board may read it wrong`, fix: 'carry on, and report what looks wrong' }
    case 'unknown':
      return { level: 'warn', what: `${label} --version printed ${JSON.stringify(version)}, no version the tower can place against its tested range (${range})`, fix: `check that ${binary.file} runs ${runs}` }
  }
}

/** A Claude's version, from its `--version` (`2.1.292 (Claude Code)`), against the tested range. */
const claudeVersion = (claude: Binary, printed: string): Verdict => versionVerdict(claude, printed.trim(), CLAUDE_TESTED, `${claude.file} update`, 'Claude Code')

/** An opencode's version, from its `--version` (`opencode v2.2.5`): the release it names, against the tested range. */
const opencodeVersion = (opencode: Binary, printed: string): Verdict => {
  const named = /\d+\.\d+\.\d+\S*/.exec(printed)?.[0] ?? printed.trim()
  return versionVerdict(opencode, named, OPENCODE_TESTED, `${opencode.file} upgrade ${OPENCODE_TESTED.highest}`, 'opencode v2')
}

/** A Codex's version, from its `--version` (`codex-cli 0.174.0`): the release it names, against the tested range. */
const codexVersion = (codex: Binary, printed: string): Verdict => {
  const named = /\d+\.\d+\.\d+\S*/.exec(printed)?.[0] ?? printed.trim()
  return versionVerdict(codex, named, CODEX_TESTED, `upgrade ${codex.file} to ${CODEX_TESTED.highest}`, 'the Codex CLI')
}

/** `claude auth status` exits 1 when no one is signed in. */
const claudeSignedIn = (claude: Binary, status: Ran): Verdict =>
  status.code === 0
    ? { level: 'ok', what: `${binaryLabel(claude)} signed in` }
    : { level: 'warn', what: `${binaryLabel(claude)} is not signed in: the first worker it starts stops at its sign-in screen`, fix: `run ${claude.file} once in a terminal and sign in, or sign in at the first worker` }

/** What a binary's `--version` printed, or the one line that says it can't run: it isn't there, or isn't executable. */
const versionRun = async (binary: Binary): Promise<Ran | Verdict> => {
  let version: Ran | undefined
  try {
    version = await ranIn(binary.env, binary.file, ['--version'])
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EACCES') throw err
    return { level: 'fail', what: `${binaryLabel(binary)}: ${binary.file} is not executable`, fix: binary.file.includes('/') ? `chmod +x ${binary.file}` : `chmod +x the ${binary.file} on the PATH` }
  }
  return version ?? missing(binary)
}

/** A Claude's version and sign-in, or the one line that says it can't run. */
const claudeVerdicts = async (claude: Binary): Promise<Verdict[]> => {
  const version = await versionRun(claude)
  if ('level' in version) return [version]
  const status = (await ranIn(claude.env, claude.file, ['auth', 'status']))!
  return [claudeVersion(claude, version.stdout), claudeSignedIn(claude, status)]
}

/**
 * An opencode's version, or the one line that says it can't run. Its providers aren't checked: any opencode command
 * but `--version` may start or attach to a server.
 */
const opencodeVerdicts = async (opencode: Binary): Promise<Verdict[]> => {
  const version = await versionRun(opencode)
  return ['level' in version ? version : opencodeVersion(opencode, version.stdout)]
}

/** A Codex's version, or the one line that says it can't run. */
const codexVerdicts = async (codex: Binary): Promise<Verdict[]> => {
  const version = await versionRun(codex)
  return ['level' in version ? version : codexVersion(codex, version.stdout)]
}

/**
 * The config the checks that read it run on: read, and with no failure `tower config check` would name, so no check
 * meets a shape it can't read. `undefined` until it is fixed, `configValid` saying how.
 */
const checkable = (config: Config | Error): Config | undefined =>
  config instanceof Error || configProblems(config).some((p) => p.level === 'fail') ? undefined : config

const unchecked = (what: string): Verdict => ({ level: 'warn', what: `${what}: unchecked until the config is fixed`, fix: 'fix the config first' })

/**
 * The Claude each of the config's `runtimes.claude.argv` commands starts, checked as the host would start it: its version against the
 * tested range, and that someone is signed in.
 */
const claudes = async (config: Config | undefined): Promise<Verdict[]> =>
  config ? (await Promise.all(binariesOf(config, 'claude').map(claudeVerdicts))).flat() : [unchecked('claude')]

/** The opencode each of `runtimes.opencode.argv`'s commands starts, its version against the tested range; nothing when the config doesn't run opencode. */
const opencodes = async (config: Config | undefined): Promise<Verdict[]> =>
  config && configuredRuntimes(config).includes('opencode') ? (await Promise.all(binariesOf(config, 'opencode').map(opencodeVerdicts))).flat() : []

/** The Codex each of `runtimes.codex.argv`'s commands starts, its version against the tested range; nothing when the config doesn't run Codex. */
const codexes = async (config: Config | undefined): Promise<Verdict[]> =>
  config && configuredRuntimes(config).includes('codex') ? (await Promise.all(binariesOf(config, 'codex').map(codexVerdicts))).flat() : []

const writable = (paths: SystemPaths): Verdict => {
  const root = path.dirname(paths.config)
  if (!existsSync(root)) return { level: 'fail', what: `the system root ${root} does not exist`, fix: 'tower init' }
  try {
    accessSync(root, constants.W_OK)
    return { level: 'ok', what: `the system root ${root} is writable` }
  } catch {
    return { level: 'fail', what: `the system root ${root} is not writable`, fix: `chmod u+w ${root}` }
  }
}

const configValid = (paths: SystemPaths, config: Config | Error): Verdict => {
  if (config instanceof Error) {
    return existsSync(paths.config)
      ? { level: 'fail', what: config.message, fix: `fix ${paths.config}` }
      : { level: 'fail', what: `no config at ${paths.config}`, fix: 'tower init [hub] [repos...]: a first project from a directory' }
  }
  const problems = configProblems(config)
  const fails = problems.filter((p) => p.level === 'fail')
  if (fails.length) return { level: 'fail', what: `the config: ${fails.map((p) => `${p.key}: ${p.problem}`).join('; ')}`, fix: `fix ${paths.config}; \`tower config check\` lists each problem` }
  if (problems.length) return { level: 'warn', what: `the config has keys the tower ignores: ${problems.map((p) => p.key).join(', ')}`, fix: '`tower config check` says why' }
  return { level: 'ok', what: `the config ${paths.config}` }
}

/** The user's editor opens projects and files from the tower: without it, only that is lost. */
const editor = async (config: Config | undefined): Promise<Verdict> => {
  if (!config) return unchecked('the editor')
  const [command] = editorArgv(config, 'window', { dir: '.' })
  const found = await ran('/bin/sh', ['-c', `command -v '${command.replaceAll("'", `'\\''`)}'`])
  return found?.code === 0
    ? { level: 'ok', what: `the editor ${command}` }
    : {
        level: 'warn',
        what: `the editor ${command} is not on the PATH: the tower can't open projects and files in it`,
        fix: config.editor ? 'fix editor in the config' : "install VS Code's code command (Command Palette: Shell Command: Install 'code' command in PATH), or set editor in the config",
      }
}

/** `stray`: the pid of this system's daemon that runs without answering where it serves (`startedPid`). */
const daemon = ({ name, where, config }: Daemon, holder: Holder, stray: number | undefined): Verdict => {
  if (holder.t === 'ours') return { level: 'ok', what: `${name} answers at ${where}` }
  if (stray !== undefined) return { level: 'fail', what: `${name} runs as pid ${stray} but does not answer at ${where}${name === 'tower' ? ": the config's port changed since it started" : ''}`, fix: `tower down ${name}, then tower up` }
  if (holder.t === 'nothing') return { level: 'warn', what: `${name} is not running`, fix: 'tower up' }
  return { level: 'fail', what: `${name}: ${where} is held by ${holder.what}`, fix: name === 'tower' ? `stop it where it runs, or serve this system on another port: set port in ${config}` : 'stop it where it runs' }
}

/**
 * The extensions, read from the running tower that runs them: one line each, the ones not started with what to do, and
 * a line per error problem with its fix; `all`, the warnings too.
 */
const extensionVerdicts = async (tower: Daemon, answering: boolean, all: boolean): Promise<Verdict[]> => {
  if (!answering) return [{ level: 'warn', what: 'the extensions: unchecked while the tower is down', fix: 'tower up' }]
  const res = await fetch(`${tower.where}/extensions`)
  if (!res.ok) return [{ level: 'warn', what: `the extensions: the tower answers ${res.status}: ${((await res.json()) as ApiError).message}`, fix: 'a tower older than this checkout: tower down tower, then tower up tower' }]
  const { extensions }: Reads['extensions'] = await res.json()
  return extensions.flatMap((e): Verdict[] => [
    e.state === 'started' || e.state === 'off'
      ? { level: 'ok', what: `extension ${e.id}: ${extensionLine(e)}` }
      : { level: 'warn', what: `extension ${e.id}: ${extensionLine(e)}`, fix: 'the lines below say why, and what to do' },
    ...e.problems
      .filter((p) => (all ? p.level !== 'info' : p.level === 'error'))
      .map((p): Verdict => ({ level: 'warn', what: `extension ${e.id}: ${problemLine(p)}`, fix: PROBLEM_FIX[p.code] })),
  ])
}

/** How long an extension's `run` check may take. */
const CHECK_MS = 10_000

/** Why a check's command failed, in a line: `exit 2: no token`, `timed out after 10 s`. */
const ranWhy = (ran: RunResult): string => {
  const why = ran.timedOut ? `timed out after ${CHECK_MS / 1000} s` : ran.exit === null ? `ended by ${ran.signal}` : `exit ${ran.exit}`
  const said = ran.stderr.trim().split('\n').at(-1) || ran.stdout.trim().split('\n').at(-1)
  return said ? `${why}: ${said}` : why
}

/** Why a check failed, or nothing when it passed: its command exits 0, or its read answers. */
const checkFailure = async (a: Accepted, check: Check, tower: Daemon): Promise<string | undefined> => {
  if (check.run) {
    try {
      const ran = await runProcess(check.run, { cwd: a.dir, timeoutMs: CHECK_MS })
      return ran.exit === 0 ? undefined : ranWhy(ran)
    } catch (err) {
      return `could not start: ${(err as Error).message}`
    }
  }
  const res = await fetch(`${tower.where}/${a.provides}/${check.read}`)
  if (res.ok) return undefined
  const answer = await res.json()
  return isApiError(answer) ? `${answer.code}: ${answer.message}` : `the tower answers ${res.status}`
}

/**
 * The checks the extensions declare, each a line: those of every extension the config resolves to, read from the
 * folders as they are now. A `run` check works without the tower; a `read` check while the tower is down says so, and
 * fails nothing.
 */
const checkVerdicts = async (config: Config, tower: Daemon, answering: boolean): Promise<Verdict[]> => {
  const resolved = resolve(discover(config), config, API_VERSION)
  const checks = resolved.order.flatMap((id) => {
    const a = resolved.accepted.get(id)!
    return Object.entries(a.manifest.checks ?? {}).map(([name, check]) => ({ a, name, check }))
  })
  return Promise.all(
    checks.map(async ({ a, name, check }): Promise<Verdict> => {
      const what = `check ${a.provides}/${name}: ${check.words.label}`
      if (check.read && !answering) return { level: 'warn', what: `${what}: tower down`, fix: 'tower up: a read check asks the running tower' }
      const failure = await checkFailure(a, check, tower)
      if (failure === undefined) return { level: 'ok', what }
      return { level: 'warn', what: `${what}: ${failure}`, ...(check.fix && { fix: check.fix }) }
    }),
  )
}

const readable = (paths: SystemPaths): Config | Error => {
  try {
    return readConfig(paths.config)
  } catch (err) {
    if (err instanceof ConfigError) return err
    throw err
  }
}

/** What the tower needs before it starts: the machine, Claude, opencode and Codex when the config runs them, and the config. */
export const readiness = async (paths: SystemPaths): Promise<Verdict[]> => {
  const config = readable(paths)
  const checked = checkable(config)
  return [
    supported(),
    node(),
    ...(await claudes(checked)),
    ...(await opencodes(checked)),
    ...(await codexes(checked)),
    await gitVersion(),
    await onPath('curl', ['--version'], installs('curl')),
    await onPath('lsof', ['-h'], installs('lsof')),
    writable(paths),
    configValid(paths, config),
    await editor(checked),
    await chrome(),
  ]
}

/**
 * Whether each daemon of this system runs, and whether something else holds its place: the tower's place is the config's
 * port. Then what the tower runs: the extensions, their warnings too with `all`, and the checks the
 * extensions declare.
 */
export const running = async (paths: SystemPaths, all: boolean): Promise<Verdict[]> => {
  const config = checkable(readable(paths))
  if (!config) return [unchecked('the daemons')]
  const every = daemons(paths, towerPort(config))
  const verdicts = await Promise.all(
    every.map(async (d) => {
      const holder = await d.holder()
      return { verdict: daemon(d, holder, holder.t === 'nothing' ? await startedPid(d) : undefined), ours: holder.t === 'ours' }
    }),
  )
  const tower = every.findIndex((d) => d.name === 'tower')
  return [
    ...verdicts.map((v) => v.verdict),
    ...(await extensionVerdicts(every[tower], verdicts[tower].ours, all)),
    ...(await checkVerdicts(config, every[tower], verdicts[tower].ours)),
  ]
}

export const doctor = async (paths: SystemPaths, all: boolean): Promise<Verdict[]> => [...(await readiness(paths)), ...(await running(paths, all))]

const LABEL: Record<Verdict['level'], string> = { ok: 'ok  ', warn: 'warn', fail: 'FAIL' }

export const verdictLines = (verdicts: Verdict[]): string[] =>
  verdicts.flatMap((v) => [`${LABEL[v.level]}  ${v.what}`, ...(v.fix && v.level !== 'ok' ? [`      → ${v.fix}`] : [])])
