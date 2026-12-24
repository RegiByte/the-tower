import { parentPort, workerData } from 'node:worker_threads'
import { readArchive } from './replay.ts'

const { cache, files }: { cache: string; files: string[] } = workerData
for (const file of files) {
  const session = readArchive(cache, file)
  if (session) parentPort!.postMessage({ file, session })
}
