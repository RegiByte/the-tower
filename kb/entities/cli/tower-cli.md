---
{
  "reviewed": "2026-12-31",
  "type": "container",
  "name": "tower",
  "summary": "tower init | doctor | config | up | down | update | spawn | resume | submit | interrupt | kill | live | ls | ps | reap | screen | attach | app | types, beside the workers' verbs of the same command.",
  "in": "cli",
  "refs": [
    "hub/src/cli.ts",
    "hub/src/cli-verbs.ts#CLI_VERBS",
    "hub/src/cli-verbs.ts#movedLine",
    "hub/src/directory.ts#wordOwners",
    "hub/src/cli.ts#USER_RUNS",
    "hub/src/directory.ts#WORKER_RUNS",
    "hub/src/shared/api.ts#callerHeaders",
    "hub/src/cli.ts#towerCommand",
    "hub/src/cli.ts#readSessions",
    "hub/src/mod/bin/tower",
    "hub/src/cli-start.ts",
    "hub/package.json",
    "hub/src/checkpoints.ts#foldLog",
    "hub/src/attach.ts#attach",
    "hub/src/machine.ts#bringUp",
    "hub/src/machine.ts#bringDown",
    "hub/src/init.ts#init",
    "hub/src/doctor.ts#doctor",
    "hub/src/update.ts#update",
    "hub/src/config-check.ts#configProblems",
    "hub/src/config-cli.ts#parseConfigArgs",
    "hub/src/config-edit.ts#configValueAt",
    "hub/src/cli-error.ts#reported",
    "hub/src/app.ts#openApp",
    "hub/src/types.ts#writeTypes",
    "hub/docs/config.md"
  ],
  "links": [
    { "to": "host-daemon", "verb": "calls", "carries": "write, resize, kill, live and fact (a worker's kill named in the target's log) over control.sock" },
    { "to": "host-daemon", "verb": "triggers", "carries": "tower up: starts it detached, unless its socket already answers" },
    { "to": "terms-daemon", "verb": "triggers", "carries": "tower up: starts it detached, unless its socket already answers" },
    { "to": "jobs-daemon", "verb": "triggers", "carries": "tower up: starts it detached, unless its socket already answers; tower update: restarts it when its code changed and it runs no job" },
    { "to": "tower-server", "verb": "triggers", "carries": "tower up: starts it detached, unless this system's tower already listens on its port" },
    { "to": "system-root", "verb": "writes", "carries": "host.pid, terms.pid, jobs.pid and tower.pid on tower up; removes them on tower down; config.json once, on tower init, when none exists" },
    { "to": "system-root", "verb": "reads", "carries": "every session log from its checkpoint on for ls and kill, a whole log for screen and resume's conversation; tails one for attach (ps reads the process table only; reap reads it and checks each session's log in the root)" },
    { "to": "system-root", "verb": "writes", "carries": "cache/facts/<id>.v8, the checkpoints of the logs ls and kill fold" },
    { "to": "system-root", "verb": "writes", "carries": "cache/types/<API_VERSION>-<hash>/, the declarations tower types builds" },
    { "to": "system-root", "verb": "writes", "carries": "cache/compile/, Node's compile cache for the command's own modules" },
    { "to": "tower-server", "verb": "calls", "carries": "tower spawn, resume and config get|add|append|set|remove: POST /spawn, POST /resume, GET /config and POST /config/*, refused with the fix `tower up` when it is not running" },
    { "to": "tower-server", "verb": "triggers", "carries": "tower update: stops it, moves the checkout to the newest release, starts it again" },
    { "to": "log-reductions", "verb": "uses", "carries": "foldLog, withLiveness, screenAt, snapshot, conversationsOf" }
  ]
}
---
One command for the user and the workers: the verbs above are the user's, the rest the workers', run by the tower's
directory (`src/directory.ts`, [[agent-directory]]); among them `tower job start|cancel|list`, a worker's own [[jobs]]
over `job/start`, `job/cancel` and `GET /jobs`, its env given by `--env`, never logged. The tower mod puts the command on every session's PATH; `npm link`
puts it on the user's (`bin` in `package.json`).

