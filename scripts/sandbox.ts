/**
 * A throwaway system for checking renderers: its own config, sockets and logs under its root, sessions as bash loops in
 * place of Claude, and a tower on its own port, kept as `port` in its config. Nothing here reaches the real system: its
 * two floors' git lives under its root too, the `tower` floor in a clone of this checkout (below).
 *
 * The root (`sandbox-root.ts`) is `TOWER_SANDBOX` when set (sockets cap the path near 104 bytes), else a tower worker's
 * own `/tmp/tower-<callsign>`, else `/tmp/tower-sandbox`. A new sandbox at `/tmp/tower-sandbox` gets port 4399, any
 * other a free port, so workers running at once never share one: run yours with no root or port.
 *
 *   npm run sandbox -- up [--port <n>]   write the config when the sandbox has none, mend the `tower` floor's clone, start
 *                                        the host, terms, jobs and tower, and print how to reach it; an existing config
 *                                        stays as it is (hand-edit it: `hiring`, more projects), but for the `tower`
 *                                        floor's hub and the playground (`renderers.playground`, this checkout's
 *                                        `renderers/playground`, at /r/playground/); only --port is written into it,
 *                                        and a later `up` without --port keeps the port. A config from an older script
 *                                        keeps its old shape otherwise: delete the root to get the current one. `up` refuses a port another tower holds,
 *                                        and a root inside a git repository
 *   npm run sandbox -- down              stop this sandbox's three, and no other's, then remove the `tower` floor's clone
 *   npm run -s sandbox -- run <cmd…>     run a command against the sandbox: TOWER_CONFIG names its config, so `tower`
 *                                        reads it; TOWER_URL is its URL; this checkout's `tower` is first on PATH; and
 *                                        TOWER_SESSION_ID and TOWER_HOOKS_SOCKET are unset, so a worker's own session
 *                                        doesn't reach the real tower. When the sandbox can't be named, nothing runs;
 *                                        nor when this checkout has no node_modules of its own (`npm ci`), which its
 *                                        `tower` runs from; nor when the `tower` floor's clone is broken or isn't
 *                                        its hub: `up` mends both
 *   npm run -s sandbox -- env            the same environment as `export` lines, for a shell of your own to `eval`
 *
 * Outside `run`, `tower` reads the real system: the sandbox's root names it only to these scripts and to `tool:frames`
 * and `tool:tour`, which find it as `up` does.
 *
 * Tower 3D runs at <the URL up prints>/r/tower3d/ (`npm ci` built it; `npm run tower3d` builds it again after a change), a
 * fixture board at …/r/tower3d/?board=busy.
 *
 * Checking a change as an agent: one command (`npm run -s sandbox -- run tower extensions`), or several as a script on
 * stdin, its quotes kept as written:
 *
 *   npm run -s sandbox -- run sh <<'SH'
 *   tower agents --all; tower extensions                                                     the sandbox's workers, extensions
 *   curl -s -XPOST $TOWER_URL/spawn -H "origin: $TOWER_URL" -H 'content-type: application/json' -d '{"project":"lab","cwd":"'$TOWER_SANDBOX/lab'"}'
 *   curl -s -XPOST $TOWER_URL/kill  -H "origin: $TOWER_URL" -H 'content-type: application/json' -d '{"id":"<id>"}'    a finished session
 *   curl -sN -m 2 $TOWER_URL/board | grep -m1 '^data:'                                          {v, board}, once
 *   curl -s $TOWER_URL/conversations/<id>                                                       what its brief shows
 *   npm run drive -- "$TOWER_URL/#<id>" --wait 1500 --eval '<js>' --shot <file>               the tower page on it
 *   curl -s --unix-socket $TOWER_SANDBOX/hooks.sock -d '{"hook_event_name":"tower.claude","version":"9.9.9"}' \
 *     http://host/hooks/<id>                                                                     a release untested
 *   SH
 *
 * A session at work, its turns, tool calls and messages arriving on cue while a page is open: `tool:act`
 * (`scripts/act.ts`), in place of hand-posted hook events, which break a session's fold when they miss a field.
 *
 * Acting as a worker on the sandbox: `tower keep`, `tower show` and a review's `resolve` need a worker session, which
 * `run` unsets. Spawn one and name it, with no hand-edited config:
 *
 *   npm run -s sandbox -- run sh <<'SH'
 *   id=$(curl -s -XPOST $TOWER_URL/spawn -H "origin: $TOWER_URL" -H 'content-type: application/json' \
 *     -d '{"project":"lab","cwd":"'$TOWER_SANDBOX/lab'"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
 *   TOWER_SESSION_ID=$id tower keep drafts <<<'# A title'
 *   SH
 *
 * An extension's verb is `POST $TOWER_URL/<capability>/<verb>` and its read `GET $TOWER_URL/<capability>/<read>`, with no
 * `/x/` (that is only the CLI's `tower x <capability> <verb>`).
 *
 * Worktrees: `lab` (hub `lab`, repo `lab-api`) has bare origins under `origins/`, and so has `tower`, whose hub
 * `$TOWER_SANDBOX/tower` is a clone of this checkout. The sandbox's git is its own: a cut, Tidy, a discard or a push on
 * either floor reaches nothing outside the root. On `tower`, `main` is this checkout's HEAD as of the last `up`, so that
 * floor shows commits, never uncommitted work, and commit-then-`up` shows a commit. Every other branch and tag is as
 * of the clone. `up` follows HEAD and restores the hub's tracked files, dropping what was done on its `main`. It re-makes
 * a clone git finds damaged and says so, worktrees cut in it going with it: macOS deletes files under `/tmp` idle for
 * three days one by one, so a clone left alone breaks a piece at a time. On a sound clone a failure to follow stops
 * `up` with git's message, and nothing is lost. `down` removes the clone, so what should outlive a restart belongs on
 * `lab`. The clone's objects are hardlinks to this repository's: it costs its tree, about
 * 30 MB, and holds on to packs the repository has since dropped until `down`. It is never `--shared`, which would break
 * when the repository collects its objects.
 *
 *   curl -s -XPOST $TOWER_URL/spawn -H "origin: $TOWER_URL" -H 'content-type: application/json' -d '{"project":"lab","cut":{}}'
 *   curl -s -XPOST $TOWER_URL/tidy  -H "origin: $TOWER_URL" -H 'content-type: application/json' -d '{"project":"lab"}'
 *
 * Every POST needs the tower's own Origin (the guard against cross-site requests answers 403 without it). `/board`,
 * `/screen/<id>` and `/shell/<id>` are SSE streams that never end: bound them, or curl hangs. Stop only what you
 * started: `down`, or `kill` a PID you saved; never `pkill`, `killall` or `tower reap`, which reach every worker's.
 */
