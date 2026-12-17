---
{
  "type": "decision",
  "name": "A runtime is something an extension contributes: a declaration in its manifest and a pure module",
  "summary": "An extension whose manifest says `runtime` gives the tower one runtime under its own id: what the board says of it as data in the manifest, and a pure module that reads its sessions' logs and composes their launch, held in a per-process registry that follows the extension's start and halt; Claude Code, opencode and Codex stay the core's.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-08",
  "reviewed": "2026-12-17",
  "refs": [
    "hub/src/shared/runtimes.ts#RuntimeModule",
    "hub/src/shared/runtimes.ts#RuntimeDeclared",
    "hub/src/shared/runtimes.ts#RuntimeDoctor",
    "hub/src/shared/runtimes.ts#RuntimeBinary",
    "hub/src/shared/runtimes.ts#contributeRuntime",
    "hub/src/shared/runtimes.ts#withdrawRuntime",
    "hub/src/shared/runtimes.ts#onRuntimesChange",
    "hub/src/shared/extensions.ts#RuntimeDecl",
    "hub/src/runtime-modules.ts#loadRuntime",
    "hub/src/runtime-modules.ts#loadRuntimes",
    "hub/src/tower/extensions.ts#startExtension",
    "hub/src/system.ts#runtimeChanged",
    "hub/src/cli.ts#withRuntimes",
    "hub/src/bridge/normalize.ts#readerFor",
    "hub/src/shared/launches.ts#composerOf",
    "hub/src/shared/launches.ts#coreFlags",
    "hub/src/bridge/board.ts#declaredOf",
    "hub/src/checkpoints.ts#foldOf",
    "hub/src/tower/dispatch.ts#unstartable",
    "hub/src/config-check.ts#runtimesIn",
    "hub/src/doctor.ts#contributedVerdicts",
    "hub/src/extension-start.ts",
    "hub/src/shared/health.ts#runtimeLabel",
    "hub/src/lib/runtime.ts",
    "hub/examples/extensions/echo/extension.json",
    "hub/examples/extensions/echo/runtime.ts",
    "hub/test/runtime-extensions.test.ts",
    "hub/docs/extending/extensions.md"
  ],
  "links": [
    { "to": "extensions", "verb": "extends", "carries": "the manifest key `runtime`" },
    { "to": "runtime-normalizers", "verb": "feeds", "carries": "a contributed runtime's reader" }
  ]
}
---
**Problem.** A runtime was a core module: its normalizer in `src/bridge/runtimes`, its composer in `src/shared`, its
declaration in the board's table, its id in a closed list. A third coding agent meant a change to the core, against
[[extensions]]' order: a capability that can be an extension is one.

**Why.** What a runtime needs from the core is already general: the host takes any runtime label in a spawn and logs
any hook line ([[host-daemon]]), the folds read a log through a per-runtime reader ([[runtime-normalizers]]), and
renderers draw a runtime from its board entry, never by its id. Only finding the reader and the composer, and the
declaration, were closed.

**How.**

