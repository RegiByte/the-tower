/**
 * The verbs of the `tower` command, as data: what each takes and does, and whose it is. The user's are read from the
 * system root and sent to the daemons (`src/cli.ts`); the workers' are read from the running tower
 * (`src/directory.ts`). Each runs them by name, and `tower --help` and `tower <verb> --help` print them from here.
 */
import { typedWords, type Word } from './shared/cli-words.ts'
import type { ExtensionView } from './shared/extensions.ts'
import { stateName } from './shared/extension-words.ts'

export type CliVerb = {
  /** `user`: the user's, run from the system root; `worker`: a worker's, run against the running tower. */
  of: 'user' | 'worker'
  /** What it takes, after `tower `. */
  usage: string
  help: string
  /** Its `--help` is its own to answer, word by word, past the usage line. */
  ownHelp?: true
}

export const CLI_VERBS = {
  init: { of: 'user', usage: 'init [hub] [repos...]', help: 'write a first config: one project, its hub here or at [hub], beside [repos]' },
  doctor: { of: 'user', usage: 'doctor [--all]', help: "check what the tower needs, with a fix for each failure; exits 1 on any. --all adds the extensions' warnings" },
  config: {
    of: 'user',
    usage: 'config check | get [key] | add <key> [json] | append <key> [json] | set <key> [json] --was <json> | remove <key> --was <json>',
    help: 'check the config as the tower reads it, or read and edit it through the running tower (checked, compare-and-set on set and remove); dotted keys by default, --key-json for a JSON array of segments',
  },
  up: {
    of: 'user',
    usage: 'up [host|terms|jobs|tower...]',
    help: 'start the host, the terms daemon, the jobs daemon and the tower in the background, each unless already running; only the ones named, when named. Says when any runs from another checkout, and when any running one runs other code than its checkout holds now, never restarting it',
  },
  down: {
    of: 'user',
    usage: 'down [host|terms|jobs|tower...|--force]',
    help: "stop what tower up started (the host's end ends every session, terms' every shell, jobs' every running job); only the ones named, when named: `tower down tower && tower up tower` restarts the tower alone. With no names, while a session is mid-turn, it names who would be cut off and stops nothing unless given --force. One it refuses (started by hand) is reported, the rest still stopped, and it exits 1",
  },
  update: {
    of: 'user',
    usage: 'update',
    help: 'move this checkout to the newest release (a tag vX.Y.Z), refused while the tower or the jobs daemon runs from another checkout: show the notes in the release tags it passes, check it out, install, build the renderers that ship built, restart the tower if running; say when the host needs a restart, never restart it',
  },
  spawn: {
    of: 'user',
    usage: 'spawn <project> [--cwd <dir>] [--callsign <C>] [--model <m>] [--effort <e>] [-- <prompt...>]',
    help: "start a session through the tower (in the project's hub by default), print its id; --callsign names its worker (NAME-NN, or NAME given the id's number), refused when the name is a running worker's",
  },
  resume: {
    of: 'user',
    usage: 'resume <id> [--carry-on]',
    help: "start a session that continues <id>'s conversation, print its id; through the tower's resume queue. --carry-on tells Claude it was cut off mid-turn by the host and to carry on (a card's `carry-on`)",
  },
  submit: { of: 'user', usage: 'submit <id> <text...>', help: "type a prompt and submit it, through the tower; refused while it asks you something or waits on a screen. A worker's prompt (TOWER_SESSION_ID) is named in its log first" },
  'follow-up': {
    of: 'user',
    usage: 'follow-up <id|CALLSIGN> <text...>',
    help: "type a prompt while the worker works, into its runtime's own queue or running turn (at its prompt, as a prompt), through the tower; refused while its composer holds text typed in its terminal. A worker's prompt (TOWER_SESSION_ID) is named in its log first",
  },
  interrupt: {
    of: 'user',
    usage: 'interrupt <id|CALLSIGN>',
    help: "stop a worker's running turn by its runtime's interrupt keys, through the tower; answers once its turn ended. A worker's interrupt (TOWER_SESSION_ID) is named in its log first",
  },
  kill: { of: 'user', usage: 'kill <id|CALLSIGN>', help: "end a session, by its id or its worker's callsign; a worker's kill (TOWER_SESSION_ID) is named in its log first" },
  live: { of: 'user', usage: 'live', help: 'ids of running sessions' },
  ls: { of: 'user', usage: 'ls', help: 'every session, with project, status and what it left running' },
  ps: { of: 'user', usage: 'ps', help: 'every process a session left running, with the ports it listens on' },
  reap: { of: 'user', usage: 'reap [id]', help: 'end what <id> left running, or what every session of this root no longer live left running' },
  screen: { of: 'user', usage: 'screen <id> [seconds]', help: "the session's screen, now or at a moment, rebuilt from its log" },
  attach: { of: 'user', usage: 'attach <id>', help: 'sit at the session: its live screen, your keyboard. Ctrl-] detaches' },
  codex: {
    of: 'user',
    usage: 'codex <socket> <n> <codex argv...>',
    help: "run a Codex session behind its own app-server on <socket>, the first <n> words of its argv the config's command, its TUI connected to it, taking the tower's notices: what the host runs for a Codex worker when the config's runtimes.codex.appServer is on, not a verb to type",
  },
  app: {
    of: 'user',
    usage: 'app',
    help: 'open the tower as a Mac app, built from this checkout on first use or when its source changed (`src/app.ts`); the browser stays the default',
  },
  types: {
    of: 'user',
    usage: 'types <dir>',
    help: "write the library's declarations and a tsconfig to extend to <dir>/.tower/, so an extension outside the checkout typechecks; run it again to refresh them",
  },
  whoami: {
    of: 'worker',
    usage: 'whoami',
    help: "this session: callsign, peer name, floor and its dirs, its worktree and branch if it has one, the floor's shelf and collections, and the config's path",
  },
  agents: { of: 'worker', usage: 'agents [--all]', help: "the workers on duty on this session's floor, each under the one it reports to; --all, on every floor" },
  agent: {
    of: 'worker',
    usage: 'agent <CALLSIGN|session> [conversation]',
    help: "one worker, by callsign (the one on duty, else the latest to carry it) or by any of its sessions' ids: its last prompts and answers in full, per conversation, saying when earlier turns are left out; with [conversation], every turn of that one, oldest first",
  },
  callsign: {
    of: 'worker',
    usage: 'callsign <CALLSIGN>',
    help: 'every worker that ever carried a callsign, the first first: its floor, when it ran, its first prompt and the session `tower agent` reads it by',
  },
  extensions: {
    of: 'worker',
    usage: 'extensions [restart <id> | check <dir> | freeze <dir> | replay <dir> <other-dir> <streams-dir> | replies <dir> <other-dir> <streams-dir>]',
    help: "every extension the tower found, bundled first: its state, the floors it is off on, its slots and each problem at its path; `restart` reads an extension's folder again and restarts it, with what depends on it; `check` reads a folder as the tower would, resolves it against the running tower and starts it in a throwaway process; `freeze` writes its contract.json and, beside it, its stored shapes' schemas (contract.schemas.json); `replay` reads a folder of streams through two implementations of one capability, from their manifests, and says what each no longer sees of the facts: a stream, a code, a fact off its schema, a member it doesn't declare, one it declares that the other's facts never hold; `replies` starts each in a throwaway process, folds the streams with its own reduce, asks its reads (and those replies.json beside the streams names) and says where their replies differ or miss what is expected",
  },
  show: { of: 'worker', usage: 'show <file|url> [title]', help: 'put a file this session wrote, or a web page, in front of the user beside this session' },
  look: {
    of: 'worker',
    usage: 'look <file|url> [--size WxH] [--shot <file>]',
    help: "render a page once in headless Chrome and print where its picture is, its size and every console message and page error: before `tower show` of an html page you wrote. Files and loopback URLs only; any other host is refused. Needs Chrome (CHROME, else the usual install: `tower doctor` says)",
  },
  'show-beside': {
    of: 'worker',
    usage: 'show-beside <CALLSIGN|session> <file|url> [title]',
    help: "put a file or a web page in front of the user beside another running worker, as its own `show` does: a hired worker's brief beside its tab, where the user follows it. The worker's tab says who placed it",
  },
  open: { of: 'worker', usage: 'open <url> [title]', help: "ask the user to open a page in a browser tab (one that can't be shown in place)" },
  reveal: { of: 'worker', usage: 'reveal <path>', help: 'show a file or folder to the user selected in a Finder window' },
  edit: { of: 'worker', usage: 'edit <path> [line]', help: "open a file or folder in the user's editor, a file at `line` if given" },
  keep: {
    of: 'worker',
    usage: 'keep [<collection> [file] [name <words>]]',
    help: "a new item in one of the floor's collections, from a file (text, or any other file's bytes as they are) or stdin (markdown), its id named by [name] or the file's base name or the markdown's title; no collection named, the floor's collections",
  },
  kept: {
    of: 'worker',
    usage: 'kept [collection]',
    help: "the floor's collections with their item counts and latest items, or every item of one: tag, title, age, size, keeper and file",
  },
  read: { of: 'worker', usage: 'read <tag|id>', help: "one item of the floor's collections, in full: its bytes as the collection holds them" },
  own: {
    of: 'worker',
    usage: 'own <tag|id>',
    help: "copy an item an extension contributes into its collection, to edit in place: your copy shadows the extension's from then on and doesn't get its updates; unkeep your copy to get the extension's back",
  },
  unkeep: {
    of: 'worker',
    usage: 'unkeep <tag|id>...',
    help: "delete items of the floor's collections for good, only when the user said to, for each one: never on your own judgment that one is done or stale. Every name is checked first, and one unknown or in a collection an extension owns deletes none",
  },
  job: {
    of: 'worker',
    usage: 'job start [--cwd <dir>] [--label <words>] [--env NAME=VALUE...] -- <command...> | job cancel <id> | job list [--all]',
    help: "a command run to its end by the jobs daemon, outside the tower and owned by this session: it outlives a tower restart and takes no input, so pass what stops a prompt with --env (GIT_TERMINAL_PROMPT=0); env is never logged. Its command is kept in the jobs log, which everyone reads: never put a secret in it. Watch it at /job/<id>/screen. list: the jobs running or over within the last day, newest first; --all, every job the log holds",
  },
  hire: {
    of: 'worker',
    usage: 'hire [<tag|id>] [floor <id>] [runtime <id>] [model <m>] [effort <e>] [callsign <C>] [name <n>] [base origin/<b>] [x.<cap>.<field> <value>...]',
    help: "start a worker on this floor, or the floor named, on a prompt: the text of an item of this floor's collections, or stdin. A draft is deleted once a worker takes it as its prompt, so to hire several on one draft, read it first (`tower read`) and give each its text on stdin. Refused past the hiring floor's `hiring` limits. `runtime` the runtime it starts on (Claude's unless named: `board.runtimes` lists those the config runs, and marks `unconfigured` one the config dropped that a worker still shows), `model` any id, said when it isn't in the runtime's list, `callsign` names the worker, `name` its new worktree, `x.<cap>.<field>` an extension's spawn field, its value a string parsed by the field's schema as a spawn form's is",
  },
  home: {
    of: 'worker',
    usage: 'home <CALLSIGN>',
    help: "send a worker home with everyone under it: each that runs is killed, the deepest first, except a worker whose crew edge stays, which moves up to the worker's own lead (its card's `send-home`); naming this session's own callsign, it goes home once its turn ends (`tower.leave`)",
  },
  crew: {
    of: 'worker',
    usage: 'crew move <CALLSIGN> <LEAD-CALLSIGN> [--stays]',
    help: "move a running worker into another worker's crew (`crew/move`, named as your act in its log): it reports to that lead from then on, and its lead's send-home takes it. --stays: when that lead is sent home, it moves up to the lead's own lead instead of going home with it. A lead in the worker's own crew is refused",
  },
  'let-go': {
    of: 'worker',
    usage: 'let-go <CALLSIGN>',
    help: "take a stranded worker (stopped, killed or lost) off duty, still resumable (its card's `let-go`)",
  },
  machine: {
    of: 'worker',
    usage: 'machine',
    help: "the machine now: memory in use and swap, the kernel's memory pressure, free space on the volumes of the system root and the floors, and whose memory and CPU the processes are (each worker, its sandbox included; jobs, shells, the tower, the rest), heaviest first. Read it before hiring on a busy machine",
  },
  fields: {
    of: 'worker',
    usage: 'fields [subject]',
    help: "every field the extensions publish about subjects (a task's priority from one, its estimate from another), or one subject's by its key, each as `<label> · <capability>` with who wrote it and when, as every screen reads them",
  },
  api: { of: 'worker', usage: 'api [name]', help: "the API's verbs and reads, one line each, or one in full as JSON Schema" },
  launch: {
    of: 'worker',
    usage: "launch [--runtime claude|codex|opencode] [--floor <project>] [--hire] [--x '<json>']",
    help: "what a new worker on this session's floor (or --floor) is launched with, a Claude one unless --runtime names another, each part with its size in bytes: the instructions every request carries by who adds them, what extensions add after the first prompt, and each skill's description (on Codex, its entry in the instructions). --hire reads it as a hire's; --x gives its spawn fields as `tower x reviews review`'s --x takes them, such as '{\"roles\":{\"role\":\"reviewer\"}}' for that role's prompt",
  },
  flows: {
    of: 'worker',
    usage: 'flows [verb] [--floor <project>]',
    help: "where extensions take part in each core verb: one line each, or one verb's every stage, open, wrapped or sealed, with who takes part (on --floor, those on there)",
  },
  m: {
    of: 'worker',
    usage: 'm [<word> [<argument> …] [--<flag> <value> …]]',
    ownHelp: true,
    help: "messages between workers, the user and extensions, kept by the tower across resumes and restarts: alone, its words; `tower m pending` what waits for you, `tower m send <home> <text>` opens a thread, `tower m reply <m> <text>` answers one and clears it, `tower m read <m|#channel|@CALLSIGN>` reads; `tower m <word> --help` says what each takes",
  },
  x: {
    of: 'worker',
    usage: 'x [<capability> [<word> [--<flag> <value> …] [<<EOF]]]',
    help: "alone, the running extensions, each with its brief; with a capability, what it tells the workers, its words with their usage, then its doors, verbs and reads; with a word, runs it: flags from its input (--help lists them), text on stdin where it takes one, its reply printed. A word is a verb by its name, or what a read declares; a door is `facts/<fact>`, a read is reached by its path too",
  },
} satisfies Record<string, CliVerb>