Both run [`src/mod/bin/tower`](ref:hub/src/mod/bin/tower), a shell script that follows its symlinks to the checkout and
becomes one plain node process on [`src/cli-start.ts`](ref:hub/src/cli-start.ts): Node strips the types itself, with no
loader to resolve from the caller's folder, which is why the code the command loads is erasable syntax only and imports
types with `import type` (`tsconfig.json`'s `erasableSyntaxOnly` and `verbatimModuleSyntax`). The entry turns on Node's
compile cache in the system root's `cache/compile/` before `src/cli.ts` loads, unless there is no root yet: it saves
about 50 ms a call, keeps V8's code per module under a folder named by Node's version, checks each entry against its
module's source, and sets no environment, so nothing the command starts inherits it. Deleting it costs one slower call.
The daemons, tests, scripts and extensions' server code stay on tsx. It runs no tsx CLI, which binds an IPC socket under `$TMPDIR`
that a sandbox may forbid.

The verbs are data: one table, [`CLI_VERBS`](ref:hub/src/cli-verbs.ts#CLI_VERBS), each entry's name, whose it is
(`of`: `user` or `worker`), what it takes (`usage`) and what it does (`help`). `tower --help` prints it, the user's then
the workers'; `tower <verb> --help` prints one's usage; an unknown verb lists every name, unless it is a capability's
name or an extension's word as `GET /extensions` reads them: then it fails naming each form it has under `tower x`, an
owner not running with its state, and runs nothing ([`movedLine`](ref:hub/src/cli-verbs.ts#movedLine)). With no tower
answering, it is the plain unknown verb. The handlers stay beside their
logic, keyed by the table's names: the user's in [`USER_RUNS`](ref:hub/src/cli.ts#USER_RUNS), the workers' in
[`WORKER_RUNS`](ref:hub/src/directory.ts#WORKER_RUNS), each typed to hold exactly the verbs of its `of`, so a verb without
a handler, a handler without a verb or two verbs of one name fail the typecheck. `src/cli.ts` dispatches; importing
the table or the directory runs nothing. `tower m` runs messaging's words, the core's own table read by the same word machinery ([[messaging-cli]]).

It does not use [[live-system]]: each command reads the logs it needs and exits. `ls` and `kill` fold every log from
its checkpoint on ([`readSessions`](ref:hub/src/cli.ts#readSessions), [[fold-checkpoints]]). `spawn` and `resume`
start no session themselves: they ask the running tower (`POST /spawn`, `POST /resume`, with the tower's origin),
which composes the launch, holds callsigns and conversations and queues resumes ([[resume]]); with no tower running
they fail with the fix `tower up` ([`towerCommand`](ref:hub/src/cli.ts#towerCommand)). `resume` reads the source's
log only for its latest saved conversation.

`tower agents` reads `GET /board/workers` for each floor's crews, including their links across floors.
`tower whoami` reads [one session's context](ref:hub/src/directory.ts#readContext) at `GET /board/workers/<id>`. A project-scoped
`tower x` word gets the caller's floor from `GET /board/summary`. None of these needs a board stream.
The command still follows the stream when waiting for a hire to appear.

Every request the command makes of the tower claims its caller in headers ([`callerHeaders`](ref:hub/src/shared/api.ts#callerHeaders)):
`tower-client: cli`, and `tower-session` with the session's `TOWER_SESSION_ID` when a worker runs it, which the tower
reads as the call's caller, not authenticated ([[extensions]]). Every word after `tower` is the core's; an extension's
doors, verbs and reads are reached under one of them, typed as words with flags, stdin and positionals
([[cli-words]]). `tower x` alone lists the running extensions, each with its brief, and `tower x <capability>` prints
what it tells the workers, its words, then its doors, verbs and reads. A word that is a capability's name or an
extension's word, typed at the top, exits 1 naming its form under `tower x` ([`movedLine`](ref:hub/src/cli-verbs.ts#movedLine)). `tower whoami`
shows the worker's live context use when measured, checkout and fork details, floor, shelf, collections, tower
address, config commands and each running extension's guidance brief for that floor ([[extensions]]).
The launch brief owns the checkout safety rules ([[brief-first]]). `tower agents` shows context use across
workers ([[agent-directory]]).

`submit` asks the tower's `submit`, which refuses a worker that asks something or waits on a screen
([[submit-at-prompt]]) and fails `not_taken` when the runtime logs no prompt, nor a command it ran, after Enter, and passes `TOWER_SESSION_ID` as `by`, so a worker's prompt is named in the target's log
first (`tower.prompt`, [[worker-prompts]]). `kill` takes a session id or a running worker's callsign; it first has the host
append `tower.kill` to a running target's log, naming the worker that runs it. `attach` puts the
terminal at a session (its live screen, your keyboard); Ctrl-] detaches. `up` and `down` take daemons by name
([[bring-up]]). `init` and `doctor`: [[setup]]. `update` moves the checkout to the newest release (a branch it descends from is fast-forwarded) and restarts
the tower, never the host, and refuses while the tower or the jobs daemon runs from another checkout ([[releases]]). `app` builds the Mac app from this checkout when its source changed and opens it
([[macos-app]]). `codex` is not typed: it is what the host runs for a Codex worker behind its own app-server
([[codex]]).

`types <dir>` ([`writeTypes`](ref:hub/src/types.ts#writeTypes)) needs no daemon: it builds the library's declarations
with the checkout's own TypeScript into `cache/types/` and copies them to `<dir>/.tower/`, so an extension outside the
checkout typechecks ([[library]]).

`tower config check` reads the config as the tower does
([`configProblems`](ref:hub/src/config-check.ts#configProblems)): the tower's own validators, then the shape of each
project, shelf entry, collection and worktrees setting, and each extension's folder and settings, the system's and a
floor's, parsed by its manifest's settings schema ([[extensions]]), each problem at its key path. A value the tower can't take is a
`fail` (exit 1); a key it doesn't know, at any depth, is a `warn`. The known keys (`CONFIG_KEYS`, `PROJECT_KEYS` and
each nested object's, in `src/shared/model.ts`) are held to their types by the typecheck. `tower doctor` sums up the
same check. Every key is documented in `docs/config.md`, whose path the check prints.

`tower config get [key]`, `add <key> [json]`, `append <key> [json]`, `set <key> [json] --was <json>` and
`remove <key> --was <json>` ([`parseConfigArgs`](ref:hub/src/config-cli.ts#parseConfigArgs)) drive `GET /config` and
the four config verbs of the running tower ([[config-writes]]), so the user and workers edit the config through its
checked, compare-and-set path and the tower rereads it at once. Keys are dotted by default, with `--key-json` for a
JSON array of segments when a key holds a dot; `get` looks up a key with [`configValueAt`](ref:hub/src/config-edit.ts#configValueAt)
and prints JSON ready for `--was`; `add`, `append` and `set` take their JSON value on stdin when omitted.

Every verb, the workers' too, fails one of two ways ([`reported`](ref:hub/src/cli-error.ts#reported)): an expected
failure (a usage slip, a name nothing has, a refusal by the host or the tower, a config the tower can't take) is a
`CliError` or `ConfigError`, printed as `tower: <message>` with a `→ <fix>` line when there is one, exiting 1;
anything else is a bug and keeps its stack.
