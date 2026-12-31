---
{
  "reviewed": "2026-12-31",
  "type": "library",
  "name": "Live system",
  "summary": "watchSystem: every session log folded and tailed, every stream an extension folds kept current, every collection's items and review threads (the policies extension's runs and approvals among the streams), the host's live set, the terms daemon's shells, the jobs log and the jobs daemon's jobs, leftover processes, the peer names of running Claudes and every project dir's git, read as it changes, with an onChange for renderers.",
  "in": "bridge",
  "refs": [
    "hub/src/bridge/own-facts.ts#offOwnSchema",
    "hub/src/system.ts#watchSystem",
    "hub/src/replay.ts#replayArchives",
    "hub/src/replay-worker.ts",
    "hub/src/collections.ts#scanCollections",
    "hub/src/tail.ts#tailLog",
    "hub/src/tail.ts#factEvents",
    "hub/src/bridge/facts.ts#stepAfter",
    "hub/src/checkpoints.ts#foldLog",
    "hub/src/checkpoints.ts#foldLogAsync",
    "hub/src/machine.ts#hostLive",
    "hub/src/machine.ts#scanProcesses",
    "hub/src/machine.ts#resourcesIn",
    "hub/src/machine.ts#peersIn",
    "hub/src/logged.ts#serially",
    "hub/src/tower/stores.ts#storesOf",
    "hub/src/system.ts#foldOn",
    "hub/src/bridge/streams.ts#streamFacts",
    "hub/src/worktrees.ts#readRepo",
    "hub/src/logged.ts",
    "hub/src/repo-reader.ts",
    "hub/src/repo-watch.ts#watchRepos",
    "hub/src/subscribe.ts#subscribe",
    "hub/src/logged.ts#exitUnwatched",
    "hub/src/bridge/repo-changes.ts#staleOf",
    "hub/src/bridge/repo-changes.ts#settleHandlers",
    "hub/src/worktrees.ts#rereadRepo",
    "hub/src/bridge/worktrees.ts#readsSince",
    "hub/src/worktrees.ts#rereadRefs",
    "hub/src/worktrees.ts#rereadCheckouts",
    "hub/src/git.ts#ahead",
    "hub/src/bridge/worktrees.ts#projectRefs",
    "hub/src/bridge/worktrees.ts#projectReading",
    "hub/src/private-index.ts#privateIndex",
    "hub/src/private-index.ts#copyIndex",
    "hub/src/private-index.ts#sweepIndexes"
  ],
  "links": [
    { "to": "system-root", "verb": "reads", "carries": "every sessions/*.jsonl, folded from its checkpoint, then tailed while the session runs; collections/ rescanned on any change" },
    { "to": "system-root", "verb": "reads", "carries": "streams/*/<folder>/YYYY-MM.jsonl, each stream an extension folds stepped on once a write settles" },
    { "to": "system-root", "verb": "reads", "carries": "streams/projects/<project>/<stream>/YYYY-MM.jsonl (the policies extension's in runs/ and approvals/) and collections/<project>/<collection>/*, folded and parsed again once a write settles" },
    { "to": "system-root", "verb": "reads", "carries": "an extension's streams, streams/{system|projects/<p>}/<cap>.<name>/YYYY-MM.jsonl, each folded by its reduce once a write settles" },
    { "to": "system-root", "verb": "writes", "carries": "cache/facts/<id>.v8, each log's checkpoint" },
    { "to": "system-root", "verb": "writes", "carries": "cache/index/, a refreshed copy of each checkout's index its reads go through" },
    { "to": "host-daemon", "verb": "calls", "carries": "live (ids of running sessions and the host protocol it speaks) every 1 s" },
    { "to": "terms-daemon", "verb": "calls", "carries": "list (shells with foreground process and title) every 1 s" },
    { "to": "jobs-daemon", "verb": "calls", "carries": "list (the jobs it holds, running or kept) every 1 s, and after every job request" },
    { "to": "claude-code", "verb": "reads", "carries": "<config dir>/sessions/<pid>.json for each session's Claude (its own CLAUDE_CONFIG_DIR, or ~/.claude), its registration (peer name), every 5 s while observed" },
    { "to": "log-reductions", "verb": "uses", "carries": "factsAfter as the fold step for each event" },
    { "to": "system-root", "verb": "reads", "carries": "config.json, for the project dirs whose git it reads; its directory watched for the config changing" },
    { "to": "worktrees", "verb": "uses", "carries": "rereadRefs then rereadCheckouts, each project dir's git read again for the parts a change made stale, while observed" }
  ]
}
---
`src/system.ts`, with its machine edges in `src/machine.ts`.

