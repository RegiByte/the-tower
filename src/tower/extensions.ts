/**
 * The extensions in the tower's system (decision `extensions`): one braided resource per accepted extension, `x:<cap>`,
 * started after the core and what it requires, and reconciled whenever the config changes. A resource is memoized by a
 * hash of what it starts from, so an extension the edit leaves unchanged keeps running and a changed one restarts with
 * its dependents. An extension's folder is read when the tower starts, when its own config entry changes and when it is
 * restarted on request, and at no other reconcile: a folder changed on disk is shown, not loaded. `core:extensions`
 * holds what the board and `GET /extensions` show of them (the registry, recomputed
 * after each reconcile and as calls find problems, and the resources it was computed over) and what runs now, which
 * the dispatch reaches each extension's verbs and reads through (`calls.ts`).
 */
import { buildTopology, defineResource, reconcileSystem, toMermaid, topologicalSort, type Resource, type StartedResource, type StartedSystem, type SystemConfig } from 'braided'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { contributedRenderers, mismatchOf, NO_EXTENSIONS, registry, withFoldProblems, resolve, settingsOn, withProblem, withRendererLayouts, type Accepted, type CompiledField, type Found, type Outcome, type Refusal, type Registry, type Resolved } from '../bridge/extensions.ts'
import { BadgeShape, type Folder, type FoldProblem, type OwnAt, type SubjectDecl } from '../bridge/folds.ts'
import { z } from 'zod'
import { discover, folderStamp } from '../extensions.ts'
import { skillsIn } from '../skills.ts'
import { escapesIn, escapeWords, type OutsideError } from '../inside.ts'
import type { Skill } from '../shared/skills.ts'
import { claimOf, type Claim } from '../messaging/subjects.ts'
import { blockRulings } from '../messaging/blocks.ts'
import { importFresh } from '../fresh-imports.ts'
import { rendererRegions } from '../renderers.ts'
import '../lent-modules.ts'
import { runProcess } from '../run.ts'
import { extensionCachePath } from '../shared/paths.ts'
import { API_VERSION, apiError, COMPOSITES, isApiError, type ApiError } from '../shared/api.ts'
import { stateName } from '../shared/extension-words.ts'
import {
  nestedIn,
  qualifiedOf,
  stampOf,
  type CallCtx,
  type Caller,
  type Client,
  type ExtensionProblem,
  type ExtensionView,
  type Fold,
  type FoldCtx,
  type LaunchRequest,
  type Manifest,
  type ProblemLane,
  type Slot,
  type Start,
  type Started,
  type SubjectViews,
  type StartCtx,
  type StreamFact,
} from '../shared/extensions.ts'
import { wordsOf, type Word } from '../shared/cli-words.ts'
import { ConfigError, runtimeCommands, type Config, type Runtime } from '../shared/model.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { asError } from '../shared/thrown.ts'
import type { DispatchResource } from './dispatch.ts'
import type { HttpResource } from './http.ts'
import { PUBLISH_DEBOUNCE_MS, type PublisherResource } from './publisher.ts'
import type { ConfigResource, SystemResource, TowerResources, TowerSystem } from './spine.ts'
import type { PastTally } from '../bridge/streams.ts'
import { storesOf } from './stores.ts'
import { boardCaller, runBoardTrigger } from './triggers.ts'
import { offOn } from '../bridge/stores.ts'
import { readPastProblem } from '../bridge/own-facts.ts'
import { readingStreams, streamLimitsStep, type LimitFacts } from '../bridge/rate-limits.ts'

/** The resources as braided orders them, read from their dependencies alone: nothing needs to run. */
const topologyOf = (resources: SystemConfig): Reads['extensions']['topology'] => {
  const nodes = resources as Record<string, Resource>
  const topology = buildTopology(nodes, topologicalSort(nodes))
  return { ...topology, mermaid: toMermaid(topology) }
}

/** Each verb a core composite calls through the dispatch, with the composites that call it. */
const compositesByVerb: Record<string, string[]> = Object.fromEntries(
  [...new Set(Object.values(COMPOSITES).flat())].sort().map((verb) => [verb, Object.keys(COMPOSITES).filter((composite) => COMPOSITES[composite].includes(verb))]),
)

/** A started extension, as its resource holds it: its manifest, and its handlers, each run with a ctx for its caller. */
export type Instance = {
  manifest: Manifest
  /** Set once its halt begins: a new call then waits for, or answers that it is restarting; the calls under way end first. */
  halting: boolean
  verb(name: string, input: unknown, caller: Caller): unknown
  read(name: string, req: { params: Record<string, string>; query: unknown }, caller: Caller): unknown
  /** Its folds by subject kind, and what each gets as `own` at a subject. */
  folds: Record<string, Fold>
  /** Per own subject kind claiming links, what a read of messages says of its keys. */
  views: Record<string, SubjectViews>
  foldOwn(at: OwnAt): FoldCtx['own']
  /** Logs one of its facts on a session through the host, its value already checked, `by` who wrote it: what a writable fact's door does. */
  writeFact(session: string, name: string, value: unknown, by: string): Promise<void>
  /** Each of its stream folds stopped before a fact its step threw on, and why. */
  threw(): { stream: string; project?: string; message: string }[]
  /** The facts each of its stream folds read past, by code: unknown to its manifest, or off its schema. */
  readPast(): ({ stream: string; project?: string; code: string } & PastTally)[]
  /** Its link around `target`, a qualified verb or hook. */
  link(target: string, input: unknown, next: (input: unknown) => Promise<unknown>, caller: Caller): unknown
  /** Its answer to `hook`, qualified. */
  answer(hook: string, payload: unknown, caller: Caller): unknown
  /** Fires a slot of its manifest's: the handler's calls are made as `caller`. */
  slot(name: string, slot: Slot, caller: Caller): Promise<void>
  /** Its launch contributor, called with the ctx of the request's floor, when its manifest says `spawn.launch`. */
  launch?(request: LaunchRequest): Promise<unknown>
  halt(): Promise<void>
}

