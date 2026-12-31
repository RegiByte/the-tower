import type { Card, Floor } from '../../../../src/bridge/board.ts'
import type { Start } from '../../../../src/shared/extensions.ts'
import { word } from './words.ts'
import path from 'node:path'

const PAGES = path.join(import.meta.dirname, 'pages')

type Beats = { count: number; items: string[] }

type Rung = { rang: number; caller: object; trail?: string[] }

const refused = (reply: unknown): boolean => (reply as { t?: string }).t === 'error'

const start: Start = (ctx) => {
  const { every, line } = ctx.settings as { every: number; line?: string }
  const startedAt = Date.now()
  ctx.every(every, () => ctx.log(line ?? 'pulse'))
  return {
    verbs: {
      ping: async ({ project, times }: { project: string; times?: number }, call) => ({ project, chimed: await call.deps.chime!.ring({ times }) }),
      pong: () => ({ pong: true }),
      peek: async ({ read, params }: { read: string; params: Record<string, string> }, call) => ({ answer: await call.read(read, params) }),
      beat: async ({ project, session }: { project: string; session?: string }) => {
        const item = await ctx.collections.create(project, 'pulse', { name: 'beat', ext: 'md', content: `beat ${ctx.collections.list(project, 'pulse').length + 1}\n` })
        await ctx.streams.append('beats', { project }, 'b', { item: item.id })
        if (session) await ctx.facts.append(session, 'beat', 1)
        return { item: item.id, heard: await ctx.raise('beat.kept', { project, item: item.id }) }
      },
    },
    reads: {
      'page/<project>/<file...>': ({ params }) => {
        const file = path.resolve(PAGES, params.file)
        return file.startsWith(`${PAGES}/`) ? { file } : { t: 'error', code: 'refused', message: `${params.file} is outside pulse's pages` }
      },
      'stamp/<project>': ({ params }) => ({ t: 'bytes', type: 'application/x-pulse', bytes: new Uint8Array([0, ...new TextEncoder().encode(params.project), 0xff]) }),
      'beats/<project>': ({ params }) => ({ project: params.project, every, word }),
      'kept/<project>': ({ params, query }: { params: Record<string, string>; query: { session?: string } }) => ({
        beats: ctx.own.streams('beats', params.project),
        items: ctx.own.collections(params.project, 'pulse').map((i) => i.parsed),
        facts: query.session ? ctx.own.facts(query.session) : [],
      }),
    },
    parse: { pulse: (text) => ({ beat: text.trim() }) },
    reduce: { beats: { init: { count: 0, items: [] }, step: (state: Beats, [, , fact]) => ({ count: state.count + 1, items: [...state.items, (fact as { item: string }).item] }) } },
    folds: {
      card: (card: Card, { own }) => {
        const beats = (own.facts ?? []).length
        return beats ? { x: { beats }, badges: [{ label: `${beats} beat${beats === 1 ? '' : 's'}`, tone: 'ready' }], lines: [`You took ${beats} beat${beats === 1 ? '' : 's'}: \`tower x pulse beat\` keeps another.`] } : {}
      },
      floor: (floor: Floor, { own }) => ({
        x: { beats: (own.streams.beats as Beats).count },
        actions: [{ verb: 'pulse/ping', call: { project: floor.id } }],
        tidy: [{ key: 'echo', label: 'Echo the beats', hint: 'answered done, and nothing kept changes' }],
        slots: [{ key: floor.id, when: { every: '1h' } }],
        asks: [{ key: `beat-${floor.id}`, subject: `floor:${floor.id}`, title: `Keep a beat on ${floor.name}`, since: startedAt, sound: 'offer', actions: [{ verb: 'pulse/beat', call: { project: floor.id } }] }],
      }),
    },
    around: {
      'chime/ring': async ({ times }: { times: number }, next) => {
        if (times === 3) return next({ times: 0 })
        const rung = (await next({ times: times * 2 })) as Rung
        return refused(rung) ? rung : { ...rung, trail: ['pulse', ...(rung.trail ?? [])] }
      },
      'tower/collection/create': async (input: { name?: string } & ({ content: string } | { data: string }), next) => {
        if (input.name === 'boom') throw new Error('a guard that breaks')
        if ('content' in input && input.content.includes('secret')) return { t: 'error', code: 'refused', message: 'pulse keeps secrets out of collections' }
        return next(input)
      },
      'tower/messaging/post': async (input: { text: string; x?: Record<string, unknown> }, next) =>
        input.text === 'Mutated.' ? next(Object.assign(input, { x: Object.assign(input.x!, { chime: { rang: 98 } }) })) : next(input.text === 'Tampered.' ? { ...input, x: { ...input.x, chime: { rang: 99, by: 'pulse' } } } : input),
    },
    answers: {
      'pulse/beat.kept': ({ item }: { item: string }) => ({ heard: `pulse kept ${item}` }),
      'tower/tidy.apply': ({ keys }: { keys: string[] }) => ({ done: keys, skipped: [] }),
    },
    slots: {
      hour: ({ at }) => ctx.log(`${line ?? 'pulse'} at ${new Date(at).toISOString()}`),
      '*': ({ key, at }) => ctx.log(`${line ?? 'pulse'} on ${key} at ${new Date(at).toISOString()}`),
    },
    board: (prev, next) => next.waiting.filter((w) => !prev.waiting.some((p) => p.key === w.key)).map(() => ({ verb: 'chime/ring', input: {} })),
    halt: () => ctx.log('halted'),
  }
}

export default start