export type VerbName = keyof typeof CLI_VERBS

/** The verbs that are `of`'s: each dispatcher's handlers are keyed by them. */
export type VerbOf<Of extends CliVerb['of']> = { [K in VerbName]: (typeof CLI_VERBS)[K]['of'] extends Of ? K : never }[VerbName]

/** A verb's handler, given the words after the verb. */
export type Run = (args: string[]) => Promise<void>

export const verbNamed = (name: string): VerbName | undefined => (Object.hasOwn(CLI_VERBS, name) ? (name as VerbName) : undefined)

export const usageLine = (name: VerbName): string => `Usage: tower ${CLI_VERBS[name].usage}`

const OF_TITLE: Record<CliVerb['of'], string> = {
  user: "The user's verbs, read from the system root and sent to the daemons:",
  worker: "A worker's verbs, read from the running tower (the tower:handbook skill says what each is for):",
}

const namesOf = (of: CliVerb['of']): VerbName[] => (Object.keys(CLI_VERBS) as VerbName[]).filter((name) => CLI_VERBS[name].of === of)

/** `tower --help`: every verb, the user's then the workers', each with what it takes and does. */
export const helpLines = (): string[] => [
  'Usage: tower <verb> [args...]; `tower <verb> --help` prints what one takes.',
  ...(['user', 'worker'] as const).flatMap((of) => ['', OF_TITLE[of], ...namesOf(of).flatMap((name) => [`  tower ${CLI_VERBS[name].usage}`, `      ${CLI_VERBS[name].help}`])]),
]