/** An extension's launch contributor on a floor it is on, as a launch calls it. */
export type Launcher = { id: string; cap: string; fields: Map<string, CompiledField>; launch(request: LaunchRequest): Promise<unknown> }

/** A capability as a call finds it: provided by nobody, provided and not running, being started or restarted, or running. */
export type Live = { t: 'none' } | { t: 'down'; why: string } | { t: 'moving'; why: 'starting' | 'restarting' } | { t: 'up'; a: Accepted; instance: Instance }

/**
 * What the registry is computed over, and what runs: the latest resolve, how each start went (`at`, when), the resources and their instances.
 * `read`: the folder of each extension that has run and its stamp (`folderStamp`) when the tower last read it, by id.
 */
type Held = { resolved: Resolved; outcomes: Map<string, Outcome>; at: number; resources: SystemConfig; system: Record<string, unknown>; read: Map<string, { dir: string; stamp: string }> }

const NO_RESOLVED: Resolved = { order: [], accepted: new Map(), refused: new Map() }

/** The resource an extension's capability is started as. */
export const resourceOf = (cap: string) => `x:${cap}`

/**
 * The manifests whose stored facts the core folds: every one resolved, started or not, but one refused as `invalid`,
 * whose declarations can't be trusted.
 */
const declaredBy = (resolved: Resolved): Manifest[] => [
  ...[...resolved.accepted.values()].map((a) => a.manifest),
  ...[...resolved.refused.values()].flatMap((r) => (r.manifest && !r.problems.some((p) => p.code === 'invalid') ? [r.manifest] : [])),
]

