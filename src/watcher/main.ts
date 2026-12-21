/**
 * The watcher process: the one process that loads `@parcel/watcher`, forked by `subscribe` and holding every folder
 * watch of the process that forked it. It never starts a child of its own. Node handles SIGCHLD only while a child it
 * started runs, and on Linux a SIGCHLD the kernel hands to parcel's inotify thread interrupts its `poll`, which parcel
 * takes for a fatal error, ending every watch at once (parcel-bundler/watcher#253). Here SIGCHLD keeps its default,
 * ignored before it reaches any thread.
 *
 * Run by Node alone, its types stripped: a loader may start processes of its own to compile it.
 *
 * Each watch is a recursive watch of a tree that reports which paths changed, nothing more. On macOS each
 * subscription is an FSEvents stream of its own: Node's `fs.watch` of a folder, recursive or not, shares one stream
 * across the process and recreates it whenever a watch opens or closes, losing every watch's events in between. On
 * Linux it is inotify, a watch per directory, ignored ones skipped.
 */
import watcher from '@parcel/watcher'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { logged, loggedRead } from '../logged.ts'

/** What `subscribe` asks of the watcher process. `id` names a watch for as long as it lives. */
export type ToWatcher = { t: 'subscribe'; id: number; root: string; ignore: string[] } | { t: 'unsubscribe'; id: number }

/**
 * What the watcher process says of a watch: watching or refused once, then any number of changes (`null` when what
 * changed is unknown), a failure after which it reports nothing, and unsubscribed once closed.
 */
export type FromWatcher =
  | { t: 'subscribed'; id: number }
  | { t: 'refused'; id: number; message: string }
  | { t: 'changed'; id: number; paths: string[] | null }
  | { t: 'failed'; id: number; message: string }
  | { t: 'unsubscribed'; id: number }

type Watch = { close: () => Promise<void> }

/** FSEvents dropped events and says so: the watch goes on, and what changed is unknown. */
const MUST_RESCAN = 'must be re-scanned.'

/**
 * How long a watch whose root was removed waits before it unsubscribes, whether it heard the removal or is closed
 * after it, before its own removal is heard. On macOS parcel stops and releases that FSEvents stream itself, on its own
 * thread, just after handing the removal on, and an unsubscribe that reaches the stream meanwhile releases it a second
 * time and corrupts the heap (parcel-bundler/watcher#271). Long after, the stream is gone and unsubscribing only lets go
 * of the callback.
 */
const REMOVED_ROOT_GRACE_MS = 1000

/**
 * Roots removed under a watch, each until every such watch's unsubscribe is done. Parcel hands a subscription of a
 * root and ignores it already watches the same native watcher, and one whose root was removed has no stream left: a
 * root made again and watched meanwhile would hear nothing.
 */
const removedRoots = new Map<string, Promise<void>>()

/**
 * Watches `root` and every directory below it, but those `ignore` names (their contents ignored with them), all real
 * paths, as the events name them. Resolves once watching, so a change after it resolves is reported; rejects when the
 * watch can't start.
 * `changed` gets the absolute paths that changed, or `null` when what changed is unknown and everything under `root`
 * may have. `failed` gets why the watch stopped, `root` removed among them; nothing is reported after it.
 */
const watch = async (root: string, ignore: string[], changed: (paths: string[] | null) => void, failed: (err: Error) => void): Promise<Watch> => {
  await removedRoots.get(root)
  let stopped = false
  /** The one unsubscribe of a watch whose root was removed, settled once it is done. */
  let unsubscribing: Promise<void> | undefined
  /** Relative to `root`: parcel reads an absolute path holding `[`, `{` or `*` as a glob, and a relative one never. */
  const options = { ignore: ignore.map((dir) => path.relative(root, dir)) }
  const unsubscribe = loggedRead(`unwatch of ${root}`, () => watcher.unsubscribe(root, onEvents, options))
  const unsubscribeRemoved = () => {
    stopped = true
    const done = new Promise((resolve) => setTimeout(resolve, REMOVED_ROOT_GRACE_MS)).then(unsubscribe)
    const pending: Promise<void> = Promise.all([removedRoots.get(root), done]).then(() => void (removedRoots.get(root) === pending && removedRoots.delete(root)))
    removedRoots.set(root, pending)
    unsubscribing = done
    return done
  }
  const onEvents = logged(`watch of ${root}`, (err: Error | null, events: watcher.Event[]) => {
    if (stopped) return
    if (err && !err.message.endsWith(MUST_RESCAN)) {
      stopped = true
      return failed(err)
    }
    if (events.some((e) => e.type === 'delete' && e.path === root)) {
      void unsubscribeRemoved()
      return failed(new Error(`${root} was removed`))
    }
    changed(err ? null : events.map((e) => e.path))
  })
  await watcher.subscribe(root, onEvents, options)
  return {
    close: () => {
      if (stopped) return unsubscribing ?? Promise.resolve()
      if (!existsSync(root)) return unsubscribeRemoved()
      stopped = true
      return unsubscribe()
    },
  }
}

const say = (message: FromWatcher) => process.send!(message)

/** The watches by id, each once watching. */
const watches = new Map<number, Watch>()

const step = (message: ToWatcher) => {
  switch (message.t) {
    case 'subscribe': {
      const { id, root, ignore } = message
      const changed = (paths: string[] | null) => say({ t: 'changed', id, paths })
      /**
       * Said only once `subscribed` is: parcel may fail a watch before its subscribe settles, and the parent holds a
       * watch as starting until it hears how its start went; a watch refused has nothing more to say. Parcel calls
       * back on its own threads, so never before `watching` holds its promise.
       */
      const failed = (err: Error) =>
        void watching.then(
          () => {
            watches.delete(id)
            say({ t: 'failed', id, message: err.message })
          },
          () => {},
        )
      const watching = watch(root, ignore, changed, failed)
      watching.then(
        (w) => (watches.set(id, w), say({ t: 'subscribed', id })),
        (err: Error) => say({ t: 'refused', id, message: err.message }),
      )
      return
    }
    case 'unsubscribe': {
      /** None when it failed as its close was on its way: there is nothing left to close. */
      const w = watches.get(message.id)
      watches.delete(message.id)
      void (w?.close() ?? Promise.resolve()).then(() => say({ t: 'unsubscribed', id: message.id }))
      return
    }
    default:
      throw new Error(`the watcher process got a message it doesn't know: ${JSON.stringify(message)}`)
  }
}

process.on('message', step)
/** Its parent gone, nothing reads what it would say. */
process.on('disconnect', () => process.exit(0))
