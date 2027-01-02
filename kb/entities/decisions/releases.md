---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Releases, their notes, and tower update",
  "summary": "A release is an annotated tag vX.Y.Z cut by hand, its message holding the notes that flag what it asks of the user (host restart, API major, config), with a CI check on the tag; CHANGELOG.md is frozen history; tower update moves a checkout to the newest release, restarts the tower and never the host, says when the running host is older than the checkout, and refuses while the tower or the jobs daemon runs from another checkout.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/update.ts#update",
    "hub/src/update.ts#moveTo",
    "hub/src/update.ts#leftBehindNote",
    "hub/src/update.ts#releasesBetween",
    "hub/src/update.ts#releasesOf",
    "hub/src/update.ts#notesFor",
    "hub/src/machine.ts#sourcesOf",
    "hub/src/machine.ts#changedSince",
    "hub/src/update.ts#updateJobs",
    "hub/src/cli.ts",
    "hub/CHANGELOG.md#L3-L15",
    "hub/.github/workflows/release.yml",
    "hub/.github/workflows/ci.yml",
    "hub/scripts/stamps.ts",
    "hub/scripts/land.ts",
    "hub/src/machine.ts#REPO",
    "hub/src/checkouts.ts#updateRefusal",
    "hub/src/machine.ts#runningCheckouts"
  ]
}
---
**Problem.** A `git pull` says nothing about whether it changed the host, whose restart ends every session, and gives
a renderer kept outside the repo no stable version to follow ([[renderer-api-contract]]).

**Why.** The tower is shared publicly. Its users run a checkout, not a package, and decide themselves when to stop
their sessions; an update has to tell them what it asks of them, and never end their work on its own.