export const extensions = defineResource({
  dependencies: ['core:system'],
  start: ({ 'core:system': live }: { 'core:system': SystemResource }) => {
    let held: Held = { resolved: NO_RESOLVED, outcomes: new Map(), at: 0, resources: {}, system: {}, read: new Map() }
    /** The core's fold of each stream of rate-limit readings the resolved manifests declare, by folder, with the extension and stream it was declared by. */
    const readingFolds = new Map<string, { fold: ReturnType<SystemResource['foldStream']>; id: string; stream: string }>()
    /** Folds what the manifests now declare, and stops folding what they no longer do. */
    const foldReadings = (resolved: Resolved) => {
      const streams = readingStreams(declaredBy(resolved))
      for (const [folder, { fold }] of readingFolds) {
        if (streams.some((s) => s.folder === folder)) continue
        fold.stop()
        readingFolds.delete(folder)
      }
      for (const { folder, id, stream, reading, readsPast } of streams) {
        if (readingFolds.has(folder)) continue
        const step = (state: unknown, [at, code, fact]: StreamFact) => {
          const read = reading(code, fact)
          return read ? streamLimitsStep(state as LimitFacts[], at, read) : state
        }
        readingFolds.set(folder, { fold: live.foldStream({ stream: folder, scope: 'system', init: [], step, readsPast, label: 'tower/rate-limits' }), id, stream })
      }
    }
    /** The capabilities the reconcile under way starts or restarts. */
    let moving = new Set<string>()
    /** The problems calls found, by extension id, newest first: kept until the extension starts again. */
    let calls = new Map<string, ExtensionProblem[]>()
    /** The extensions whose undeclared members were said since they last started: each is said once. */
    const undeclaredSaid = new Set<string>()
    let shown: Registry = NO_EXTENSIONS
    /** The problems the latest board's folds found, by extension id: each dated by the first build of a run that found it. */
    let folded = new Map<string, ExtensionProblem[]>()
    const listeners = new Set<() => void>()
    /** The extension providing `cap` as the tower holds it now, running or restarting. */
    const providerOf = (cap: string): Accepted | undefined => [...held.resolved.accepted.values()].find((a) => a.provides === cap)
    /** The running extensions, in resolved order, each with its instance. */
    const running = () =>
      held.resolved.order.flatMap((id) => {
        const a = held.resolved.accepted.get(id)!
        const instance = held.system[resourceOf(a.provides)] as Instance | undefined
        const started = shown.extensions.find((e) => e.id === id)?.state === 'started'
        return instance && started && !instance.halting && !moving.has(a.provides) ? [{ a, instance }] : []
      })
    /** Every extension as the board shows it: the latest board's fold problems before the registry's, ordered by level and cut again. */
    const views = (): ExtensionView[] => shown.extensions.map((e) => (folded.has(e.id) ? withFoldProblems(e, folded.get(e.id)!) : e))
    /** What runs a reconcile now, behind any under way: the extensions' runner, once it runs. */
    let settler: (() => Promise<void>) | undefined
    /** What restarts an extension: the extensions' runner, once it runs. */
    let restarter: ((id: string) => Promise<ExtensionView | undefined>) | undefined
    /** The extensions of the capabilities moving that run now: they are restarting. */
    const restarting = () =>
      new Set([...held.resolved.accepted.values()].filter((a) => moving.has(a.provides) && held.system[resourceOf(a.provides)]).map((a) => a.id))
    /** The extensions, each marked when its folder changed on disk since it was read: a folder gone counts as changed. */
    const onDisk = (extensions: ExtensionView[]): ExtensionView[] =>
      extensions.map(({ changedOnDisk: _, ...e }) => {
        const read = held.read.get(e.id)
        return read && folderStamp(read.dir) !== read.stamp ? { ...e, changedOnDisk: true } : e
      })
    const changed = () => {
      const now = registry(held.resolved, held.outcomes, held.at, calls, restarting())
      shown = { ...now, extensions: onDisk(now.extensions) }
      for (const listener of listeners) listener()
    }
    const record = (id: string, problem: Omit<ExtensionProblem, 'count'>) => {
      calls = new Map(calls).set(id, withProblem(calls.get(id) ?? [], problem))
      changed()
    }
    /** Whether `target` of `a`'s folder stays inside it by every link; each link that leads out is a problem of `a` at `key`. */
    const contained = (a: Accepted, target: string, key: string): boolean => {
      const escapes = escapesIn(a.dir, target)
      for (const escape of escapes) record(a.id, { lane: 'launch', level: 'error', code: 'invalid', message: escapeWords(escape, a.dir), at: Date.now(), path: key })
      return !escapes.length
    }
    return {
      registry: () => shown,
      /** What `GET /extensions` reads beside the board: every extension as it stands, and the tower's resources as braided orders them. */
      read: (): Omit<Reads['extensions'], 'extensions'> & { extensions: ExtensionView[] } => ({
        extensions: onDisk(views()),
        topology: topologyOf(held.resources),
        chains: shown.chains,
        answers: shown.answers,
        composites: compositesByVerb,
        launchers: shown.launchers,
      }),
      /** What `tower x` can call of an extension: none of one refused. */
      words: (id: string): Word[] => {
        const accepted = [...held.resolved.accepted.values()].find((a) => a.id === id)
        return accepted ? wordsOf(accepted.manifest) : []
      },
      /** The running extensions that fold, as the fold pass reads them. */
      folders: (): Folder[] => {
        const all = running()
        const verbsOf = (cap: string) => new Set(Object.keys(all.find(({ a }) => a.provides === cap)?.a.manifest.verbs ?? {}))
        return all
          .filter(({ instance }) => Object.keys(instance.folds).length)
          .map(({ a, instance }) => ({
            id: a.id,
            cap: a.provides,
            requires: a.requires,
            wants: a.wants,
            off: a.off,
            specs: a.folds,
            folds: instance.folds,
            commands: Object.keys(a.manifest.commands ?? {}),
            verbs: new Map([a.provides, ...a.requires, ...a.wants].map((cap) => [cap, verbsOf(cap)])),
            settings: (project) => (project === undefined ? a.settings : (a.floorSettings[project] ?? a.settings)),
            own: instance.foldOwn,
          }))
      },
      /** Each stream of rate-limit readings the resolved manifests declare, folded per command, whether its extension runs or not. */
      readings: (): LimitFacts[] => [...readingFolds.values()].flatMap(({ fold }) => fold.state() as LimitFacts[]),
      /** Stops folding the readings. */
      stop: () => {
        for (const { fold } of readingFolds.values()) fold.stop()
        readingFolds.clear()
      },
      /** The running extensions' launch contributors on a floor where each is on, in resolved order. */
      launchers: (project: string): Launcher[] =>
        running().flatMap(({ a, instance }) =>
          instance.launch && !a.off.includes(project) ? [{ id: a.id, cap: a.provides, fields: a.fields, launch: instance.launch }] : [],
        ),
      /**
       * The plugin folders the running extensions on a floor have a session of `runtime` load, in resolved order. One a
       * link leads out of since its extension was read is a problem of the extension, and loads nothing.
       */
      plugins: (project: string, runtime: Runtime): string[] =>
        running().flatMap(({ a }) => {
          const dir = a.manifest.runtimes?.[runtime]?.plugins
          if (dir === undefined || a.off.includes(project)) return []
          return contained(a, path.join(a.dir, dir), `runtimes.${runtime}.plugins`) ? [path.join(a.dir, dir)] : []
        }),
      /**
       * The skills the running extensions on a floor give its sessions, in resolved order, read from their folders as they
       * are now. One broken since its extension was read is a problem of the extension, and a folder a link leads out
       * of gives none.
       */
      skills: (project: string): Skill[] =>
        running().flatMap(({ a }) => {
          const dir = a.manifest.skills
          if (dir === undefined || a.off.includes(project) || !contained(a, path.join(a.dir, dir), 'skills')) return []
          const { skills, lacks } = skillsIn(path.join(a.dir, dir))
          for (const message of lacks) if (!a.problems.some((p) => p.message === message)) record(a.id, { lane: 'launch', level: 'warn', code: 'invalid', message, at: Date.now(), path: 'skills' })
          return skills.map((s) => ({ cap: a.provides, ...s }))
        }),
      providerOf,
      /**
       * Why a message's extension data written by `caller` is refused, by the rule of `messaging/blocks.ts`, or
       * `undefined` when it may be written: a warning the rule gives instead is recorded as its writer's problem.
       */
      messageBlocks: (x: Record<string, unknown>, caller: Caller): ApiError | undefined => {
        const rulings = blockRulings(x, caller.as, providerOf)
        for (const r of rulings) if (r.t === 'warned') record(r.id, { lane: laneAt(r.path), level: 'warn', code: 'invalid', message: r.message, path: r.path, at: Date.now() })
        for (const r of rulings) {
          const link = r.t === 'refused' && r.link && providerOf(r.link.cap)
          if (link && r.t === 'refused') record(link.id, { lane: 'around', level: 'error', code: 'invalid', message: r.error.message, path: r.link!.path, at: Date.now() })
        }
        return rulings.find((r) => r.t === 'refused')?.error
      },
      /** The URLs the running extensions' own subject kinds claim, in resolved order. */
      claims: (): Claim[] =>
        running().flatMap(({ a }) =>
          Object.entries(a.manifest.subjects ?? {}).flatMap(([kind, decl]) => (decl.links ?? []).map((link) => claimOf(`${a.provides}.${kind}`, decl.in, link))),
        ),
      /**
       * What the running extension owning `kind` says of these keys through its `views`: none when it runs no view for the
       * kind, or its view throws, which costs only the badges of that read and is recorded as its problem.
       */
      views: (kind: string, keys: string[]): ReturnType<SubjectViews> | undefined => {
        const cap = kind.slice(0, kind.indexOf('.'))
        const found = running().find(({ a }) => a.provides === cap)
        const view = found?.instance.views[kind.slice(cap.length + 1)]
        if (!found || !view) return undefined
        const path = `subjects.${kind.slice(cap.length + 1)}`
        let said: unknown
        try {
          said = view(keys)
        } catch (err) {
          record(found.a.id, { lane: 'fold', level: 'error', code: 'threw', message: (err as Error).message, path, at: Date.now() })
          return undefined
        }
        const shaped = ViewsShape.safeParse(said)
        if (shaped.success) return shaped.data
        record(found.a.id, { lane: 'fold', level: 'error', code: 'invalid', message: `its views answered off their shape: ${z.prettifyError(shaped.error)}`, path, at: Date.now() })
        return undefined
      },
      /** Where each running extension's own subject kinds sit, by kind, `<cap>.<kind>`. */
      subjects: (): Map<string, SubjectDecl> =>
        new Map(running().flatMap(({ a }) => Object.entries(a.manifest.subjects ?? {}).map(([kind, decl]) => [`${a.provides}.${kind}`, decl] as const))),
      /**
       * Every extension as the board shows it once a build's folds found `problems` (`now`, when), with each stream fold
       * stopped by a throwing step, the core's fold of its rate-limit readings too: a problem found by the build before
       * keeps its date, and none of it notifies a change.
       */
      folded: (problems: FoldProblem[], now: number): ExtensionView[] => {
        const reduces = running().flatMap(({ a, instance }) =>
          [
            ...instance.threw().map(({ stream, project, message }): FoldProblem => ({ id: a.id, problem: { lane: 'fold', level: 'error', code: 'threw', message: project ? `on ${project}, ${message}` : message, path: `streams.${stream}` } })),
            ...instance.readPast().map(({ stream, project, code, ...tally }): FoldProblem => ({ id: a.id, problem: readPastProblem(stream, project, code, tally) })),
          ],
        )
        const limits = [...readingFolds.values()].flatMap(({ fold, id, stream }) =>
          fold.threw().map(({ message }): FoldProblem => ({ id, problem: { lane: 'fold', level: 'error', code: 'threw', message: `the tower's rate limits from it stopped: ${message}. The step is the tower's own, so this is a tower bug to report`, path: `streams.${stream}` } })),
        )
        const same = (p: ExtensionProblem, q: FoldProblem['problem']) => p.code === q.code && p.path === q.path && p.subject === q.subject && (p.code === 'slow' || p.message === q.message)
        folded = new Map(
          [...Map.groupBy([...problems, ...reduces, ...limits], (p) => p.id)].map(([id, found]) => [
            id,
            found.map(({ problem }) => ({ ...problem, at: folded.get(id)?.find((p) => same(p, problem))?.at ?? now, count: 1 })),
          ]),
        )
        return views()
      },
      /** The capabilities a reconcile is about to start or restart: until the next `set`, a call to one is unavailable. */
      moving: (caps: Set<string>) => {
        moving = caps
        changed()
      },
      /** Marks again each extension whose folder changed on disk since it was read, telling the listeners when a mark moved. */
      recheck: () => {
        const extensions = onDisk(shown.extensions)
        if (extensions.every((e, i) => e.changedOnDisk === shown.extensions[i]!.changedOnDisk)) return
        shown = { ...shown, extensions }
        for (const listener of listeners) listener()
      },
      /** The extensions' runner reconciles through `settle`. */
      settleWith: (settle: () => Promise<void>) => void (settler = settle),
      /**
       * Resolves once the extensions run what the config says now: a config written since the last reconcile is
       * reconciled at once, and any reconcile under way, its restarts included, ends first.
       */
      settled: (): Promise<void> => settler?.() ?? Promise.resolve(),
      /** The extensions' runner restarts an extension through `restart`. */
      restartWith: (restart: (id: string) => Promise<ExtensionView | undefined>) => void (restarter = restart),
      /**
       * Reads extension `id`'s folder again and restarts it, its dependents with it, the other extensions left as they
       * were loaded: its state once that reconcile ends;
       * `undefined` when the tower finds no extension `id`.
       */
      restart: (id: string): Promise<ExtensionView | undefined> => {
        if (!restarter) throw new Error('the extensions are not running yet')
        return restarter(id)
      },
      /** What a reconcile ended with; the call problems of the extensions it `started` are dropped. */
      set: (next: Held, started: string[]) => {
        held = next
        foldReadings(next.resolved)
        moving = new Set()
        calls = new Map([...calls].filter(([id]) => !started.includes(id)))
        for (const id of started) undeclaredSaid.delete(id)
        changed()
      },
      /** The extensions the latest reconcile accepted: what `/schema` lists. */
      accepted: (): Accepted[] => [...held.resolved.accepted.values()],
      /** The extensions the latest reconcile refused, skipped or found off. */
      refused: (): Refusal[] => [...held.resolved.refused.values()],
      /** A capability as a call finds it now. */
      live: (cap: string): Live => {
        const instance = held.system[resourceOf(cap)] as Instance | undefined
        if (moving.has(cap) || instance?.halting) return { t: 'moving', why: instance ? 'restarting' : 'starting' }
        const a = [...held.resolved.accepted.values()].find((accepted) => accepted.provides === cap)
        if (a && instance) return { t: 'up', a, instance }
        const view = shown.extensions.find((e) => e.provides === cap)
        return view ? { t: 'down', why: stateName(view) } : { t: 'none' }
      },
      /** Every extension that runs now, and isn't halting. */
      running: (): { a: Accepted; instance: Instance }[] => running(),
      /** A problem a call found in extension `id`. */
      problem: record,
      /**
       * A contributed item of the extension providing `cap`, in `collection`, that a link takes outside its folder: a
       * problem of that extension, said once, since the board's builds meet it each time they list the collection.
       */
      itemOutside: (cap: string, collection: string, err: OutsideError) => {
        const a = [...held.resolved.accepted.values()].find((x) => x.provides === cap)
        if (!a || calls.get(a.id)?.some((p) => p.message === err.message)) return
        record(a.id, { lane: 'read', level: 'error', code: 'invalid', message: err.message, at: Date.now(), path: `items.${collection}` })
      },
      /**
       * Members a fact the extension providing `cap` appended to `stream` holds that its code's schema doesn't name: one
       * note, naming those of the first such append, said once until it restarts, since every append may hold them and
       * the problems shown are few. The schema is open, so the fact was written; naming a member reserves its type
       * before another implementation types it otherwise.
       */
      undeclared: (cap: string, stream: string, code: string, members: string[]) => {
        const a = [...held.resolved.accepted.values()].find((x) => x.provides === cap)
        if (!a || undeclaredSaid.has(a.id)) return
        undeclaredSaid.add(a.id)
        const named = members.length === 1 ? members[0] : `${members.slice(0, -1).join(', ')} and ${members.at(-1)}`
        const message = `writes ${named} in ${stream} ${code}, which its schema doesn't declare: declare ${members.length === 1 ? 'it' : 'them'}, so each type is fixed before another implementation of ${cap} gives it another. Said for its first such fact only, until it restarts`
        record(a.id, { lane: 'load', level: 'info', code: 'contract', message, at: Date.now(), path: `streams.${stream}.facts.${code}.schema` })
      },
      /** Calls `listener` after each `set` and each problem, until the returned function is called. */
      onChange: (listener: () => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      },
    }
  },
  halt: ({ stop }) => stop(),
})
export type ExtensionsResource = StartedResource<typeof extensions>

