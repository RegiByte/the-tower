import { readdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { initialFacts, type Session } from './bridge/facts.ts'
import { checkpointFor, foldLog, foldLogAsync } from './checkpoints.ts'
import type { SystemPaths } from './shared/model.ts'
import { isArchived, logFilesIn, logSize, missingHeader, readHeader } from './tail.ts'

/** Even a damaged gzip stream can be identified by its file name. */
const brokenArchive = (file: string, err: unknown): Session => {
  const code = (err as NodeJS.ErrnoException)?.code
  if (code !== 'Z_DATA_ERROR' && code !== 'Z_BUF_ERROR') throw err
  console.error(`Cannot read archive ${file}:`, err)
  const header = missingHeader(file)
  return { header, facts: { ...initialFacts(header), broken: { code: 'header', at: 0, message: (err as Error).message } } }
}

export const readArchive = (cache: string, file: string): Session | undefined => {
  try {
    return foldLog(cache, file)?.session
  } catch (err) {
    return brokenArchive(file, err)
  }
}

/** `readArchive`, inflating a chunk of the archive at a time. */
export const streamArchive = async (cache: string, file: string): Promise<Session | undefined> => {
  try {
    return (await foldLogAsync(cache, file))?.session
  } catch (err) {
    return brokenArchive(file, err)
  }
}

const replay = async (cache: string, files: string[], ready: Map<string, Session>) => {
  try {
    const worker = new Worker(new URL('./replay-worker.ts', import.meta.url), { workerData: { cache, files } })
    worker.on('message', ({ file, session }: { file: string; session: Session }) => ready.set(file, session))
    await new Promise<void>((resolve) => {
      worker.once('error', (err) => console.error('Archive replay failed:', err))
      worker.once('exit', (code) => {
        if (code) console.error(`Archive replay exited with code ${code}, remaining logs will be read during tracking`)
        resolve()
      })
    })
  } catch (err) {
    console.error('Cannot start archive replay, logs will be read during tracking:', err)
  }
}

/** Only immutable files can be read before the directory watch. Tracking scans again once subscribed. */
export const replayArchives = async (paths: SystemPaths) => {
  const ready = new Map<string, Session>()
  const cold: string[] = []
  let bytes = 0
  for (const name of logFilesIn(readdirSync(paths.sessions)).filter(isArchived)) {
    const file = path.join(paths.sessions, name)
    try {
      const head = readHeader(file)
      if (!head) continue
      const size = logSize(file)
      const saved = checkpointFor(paths.cache, head.header, size)
      if (saved?.offset === size) ready.set(file, { header: head.header, facts: saved.facts })
      else {
        cold.push(file)
        bytes += size
      }
    } catch (err) {
      ready.set(file, brokenArchive(file, err))
    }
  }

  /** Avoid thread startup for small batches. */
  const count = Math.min(3, availableParallelism() - 1, cold.length)
  if (count >= 1 && bytes >= 128 * 1024 * 1024) {
    await Promise.all(Array.from({ length: count }, (_, i) => replay(paths.cache, cold.filter((_, j) => j % count === i), ready)))
  }
  return ready
}