import { execFileSync, spawnSync, type ExecFileSyncOptions } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { text } from 'node:stream/consumers'
import { isatty } from 'node:tty'
import { parseArgs } from 'node:util'
import { initialConfig } from '../src/init.ts'
import { bringAllDown, bringAllUp, daemons } from '../src/machine.ts'
import { CLAUDE_TESTED } from '../src/shared/claude.ts'
import { towerPort } from '../src/shared/model.ts'
import { systemPaths } from '../src/shared/paths.ts'
import { readConfig } from '../src/system.ts'
import { freePort } from './drive.ts'
import { SANDBOX_CONFIG as CONFIG, SANDBOX_ROOT as ROOT, SHARED_SANDBOX, sandboxUrl } from './sandbox-root.ts'

const REPO = path.join(import.meta.dirname, '..')
const BIN = path.join(REPO, 'src', 'mod', 'bin')

process.env.TOWER_CONFIG = CONFIG
/** Claude appends the mod's bin to PATH, behind any global `tower`: a sandbox's sessions run this checkout's first. */
process.env.PATH = `${BIN}${path.delimiter}${process.env.PATH}`

/**
 * A session that prints a line, reports the newest tested Claude release and one saved conversation with a prompt and an answer as Claude's hooks and mod
 * would (or continues the one `--resume` names, on the prompt after `--` when one is given), its step on the model and
 * effort its flags ask for (`claude-<model>-9-9`, else the made-up defaults `claude-opus-9-9` and `medium`), then takes each prompt
 * typed into it up to Enter, its bracketed pastes unwrapped, as a prompt it submits and answers at once, until it is killed,
 * exiting 143 on SIGTERM as Claude does: Claude's flags land in `$@`. What is typed and not yet submitted is drawn as Claude
 * draws its composer, between two rules, so the tower reads it off the screen: Backspace deletes a character, Delete
 * nothing (the caret stays at the end), Ctrl+C empties it.
 */
