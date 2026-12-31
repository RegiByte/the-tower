/**
 * `tower extensions replies`'s throwaway process, one per implementation: its server module imported and its `start`
 * called with a ctx that reaches nothing but a fixture's streams of its capability, which each `reduce` it returns
 * folds as the tower folds a stream (facts off its own schema read past). Then each read asked, as the tower asks it:
 * its params and query checked, its reply held to its schema. Run as `extension-replies.ts <dir> <scratch>`, with
 * `{streams, asks}` on stdin. Its one line on stdout is JSON: `{replies, folds}`, `{unloadable}`, `{threw}` or `{mismatch}`.
 * What the extension logs goes to stderr.
 */
import { readFileSync } from 'node:fs'
import './lent-modules.ts'
import { mismatchOf } from './bridge/extensions.ts'
import { offOwnSchema } from './bridge/own-facts.ts'
import type { Ask, Replied } from './bridge/replay.ts'
import type { StreamFact } from './bridge/streams.ts'
import { loadedIn, type RepliesVerdict } from './extension-check.ts'
import { NO_TOWER, noTowerCtx, startIn } from './no-tower-ctx.ts'
import { isApiError } from './shared/api.ts'
import { paramsOf, type CallCtx, type StartCtx, type Started } from './shared/extensions.ts'
import { thrownWords } from './shared/thrown.ts'
import { foldOn } from './system.ts'

console.log = console.error
const [dir, scratch] = process.argv.slice(2)
const { streams, asks }: { streams: [string, StreamFact[]][]; asks: Ask[] } = JSON.parse(readFileSync(0, 'utf8'))
const loaded = loadedIn(dir)
const { manifest, provides } = loaded
const facts = new Map(streams.map(([stream, held]) => [stream.slice(provides.length + 1), held]))
const states = new Map<string, unknown>()
const controller = new AbortController()

const unreachable = (): never => {
  throw new Error(NO_TOWER)
}

/** A stream of its own, at the scope it declares: the tower refuses the same. */
const declaredStream = (name: string, project: string | undefined) => {
  const declared = manifest.streams?.[name]
  if (!declared) throw new Error(`${provides} declares no stream ${name}`)
  if ((declared.scope === 'project') !== (project !== undefined)) throw new Error(`${name} is a ${declared.scope} stream`)
}

const base = noTowerCtx(manifest, dir, loaded.settings, scratch, controller.signal)
const ctx: StartCtx = {
  ...base,
  streams: {
    ...base.streams,
    read: (name, at, window = {}) => {
      declaredStream(name, at.project)
      const { from = -Infinity, to = Infinity } = window
      return (async function* () {
        for (const fact of facts.get(name) ?? []) if (fact[0] >= from && fact[0] < to) yield fact
      })()
    },
  },
  collections: { ...base.collections, list: unreachable },
  own: {
    streams: (name, project) => {
      declaredStream(name, project)
      if (!states.has(name)) throw new Error(`${provides} folds no stream ${name}: its start returns no reduce for it`)
      return states.get(name)
    },
    collections: unreachable,
    facts: unreachable,
  },
}

/** Each stream `started` returns a `reduce` for, folded over the fixture's facts of it: where a step threw, and how many were read past. */
const fold = (started: Started) =>
  Object.entries(started.reduce ?? {}).map(([name, reduce]) => {
    const folded = foldOn({ stream: `${provides}.${name}`, scope: manifest.streams![name].scope, init: reduce.init, step: (state, fact) => reduce.step(state, fact), readsPast: offOwnSchema(loaded, name), label: loaded.id }, facts.get(name) ?? [], undefined)
    states.set(name, folded.state)
    return { stream: name, readPast: [...folded.past.values()].reduce((n, t) => n + t.count, 0), ...(folded.threw && { threw: folded.threw }) }
  })

const reaches = (words: string) => (words.includes(NO_TOWER) ? `it reaches past its own streams, the only part of a tower its throwaway start is given${words === NO_TOWER ? '' : ` (${words})`}` : undefined)

/** One ask as the tower would answer it, or why it couldn't be asked here. */
const reply = async (started: Started, ask: Ask): Promise<Replied> => {
  const compiled = loaded.reads.get(ask.read)
  if (!compiled) return { ask, t: 'unknown' }
  if (compiled.spec.serves) return { ask, t: 'unasked', why: `it serves ${compiled.spec.serves === 'file' ? 'a file' : 'bytes'}, which isn't compared` }
  const params = ask.params ?? {}
  const missing = paramsOf(ask.read).filter((p) => !params[p])
  if (missing.length) return { ask, t: 'unasked', why: `it takes ${missing.map((p) => `<${p}>`).join(', ')}: give ${missing.length === 1 ? 'it' : 'them'} in replies.json` }
  const query = compiled.query ? compiled.query.safeParse(ask.query ?? {}) : { success: true as const, data: {} }
  if (!query.success) return { ask, t: 'unasked', why: `its query takes ${query.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ')}: give it in replies.json` }
  const call: CallCtx = { ...ctx, caller: { t: 'tower', id: 'replies', via: 'cli', within: [`${provides}/${ask.read}`] }, cards: unreachable, card: unreachable, cardsSince: unreachable }
  let answer: unknown
  try {
    answer = await started.reads![ask.read]({ params, query: query.data }, call)
  } catch (err) {
    const why = thrownWords(err)
    return { ask, ...(reaches(why) ? { t: 'unasked', why: reaches(why)! } : { t: 'threw', why }) }
  }
  if (isApiError(answer)) return { ask, ...(reaches(answer.message) ? { t: 'unasked', why: reaches(answer.message)! } : { t: 'refused', code: answer.code, message: answer.message }) }
  const checked = compiled.reply.safeParse(answer)
  return checked.success ? { ask, t: 'reply', reply: checked.data } : { ask, t: 'off', why: checked.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ') }
}

const verdict = async (): Promise<RepliesVerdict> => {
  if (!manifest.server) return { mismatch: 'it has no server, so it has no reads to ask' }
  const outcome = await startIn({ ...manifest, server: manifest.server }, dir, ctx)
  if ('unloadable' in outcome) return { unloadable: outcome.unloadable }
  if ('threw' in outcome) return { threw: outcome.threw }
  if ('noStart' in outcome) return { mismatch: outcome.noStart }
  const started = (outcome.started ?? {}) as Started
  const mismatch = mismatchOf(outcome.started, manifest)
  if (mismatch) return { mismatch }
  try {
    const folds = fold(started)
    const replies: Replied[] = []
    for (const ask of asks) replies.push(await reply(started, ask))
    return { replies, folds }
  } finally {
    try {
      if (typeof started.halt === 'function') await started.halt()
    } finally {
      controller.abort()
    }
  }
}

const said = await verdict()
process.stdout.write(`${JSON.stringify(said)}\n`, () => process.exit(0))
