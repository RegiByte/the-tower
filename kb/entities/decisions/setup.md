---
{
  "type": "decision",
  "name": "Setup in one command",
  "summary": "npm run setup takes a fresh clone to a running tower: npm ci, tower init writes a first config unless one exists, the doctor's checks stop it on a failure, and tower up starts the host, the terms daemon, the jobs daemon and the tower, detached.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-08",
  "reviewed": "2026-12-17",
  "refs": ["hub/scripts/setup.ts", "hub/src/init.ts#initialConfig", "hub/src/init.ts#init", "hub/src/doctor.ts#readiness", "hub/src/doctor.ts#claudes", "hub/src/doctor.ts#supported", "hub/src/doctor.ts#running", "hub/src/doctor.ts#doctor", "hub/src/doctor.ts#checkable", "hub/src/shared/claude.ts#releaseRange", "hub/src/machine.ts#daemons", "hub/src/cli.ts", "hub/package.json", "hub/README.md", "hub/docs/config.md"]
}
---
**Problem.** A tower that starts only after writing `config.json` by hand and running each process in a terminal of
its own, and that says nothing of what a machine lacks until something fails deep inside a session, is closed to
anyone but its author.

**Why.** The tower is shared with people who have Claude Code on a Mac or in WSL 2 and nothing else of ours. A clone and one
command should reach a running tower with a worker to spawn.

**How.**

- **`tower init [hub] [repos...]`** ([`init`](ref:hub/src/init.ts#init)) writes a first config and refuses to touch
  one that exists: `runtimes: { claude: { argv: ["claude"] } }`, one project whose hub is the current directory or `hub` (its id the folder's
  name), `repos` beside it, no collections (the bundled `drafts`, `reviews` ([[review-threads]]) and `policies` ([[policies]])
  extensions declare theirs), and `user.name` from `git config user.name` when set ([`initialConfig`](ref:hub/src/init.ts#initialConfig)). The rest
  keeps its defaults; `docs/config.md` documents every key.
- **`tower doctor`** ([`doctor`](ref:hub/src/doctor.ts#doctor)) checks and fixes nothing. Each check is `ok`, `warn`
  (the tower runs with less: no editor command, a Claude newer than tested
  ([`releaseRange`](ref:hub/src/shared/claude.ts#releaseRange)) or one it cannot place, not signed in, a daemon not
  running yet, the quota probe failing or overdue as the running tower reports it ([[probes]]), an extension not
  started or a problem of one, each with its fix, its warnings only under `--all` ([[extensions]])) or `fail` (it can't
  run: not macOS or WSL 2 ([[platforms]]), Node below 24, a Claude the config's `runtimes.claude.argv` names missing, no `curl` or `lsof`, `git` missing or older than 2.38 (the landing check runs
  `merge-tree --write-tree`), a Claude older than tested, a system root that isn't writable, a config that doesn't read
  or that `tower config check` fails ([[tower-cli]]), a daemon's place held by something else or its pid running
  without answering ([[bring-up]])), each `warn` and `fail` with one fix. Any `fail` exits 1. The Claude checks
  are of what the tower runs: each distinct binary the config's `runtimes.claude.argv` commands name, once however many commands name
  it, in the config's `env` over the scrubbed environment, so a second account's wrapper or config dir is checked as
  its own. Each other runtime the config runs is checked the same way, a binary missing a `fail` and a release
  outside its tested range said: opencode's ([[opencode]]) and Codex's ([[codex]]), and one an extension contributes, its release
  read as its manifest says and its own doctor's lines after ([[runtime-extensions]]). The checks that read the config (Claude, the editor, the daemons and what the tower runs) run only on one
  `tower config check` passes, so any shape it refuses, `null` or `{}` among them, is said by its one `fail`, the
  others unchecked until it is fixed ([`checkable`](ref:hub/src/doctor.ts#checkable)). Sign-in is `<binary> auth status`; signing in can also happen at the first worker, whose sign-in screen reads `blocked` ([[stuck-booting]]).
- **`tower up` starts the tower too**, after the host, the terms daemon and the jobs daemon, and takes daemons by name
  ([[bring-up]]): `tower down tower && tower up tower` restarts the tower alone, never the host, which ends every
  session.
- **`npm run setup`** ([`setup.ts`](ref:hub/scripts/setup.ts)): `npm ci`, `init` unless a config exists (its project
  is the clone itself unless directories are given), the doctor's [`readiness`](ref:hub/src/doctor.ts#readiness)
  checks (all but the daemons, which it is about to start), the renderers that ship built (`npm run build`,
  [[bundled-renderer]]), then `up`, then what to do next (the URL, `npm link`, a
  first worker, the tour, the config, the commands that check and update it and the other renderers) for whoever ran it, a person or an
  agent setting up for one, and the URL opened in the browser unless `--no-open`. `--tower3d`, which built Tower 3D while it was
  optional, does nothing and says so; it goes at the next major.

**Alternatives considered.**

- *An interactive wizard.* One first project is all a config needs to run, `docs/config.md` documents the rest, and
  `tower config` edits it key by key ([[config-writes]]).
- *`doctor --fix`.* Every fix touches the user's machine (installing Node, signing in, the editor command), which is
  theirs to run.
- *A curl | sh installer with release tarballs.* The audience clones repos and has Node.
- *Asking the process on the tower's port whether it is ours.* An API change; reading its command and environment
  (`lsof`, `ps -E`) needs none and also counts a tower started by hand (`npm run tower`) as ours ([[bring-up]]).

**Impact.** The user's routine is `tower up`. A tower or host started by hand answers `tower up` as already up, and
`tower down` refuses it (no pid file) while still stopping the daemons it did start. The sandbox starts and stops
its system through the same bring-up. On a fresh account, a missing `~/.claude/sessions` means no peers.