const SESSION = String.raw`post() { curl -sS -m 2 --unix-socket "$TOWER_HOOKS_SOCKET" -H 'content-type: application/json' --data-binary "$1" "http://host/hooks/$TOWER_SESSION_ID" >/dev/null; }
conv=$(uuidgen | tr A-Z a-z); source=startup; prompt='Say hello from the sandbox.'; model=claude-opus-9-9; effort=medium
while [ $# -gt 0 ]; do [ "$1" = --resume ] && conv=$2 && source=resume; [ "$1" = --model ] && model=claude-$2-9-9; [ "$1" = --effort ] && effort=$2; [ "$1" = -- ] && prompt=$2; shift; done
prompt=$(node -e 'process.stdout.write(JSON.stringify(process.argv[1]))' "$prompt")
post '{"hook_event_name":"tower.claude","version":"${CLAUDE_TESTED.highest}"}'
post '{"hook_event_name":"SessionStart","source":"'$source'","session_id":"'$conv'"}'
post '{"hook_event_name":"UserPromptSubmit","session_id":"'$conv'","prompt":'"$prompt"'}'
post '{"hook_event_name":"prompt.submit","origin":{"kind":"composer"},"text":'"$prompt"'}'
post '{"hook_event_name":"turn.step","model":"'$model'","effort":"'$effort'","result":{}}'
post '{"hook_event_name":"turn.complete","answer":"Hello from the sandbox, session '$$'.\n\n- a list\n- of things"}'
trap 'exit 143' TERM
exec 3<&0
node -e '
process.stdin.setRawMode(true)
let typed = ""
const rule = "\u2500".repeat(48)
const draw = () => process.stderr.write("\x1b[H\x1b[J" + process.argv[1] + "\r\n\r\n" + rule + "\r\n\u276f " + typed.replace(/\x1b\[20[01]~/g, "").replace(/[\r\n]/g, " ") + "\r\n" + rule + "\r\n")
draw()
process.stdin.on("data", (data) => {
  for (const key of data.toString().replaceAll("\x1b[3~", "")) typed = key === "\x03" ? "" : key === "\x7f" ? typed.slice(0, -1) : typed + key
  for (let enter = typed.indexOf("\r"); enter !== -1; enter = typed.indexOf("\r")) {
    const prompt = typed.slice(0, enter).replace(/\x1b\[20[01]~/g, "")
    typed = typed.slice(enter + 1)
    if (prompt.trim()) process.stdout.write(JSON.stringify(prompt) + "\n")
  }
  draw()
})' "sandbox session $$ in $PWD" <&3 | while IFS= read -r typed; do
  post '{"hook_event_name":"prompt.submit","origin":{"kind":"composer"},"text":'"$typed"'}'
  post '{"hook_event_name":"UserPromptSubmit","session_id":"'$conv'","prompt":'"$typed"'}'
  post '{"hook_event_name":"turn.step","model":"'$model'","effort":"'$effort'","result":{}}'
  post '{"hook_event_name":"turn.complete","answer":"Taken by the sandbox."}'
done &
wait`