/** What an extension's `views` may answer: per key, its name and its badges, as a fold's part shapes badges. */
const ViewsShape = z.record(z.string(), z.strictObject({ name: z.string().min(1).optional(), badges: z.array(BadgeShape).optional() }))

/** How long a command `ctx.run` runs may take when it names no timeout. */
const RUN_MS = 60_000

/** How long `start` may take before the extension counts as failed, and a launch contributor before it counts as thrown. */
export const SETTLE_MS = 10_000

/** How long a halt waits for the calls an instance is answering to end before it halts the instance under them. */
const DRAIN_MS = 10_000

/** `start` returned something other than what the manifest declares. */
export class MismatchError extends Error {}

/** Something an extension was asked to do didn't settle in time: `ms`, how long it had. */
export class UnsettledError extends Error {
  readonly ms: number

  constructor(what: string, ms: number) {
    super(`${what} didn't settle within ${ms / 1000} s`)
    this.ms = ms
  }
}

/** The folds its manifest projects, by kind: each projection's part, which a board's fold reads with what it leaves out. */
const projectedFolds = (a: Accepted): Record<string, Fold> =>
  Object.fromEntries([...a.folds].flatMap(([kind, compiled]) => (compiled.projected ? [[kind, ((card, ctx) => compiled.projected!(card, ctx).part) satisfies Fold]] : [])))