/** An extension as the moved-word rule reads it: `GET /extensions`'s entry. */
export type WordOwner = Pick<ExtensionView, 'provides' | 'state' | 'offUntilOn'> & { words: Word[] }

/**
 * An unknown top-level word that is a capability's name or an extension's word lives under `tower x`: what to say of
 * it, every form it has, a capability none of whose providers runs with its state. Nothing for any other word.
 */
export const movedLine = (name: string, owners: WordOwner[]): { message: string; fix: string } | undefined => {
  const named = owners.filter((o) => o.provides === name)
  const owning = owners.filter((o) => typedWords(o.words).includes(name))
  if (!named.length && !owning.length) return undefined
  const providers = Map.groupBy([...named.map((o) => ({ o, form: `tower x ${o.provides}` })), ...owning.map((o) => ({ o, form: `tower x ${o.provides} ${name}` }))], ({ form }) => form)
  const forms = [...providers].map(([form, of]) => ({ form, provides: of[0].o.provides, stopped: of.some(({ o }) => o.state === 'started') ? undefined : of[0].o }))
  const said = forms.map(({ form, provides, stopped }) => (stopped ? `${form} (${provides}: ${stateName(stopped)})` : form))
  const listed = forms.map(({ provides }) => `\`tower x ${provides}\``)
  const fix = forms.some((f) => f.stopped) ? '`tower extensions` lists each extension and its state' : forms.length === 1 && owning.length ? `\`${forms[0].form} --help\` says what it takes` : forms.length === 1 ? `${listed[0]} lists its words` : `${listed.join(' and ')} list their words`
  return { message: `"${name}" is under tower x: ${said.join(', or ')}`, fix }
}

/** An unknown verb's message: every verb by name, the user's then the workers'. */
export const unknownLine = (name: string): string => `Unknown command "${name}". The user's: ${namesOf('user').join(', ')}. A worker's: ${namesOf('worker').join(', ')}`