const GIT_OUTPUT: ExecFileSyncOptions = { stdio: ['ignore', 'ignore', 'pipe'] }
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], GIT_OUTPUT)

/**
 * A repo the tower can cut worktrees in: a first commit on `main` pushed to a bare origin under `origins/`, an ignored
 * `.env` its `.worktreeinclude` copies, and an ignored `.notes` the config links. Push to the origin, or merge
 * there, to play a remote: `git -C $TOWER_SANDBOX/lab push`, `git --git-dir $TOWER_SANDBOX/origins/lab.git …`.
 */
function seedRepo(dir: string) {
  const origin = path.join(ROOT, 'origins', `${path.basename(dir)}.git`)
  if (existsSync(origin)) return
  mkdirSync(dir, { recursive: true })
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  if (!existsSync(path.join(dir, '.git'))) execFileSync('git', ['init', '-q', dir])
  git(dir, 'checkout', '-q', '-B', 'main')
  writeFileSync(path.join(dir, 'README.md'), `# ${path.basename(dir)}\n`)
  writeFileSync(path.join(dir, '.gitignore'), '.env\n.notes\n')
  writeFileSync(path.join(dir, '.worktreeinclude'), '.env\n')
  writeFileSync(path.join(dir, '.env'), 'SECRET=sandbox\n')
  mkdirSync(path.join(dir, '.notes'), { recursive: true })
  writeFileSync(path.join(dir, '.notes', 'NOTES.md'), 'shared by every worktree\n')
  git(dir, 'add', '.')
  git(dir, '-c', 'user.name=sandbox', '-c', 'user.email=sandbox@localhost', 'commit', '-q', '-m', 'first')
  git(dir, 'remote', 'add', 'origin', origin)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  git(dir, 'remote', 'set-head', 'origin', '--auto')
}

const FLOOR_ORIGIN = path.join(ROOT, 'origins', 'tower.git')
const FLOOR_HUB = path.join(ROOT, 'tower')

const removeFloorClone = () => {
  for (const dir of [FLOOR_ORIGIN, FLOOR_HUB]) rmSync(dir, { recursive: true, force: true })
}

/** Brings the floor's `main`, here and on its origin, to this checkout's HEAD, whatever branch that is or none. */
function followCheckout() {
  git(FLOOR_ORIGIN, 'fetch', '-q', '--force', REPO, '+HEAD:refs/heads/main')
  git(FLOOR_HUB, 'fetch', '-q', 'origin')
  git(FLOOR_HUB, 'remote', 'set-head', 'origin', 'main')
  git(FLOOR_HUB, 'checkout', '-q', '--force', '-B', 'main', 'origin/main')
}

/** Reflogs stay out: fsck walking one fails on a sound repository when a branch is deleted as it runs. */
const FSCK = ['fsck', '--connectivity-only', '--no-reflogs']

/** What git finds wrong with the floor's clone, in its words; nothing when the clone is sound. */
function floorDamage() {
  const checks = [
    [FLOOR_ORIGIN, ...FSCK],
    [FLOOR_HUB, ...FSCK],
    [FLOOR_HUB, 'remote', 'get-url', 'origin'],
  ]
  for (const [dir, ...args] of checks) {
    const check = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] })
    if (check.status !== 0) return check.stderr.trim().split('\n').at(-1)
  }
}

/**
 * The `tower` floor's git, this checkout's history and none of its links: a bare origin that forgets where it came
 * from, since a clone's own `origin` would name this repository and take a push, and a clone of that as the hub.
 */