/**
 * The extension's `start`: its server module's default export, imported afresh for each hash with every module it
 * imports inside its folder; none without a server.
 */
const startOf = async (a: Accepted, hash: string): Promise<Start> => {
  if (!a.manifest.server) return () => ({})
  const module = await importFresh(a.dir, a.manifest.server, hash)
  if (typeof module.default !== 'function') throw new MismatchError(`${a.manifest.server} has no default export: its start`)
  return module.default as Start
}

/**
 * `promise`, or a rejection saying `what` didn't settle once `ms` pass first; what it settles to after that goes to
 * `late`, and a throw after that to the tower's log.
 */
export const within = <T>(what: string, ms: number, promise: Promise<T>, late: (value: T) => void): Promise<T> =>
  new Promise((done, fail) => {
    let over = false
    const timer = setTimeout(() => {
      over = true
      fail(new UnsettledError(what, ms))
    }, ms)
    promise.then(
      (value) => (clearTimeout(timer), over ? late(value) : done(value)),
      (err) => (clearTimeout(timer), over ? console.error(`a ${what} past its time threw:`, err) : fail(err)),
    )
  })

type Deps = {
  'core:config': ConfigResource
  'core:publisher': PublisherResource
  'core:dispatch': DispatchResource
  'core:http': HttpResource
  'core:extensions': ExtensionsResource
  'core:system': SystemResource
} & Record<string, unknown>

/** What every extension starts after: the core's pieces its ctx reaches, the dispatch its calls go through, and the server its core reads are read from. */
const CORE_DEPS = ['core:config', 'core:system', 'core:publisher', 'core:dispatch', 'core:http', 'core:extensions']

/** A capability's verbs and reads as functions over `call` and `read`, named as its provider's manifest names them. */
const clientOf = (cap: string, manifest: Manifest, call: StartCtx['call'], read: StartCtx['read']): Client =>
  Object.assign(Object.fromEntries(Object.keys(manifest.verbs ?? {}).map((verb) => [verb, (input?: unknown) => call(`${cap}/${verb}`, input)])), {
    read: Object.fromEntries(Object.keys(manifest.reads ?? {}).map((name) => [name, (params?: Record<string, string>, query?: Record<string, string>) => read(`${cap}/${name}`, params, query)])),
  }) as Client

/**
 * Starts an extension: its ctx built, its `start` called and checked; what ctx opened is cleared at halt, or as a start
 * fails. Its instance answers each call with a ctx of its own, whose calls carry that call's caller one step deeper.
 */
