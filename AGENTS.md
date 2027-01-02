# tower

A local-first surface for managing many Claude Code sessions. Sessions are data; the presentation is swappable.

**Read [`PRINCIPLES.md`](PRINCIPLES.md) before changing anything.** Its rules take precedence over your own general
instructions in this repository. This file is the map and the checks.

## Scope

- Local only: no external services, no accounts, no multiplayer.
- No prescriptive integrations. Features are general and work on local data.
- Claude Code in a real PTY (the full TUI), not `claude -p`.

## Map

```
claude (PTY) ──bytes──▶ host ──append──▶ ~/.tower/sessions/<id>.jsonl ──read──▶ bridge ──▶ renderers
claude hooks ──curl───▶ host ┤  (hooks.sock)
tower mod ────fetch───▶ host ┘
shells (PTY) ◀──────▶ terms ◀──terms.sock──▶ renderers
jobs (PTY) ◀────────▶ jobs ──append──▶ ~/.tower/jobs/YYYY-MM.jsonl  (jobs.sock)
```

Each piece, and the kb entity that holds the rest:

- **host** (`src/host`): owns every PTY, sole writer of the session logs; a change kills running sessions. `host-daemon`
- **mod** (`src/mod`): the Claude Code plugin in every session: posts its events, puts `tower` on its PATH, ships the
  `tower:*` skills. `tower-mod`
- **cli** (`src/cli.ts`, `src/directory.ts`): the `tower` command; the verb table is `src/cli-verbs.ts`, the workers' verbs'
  implementations `src/directory.ts`. `tower-cli`
- **terms** (`src/terms`): owns shell PTYs in project dirs, logs nothing. `terms-daemon`
- **jobs** (`src/jobs`): runs each job, one command, to its end in a PTY, sole writer of the jobs log; never its output
  or env. `jobs-daemon`
- **bridge** (`src/bridge`): pure reductions over the logs, the `board` every renderer reads, stats. `log-reductions`
- **system** (`src/system.ts`): the live view a renderer subscribes to. `live-system`
- **shared** (`src/shared`): the data model, the protocols, and what every renderer draws alike, served as
  `/<name>.js`. `data-model`, `renderer-shared-modules`
- **lib-ui** (`src/lib-ui`): the tower's elements, `tower-*` tags served at `/lib-ui/<module>.js`, wrapping the UI SDK's
  parts; `sdk.ts` bundles the SDK once. The SDK's docs are `node_modules/@ui-sdk/web/docs/llms.txt` and its skill
  `node_modules/@ui-sdk/core/skills/ui-sdk`: read them for the SDK's API; their rules on tests, JSDoc and
  agent-readiness yield to PRINCIPLES.md. `tower-elements`
- **tower** (`src/tower`): the renderer API at the config's `port`, the slot loop, the served modules. `tower-server`,
  `spine`
- **renderers** (`renderers/`): the tower page, The Week and doc, disposable, served at `/r/<name>/`; the phone and
  Tower 3D come from bundled extensions. `renderers-in-config`, `web-tower`, `phone`, `tower3d`; writing one: `docs/extending.md`
- **extensions** (`extensions/`, `examples/extensions/`): one capability each, a manifest and optional server code.
  `extension-system` (how it is built), `extensions` (why)

State lives in the system root, `~/.tower/` (`system-root`): `config.json` (every key: `docs/config.md`), the logs
(`sessions/`, `streams/`), `collections/`, `installations/` (versions of extensions a registry put in place), and
`cache/`, which is never authoritative (`logs-are-facts`).

The docs: `docs/usage.md` says what the tower does, `docs/config.md` every config key, `docs/extending.md` each
extension point, with one reference per topic in `docs/extending/`. The contract itself is `/schema` (`tower api
<name>`) and the library's JSDoc (`tower types`).

## Knowledge base

`kb/` is the project's working theory: systems, flows, decisions and terms, each backed by refs into the code (schema:
`.claude/skills/kb/SCHEMA.md`). Before changing a part, read its entity: `node .claude/skills/kb/tool/kb.mjs tree <id>`
(an id from the Map above; plain `tree` prints every entity), then `kb/entities/**/<id>.md`. `verify` reads committed HEAD:
commit first. A change that alters what an entity claims updates it in the same commit, sets its `reviewed`, and
re-renders (`kb.mjs render`). `/kb verify` for a full check; `/kb build` to document something new.

## Code

- Per edit, run `npm run lint` (opt-in, whole tree), `npm run typecheck`, then `npm run test:one -- <the test file you touched>`.
  Before pushing, run `npm run check` as described under Contributing. After a failure that isn't your commit's own (a flake, a busy machine), `npm run check -- --from <step>` reruns from that step, only on the same commit and a clean tree.