function makeFloorClone() {
  removeFloorClone()
  mkdirSync(path.dirname(FLOOR_ORIGIN), { recursive: true })
  execFileSync('git', ['clone', '-q', '--bare', '--local', REPO, FLOOR_ORIGIN], GIT_OUTPUT)
  git(FLOOR_ORIGIN, 'remote', 'remove', 'origin')
  git(FLOOR_ORIGIN, 'symbolic-ref', 'HEAD', 'refs/heads/main')
  git(FLOOR_ORIGIN, 'fetch', '-q', '--force', REPO, '+HEAD:refs/heads/main')
  execFileSync('git', ['clone', '-q', '--local', FLOOR_ORIGIN, FLOOR_HUB], GIT_OUTPUT)
}

function mendFloorClone() {
  /** A hub whose `.git` went would read as the repository around it, and the tower would act on that one. */
  if (spawnSync('git', ['-C', ROOT, 'rev-parse', '--git-dir'], { stdio: 'ignore' }).status === 0) throw new Error(`${ROOT} is inside a git repository: give the sandbox a root outside any`)
  const damage = floorDamage()
  if (damage) {
    if (existsSync(FLOOR_HUB)) console.log(`the tower floor's clone was broken (${damage}): re-making it, and the worktrees cut in it go with it`)
    makeFloorClone()
  }
  try {
    followCheckout()
  } catch (err) {
    throw new Error(`the tower floor's clone couldn't follow this checkout, though git finds it sound: fix what git says, or \`down\` and \`up\` re-make it. ${(err as Error).message}`)
  }
}

function freshConfig(port: number) {
  const lab = path.join(ROOT, 'lab')
  const labApi = path.join(ROOT, 'lab-api')
  for (const dir of [lab, labApi]) seedRepo(dir)
  return {
    runtimes: { claude: { argv: ['bash', '-c', SESSION, 'session'] } },
    port,
    projects: {
      tower: { name: 'tower', color: '#c792ea', hub: FLOOR_HUB, repos: [], shelf: [{ label: 'Playground', renderer: 'playground' }] },
      lab: { name: 'lab', color: '#7fb069', hub: lab, repos: [labApi], collections: { notes: { label: 'Notes', description: 'Notes the lab keeps on its experiments.' } } },
    },
    collections: {
      ...initialConfig('/', [], undefined).collections,
      games: { label: 'Games', description: "Games played in Tower 3D's arcade: one self-contained .html file each, kept with `tower keep games <file>.html`." },
    },
    worktrees: { links: { '.notes': '.notes' } },
  }
}

async function prepareConfig(port: number | undefined) {
  const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : freshConfig(port ?? (ROOT === SHARED_SANDBOX ? 4399 : await freePort()))
  if (port !== undefined) config.port = port
  /** A config written when this floor's hub was the checkout itself, whose git is the real repository's. */
  if (config.projects.tower) config.projects.tower.hub = FLOOR_HUB
  /** A sandbox's quota probe would read the real account: it is turned on by hand to try it. */
  config.extensions = { quota: { off: true }, ...config.extensions }
  /** The playground (`renderers/playground`), for the people and agents developing the tower: served from this checkout, on no user's tower. */
  config.renderers = { ...config.renderers, playground: { root: path.join(REPO, 'renderers', 'playground') } }
  writeFileSync(CONFIG, JSON.stringify(config, null, 2))
}

const OWN_SANDBOX = `Run one of your own beside it: TOWER_SANDBOX=/tmp/tower-<you> npm run sandbox -- up (the root under ~80 bytes: sockets cap it; a new root gets a free port).`

/** Refuses a sandbox whose `tower` floor could act on the real repository or fail on a broken clone. */
function checkFloorClone() {
  const hub = readConfig(CONFIG).projects.tower?.hub
  if (hub === undefined) return
  const mend = 'npm run sandbox -- up mends it'
  if (hub !== FLOOR_HUB) throw new Error(`${CONFIG} has the tower floor's hub at ${hub}, which is no clone of this sandbox's own: ${mend}`)
  if (!existsSync(FLOOR_HUB)) throw new Error(`the tower floor has no clone at ${FLOOR_HUB}, which \`down\` removes: npm run sandbox -- up makes it`)
  const damage = floorDamage()
  if (damage) throw new Error(`the tower floor's clone at ${FLOOR_HUB} is broken (${damage}): ${mend}`)
}