async function startExtension(a: Accepted, hash: string, deps: Deps): Promise<Instance> {
  const { 'core:config': config, 'core:publisher': publisher, 'core:dispatch': dispatch, 'core:http': http, 'core:extensions': holder, 'core:system': live } = deps
  const controller = new AbortController()
  const timers = new Set<NodeJS.Timeout>()
  const on = (project: string) => !offOn(config.read(), project, a.chain)
  const stores = storesOf(a, config, live, on, () => holder.registry().stores, holder.itemOutside, holder.undeclared)
  let unheard = () => {}
  const dispose = () => {
    unheard()
    for (const timer of timers) clearInterval(timer)
    timers.clear()
    stores.stop()
    controller.abort()
  }
  const log = (message: string) => console.log(`${a.id}: ${message}`)
  /** The manifests of what it requires, and of what it wants that started (one that failed is no dependency): what `ctx.deps` is made from. */
  const providers = new Map([...a.requires, ...a.wants].flatMap((cap) => {
    const provider = deps[resourceOf(cap)] as Instance | undefined
    return provider ? [[cap, provider.manifest] as const] : []
  }))

  /**
   * A qualified name it may call or read: the core's, its own, or one of a capability it declares and that runs.
   * Messaging's (`messaging/post`) are the core's, which serves them by those names.
   */
  const reachable = (name: string): { cap: string; name: string } | ApiError => {
    const q = qualifiedOf(name)
    if (!q) return apiError('invalid', `"${name}" is no qualified name: <capability>/<name>, the core's tower/<name>`)
    if (q.cap === 'messaging') return { cap: 'tower', name }
    if (q.cap === 'tower' || q.cap === a.provides || providers.has(q.cap)) return q
    if (Object.hasOwn(a.manifest.wants ?? {}, q.cap)) return apiError('unavailable', `${a.id} wants ${q.cap}, which doesn't run now: ctx.deps.${q.cap} is undefined`)
    return apiError('refused', `${a.id} reaches ${name} without declaring ${q.cap}: declare requires.${q.cap}, or wants.${q.cap}, in its manifest`)
  }

  /** A call of a deprecated verb or read counts against the extension that makes it, as a warning. */
  const noteDeprecated = (q: { cap: string; name: string }, lane: ProblemLane) => {
    const deprecated = q.cap === 'tower' ? undefined : dispatch.deprecationOf(q.cap, q.name)
    if (!deprecated) return
    const message = `${a.provides} calls ${q.cap}/${q.name}, deprecated since ${q.cap} ${deprecated.since}${deprecated.use ? `: use ${deprecated.use}` : ''}`
    holder.problem(a.id, { lane, level: 'warn', code: 'deprecated', message, at: Date.now() })
  }

  /** `caller` for a call its code makes at `at` of its manifest (`verbs.<name>`, `start`): the tower's, never a request's. */
  const runAt = (caller: Caller, at: string): Caller => ({ ...caller, as: { cap: a.provides, at, writer: stampOf(a.id, a.manifest.version) } })

  /** The capability's jobs: always its own, whoever a handler answers, and nested in the caller's `within`. */
  const jobsOf = (within: string[], at: string): StartCtx['jobs'] => {
    const job = async (verb: 'job/start' | 'job/cancel', input: unknown) => {
      const answer = await dispatch.call(`tower/${verb}`, input, runAt({ t: 'extension', id: a.provides, via: 'ctx', within }, at))
      if (isApiError(answer)) throw Object.assign(new Error(answer.message), { code: answer.code })
      return answer
    }
    return {
      start: async (argv, { cwd, env, label }) => ({ id: ((await job('job/start', { argv, cwd, env, label })) as unknown as { id: string }).id }),
      cancel: async (id) => void (await job('job/cancel', { id })),
    }
  }

  /** `call`, `read`, `deps` and `raise` for calls made as `caller`. */
  const callsOf = (caller: Caller): Pick<StartCtx, 'call' | 'read' | 'deps' | 'raise'> => {
    const call: StartCtx['call'] = async (verb, input = {}) => {
      const q = reachable(verb)
      if ('t' in q) return q
      noteDeprecated(q, 'verb')
      return dispatch.call(`${q.cap}/${q.name}`, input, caller)
    }
    const read: StartCtx['read'] = async (name, params = {}, query = {}) => {
      const q = reachable(name)
      if ('t' in q) return q
      noteDeprecated(q, 'read')
      return q.cap === 'tower' ? http.read(q.name, params, query, caller) : dispatch.read(q.cap, q.name, params, query, caller)
    }
    const wanted = Object.keys(a.manifest.wants ?? {}).map((cap): [string, Client | undefined] => [cap, undefined])
    const deps = Object.fromEntries([...wanted, ...[...providers].map(([cap, manifest]): [string, Client] => [cap, clientOf(cap, manifest, call, read)])])
    const raise: StartCtx['raise'] = async (hook, payload) => {
      if (!a.hooks.has(hook)) throw new Error(`${a.provides} has no hook ${hook}: ctx.raise raises its own, by the name its manifest's hooks give it`)
      return dispatch.raise(`${a.provides}/${hook}`, payload, caller)
    }
    return { call, read, deps, raise }
  }

  const ctx: StartCtx = {
    id: a.id,
    provides: a.provides,
    version: a.manifest.version,
    dir: a.dir,
    installationsDir: config.paths.installations,
    cacheDir: extensionCachePath(config.paths, a.provides),
    tower: { version: API_VERSION },
    settings: a.settings,
    settingsOf: (project) => settingsOn(config.read(), a, project),
    on,
    every: (ms, fn) =>
      void timers.add(
        setInterval(() => void Promise.resolve().then(fn).catch((err) => console.error(`${a.id}: every ${ms} ms:`, err)), ms),
      ),
    log,
    signal: controller.signal,
    board: () => publisher.board(),
    run: (argv, { cwd, timeoutMs = RUN_MS, stdin, env }) => runProcess(argv, { cwd, timeoutMs, stdin, env, signal: controller.signal }),
    commands: (runtime) => runtimeCommands(config.read(), runtime),
    runtime: (runtime) => {
      const [{ argv, env }] = runtimeCommands(config.read(), runtime)
      return { argv, env }
    },
    ...callsOf(runAt({ t: 'extension', id: a.provides, via: 'ctx', within: [] }, 'start')),
    jobs: jobsOf([], 'start'),
    ...stores.ctx,
  }
  /** The ctx a handler of `qualified` gets: its caller, and calls made one step deeper. */
  const cards = () => publisher.everyCard(Date.now())
  /** Reads of some cards (`card`, `cardsSince`), sharing what they build from a handler ctx's first read to its last. */
  const cardReadsOnce = () => {
    let reads: ReturnType<PublisherResource['cardsAt']> | undefined
    const once = () => (reads ??= publisher.cardsAt(Date.now()))
    return { card: (session: string) => once().card(session), cardsSince: (at: number) => once().cardsSince(at) }
  }
  const handlerCtx = (caller: Caller, qualified: string, at: string): CallCtx => ({ ...ctx, caller, cards, ...cardReadsOnce(), ...callsOf(runAt(nestedIn(caller, qualified), at)), jobs: jobsOf(nestedIn(caller, qualified).within, at) })
  /** The calls its handlers are answering: a halt lets them end before it halts what they use. */
  const answering = new Set<Promise<unknown>>()
  const tracked = (handle: () => unknown): Promise<unknown> => {
    const call = Promise.resolve().then(handle)
    answering.add(call)
    void call.then(
      () => answering.delete(call),
      () => answering.delete(call),
    )
    return call
  }
  /** Resolves once every call under way ended, or `DRAIN_MS` passed, said in the tower's log. */
  const drained = async () => {
    if (!answering.size) return
    const left = await within('drain', DRAIN_MS, Promise.allSettled([...answering]).then(() => 0), () => {}).catch(() => answering.size)
    if (left) console.error(`${a.id}: halted with ${left} call(s) still running after ${DRAIN_MS / 1000} s`)
  }
  /** What a start returned, halted: it started something, and won't run. */
  const haltLate = (started: Started) =>
    void Promise.resolve()
      .then(() => (typeof started?.halt === 'function' ? started.halt() : undefined))
      .catch((err) => console.error(`${a.id}: halt:`, err))
  try {
    const start = await startOf(a, hash)
    const started = await within('start', SETTLE_MS, Promise.resolve().then(() => start(ctx)), haltLate)
    const mismatch = mismatchOf(started, a.manifest)
    if (mismatch) {
      haltLate(started)
      throw new MismatchError(mismatch)
    }
    stores.attach(started)
    if (started.board) {
      unheard = publisher.onBoard(
        runBoardTrigger(started.board, {
          off: () => {
            const now = config.read()
            return new Set(Object.keys(now.projects).filter((project) => offOn(now, project, a.chain)))
          },
          call: callsOf(runAt(boardCaller(a.provides), 'triggers.board')).call,
          problem: (problem) => holder.problem(a.id, { ...problem, lane: 'trigger', at: Date.now(), path: 'triggers.board' }),
        }),
      )
    }
    const instance: Instance = {
      manifest: a.manifest,
      halting: false,
      folds: { ...projectedFolds(a), ...started.folds },
      views: started.views ?? {},
      foldOwn: stores.foldOwn,
      writeFact: stores.writeFact,
      threw: stores.threw,
      readPast: stores.readPast,
      ...(started.launch && {
        launch: (request: LaunchRequest) =>
          tracked(() => within(
            'launch',
            SETTLE_MS,
            Promise.resolve().then(() =>
              started.launch!(request, { settings: ctx.settingsOf(request.project), read: ctx.read, collections: { list: ctx.collections.list, read: ctx.collections.read } }),
            ),
            () => {},
          )),
      }),
      verb: (name, input, caller) => tracked(() => started.verbs![name](input, handlerCtx(caller, `${a.provides}/${name}`, `verbs.${name}`))),
      read: (name, req, caller) => tracked(() => started.reads![name](req, handlerCtx(caller, `${a.provides}/${name}`, `reads.${name}`))),
      link: (target, input, next, caller) => tracked(() => started.around![target](input, next, handlerCtx(caller, target, `around.${target}`))),
      answer: (hook, payload, caller) => tracked(() => started.answers![hook](payload, handlerCtx(caller, hook, `answers.${hook}`))),
      slot: async (name, slot, caller) =>
        void (await tracked(() => started.slots![name](slot, { ...ctx, caller, cards, ...cardReadsOnce(), ...callsOf(runAt(caller, `slots.${name}`)), jobs: jobsOf(caller.within, `slots.${name}`) }))),
      halt: async () => {
        instance.halting = true
        controller.abort()
        await drained()
        try {
          await started.halt?.()
        } catch (err) {
          throw asError(err)
        } finally {
          dispose()
        }
      },
    }
    return instance
  } catch (err) {
    dispose()
    throw asError(err)
  }
}