- **One runtime per extension, under its id.** The manifest's `runtime`
  ([`RuntimeDecl`](ref:hub/src/shared/extensions.ts#RuntimeDecl)) declares, as data read before any code runs, what
  the board says of it ([`RuntimeDeclared`](ref:hub/src/shared/runtimes.ts#RuntimeDeclared)): label, tested releases,
  statuses, what it can't offer (`absent`), models when its sessions report none; and how `tower doctor` reads its
  release (`version.args`), what installs it, and an optional doctor module. Runtime ids and extension ids already
  share a namespace (`RESERVED`).
- **A pure module** ([`RuntimeModule`](ref:hub/src/shared/runtimes.ts#RuntimeModule), the library's
  `/lib/runtime.js`): `reader` (normalizer, tool words, `askCall`, and `asks` only for a runtime whose dialogs are
  answered by keys) and `spawn`/`resume`, which compose arguments and environment. The core wraps them
  ([`composerOf`](ref:hub/src/shared/launches.ts#composerOf)) adding the command, the callsign's fact and the launch's
  facts, and reads the flags no contributor may pass from what the module composes
  ([`coreFlags`](ref:hub/src/shared/launches.ts#coreFlags)). Neither may hold a credential: both are logged in the
  session's header, and the config holds none ([[no-credentials]]).
- **Skills by file.** The module is handed the session's skills, the tower's and its floor's extensions'
  (`ModPlace.skills`, [[extension-skills]]), and gives them to its agent as that agent loads skills; the core links
  none for it, and a worker started on a skill is asked in words to use it (`skillAsked`), as on Codex.
- **A registry per process, following the extension.** The tower imports the module as the extension starts
  ([`loadRuntime`](ref:hub/src/runtime-modules.ts#loadRuntime), from
  [`startExtension`](ref:hub/src/tower/extensions.ts#startExtension)) and contributes it once started; it withdraws it
  as the extension halts, only while the registry still holds that version
  ([`withdrawRuntime`](ref:hub/src/shared/runtimes.ts#withdrawRuntime)), since a restart starts the next before the
  last halts. So a restart or a toggle takes effect without a tower restart. The live system re-reads every session
  of a runtime when it changes ([`runtimeChanged`](ref:hub/src/system.ts#runtimeChanged)). A CLI that folds logs
  loads the accepted extensions' modules once ([`withRuntimes`](ref:hub/src/cli.ts#withRuntimes)). Mutable state at
  the shell, named and isolated; the folds stay pure and look a runtime up by its header's id
  ([`readerFor`](ref:hub/src/bridge/normalize.ts#readerFor)).
- **Checkpoints** are keyed by `FOLD` plus the module's source hash, `none` while nothing contributes it
  ([`foldOf`](ref:hub/src/checkpoints.ts#foldOf)): editing or restarting the module refolds its sessions only, and a
  session broken for want of its reader is read again from its start once the reader returns.
- **Missing fails clearly.** A session whose runtime no running extension contributes breaks at its first hook line,
  naming the extension ([[broken-logs]]); the board lists only runtimes it can start, and a card's runtime may have
  no entry, which readers pass ([`runtimeLabel`](ref:hub/src/shared/health.ts#runtimeLabel)). A spawn or resume is
  refused naming why: no extension declares it, it isn't running, it is off on the floor, or the config names no
  command ([`unstartable`](ref:hub/src/tower/dispatch.ts#unstartable)). `runtimes.<id>` for an id nothing declares is
  a config fail; one whose extension is off or refused is no problem, since an edit is refused for any problem it
  brings and turning the extension off must stay a config edit ([`runtimesIn`](ref:hub/src/config-check.ts#runtimesIn)).
  `tower extensions check` loads the module as the tower would ([`extension-start.ts`](ref:hub/src/extension-start.ts)).
- **Readiness is a hook.** `tower doctor` runs each command of the config's `argv` with `version.args` and places the
  release against `tested`, then runs the optional doctor module ([`RuntimeDoctor`](ref:hub/src/shared/runtimes.ts#RuntimeDoctor),
  [`contributedVerdicts`](ref:hub/src/doctor.ts#contributedVerdicts)), which says whether the agent can run a turn
  (a provider signed in) and prints no secret. At run time, a runtime that can't run a turn posts what its reader
  turns into the neutral `runtime.unready`, which the card says while the session lives.

[`examples/extensions/echo`](ref:hub/examples/extensions/echo/extension.json) holds the contract to its word: an agent
of a few lines, its sessions recorded on a sandbox and replayed through the registry
([`runtime-extensions.test.ts`](ref:hub/test/runtime-extensions.test.ts)).

**Alternatives considered.** Threading a readers map through every fold's signature instead of a registry: pure, but
it touches every fold, the tail and the board for one lookup by id. Loading modules once at process start: a restart
or toggle would need a tower restart, against the system reacting live. Several runtimes per extension: one
capability per extension ([[extensions]]). A declaration in code rather than the manifest: the board and the config
check couldn't read it before the code runs.

**Impact.** A coding agent the tower doesn't run joins as a user extension, outside the checkout. Claude Code,
opencode and Codex stay the core's. opencode could move onto this contract once a runtime can declare a state folder
the core sweeps before each start (`ModPlace.state`, `sweepOpencodeStates` today) and its composer can refuse a launch
(an effort with no model, refused in dispatch today). Codex, like opencode, could move later, once a runtime can have
the core gather facts before a start (Codex's model list, read with `codex debug models` in dispatch today).
