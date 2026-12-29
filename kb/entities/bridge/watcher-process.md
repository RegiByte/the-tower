---
{
  "reviewed": "2026-12-29",
  "type": "container",
  "name": "Watcher process",
  "summary": "The child process that holds every folder watch of the process that forked it, the only one that loads @parcel/watcher, and that never starts a child of its own, so no SIGCHLD can end its watches.",
  "in": "bridge",
  "refs": [
    "hub/src/watcher/main.ts",
    "hub/src/watcher/main.ts#ToWatcher",
    "hub/src/watcher/main.ts#FromWatcher",
    "hub/src/subscribe.ts#subscribe"
  ],
  "links": [
    { "to": "live-system", "verb": "sends", "carries": "what each folder watch of the tower reports: the paths that changed, an unknown change, or why it stopped" }
  ]
}
---
[`subscribe`](ref:hub/src/subscribe.ts#subscribe) forks it on a process's first folder watch, as
`node src/watcher/main.ts` with no loader (Node strips its types; a loader may start processes of its own to compile
it) and the environment through the parent-session scrub, and forks it again on the next watch after it exited. It
holds every watch of that process ([[parcel-watcher]]): in the tower, the [[live-system]]'s, the repo watches and the
folders of the files whose versions someone follows.

**Protocol.** Tagged plain data over Node's IPC channel. The parent asks
([`ToWatcher`](ref:hub/src/watcher/main.ts#ToWatcher)) to `subscribe` a root with the folders it ignores, under an id it
picks, and to `unsubscribe` it. The watcher says ([`FromWatcher`](ref:hub/src/watcher/main.ts#FromWatcher)) a watch
is `subscribed` or `refused` once, then any number of `changed` (the paths, or `null` when what changed is unknown),
then `failed` with why, after which it says nothing more of it, or `unsubscribed` once the parent closed it. An
`unsubscribe` that crosses a `failed` is answered all the same. A message it doesn't know ends it.

**Why a process.** On Linux a SIGCHLD that reaches parcel's inotify thread ends every watch of the process at once,
through an error path that leaves the heap unsafe, and Node handles SIGCHLD whenever a child it started runs, which in
the tower is almost always ([[parcel-watcher]] holds the reasoning). The watcher starts no child, so SIGCHLD keeps its
default there and is dropped before it reaches a thread.

**Lifetime.** It keeps its parent running only while it holds one of its watches, as a watch held in the parent
would, and exits when its parent disconnects. When it exits, every watch of its parent ends with it: one starting is
refused, one watching fails, saying the watcher exited (its own error, if it said one, is on the parent's stderr,
which it shares), one closing is closed. In the tower a failed system watch ends the tower
([`exitUnwatched`](ref:hub/src/logged.ts#exitUnwatched)), so a native crash in parcel ends the tower with that word
rather than without one.

**Cost.** One more Node process per tower, and parcel's memory held there rather than in the tower.