/** The lane of a problem with the `message` declared at `path` of a manifest: of the place whose code writes it. */
const laneAt = (path: string): ProblemLane => {
  const lanes: Record<string, ProblemLane> = { verbs: 'verb', reads: 'read', answers: 'hook', around: 'around', triggers: 'trigger', slots: 'trigger' }
  return path === 'message' ? 'start' : lanes[path.slice(0, path.indexOf('.'))]!
}

/**
 * What a resource starts from: its id, folder, its folder's stamp and manifest as they were read, settings,
 * dependencies and how many times it was restarted on request. The same hash, the same resource, and the same import of
 * its server module; a read of a changed folder is a new one.
 */
const hashOf = (a: Accepted, stamp: string, restarts: number): string =>
  createHash('sha256')
    .update(JSON.stringify([a.id, a.dir, stamp, a.text, a.settings, [...a.requires].sort(), [...a.wants].sort(), restarts]))
    .digest('hex')
    .slice(0, 16)

const extensionResource = (a: Accepted, hash: string) =>
  defineResource({
    dependencies: { required: [...CORE_DEPS, ...a.requires.map(resourceOf)], optional: a.wants.map(resourceOf) },
    start: (deps: Deps) => startExtension(a, hash, deps),
    halt: (instance) => instance.halt(),
  })

/** Each accepted extension's resource by `x:<cap>`: the one in `memo` when its hash is unchanged, else a new one. */
const resourcesOf = (accepted: Accepted[], memo: Map<string, Resource>, reads: Map<string, Loaded>, restarts: Map<string, number>) => {
  const hashed = accepted.map((a) => ({ a, hash: hashOf(a, reads.get(a.id)!.stamp, restarts.get(a.id) ?? 0) }))
  const next = new Map(hashed.map(({ a, hash }) => [hash, memo.get(hash) ?? (extensionResource(a, hash) as Resource)]))
  return { memo: next, resources: Object.fromEntries(hashed.map(({ a, hash }) => [resourceOf(a.provides), next.get(hash)!])) }
}

/** Extension `id`'s own entry in the config, as text: a change to it reads the extension's folder again. */
const entryOf = (config: Config, id: string) => JSON.stringify(config.extensions?.[id] ?? null)

/**
 * An extension as the tower read its folder: the folder as found, its stamp (`folderStamp`) then, its config entry
 * then, and whether it has been accepted since, which counts as run: its start is handed its server module, whether it
 * starts or fails. A dependent skipped because what it requires failed counts too, though nothing of it was imported,
 * so its first start imports its folder as it is then. Until it is accepted it is read again at each reconcile.
 */
type Loaded = { found: Found; stamp: string; entry: string; ran: boolean }

/**
 * What a reconcile resolves each folder as: an extension that has run since it was read, its folder and config entry
 * unchanged, as it was read, whether it is accepted now or not; any other read now.
 */
