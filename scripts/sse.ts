/**
 * npm run -s tool:sse -- <url>
 * Print the first complete plain JSON message from a tower event stream, skipping heartbeats.
 */
import { firstMessage } from '../src/sse.ts'

const url = process.argv[2]
if (!url) throw new Error('usage: npm run -s tool:sse -- <url>')
const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
const message = await firstMessage(response)
if (message === undefined) throw new Error(`${url} closed before its first complete message`)
console.log(JSON.stringify(message))
