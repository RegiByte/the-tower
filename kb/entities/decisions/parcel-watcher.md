---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Every folder watch is a @parcel/watcher subscription",
  "summary": "The repo watches and the collections, streams, sessions and config watches go through subscribe on @parcel/watcher, held in a watcher process that starts no children: on macOS a stream each, so a watch opening or closing never drops another's events; on Linux no SIGCHLD reaches its inotify thread.",
  "in": "bridge",
  "status": "accepted",
  "date": "2026-10-27",
  "refs": [
    "hub/src/subscribe.ts#subscribe",
    "hub/src/watcher/main.ts",
    "hub/src/system.ts#watchSystem",
    "hub/src/repo-watch.ts#watchRepos",
    "hub/src/file-versions.ts#fileVersions",
    "hub/package.json"
  ]
}
---
**Context.** On macOS Node's recursive `fs.watch` goes through libuv's FSEvents backend, which keeps one
FSEventStream per event loop for every recursive watch and recreates it, from "now", whenever one opens or closes.
What changes on disk during the swap is never reported, to any of them. The repo watches open and close with the
board's observers ([[live-system]]), so items written into a collection, and lines appended to a stream, stayed off
the board until a later write: `test/server.test.ts` failed about one run in eighteen under parallel load waiting for
a review thread. Standalone, a recursive `fs.watch` with another opening and closing every 3 ms missed 98 to 113 of
200 file events; without the churn, none.

**Decision.** [`subscribe`](ref:hub/src/subscribe.ts#subscribe) is the one way to watch a folder, and its backend is
`@parcel/watcher`, loaded only in the [[watcher-process]]: one FSEventStream per subscription on macOS, inotify on Linux with ignored directories never
watched. The repo watches ([`watchRepos`](ref:hub/src/repo-watch.ts#watchRepos)), the collections, system streams
and project streams watches ([`watchSystem`](ref:hub/src/system.ts#watchSystem)), and the folders of files whose
versions someone follows ([`fileVersions`](ref:hub/src/file-versions.ts#fileVersions), its subfolders ignored, opened
and closed as views come and go), the sessions directory and the config's directory (and a linked config's target
directory) all go through it: no folder in the tower is an `fs.watch`, only single files are (the tails). On macOS
libuv watches a folder through the same shared FSEventStream whether or not it is recursive; only a watch of a single
file is kqueue. Measured the same way, a non-recursive folder `fs.watch` missed 30 to 55 of 200 events while another
folder `fs.watch`, recursive or not, opened and closed every 3 ms, and none while a file watch or a parcel
subscription did.
The config's directory is the system root, and a subscription there reports its whole tree, every cache and log write
included. Under a writer doing about 12,000 private-index operations a second in `cache/`, no watch missed a change
to a file in the root, but an unfiltered subscription handed every subtree event to JavaScript (about 30% of a core);
ignoring the root's subfolders by path, which FSEvents drops before the process, cost about 3%, a non-recursive
`fs.watch` about 1%. So the config watch ignores the subfolders its folder holds when it starts, `cache/` made first
since it is otherwise made on first use, and signals only for the config's own path. A subfolder made after it starts is not ignored: its events cost CPU until the tower restarts,
never a wrong signal.
A subscription resolves once watching, so each reader starts watching before its first read. FSEvents' "must
rescan", which `fs.watch` never surfaced, is reported as an unknown change; a removed root, which parcel reports once
and then goes silent on, as a failure. A removed root is unsubscribed once, a second after, and so is a watch closed
once its root is gone, before it hears so (a page's folder removed closes its module folders' watches): on macOS parcel stops and
releases that stream itself on its FSEvents thread just after handing the removal on, and an unsubscribe that reaches
it meanwhile releases it twice and corrupts the heap (parcel-bundler/watcher#271, open; the tower crashed natively
within a few removals). Until each of a root's is done a new subscription of it waits, since parcel would hand it the stopped one. A
folder removed and made again within one FSEvents batch (`rm -rf lib && mkdir lib`) reports no removal at all, only
the root made (parcel-bundler/watcher#291, open): the watch usually goes on with the new folder by its path, but in
about one probe in six it heard nothing more, and never ends either.
A folder watch of a file's versions ignores its subfolders by path, so a subfolder removed and made again is never
seen. Ignoring only their contents, by a pattern, would report each subfolder's own entry, but then every event below
a page shown from a repo root (an install in `node_modules`, a build in `dist`, `.git`) reaches the process to be
matched, where FSEvents drops it today; that cost, paid in the busiest folders, outweighs following again a module
whose folder comes back, which the page's next change does. Measured with the same churn: a parcel subscription missed 0 of 200 under
`fs.watch` or parcel churn, and so did a recursive `fs.watch` under parcel churn, so the move to the one backend is
for the hazard and for Linux, not because a leftover `fs.watch` would lose.
On Linux every subscription in a process shares one inotify thread. Node handles SIGCHLD while a child it started runs,
and the tower almost always runs one (`ps`, `lsof`, `git`); the kernel hands a process's signal to any thread that
doesn't block it, now and then to that one, whose `poll` returns EINTR. Parcel takes it for a fatal error: the thread
ends and every watch fails at once with `Unable to poll: Interrupted system call` (parcel-bundler/watcher#253; its fix,
#261, is open). In the tower that was every watch at once, and so the tower's exit: in CI now and then, in two of ten
runs of `test/server.test.ts` on two busy CPUs of a Linux VM, and in ten of ten with SIGCHLD sent to parcel's threads
every 5 s. Parcel's way out of that error is itself unsafe: the dying thread releases the watches' JavaScript
references and edits parcel's shared tables off the main thread, leaves its inotify instance and itself behind, and a
subscription made before it lets go of its backend hangs the main thread (#273). So parcel lives in the watcher
process, which starts no child: SIGCHLD keeps its default there and is dropped before it reaches a thread. The same
ten-of-ten injection, aimed at the watcher's threads, ends nothing.

**Alternatives considered.** An ignore glob (`*/**`) on the config's directory: covers subfolders made later, but
is matched per event in native code, about three times the cost of ignored paths under the same writer. A rescan after each watch opens or closes: compensates for one known churner and leaves
the next recursive watch someone adds to lose events again. Keeping the repo watches open while nobody observes:
watches every repo forever on a headless tower, and fixes only the churn the tower has today. Chokidar: in Node 24 it
is `fs.watch` underneath. For Linux's interrupted poll: watching again in the same process after the error
(waiting out #273, at most ten times for the instances it leaks) survived most interruptions, but under the same
injection 9 of 23 runs still ended, two in a segfault and two on an error message that arrived as garbage, from the
heap parcel's error path had left; parcel in a worker thread, whose threads take signals like any other; patching
parcel's `poll` to retry EINTR (its open fix), which means building the native module at every install, where today a
prebuilt binary is fetched.

**Consequences.** A native dependency, prebuilt for macOS, Linux (glibc and musl) and Windows through optional
packages: `npm ci` installs it (`npm run setup` and `tower update` run it); a checkout moved by hand needs `npm ci`
before the tower starts again. The host and the terms daemon don't load it, so neither needs a restart. The
watcher process costs one more Node process per tower ([[watcher-process]]), and a native crash in parcel ends it,
and through the watches the tower, with a word in the log, rather than crashing the tower without one. inotify's
overflow still drops events without a word, which the repo watch's safety rounds cover and the collections watch does
not.
