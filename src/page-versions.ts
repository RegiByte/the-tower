/**
 * The versions of a page made of more files than its own: the page and the files it is made of now, each watched by
 * its path, the latest of their modification times its version.
 */
import type { VersionMsg } from './shared/shelf-page.ts'

/** A watch of one file by its path: its version once watching, then on each change; resolves to what stops it. */
export type Watch = (file: string, send: (msg: VersionMsg) => void) => Promise<() => void>

/**
 * Hands `send` the page's version once watching, then each new one: the latest modification time of the page and of
 * `filesNow()`, null while the page is gone. A change to any of them finds the files again, so a file the page comes
 * to need is watched and one it drops no longer is; a file watched by its path keeps its watch through being deleted
 * and written again, as the page's own does. Changes are taken one at a time, those that come while one is taken
 * joining the next, and a version equal to the last one sent is not sent again. Resolves to what stops every watch,
 * or rejects, with nothing left watched, when the first can't be made.
 */
export const followPage = async (page: string, filesNow: () => Promise<readonly string[]>, watch: Watch, send: (msg: VersionMsg) => void): Promise<() => void> => {
  const times = new Map<string, number | null>()
  const stops = new Map<string, () => void>()
  let stopped = false
  let queued = false
  let sent: number | null | undefined

  const stopAll = () => {
    stopped = true
    for (const stop of stops.values()) stop()
    stops.clear()
  }
  const version = () => {
    const at = times.get(page)
    return at == null ? null : Math.max(...[...times.values()].filter((t): t is number => t !== null))
  }
  const say = () => {
    const at = version()
    if (stopped || at === sent) return
    sent = at
    send({ t: 'version', modifiedAt: at })
  }
  const follow = async (file: string) => {
    let first = true
    const stop = await watch(file, (msg) => {
      if (msg.t === 'error') return send(msg)
      times.set(file, msg.modifiedAt)
      if (first) return void (first = false)
      changed()
    })
    if (stopped) return stop()
    stops.set(file, stop)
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
    }).catch((err: Error) => {
      if (!stopped) send({ t: 'error', message: err.message })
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