/**
 * What a command run against the sandbox has in its environment: the sandbox's config for `tower`, this checkout's
 * `tower` first, the sandbox's URL as TOWER_URL, and no worker's session, so nothing it runs reaches the real tower.
 */
const sandboxEnv = (): NodeJS.ProcessEnv => {
  /** `bin/tower` runs the checkout's own tsx, which node's lookup up the tree doesn't stand in for. */
  if (!existsSync(path.join(REPO, 'node_modules', '.bin', 'tsx'))) throw new Error(`${REPO} has no node_modules of its own, which its tower runs from: npm ci there first`)
  const TOWER_URL = sandboxUrl()
  checkFloorClone()
  const { TOWER_SESSION_ID, TOWER_HOOKS_SOCKET, ...env } = process.env
  return { ...env, TOWER_SANDBOX: ROOT, TOWER_CONFIG: CONFIG, TOWER_URL }
}

const RUN_LINE = `npm run -s sandbox -- run <command>    one command, or several as a script: run sh <<'SH' … SH`

const paths = systemPaths(CONFIG)
const [command, ...rest] = process.argv.slice(2)
if (command === 'run') {
  const [program, ...args] = rest[0] === '--' ? rest.slice(1) : rest
  if (!program) throw new Error('usage: npm run -s sandbox -- run <command>')
  const env = sandboxEnv()
  // A shell reading its script on fd 0 lets commands that read stdin consume the rest of the script.
  const run = program === 'sh' && !args.length && !isatty(0)
    ? spawnSync(program, ['-c', '--', await text(process.stdin)], { stdio: ['ignore', 'inherit', 'inherit'], env })
    : spawnSync(program, args, { stdio: 'inherit', env })
  if (run.error) throw run.error
  process.exitCode = run.status ?? 1
} else if (command === 'env') {
  const env = sandboxEnv()
  const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`
  for (const key of ['TOWER_SANDBOX', 'TOWER_CONFIG', 'TOWER_URL']) console.log(`export ${key}=${quote(env[key]!)}`)
  console.log(`export PATH=${quote(BIN)}:"$PATH"`)
  console.log('unset TOWER_SESSION_ID TOWER_HOOKS_SOCKET')
} else if (command === 'up') {
  const { values } = parseArgs({ args: rest, options: { port: { type: 'string' } } })
  mkdirSync(ROOT, { recursive: true })
  mendFloorClone()
  await prepareConfig(values.port !== undefined ? Number(values.port) : undefined)
  const port = towerPort(readConfig(CONFIG))
  const URL = sandboxUrl()
  const brought = await bringAllUp(daemons(paths, port)).catch((err: Error) => {
    throw new Error(`${err.message}. ${OWN_SANDBOX}`)
  })
  const answers = brought.map(([daemon, answer]) => `${daemon.name}: ${answer}`)
  answers.push(`${URL}/ · ${URL}/r/tower3d/`, '', `${ROOT}: run anything against it, never the real tower, as`, `  ${RUN_LINE}`, '  npm run sandbox -- down                stops it, and only it')
  console.log(answers.join('\n'))
  if (ROOT === SHARED_SANDBOX && answers.some((a) => a.includes('already up'))) console.log(`\n${ROOT} was already up: another worker may be using it, and its down stops yours. ${OWN_SANDBOX}`)
} else if (command === 'down') {
  for (const [daemon, result] of await bringAllDown(daemons(paths, towerPort(readConfig(CONFIG))))) {
    if (result instanceof Error) {
      console.error(result.message)
      process.exitCode = 1
    } else console.log(`${daemon.name}: ${result}`)
  }
  if (!process.exitCode) removeFloorClone()
} else {
  throw new Error('usage: npm run sandbox -- up [--port <n>] | down | run <command> | env')
}
