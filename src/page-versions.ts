/**
 * The versions of a page made of more files than its own: the page and the files it is made of now, each watched by
 * its path.
 */
import { statSync } from 'node:fs'
import type { VersionMsg } from './shared/shelf-page.ts'

/** A watch of one file by its path: its version once watching, then on each change; resolves to what stops it. */
export type Watch = (file: string, send: (msg: VersionMsg) => void) => Promise<() => void>

/**
 * Hands `send` the page's version once watching, then each new one, null while the page is gone. A version is new when
 * what the page is made of changed: a file of the page and of `filesNow()` changed, appeared or went (each one's time,
 * size and presence). Its `modifiedAt` is then the latest of their modification times, or, when that didn't move (an
 * older file gone or put back), the moment the change was seen: either way one the last version didn't say. A change to any of them finds the files again, so a file the page comes
 * to need is watched and one it drops no longer is; a file watched by its path keeps its watch through being deleted
 * and written again, as the page's own does, and one whose watch ends (its folder removed) is a change, not the end of
 * the page's stream, which only the page's own watch ending is, said with no path. Changes are taken one at a time,
 * those that come while one is taken joining the next. Resolves to what stops every watch,
 * or rejects, with nothing left watched, when the first can't be made.
 */
export const followPage = async (page: string, filesNow: () => Promise<readonly string[]>, watch: Watch, send: (msg: VersionMsg) => void): Promise<() => void> => {
  const times = new Map<string, number | null>()
  const stops = new Map<string, () => void>()
  let stopped = false
  let queued = false
  let sent: string | undefined
  let sentAt: number | null | undefined

  const stopAll = () => {
    stopped = true
    for (const stop of stops.values()) stop()
    stops.clear()
  }
  const latest = () => {
    const at = times.get(page)
    return at == null ? null : Math.max(...[...times.values()].filter((t): t is number => t !== null))
  }
  /** What the page is made of now: each file with its time, size and presence, in one key that changes when any of them does. */
  const made = () => JSON.stringify([...times.keys()].sort().map((file) => [file, times.get(file), statSync(file, { throwIfNoEntry: false })?.size ?? null]))
  const say = () => {
    const key = made()
    if (stopped || key === sent) return
    sent = key
    const at = latest()
    sentAt = at === null || at !== sentAt ? at : Math.max(Date.now(), at + 1)
    send({ t: 'version', modifiedAt: sentAt })
  }
  const follow = async (file: string) => {
    let first = true
    const stop = await watch(file, (msg) => {
      if (msg.t === 'error' && file === page) {
        send({ t: 'error', message: 'The page\'s folder is no longer watched: show the page again' })
        return stopAll()
      }
      if (msg.t === 'error') return lost(file)
      times.set(file, msg.modifiedAt)
      if (first) return void (first = false)
      changed()
    })
    if (stopped) return stop()
    stops.set(file, stop)
  }
  /** A file's watch that ended (its folder removed): the file is let go, and the next pass follows it again or drops it. */
  const lost = (file: string) => {
    stops.get(file)?.()
    stops.delete(file)
    times.delete(file)
    changed()
  }
  const refollow = async () => {
    const files = new Set([page, ...(await filesNow())])
    for (const [file, stop] of stops) if (!files.has(file)) (stop(), stops.delete(file), times.delete(file))
    for (const file of files) if (!stops.has(file) && !stopped) await follow(file)
  }

  let changes = refollow()
  const changed = () => {
    if (queued) return
    queued = true
    changes = changes.then(async () => {
      queued = false
      await refollow()
      say()
    }).catch((err: NodeJS.ErrnoException) => {
      if (!stopped) send({ t: 'error', message: `The page's files can't be watched (${err.code ?? err.name})` })
    })
  }
  try {
    await changes
  } catch (err) {
    stopAll()
    throw err
  }
  say()
  return stopAll
}