**Startup.** Only gzip archives are immutable, so [`replayArchives`](ref:hub/src/replay.ts#replayArchives) can read
them before subscribing. It takes the facts of complete [[fold-checkpoints]] directly. When cold archives total
at least 128 MiB expanded, up to six [threads](ref:hub/src/replay-worker.ts) fold them, each inflating an archive a
chunk at a time ([`foldLogAsync`](ref:hub/src/checkpoints.ts#foldLogAsync)), write their checkpoints and send their
sessions back. The threshold amortizes thread startup. A thread holds a chunk of a log at a time, so threads add
little to the peak and leave little memory behind once they exit; more of them shorten a cold start. Threads share
no queue and exit at the end of their batches. The system waits for every exit, then subscribes and scans again, in directory order. That
scan picks up every plain log, newly arrived file and archive a failed thread left unfinished. Its temporary
map of sessions by archive path is then cleared. A damaged archive that cannot be read leaves its own session
broken from the start ([[broken-logs]]).

**Logs.** Each log is folded from its checkpoint ([`foldLog`](ref:hub/src/checkpoints.ts#foldLog),
[[fold-checkpoints]]) and a running session's tail goes on from where the fold stopped; a session that exited, was let
go ([[let-go]]) or broke ([[broken-logs]]) is not tailed. A watch of the sessions directory
([`subscribe`](ref:hub/src/subscribe.ts#subscribe)), started before tracking logs, picks up a new log, an
archived one, and an exited one that grew (a `tower.letGo`, folded again): each log among a batch's changed files is
refolded if its size moved, and every log when FSEvents can't say what changed. Logs are read through
[`factEvents`](ref:hub/src/tail.ts#factEvents), a filter that tells from a line's bytes what the fold ignores: output
once the session has started (output holds a fact only while it is `booting` or `blocked`, but for the escapes Codex
writes as its state changes, which say a turn failed or a dialog opened or closed, [[codex]]) and a `PostToolUse` past its name. It folds the session's state over what it keeps, seeded with the session state and any partial Codex state escape at the read offset, so a fold
resumed from a checkpoint skips exactly what one from the start skips; an event it can't follow, or a line that isn't
JSON, is kept for the fold to break on.

**Change.** `onChange` fires only when something renderers read changed: every poll and rescan compares its read with
the last by content. A repo read is compared without its `at`, but for a read that is the first dated after a
session started, which the board can read more from (below). The tail compares the facts before and after each
event by identity. [`stepAfter`](ref:hub/src/bridge/facts.ts#stepAfter) returns the same facts for output and
untyped input that change nothing. Wheel reports, mouse moves, focus reports and replies to terminal queries
therefore skip a board rebuild when they leave the facts unchanged.

**Collections and streams.** The collections directory, `streams/system/` and `streams/projects/` are each watched
recursively ([`subscribe`](ref:hub/src/subscribe.ts#subscribe)), each watching before its first read, and read again
once changes settle: collections rescanned
([`scanCollections`](ref:hub/src/collections.ts#scanCollections); the board picks the declared ones), each
stream an extension folds stepped on (its `reduce`, and the core's fold of its `tower/rate-limits` readings, [[probes]]); the policies extension's `runs`
and `approvals` are kept in the folders `runs/` and `approvals/` by `LEGACY` ([[policies]]).
An extension's stream is folded by its `reduce` once registered (`foldStream`), the system's or each project's, and
again once a write settles: only facts past where it stood are stepped, from `init` again if the stream holds fewer
([`foldOn`](ref:hub/src/system.ts#foldOn)); a step that throws stops the fold before that fact, kept with why
(`threw`, a `threw` problem on the extension at its next board), and the state is frozen ([[extensions]]). A fact the
fold's `readsPast` names is never stepped: an extension's is one off its own manifest's schema for the fact's code
([`offOwnSchema`](ref:hub/src/bridge/own-facts.ts#offOwnSchema)), since a stream is shared by every implementation of its
capability. Those are counted by code with why the first was and who wrote the first stamped one (`readPast`, a `read-past` problem), counted
again from none when the fold starts over from `init`. A stream file at the same size, and a `reviews` item at the same `modifiedAt` (an extension's collection item: its
`parse`, cached the same way), is not read again. The messaging log's folder, `messaging/`, is watched too, only for a month file made or archived, which moves the
months Tidy lists: its appends change nothing the board shows ([[messaging-log]]).

**Config.** The config's directory is watched for the config file (an editor's save replaces it), and so is its
target's directory when the config is a link into another folder, where its writes land, each through
[`subscribe`](ref:hub/src/subscribe.ts#subscribe) with the subfolders it holds at start ignored (the root's take every
log and cache write, [[parcel-watcher]]); a change to the config's own path signals, as does one FSEvents can't name, and a config fixed after it broke
brings the board back ([[board-errors]]). `refreshConfig` signals the same change at once, called by the config verbs
after the tower's own write ([[config-writes]]).
[`readConfig`](ref:hub/src/system.ts#readConfig) throws a `ConfigError` naming the file for a file gone or unreadable, for JSON that doesn't parse, and for JSON
holding no object (`null`, a list, a string), so no reader meets a config that isn't one.

**The machine.** `live()`, `shells()` and `heldJobs()` poll the host, the terms daemon and the jobs daemon every 1 s,
`undefined` while each is down. `jobs()` is the jobs log folded ([`jobsOf`](ref:hub/src/bridge/jobs.ts#jobsOf)), read
again as `jobs/` changes and right after a job request, since the daemon logs a job's start before it answers; a log
the fold can't read keeps the last read, and the tower's log says why ([[jobs]]).
`running()` (leftover processes) and `peers()` (the peer names of sessions' Claudes, [[agent-directory]]), both from one
`ps` scan, are read every 5 s, and `repos()` as git changes, only while someone [`observe`s](ref:hub/src/system.ts#watchSystem);
the first observer after none waits for a fresh read. A board client of the tower observes while it holds the board, a
worker directory read, reap or Tidy for its request ([`openBoardStream`](ref:hub/src/tower/publisher.ts#openBoardStream),
[`observedBoard`](ref:hub/src/tower/publisher.ts#observedBoard)). With no observer the tower runs no `ps`, `lsof` or git, and watches no repo. The scan's `ps` also reads each process's memory and CPU, which `GET /machine` reads fresh for its own request and
credits to their owners; with the same scan `pressure()` reads the kernel's memory level and the volumes' free space
and keeps the machine's pressure, which needs the one before it ([[worker-resources]]).

`repos()` is every project dir's git ([`watchRepos`](ref:hub/src/repo-watch.ts#watchRepos)), read on a worker thread
([`repo-reader.ts`](ref:hub/src/repo-reader.ts)) so its spawns never hold the tower's event loop: worktrees, kept
branches and origin's branches, without fetching, with `--no-optional-locks` (every git the tower runs goes through
`src/git.ts`) so a read neither takes the index lock a worker's git needs nor writes into what it watches.

- **Each checkout is read through a private copy of its index**
  ([`privateIndex`](ref:hub/src/private-index.ts#privateIndex)). A cut, a checkout, a rebase or a pull writes files and
  the index in the same second, so git can't trust their stat and every `status` and `diff` hashes them again; a read
  that never writes the index would pay that forever. The copy, in `cache/index/`, is named by the real index's inode,
  mtime and size (stated before copying), dated no later than it ([`copyIndex`](ref:hub/src/private-index.ts#copyIndex):
  a later date would read a same-second, same-size edit as clean), refreshed once with `update-index --refresh`
  (`core.splitIndex=false`), and read with `GIT_INDEX_FILE` by `status`, `diff` and `ls-files`: a refresh changes only
  the stat of entries whose content matches, so every answer is the real index's. Each read holds its copy through a
  hard link of its own until its checkout is read, since git reads a `GIT_INDEX_FILE` that is gone as an empty index,
  so a new copy replaces the checkout's older ones at once, and copies of checkouts a repo no longer lists are swept
  ([`sweepIndexes`](ref:hub/src/private-index.ts#sweepIndexes)). The verbs' reads go through the same copies
  ([[tower-cuts-worktrees]]), and so do the Changes' diff and untracked files ([[changes-view]]), under the same
  names, so a Changes read finds the copy the board refreshed; what discard throws away reads the real index. A
  copy the cache can't hold (a full disk, a folder of the wrong owner) fails the read that needed it, saying so and
  that deleting the cache is safe; the board reads that checkout as `unread`.

- **A repo that hangs delays only its own reads.** A hook or an fsmonitor can hold a git call to its timeout, a minute
  ([`src/git.ts`](ref:hub/src/git.ts)). Each dir has one read at a time and each read is answered as it settles, so
  another dir's reads land meanwhile, and what the slow dir is asked waits for it. A caller waits for the read carrying
  its own ask, at most the one in flight and then that, so a repo that keeps being asked can't hold it. One repo, its worktrees included, holds
  at most six of git's eight places, so a hung one with many worktrees leaves the others some.
- **Refs first.** A read is two asks of the reader: the dir's refs ([`rereadRefs`](ref:hub/src/worktrees.ts#rereadRefs):
  its layout and own facts, origin's branches among them), then its checkouts judged on them
  ([`rereadCheckouts`](ref:hub/src/worktrees.ts#rereadCheckouts)). The refs' git calls run
  [`ahead`](ref:hub/src/git.ts#ahead): each takes the next free place before any checkouts call queued, in the repo's
  six and in git's eight, so they never wait behind the statuses of other dirs, only for one running call to end. While
  a dir has never been read in full, its refs are kept on their own (`firstReads`), with what git said when its last
  read failed, and a floor offers `cut`, its `bases` and `defaultBase` from them
  ([`projectRefs`](ref:hub/src/bridge/worktrees.ts#projectRefs)), listing the dirs still read in its `reading`
  ([`projectReading`](ref:hub/src/bridge/worktrees.ts#projectReading)). On a sandbox floor of 100 racy worktrees,
  `cut` came with the first board (3 s, the first board's wait) instead of after the whole read (7 s); with 9 dirs, a
  refs read asked while every checkout is read took about 1 s instead of 14 s.
- **Watched.** While observed, each dir's tree is watched recursively ([`subscribe`](ref:hub/src/subscribe.ts#subscribe)),
  and its git's common dir when that lies outside it, the objects and the fsmonitor daemon's cookies left out. Each
  changed path is mapped to the parts of the repo's read it makes stale
  ([`staleOf`](ref:hub/src/bridge/repo-changes.ts#staleOf)): a file in the main checkout or a tower worktree, that
  checkout's status; its own index, the same; its HEAD, refs, `packed-refs`, the config or the worktree list, the
  repo's own facts; a branch's reflog, that branch's; a path in a nested project dir, nothing (that dir's own watch has
  it); an unknown path, everything. The worktrees folder is told apart before the common dir, which in a bare repo is
  the project dir itself.
- **Settled with a ceiling.** A repo's changes are read once they go quiet for `SETTLE_QUIET_MS` (1 s), and no later
  than `SETTLE_MAX_MS` (10 s) after the first, so a file a script rewrites forever costs one status a tree per 10 s and
  never starves the read ([`settleHandlers`](ref:hub/src/bridge/repo-changes.ts#settleHandlers), a machine,
  [[machines]]).
- **Partial reads.** [`rereadRepo`](ref:hub/src/worktrees.ts#rereadRepo) asks git only for the stale parts and keeps
  the rest from the repo's last parts, which the live system holds and sends with each read (a branch's reflog is read
  again once its head moved, a checkout's changed files once its status is read again or its base moved); answers
  about commits are remembered on the thread. The board's shape is the same.
- **Safety rounds.** The OS may drop or merge file events (FSEvents' "must rescan" is read as an unknown path; inotify
  drops on overflow without a word), so every 10 s a few repos' own facts and main status are read, each once per `SAFETY_REPO_MS` (2 min), and a
  few worktrees' status, each once per `SAFETY_TREES_MS` (10 min): on 6 repos of 40 worktrees, 48 git a minute idle.
  Each tick also starts the watches the config added or that failed, and closes those it removed.
- **Dated.** Each read is dated (`at`) by when its repo's own facts, the worktree list among them, began to be read:
  a partial read that keeps the last facts keeps their date. A session's card reads its worktree as gone, and can call it
  `unresumable: 'gone'`, only from reads of its project all dated after the session started
  ([`readsSince`](ref:hub/src/bridge/worktrees.ts#readsSince)): an older read may predate the worktree's cut, and a
  worktree git hasn't been read with yet is not one that was removed. Until then the card says nothing is gone, as
  before the first read. While the board is observed, git is read only as its changes settle, and a session's log is
  folded at once, so without this a new session's card could show its new worktree gone. A floor shows no worktrees
  until every dir of it was read once in full ([`projectReads`](ref:hub/src/bridge/worktrees.ts#projectReads)), so a
  dir landing before its neighbour never makes a worktree spanning both look removable.
- **Fresh for verbs.** A worktree verb and `refreshRepos` read every part afresh: every destructive verb decides from
  a read made after its fetch, never from the board's ([[tower-cuts-worktrees]]).
- **Platforms.** Every folder watch is a `@parcel/watcher` subscription behind
  [`subscribe`](ref:hub/src/subscribe.ts#subscribe), ignores applied natively and events batched in native code. On
  macOS each is an FSEvents stream of its own, however many files: Node's `fs.watch` of a folder, recursive or not,
  shares one stream per process and recreates it whenever a watch opens or closes, so the repo watches coming and going with observers lost
  the collections' and streams' writes. On Linux it is inotify, a watch per directory but the ignored (a walk at start,
  bounded by `max_user_watches`), and under WSL2 files on `/mnt/c` edited from Windows raise no events at all, so only
  the safety rounds see them.

One read runs at a time, a read asked during one running once more after it, with every part asked since
([`serially`](ref:hub/src/logged.ts#serially), as the process scan does) ([[tower-cuts-worktrees]]).

**Failures.** No poll or watch callback can end the tower ([`logged.ts`](ref:hub/src/logged.ts)): a read that fails
keeps its last read (an unparseable config keeps every repo's) and says why in the tower's log, a repo's read once
until its reason changes or a read succeeds; a dir never read in full says it on its floor's `reading` too. One checkout's failure is not the repo's: it costs that checkout alone, on the board ([[worktrees]]). A log's tail whose
watcher fails says so and that session's facts stop there; a failed watch of the sessions directory, the collections,
the streams, the jobs log, the messaging folder or the config's directory, its root removed or the
[[watcher-process]] ended among the reasons, ends the tower
([`exitUnwatched`](ref:hub/src/logged.ts#exitUnwatched)), since
every board after it would look current and be stale. A repo's watch that fails, or a dir that doesn't exist, says
why once in the log and leaves that repo to the safety rounds until its watch starts again.

**Stopping.** [`watchSystem`](ref:hub/src/system.ts#watchSystem)'s `stop` closes every watcher and tail, clears the
polls and the settle timers, resolves the waits in flight, closes the repos' watches, and ends the git reader: nothing it started outlives it. A read the stop cuts off
ends as a [`ReaderStopped`](ref:hub/src/repo-watch.ts#ReaderStopped), which the log leaves out: nothing waits on it,
while a reader that exits as the tower runs is still said.
