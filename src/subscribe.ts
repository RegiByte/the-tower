/**
 * The tower's edge to the OS's file events: a recursive watch of a tree that reports which paths changed, nothing
 * more, through `@parcel/watcher`. On macOS each subscription is an FSEvents stream of its own: Node's `fs.watch` of a
 * folder, recursive or not, shares one stream across the process and recreates it whenever a watch opens or closes, losing every
 * watch's events in between. On Linux it is inotify, a watch per directory, ignored ones skipped.
 */
import watcher from '@parcel/watcher'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { logged, loggedRead } from './logged.ts'

export type Subscription = { close: () => Promise<void> }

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
export const subscribe = async (root: string, ignore: string[], changed: (paths: string[] | null) => void, failed: (err: Error) => void): Promise<Subscription> => {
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
