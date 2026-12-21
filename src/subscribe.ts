/**
 * The tower's edge to the OS's file events: a recursive watch of a tree that reports which paths changed, nothing
 * more. The watcher process (`watcher/main.ts`) holds every watch: this process forks it on its first watch and hears
 * from it what each watch reports. A process that starts children can't hold the watches itself: see the watcher.
 */
import { fork, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import { withoutParentSession } from './shared/env.ts'
import type { FromWatcher, ToWatcher } from './watcher/main.ts'

export type Subscription = { close: () => Promise<void> }

const WATCHER = path.join(import.meta.dirname, 'watcher', 'main.ts')

/** A watch as this process holds it: what it reports to, while it starts its outcome, once closing its close. */
type Watch = {
  changed: (paths: string[] | null) => void
  failed: (err: Error) => void
  starting: { resolve: () => void; reject: (err: Error) => void } | undefined
  closing: (() => void) | undefined
}

/** The watcher process while it runs, and the watches it holds, by id: a watch failed or closed is gone from them. */
let running: { child: ChildProcess; watches: Map<number, Watch> } | undefined
let lastId = 0

const heard = (watches: Map<number, Watch>, message: FromWatcher) => {
  const watch = watches.get(message.id)!
  switch (message.t) {
    case 'subscribed':
      watch.starting!.resolve()
      watch.starting = undefined
      return
    case 'refused':
      watches.delete(message.id)
      return watch.starting!.reject(new Error(message.message))
    case 'changed':
      if (!watch.closing) watch.changed(message.paths)
      return
    case 'failed':
      if (watch.closing) return
      watches.delete(message.id)
      return watch.failed(new Error(message.message))
    case 'unsubscribed':
      watches.delete(message.id)
      return watch.closing!()
  }
}

/** Every watch ends with the watcher process: one starting is refused, one watching fails, one closing is closed. */
const ended = (watches: Map<number, Watch>, code: number | null, signal: NodeJS.Signals | null) => {
  running = undefined
  const err = new Error(`the watcher process exited (${signal ?? `code ${code}`}); its own error, if it said one, is in this log`)
  for (const watch of watches.values()) {
    if (watch.starting) watch.starting.reject(err)
    else if (watch.closing) watch.closing()
    else watch.failed(err)
  }
  watches.clear()
}

/**
 * The watcher process keeps this one running while it holds a watch of this one's, as a watch held here would, until
 * every watch it held has heard how it ended: its process as much as its channel, whose close comes first.
 */
const held = (child: ChildProcess, watches: Map<number, Watch>) => {
  if (watches.size === 0) {
    child.unref()
    child.channel?.unref()
  } else {
    child.ref()
    child.channel?.ref()
  }
}

/** The watcher process, forked on the first watch and again after one that exited. */
const watcherProcess = () => {
  if (running) return running
  const child = fork(WATCHER, [], { execArgv: [], env: withoutParentSession(process.env), stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
  const watches = new Map<number, Watch>()
  child.on('message', (message: FromWatcher) => {
    heard(watches, message)
    held(child, watches)
  })
  /** Once its channel closed too, so every message it sent was heard. */
  child.once('close', (code, signal) => ended(watches, code, signal))
  running = { child, watches }
  return running
}

/** A message the watcher process can't take any more is moot: its exit ends every watch it held. */
const tell = (child: ChildProcess, message: ToWatcher) =>
  child.send(message, (err) => {
    if (err && child.connected) throw err
  })

/**
 * Watches `root` and every directory below it, but those `ignore` names (their contents ignored with them), all real
 * paths, as the events name them. Resolves once watching, so a change after it resolves is reported; rejects when the
 * watch can't start.
 * `changed` gets the absolute paths that changed, or `null` when what changed is unknown and everything under `root`
 * may have. `failed` gets why the watch stopped, `root` removed or the watcher process ended among them; nothing is
 * reported after it.
 */
export const subscribe = async (root: string, ignore: string[], changed: (paths: string[] | null) => void, failed: (err: Error) => void): Promise<Subscription> => {
  const { child, watches } = watcherProcess()
  const id = ++lastId
  const started = new Promise<void>((resolve, reject) => watches.set(id, { changed, failed, starting: { resolve, reject }, closing: undefined }))
  held(child, watches)
  tell(child, { t: 'subscribe', id, root, ignore })
  await started
  let closed: Promise<void> | undefined
  return {
    close: () => {
      const watch = watches.get(id)
      if (!watch) return Promise.resolve()
      closed ??= new Promise<void>((resolve) => {
        watch.closing = resolve
        tell(child, { t: 'unsubscribe', id })
      })
      return closed
    },
  }
}