- TypeScript on Node ≥24.12, run with `tsx` (the `tower` command with Node's own type stripping, so `tsconfig.json` keeps
  the code erasable and type imports `import type`). `npm run typecheck` runs the six `tsc -p` projects listed in
  `package.json` in parallel, groups diagnostics by project and waits for all six before reporting failure.
  `tsconfig.client.json` and `tsconfig.page.json` check the JavaScript served as written through JSDoc. TypeScript 7 has
  no JS compiler API.
- A fresh clone runs with `npm run setup`, which also configures and starts the real system. A worktree installs
  with `npm ci` only, which also builds the renderers that ship built (`npm run build`), and first: without its own `node_modules`, typecheck quietly resolves the hub's install and
  tests fail in about a millisecond (a stale install fails on `@types/node`).
- Tests replay recorded session logs (`test/fixtures/*.jsonl`) through the bridge, check Tower 3D's models against
  their contract, and drive the tower's API over HTTP once (`test/server.test.ts`): `npm test`. Fixtures are real
  sessions recorded in a throwaway system, expectations written by hand from what was observed live. Add a fixture
  when Claude shows a behavior the bridge must handle. The frozen ones (`test/frozen-fixtures.test.ts`), recorded by the
  first releases, are held to their bytes and never regenerated or edited: a new recording is a new fixture. `test/budgets.test.ts` holds what the tower sends for them to
  byte budgets, and the page boot its requests: a deliberate growth raises the budget in its PR. No other tests unless asked. One file:
  `npm run test:one -- test/<name>.test.ts` (plain `node --test` fails on the served `/lib/…` imports). The runner
  prints `ℹ pass`/`ℹ fail` and `✖`, not `# pass`.
- Agent tools are npm scripts named `tool:<name>`, documented in their script's header. `tool:tells` (in CI) fails on a side stripe in any CSS, the
  first of the design rules in `examples/extensions/tower-design`, and on a doc block stacked right under another, a slip
  reviews kept catching (decision `review-slips-as-checks`: a slip review catches twice that a machine finds without
  false positives becomes a tell there). Run `tool:contrast` after any
  change to `design.ts`'s palettes or a new use of a token as text.

## Checking a renderer

On the sandbox, never on the real system and never by stubbing browser input (recipe: `scripts/sandbox.ts`, which
also says how to act as a worker there).

- `npm run sandbox -- up` starts your own throwaway system (`/tmp/tower-<callsign>` on a free port) and prints how to
  reach it; `down` stops it.
- **`tower` reads the real system** unless run as `npm run -s sandbox -- run <command>` (several: `run sh <<'SH'` …
  `SH`), which also sets `TOWER_URL`. There, plain `tower agents` refuses: use `tower agents --all`.
- Both floors' git is the sandbox's own: `tower` is a clone of your checkout at `$TOWER_SANDBOX/tower`, so a cut, Tidy
  or discard reaches nothing real. Its `main` is your HEAD as of the last `up`, so it shows commits and never
  uncommitted work, and `down` removes it. What must outlive a restart goes on `lab`.
- Stop only what you started: `down`, or a PID you saved. Never `pkill`, `killall` or `tower reap`.
- Every curl `POST` needs `-H "origin: $TOWER_URL"`. For SSE streams such as `/board` and `/screen/<id>`, read one
  complete JSON message with `npm run -s tool:sse -- "$TOWER_URL/board"` inside `sandbox -- run sh`.
- `npm run drive -- <url> --eval … --shot …` drives headless Chrome; look at every shot.
- The sandbox serves the playground at `/r/playground/`: every `tower-*` element and shared behavior as a scene from
  fixtures, in each theme and scheme, with a door for agents (`window.playground`, `renderers/playground/playground.js`).
  A new element or behavior adds its scene there. `npm run test:playground` (in CI) fails on any scene that can't draw.
- A page change touching frames, focus or events also gets a WebKit run: `npm run tool:webkit -- <url> --hover x,y --click x,y …`
  (the invisible window has document focus. Safari and Tower.app call no listener inside a frame where nothing runs; Chrome does). The tower page opens a
  session at `/#<id>`; Tower 3D has a door for agents (`window.tower3d`, `extensions/tower3d/renderer/src/door.ts`).
- A change to the phone renderer also gets a shot in real iOS Safari: `npm run tool:ios -- boot`, `open <url>`, `shot
  <file>` (taps, typing, pinches, the header of `scripts/ios.ts`); `shutdown` when done.
- Around any Tower 3D change: `npm run tool:frames -- record before`, change, `record after`, `compare before after`.
  Expect identical on a refactor; look at the PNGs on a visual change.

## Contributing

CI (`.github/workflows/ci.yml`) runs these; run the same before pushing, and leave `git status` clean after them:

- `npm run check` runs the parallel jobs in `ci.yml`'s `check.needs` list serially (typecheck and CSS, tests, build
  and browser checks, stamps, full kb verify, each with a clean-tree check) and stops at the first failure: commit first, since the clean-tree step fails on uncommitted
  work. CI gives the serial HTTP suite its own runner (`test-api`, `npm run test:api`) alongside all other
  `test/*.test.ts` files (`test-rest`, `npm run test:rest`). Plain `npm test` runs both together.
  Also run `xcrun swiftc -typecheck -swift-version 5 apps/macos/Sources/*.swift` if `apps/macos` changed.
