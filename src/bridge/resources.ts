/**
 * What a session leaves running on the machine. Claude runs each Bash command in a session of its own with no
 * controlling terminal, and a command's `&` children are orphaned as soon as its shell exits, so neither the PTY
 * nor the process tree bounds a session's processes. The environment does: every descendant inherits
 * `TOWER_SESSION_ID`, even after it is re-parented out of the host's tree. Apple platform binaries hide their
 * environment and are never listed.
 */

/**
 * `configDir`: the `CLAUDE_CONFIG_DIR` in the process's environment, where Claude Code keeps its account's files.
 * `launcher`: the process is the tower's launcher in front of a session's runtime (`LAUNCHER`).
 */
export type Process = { pid: number; ppid: number; command: string; session: string | undefined; configDir?: string; launcher?: true }

/** `orphan`: re-parented out of the host's tree, so nothing will end it with its session. */
export type Resource = { pid: number; session: string; command: string; ports: number[]; orphan: boolean }

const SESSION_MARKER = / TOWER_SESSION_ID=([\w-]+)/
const CONFIG_DIR = / CLAUDE_CONFIG_DIR=(\S+)/

/**
 * The variable the tower sets on a session's process when it is the tower's launcher in front of the runtime (`tower
 * codex`), which passes it on to none of the processes it starts: those are the session's runtime, not what it left running.
 */
export const LAUNCHER = 'TOWER_LAUNCHER'

const LAUNCHER_MARKER = new RegExp(` ${LAUNCHER}=1(?: |$)`)

const COMMAND_LINE = /^\s*(\d+)\s+(\d+)\s+(.*)$/
const ENVIRONMENT_LINE = /^\s*(\d+)\s+(.*)$/

const matches = (text: string, line: RegExp): RegExpExecArray[] =>
  text.split('\n').flatMap((row) => {
    const match = line.exec(row)
    return match ? [match] : []
  })

/**
 * `commands` is `ps -A -ww -o pid=,ppid=,command=`; `environments` is `ps -A -ww -E -o pid=,command=` (`e` for `-E` on Linux and WSL), whose
 * command runs into the environment with nothing to tell them apart, so it is read only for the session marker and the Claude config dir (a path with a space is cut at it).
 */
export const parseProcesses = (commands: string, environments: string): Process[] => {
  const read = matches(environments, ENVIRONMENT_LINE).map(([, pid, rest]) => [Number(pid), SESSION_MARKER.exec(rest)?.[1], CONFIG_DIR.exec(rest)?.[1], LAUNCHER_MARKER.test(rest)] as const)
  const sessions = new Map(read.map(([pid, session]) => [pid, session]))
  const configDirs = new Map(read.map(([pid, , configDir]) => [pid, configDir]))
  const launchers = new Set(read.flatMap(([pid, , , launcher]) => (launcher ? [pid] : [])))
  return matches(commands, COMMAND_LINE).map(([, pid, ppid, command]) => ({
    pid: Number(pid),
    ppid: Number(ppid),
    command,
    session: sessions.get(Number(pid)),
    ...(configDirs.get(Number(pid)) === undefined ? {} : { configDir: configDirs.get(Number(pid)) }),
    ...(launchers.has(Number(pid)) && { launcher: true as const }),
  }))
}

/** `lsof -nP -iTCP -sTCP:LISTEN -F pn`: a `p<pid>` line, then an `n<address>:<port>` line per socket. */
export const parseListening = (lsof: string): Map<number, number[]> => {
  const ports = new Map<number, Set<number>>()
  let pid = 0
  for (const line of lsof.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1))
    if (line.startsWith('n')) ports.set(pid, (ports.get(pid) ?? new Set()).add(Number(line.slice(line.lastIndexOf(':') + 1))))
  }
  return new Map([...ports].map(([pid, set]) => [pid, [...set].sort((a, b) => a - b)]))
}

/**
 * The hosts and every process under them. An orphan's parent is outside: whatever adopted it, launchd on macOS, WSL's
 * init relay, or a subreaper, is no descendant of a host. Read from the tree, not the environment, which Apple
 * platform binaries such as a session's shell hide.
 */
const underHosts = (procs: Process[], hosts: Set<number>): Set<number> => {
  const children = Map.groupBy(procs, (proc) => proc.ppid)
  const under = new Set<number>()
  const visit = (pid: number): void => {
    if (under.has(pid)) return
    under.add(pid)
    for (const child of children.get(pid) ?? []) visit(child.pid)
  }
  hosts.forEach(visit)
  return under
}

/**
 * `hosts` are the pids of running hosts: a session's own Claude is the host's child, not one of its resources, and so
 * is what a launcher the host started starts, the runtime behind it.
 */
export const resources = (procs: Process[], listening: Map<number, number[]>, hosts: Set<number>): Resource[] => {
  const under = underHosts(procs, hosts)
  const launchers = new Set(procs.flatMap((proc) => (proc.launcher && hosts.has(proc.ppid) ? [proc.pid] : [])))
  return procs.flatMap((proc) =>
    proc.session === undefined || hosts.has(proc.ppid) || launchers.has(proc.ppid)
      ? []
      : [{ pid: proc.pid, session: proc.session, command: proc.command, ports: listening.get(proc.pid) ?? [], orphan: !under.has(proc.ppid) }],
  )
}

/** `name`: the session name Claude Code's other sessions message this session's Claude by. */
export type Peer = { session: string; name: string }

export type SessionClaude = Process & { session: string }

/** A session's own Claude is the host's child that carries the session's marker. */
export const sessionClaudes = (procs: Process[], hosts: Set<number>): SessionClaude[] =>
  procs.filter((proc): proc is SessionClaude => proc.session !== undefined && hosts.has(proc.ppid))

/**
 * Where Claude Code registers a running Claude with its `name`: `<config dir>/sessions/<pid>.json`, the config dir
 * being the Claude's own `CLAUDE_CONFIG_DIR`, or `~/.claude` without one.
 */
export const registrationFile = (claude: Process, home: string): string => `${claude.configDir ?? `${home}/.claude`}/sessions/${claude.pid}.json`