**How.**
- **Landing a pull request.** Parallel branches can touch the same generated files. On instruction, the lander runs
  `npm run tool:land <pr-number>` ([`land.ts`](ref:hub/scripts/land.ts)) in a clean worktree. It checks the review thread
  of the branch's checkout (`tower/<checkout>`, or `tower/<checkout>-<topic>` for one of several PRs from a checkout,
  all on its one thread). It places the branch by the threads that have notes: its whole name first, else the one
  checkout name it extends; it refuses a branch two threads could claim, or a thread-less one shaped
  `<callsign>-<topic>`, so a misplaced branch never lands unreviewed. It then rebases a detached copy onto origin/main, converts old stamps, regenerates served files, board
  schema and Tower 3D fixtures, lays out the kb's front matter (`kb.mjs format`), then renders the kb after committing changes. Regeneration keeps main's historical served versions when the lists conflict.
  A source conflict stays in the lander's checkout for judgment. After local checks, an explicit lease protects
  author pushes and the rebase merge names the commit that passed CI.
  Whether the review lets a head land is the reviews extension's landing rule ([[landing-rule]]), which this project
  adopts as its policy: tool:land asks it on the leased input once fetched and again just before pushing, and on the
  pushed head just before merging, rereading the thread each time. It supplies the rule's carry
  ([`carriesTo`](ref:hub/scripts/land.ts#carriesTo)): a verdict counts for any head with the same ordered commit patch
  IDs (`git patch-id --verbatim`, preserving whitespace, past the kb's `reviewed` lines) since its merge-base with
  main, so a clean rebase keeps its
  approval whoever ran it, while a resolved conflict or a regeneration commit needs a fresh verdict on the pushed head.
  CI runs on every landing, and a refusal names what is missing and who can act. Deployment and tagging are separate decisions.
- **Releases are tags.** `vX.Y.Z`, annotated, cut by hand. The tag's message is the release's notes: the version on
  the first line, a blank line, then the notes, which flag what the release asks: **host restart**, **API major** (what
  broke, and what to use instead), **config** (a new or changed key). Commit messages hold the detail. Whoever releases
  writes them into a file and runs, on the commit being released:

  ```sh
  npm run tool:stamps -- tag vX.Y.Z notes.md
  git for-each-ref refs/tags/vX.Y.Z --format='%(contents:subject)%0a--%0a%(contents:body)'   # read it back
  git push origin vX.Y.Z
  ```

  `notes.md`, its sub-headings `###` or a bold lead, since `tower update` heads each release with `##`:

  ```markdown
  vX.Y.Z

  What the release brings, the API version, and what to restart.

  - **Fixes.** What now works.
  - **config**: the new or changed key.
  ```

  `--cleanup=whitespace` keeps the lines that start with `#`, markdown's headings, which git otherwise drops as
  comments. Before the tag, `npm run tool:stamps -- release` writes every version stamped pending since the last
  release as its number and records them in `src/shared/released.ts` ([`stamps.ts`](ref:hub/scripts/stamps.ts),
  [[renderer-api-contract]]); that commit lands like any other, and the tag goes on it through `npm run tool:stamps --
  tag vX.Y.Z notes.md`, which runs `git tag -a vX.Y.Z --cleanup=whitespace -F notes.md` only on a commit of `origin/main` with no pending stamp and a
  record of its own. Read back, the first line is the version alone and the notes follow `--`; until the push, `git tag -d` and
  tag again. **A pushed tag is never moved:** a checkout that fetched it refuses the moved one (`would clobber existing
  tag`), and every `tower update` there fails until the user deletes their tag. A correction goes in the next release's
  notes. On a pushed tag, [`release.yml`](ref:hub/.github/workflows/release.yml) first checks on Linux that the
  tagged tree holds no pending stamp and its record is its own, then checks the version line, blank line and notes.
  It calls [`ci.yml`](ref:hub/.github/workflows/ci.yml) for the parallel Linux checks, including full kb verification
  at the tagged commit. The `check` gate requires both `test-api` (the serial HTTP suite in `test/server.test.ts`)
  and `test-rest` (every other `test/*.test.ts` file), so the server and checkpoint tests have separate runners.
  Only the Swift typecheck needs a Mac. It runs when `apps/macos` differs from the previous
  annotated release tag or no comparison is available, so Mac runner shortages cannot stall other releases.
  [`CHANGELOG.md`](ref:hub/CHANGELOG.md#L3-L15) holds the releases up to the last one that wrote there.
- **`tower update`** ([`update`](ref:hub/src/update.ts#update)), on the checkout the command runs from
  ([`REPO`](ref:hub/src/machine.ts#REPO)):
  1. refuses, before anything else, while the tower or the jobs daemon, the two it restarts, runs from another checkout
     or when its checkout can't be told ([`updateRefusal`](ref:hub/src/checkouts.ts#updateRefusal)). The system root comes
     from the environment and not from the checkout, so a second checkout would otherwise stop the daemons and start
     them from its own tree. A daemon's checkout is its working directory
     ([`runningCheckouts`](ref:hub/src/machine.ts#runningCheckouts)), which `tower up` set: nothing records it. The
     refusal says how to move the daemons here;
  2. fetches the tags from `origin`, the remote the tower cuts and lands on, by name: a bare fetch reads the current
     branch's upstream, and a branch tracking a fork would see only the fork's tags and call itself up to date. A
     clone without `origin` is refused, saying to add or rename it; up to date when the newest release is already in `HEAD`'s history (a checkout ahead of a
     release is left alone). Otherwise it searches the newest tag's tree for a pending version stamp before
     stopping anything. A direct `git tag` can bypass the release tool and the tag is visible before CI finishes.
     On a match it names the tag and leaves the checkout in place until a newer release is available;
  3. shows the notes of the releases after the one `HEAD` descends from
     ([`releasesBetween`](ref:hub/src/update.ts#releasesBetween)), newest first, read from their tags' messages
     ([`releasesOf`](ref:hub/src/update.ts#releasesOf), [`notesFor`](ref:hub/src/update.ts#notesFor)). A release with
     no notes there (a one-line message, or a lightweight tag) says to read `CHANGELOG.md` at that tag;
  4. refuses while tracked files have changes, then stops the tower if it runs, moves the checkout to the tag
     ([`moveTo`](ref:hub/src/update.ts#moveTo), derived from its state): a branch the tag descends from is
     fast-forwarded with `merge --ff-only`, so it stays a branch; a detached `HEAD` or a diverged branch is checked
     out at the tag (detached), and either one's commits that the tag lacks are counted and named at the end of the
     update (a branch, or the sha of the detached `HEAD` to keep with `git branch`); then `npm ci`, the
     renderers that ship built (`npm run build`, [[bundled-renderer]]), and starts the tower again;
  5. restarts the jobs daemon only when its code changed since it started and it runs no job, since a restart ends
     every running job; otherwise it names the files and says to restart it once they end
     ([`updateJobs`](ref:hub/src/update.ts#updateJobs), [[jobs-own-daemon]]);
  6. never touches the host. When the host runs and a file its code is built from
     ([`sourcesOf`](ref:hub/src/machine.ts#sourcesOf): the imports of `src/host/main.ts`, read by esbuild) was
     written after the host started (its control socket's modification time, set when it was made, [`changedSince`](ref:hub/src/machine.ts#changedSince)),
     it excludes exact stamp replacements as described below, names any remaining files and says to restart the host when no session is mid-turn.

  Neither file every release rewrites (`src/shared/released.ts`, `src/shared/api.ts`) may be in the host's, terms' or
  jobs' import graph, or every release would read that daemon as stale: `npm test` walks each graph with the same
  esbuild read ([`importsOf`](ref:hub/src/machine.ts#importsOf)) and names the import chain
  ([`daemon-sources.test.ts`](ref:hub/test/daemon-sources.test.ts)). For a module with pending stamps such as an `@since` in
  `src/shared/model.ts`, [[bring-up]] caches the hash of the source with those stamps resolved at startup. The hash
  includes the file path and the socket's inode and modification time. Only a match for that start exempts a newer
  file, so a wrong number or an edit alongside a stamp still counts.

**Alternatives considered.**
- The notes in `CHANGELOG.md`, an entry per release: the file grows without end, and an entry needs a commit of its own
  before the tag. A tag's message names exactly the release it is on, and `git fetch --tags` brings it.
- A GitHub release per merge with generated notes: a release no one chose to cut, and notes that flag nothing.
- The host check as the diff between the commits this update crosses: a host left running through two updates would
  be warned about once. Times on disk see every update since the host started, a `git pull` too.
- Git history for the startup text: commit dates do not date local checkouts, and a daemon may load uncommitted edits.
- The board's `hostOutdated`: it moves only with `HOST_PROTOCOL`, not with every change to the host's code.
- Restarting the host when no session is live: a shell or a worker about to be resumed may still matter; the user
  decides.
- The tower's checkout served by the API, or written to a file at `tower up`: an API field says nothing about a running
  tower older than it, and a recorded path is stored state the process already holds.
- A flag to force an update from another checkout: moving the daemons is two commands, and a flag is a mode.
- Fetching tags from every remote (`fetch --all --tags`): a fork's own tags would pass for releases, and a tag of the
  same name on two remotes would clash.
- Refusing `tower up` the same way: it stops nothing, and after a slip `tower up tower` from the right checkout is the
  way back ([[bring-up]]), so it only says what runs elsewhere.

**Impact.** A user updates with one command and learns what the release asks of them. The host's dependencies
(node-pty) are not in its sources: a release that bumps one flags **host restart** in its notes.