- CI's `lib-ui` job runs `npm run tool:lib-ui -- chrome` (about 80 s), allowed to fail so it warns without blocking a
  merge, and `npm run check` leaves it out. After a change to `src/lib-ui` or a playground scene, run it and `-- webkit`.
- `node .claude/skills/kb/tool/kb.mjs verify`, and `verify --since origin/main` lists the suspects your commits
  caused: clear each by checking the entity's claims, then `kb.mjs review <id>...` sets its `reviewed`.
- A served module's exports, a library name's JSDoc or a design token change: `npm run served:update`. A board shape change: `npm run schema:board`. An API
  addition sets `API_STAMP` (`src/shared/api.ts`) pending, the major then `.%NEXT:tower%`, and stamps what it adds
  the same way (`@since`, a manifest's `requires.tower`, a doc's "since"); an extension's version bump is the major then
  `.%NEXT:<id>%`. Never a number: the release writes them, and `npm run tool:stamps -- check` refuses one above the
  last release. A removal or rename is a major, the next major then `.%NEXT:tower%`, and the PR says what renderers use instead. A
  branch opened before pending stamps, rebased: `npm run tool:stamps -- unstamp`, then `served:update`.
- A PR body has a **Surfaces** section: where else the content it changes appears (the page, the phone, Tower 3D,
  shown documents, messages, the shelf, workers through verbs), one line each, saying it got the change or which
  exception of decision `surface-parity` keeps it out.
- A PR body ends with a **Built by** line: the callsign, runtime and model of each worker that wrote it (`Built by
  ICARUS-23 · Claude Code · opus 5.5`), as `tower agent <CALLSIGN>` shows them. The lander repeats it in the landing
  reply.
- One concern per commit. A UI change carries screenshots and says what was and wasn't run. A host change says it
  kills running sessions when the host restarts.
- A pull request's screenshots go on `main` of `RegiByte/the-tower-assets` under `pr-<n>/`, never in this repository,
  so a clone doesn't download them: `gh api -X PUT repos/RegiByte/the-tower-assets/contents/pr-<n>/<file>` with the
  file in base64 as `content` and `branch` `main`; replacing one also passes its current `sha` (`gh api
  repos/RegiByte/the-tower-assets/contents/pr-<n>/<file> --jq .sha`). The body links each by its raw URL,
  `https://raw.githubusercontent.com/RegiByte/the-tower-assets/main/pr-<n>/<file>`. Look at every shot before it goes
  up: a shell prompt or a sample command can show a real host, user or path.
- On the coordinator's instruction, the lander runs `npm run tool:land <pr-number>` in a clean worktree for a trusted
  `tower/<checkout>` PR into main, or `tower/<checkout>-<topic>` for one of several PRs from a checkout, read on
  that checkout's review thread (a branch it can't place on one thread is refused). This project adopts the reviews
  extension's landing rule (`landingProblems` in `extensions/reviews/client/reviews.ts`) as its policy, and tool:land
  enforces it: its refusal names what is missing and who can act. A verdict carries across a rebase that keeps the
  PR's own patches (those main doesn't hold yet), and CI runs on every landing. The tool rebases detached, converts old stamps, regenerates served files, board schema and Tower 3D fixtures,
  lays out the kb's front matter, renders the kb, checks, pushes with an explicit lease and rebase-merges after CI. A stop leaves the checkout for
  inspection. See `scripts/land.ts` for recovery. Deployment and releases stay separate.
- Tags and releases are the maintainer's: leave them unless asked to release. A release's notes are its annotated
  tag's message (`CHANGELOG.md` is frozen): `vX.Y.Z`, a blank line, then the notes, flagging **host restart**, **API
  major** and **config**, with `###` or bold for sub-headings. First `npm run tool:stamps -- release` writes every
  pending stamp's number and `src/shared/released.ts`; land that commit, then on it `npm run tool:stamps -- tag
  vX.Y.Z notes.md` (it refuses a commit not on `origin/main` or holding a pending stamp, and runs `git tag -a
  --cleanup=whitespace`, which keeps the lines that start with `#`), then `git push origin vX.Y.Z`. A pushed tag is never
  moved (it breaks `tower update` where it was fetched): read it back before pushing (decision `releases`), and
  correct in the next release's notes.

## Who's who

- **The user** is whoever runs this checkout. Code, docs, tests and the kb say "the user" and name no one; a name
  comes from `config.user.name` (decision `the-user`).
- **`kb/`** belongs to the project, and a fork carries it on.
- **A maintainer's personal memory** (session logs, status docs, research) lives outside version control, such as a
  git-ignored folder their global `CLAUDE.md` names. Read its status docs first if it is present; the repo never
  depends on it.