const readsOf = (fresh: Found[], loaded: Map<string, Loaded>, config: Config): Map<string, Loaded> =>
  new Map(
    fresh.flatMap((f): [string, Loaded][] => {
      if (f.dir === undefined) return []
      const was = loaded.get(f.id)
      const entry = entryOf(config, f.id)
      return [[f.id, was?.ran && was.found.dir === f.dir && was.entry === entry ? was : { found: f, stamp: folderStamp(f.dir), entry, ran: false }]]
    }),
  )

/** How often the folders of the extensions are checked for a change on disk, for the board's `changedOnDisk`. */
const ON_DISK_CHECK_MS = 3_000

/** An error a resource met, as an outcome says it. */
const errorOf = (err: Error): Outcome['error'] => ({ code: err instanceof MismatchError ? 'mismatch' : 'failed', message: err.message })

/**
 * The extensions run beside the started core: reconciled now, again whenever the config changes, and when one is
 * restarted on request (its folder read again), one reconcile at a time. Each keeps what it was read as until its
 * config entry changes or it is restarted on request. `stop` waits for the one under way and hands
 * back the system as it stands, to be halted.
 */
export const runExtensions = async (core: TowerResources, started: TowerSystem) => {
  const { 'core:config': config, 'core:system': live, 'core:extensions': holder } = started
  let resources: SystemConfig = core
  let system: StartedSystem<SystemConfig> = started
  let memo = new Map<string, Resource>()
  let outcomes = new Map<string, Outcome>()
  /** Which extension each capability's resource last ran. */
  let idOf = new Map<string, string>()
  let seen: string | undefined
  /** How many times each extension was restarted on request, by id. */
  const restarts = new Map<string, number>()
  /** What each extension was read as, by id. */
  let loaded = new Map<string, Loaded>()
  /** The extensions restarted on request whose folders the next reconcile reads again. */
  const rereads = new Set<string>()
  holder.set({ resolved: NO_RESOLVED, outcomes, at: Date.now(), resources, system, read: new Map() }, [])

  const reconcile = async () => {
    let now: Config
    try {
      now = config.read()
    } catch (err) {
      if (err instanceof ConfigError) return
      throw err
    }
    const text = JSON.stringify(now)
    if (text === seen && !rereads.size) return
    seen = text
    for (const id of rereads) {
      restarts.set(id, (restarts.get(id) ?? 0) + 1)
      loaded.delete(id)
    }
    rereads.clear()
    // Renderers' regions are read when the config changes: a renderer.json rebuilt or installed since leaves the
    // renderer-region warnings and dropped layouts as they were until the next config edit.
    const fresh = discover(now)
    const reads = readsOf(fresh, loaded, now)
    const read = resolve(
      fresh.map((f) => reads.get(f.id)?.found ?? f),
      now,
      API_VERSION,
    )
    const resolved = withRendererLayouts(read, rendererRegions(now, contributedRenderers(read.accepted.values())))
    const accepted = resolved.order.map((id) => resolved.accepted.get(id)!)
    const next = resourcesOf(accepted, memo, reads, restarts)
    const nextResources = { ...core, ...next.resources }
    holder.moving(new Set(accepted.map((a) => a.provides).filter((cap) => (nextResources as SystemConfig)[resourceOf(cap)] !== (resources as SystemConfig)[resourceOf(cap)])))
    const result = await reconcileSystem(resources, system, nextResources)
    const at = Date.now()
    const nextIdOf = new Map(accepted.map((a) => [resourceOf(a.provides), a.id]))
    const halts = new Map([...result.haltErrors].map(([rid, err]) => [idOf.get(rid) ?? nextIdOf.get(rid)!, err.message]))
    for (const [id, message] of halts) console.error(`${id} didn't halt: ${message}`)
    const listed = new Set([...resolved.accepted.keys(), ...resolved.refused.keys()])
    const nextOutcomes = new Map([...outcomes].filter(([id]) => listed.has(id)))
    for (const [id, halt] of halts) nextOutcomes.set(id, { at, halt })
    for (const rid of result.started.filter((rid) => nextIdOf.has(rid))) {
      const id = nextIdOf.get(rid)!
      const err = result.errors.get(rid)
      if (err) console.error(`${id} didn't start:`, err.message)
      nextOutcomes.set(id, { at, ...(err && { error: errorOf(err) }), ...(halts.has(id) && { halt: halts.get(id) }) })
    }
    resources = nextResources
    system = result.system
    memo = next.memo
    outcomes = nextOutcomes
    idOf = nextIdOf
    const handed = new Set(accepted.map((a) => a.id))
    loaded = new Map([...reads].map(([id, l]) => [id, handed.has(id) && !l.ran ? { ...l, ran: true } : l]))
    const lastRead = new Map([...loaded].filter(([, l]) => l.ran).map(([id, l]) => [id, { dir: l.found.dir!, stamp: l.stamp }]))
    holder.set({ resolved, outcomes, at, resources, system: system as Record<string, unknown>, read: lastRead }, result.started.flatMap((rid) => (nextIdOf.has(rid) ? [nextIdOf.get(rid)!] : [])))
  }

  let queue = Promise.resolve()
  const enqueue = () => (queue = queue.then(reconcile).catch((err) => console.error('extensions:', err)))

  let timer: NodeJS.Timeout | undefined
  const unsubscribe = live.onChange(() => {
    timer ??= setTimeout(() => {
      timer = undefined
      void enqueue()
    }, PUBLISH_DEBOUNCE_MS)
  })
  await enqueue()
  const rechecks = setInterval(holder.recheck, ON_DISK_CHECK_MS)

  holder.settleWith(enqueue)
  holder.restartWith(async (id) => {
    if (!discover(config.read()).some((found) => found.id === id)) return undefined
    rereads.add(id)
    await enqueue()
    return holder.registry().extensions.find((e) => e.id === id)
  })

  return {
    stop: async () => {
      unsubscribe()
      clearTimeout(timer)
      clearInterval(rechecks)
      await queue
      return { resources, system }
    },
  }
}
