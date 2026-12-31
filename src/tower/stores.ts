/**
 * An extension's stores as its ctx reaches them (decision `extensions`): its streams, appended and read the way every
 * stream is and folded by `system.ts` as facts arrive; its session facts, logged through the host's `fact`; its
 * collections, which only it writes; and `own`, what the tower folds of them, read-only.
 */
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'
import type { Accepted } from '../bridge/extensions.ts'
import { chainsOf, continuations, lineage } from '../bridge/chains.ts'
import { collectionItems, contributedTo, extensionFactName, sessionFacts, type ExtensionStores } from '../bridge/stores.ts'
import { towerFact } from '../bridge/events.ts'
import { offSchema, streamFacts, type ReadPast } from '../bridge/streams.ts'
import { frozen } from '../shared/frozen.ts'
import { containedText, createItem, deleteItem, itemPath, itemsIn, itemText, putItem, renameItem, writeItem } from '../collections.ts'
import type { OutsideError } from '../inside.ts'
import { hostRequest } from '../machine.ts'
import { streamFolder, type FoldCtx, type Item, type ParsedItem, type StartCtx, type Started, type StreamAt, type StreamFact } from '../shared/extensions.ts'
import type { OwnAt } from '../bridge/folds.ts'
import { projectStreamPath, systemStreamPath } from '../shared/paths.ts'
import { TOWER_WIDE, type CollectionItem } from '../shared/model.ts'
import { KIND_SCHEMAS, type FactKind } from '../shared/rate-limits.ts'
import { tagOf } from '../shared/tags.ts'
import { appendFact } from '../streams.ts'
import { logBytes, logFilesIn } from '../tail.ts'
import type { ConfigResource, SystemResource } from './spine.ts'

type StoresCtx = Pick<StartCtx, 'streams' | 'facts' | 'collections' | 'own'>

const MONTH_FILE = /^\d{4}-\d{2}\.jsonl(\.gz)?$/

/** A value checked by its declared schema, or a throw naming what it is and why. */
const checked = (schema: z.ZodType, value: unknown, what: string): unknown => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new Error(`${what}: ${issueWords(parsed.error.issues)}`)
  return parsed.data
}

type Issues = z.ZodError['issues']

/** A schema's issues in words: `priority: expected string; key: required`. */
const issueWords = (issues: Issues): string => issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ')

/** A stream fact as its own manifest holds it (`ownFact`). */
type OwnFact = { t: 'unknown' } | { t: 'off'; what: string; issues: Issues } | { t: 'held'; value: unknown }

/** A parse result, kept while its item's version holds. */
type HeldParse = { modifiedAt: number; parsed: unknown }

/**
 * The store members of an extension's ctx, and `attach`, which folds the streams `start` returned a `reduce` for; `stop`
 * ends those folds. `itemOutside` hears of each contributed item a link takes outside its extension's folder, which
 * a fold lists unread.
 */
export const storesOf = (
  a: Accepted,
  config: ConfigResource,
  live: SystemResource,
  on: (project: string) => boolean,
  stores: () => ExtensionStores[],
  itemOutside: (cap: string, collection: string, err: OutsideError) => void,
) => {
  const { paths } = config
  const { manifest, provides } = a
  const folds = new Map<string, ReturnType<SystemResource['foldStream']>>()
  let parse: Started['parse'] = {}
  const parsedBy = new Map<string, HeldParse>()

  const streamOf = (name: string, at: StreamAt) => {
    const declared = manifest.streams?.[name]
    if (!declared) throw new Error(`${provides} declares no stream ${name}`)
    const stream = streamFolder(`${provides}.${name}`)
    if (declared.scope === 'system') {
      if (at.project !== undefined) throw new Error(`${name} is a system stream: it is appended to with no project`)
      return { declared, stream, dir: systemStreamPath(paths, stream) }
    }
    if (at.project === undefined) throw new Error(`${name} is a project stream: name the project`)
    if (!Object.hasOwn(config.read().projects, at.project)) throw new Error(`no project ${at.project}`)
    return { declared, stream, dir: projectStreamPath(paths, at.project, stream) }
  }

  /** One of its own collections on a floor it is on, or a tower-wide one of its own under `_tower`. */
  const collectionOf = (project: string, name: string) => {
    const declared = manifest.collections?.[name]
    if (!declared) throw new Error(`${provides} declares no collection ${name}`)
    if (declared.scope === 'system') {
      if (project !== TOWER_WIDE) throw new Error(`${name} is a tower-wide collection: name its project ${TOWER_WIDE}`)
      return
    }
    if (!Object.hasOwn(config.read().projects, project)) throw new Error(`no project ${project}`)
    if (!on(project)) throw new Error(`${provides} is off on ${project}`)
  }

  /** One collection's items: the store's, and those the extensions contribute to it. */
  const unionIn = (project: string, name: string): CollectionItem[] => collectionItems(itemsIn(paths, project, name), contributedTo(config.read(), project, name, stores()))

  const found = (project: string, name: string, id: string): CollectionItem => {
    const item = unionIn(project, name).find((i) => i.id === id)
    if (!item) throw new Error(`${project}/${name} holds no item "${id}"`)
    return item
  }

  const itemOf = (project: string, name: string, id: string): Item => {
    const { size, modifiedAt } = found(project, name, id)
    return { id, tag: tagOf(id), size, modifiedAt }
  }

  /** An item it may delete or rename: one of the store's, never one an extension contributes. */
  const storeItem = (project: string, name: string, id: string): void => {
    const { from } = found(project, name, id)
    if (from) throw new Error(`${project}/${name}/${id} is ${from}'s, read in place from its folder: write it to make the store's own copy`)
  }

  /** An item's parse, frozen; one that throws costs that item only, its `parsed` undefined until its file changes. */
  const parsedOf = (parseOne: NonNullable<Started['parse']>[string], text: string, item: Item, key: string): unknown => {
    try {
      return frozen(parseOne(text, item))
    } catch (err) {
      console.error(`${a.id}: ${key} threw in its collection's parse, and is held unparsed until it changes:`, err)
      return undefined
    }
  }

  /** A collection's items on a floor, parsed and frozen, listed once per `live.items()`: every fold of a build reads the same list. */
  let listed = new WeakMap<CollectionItem[], Map<string, ParsedItem[]>>()
  let listedWith: ExtensionStores[] | undefined
  const parsedItems = (project: string, name: string): ParsedItem[] => {
    const items = live.items()
    const contributors = stores()
    if (contributors !== listedWith) [listed, listedWith] = [new WeakMap(), contributors]
    if (!listed.has(items)) listed.set(items, new Map())
    const lists = listed.get(items)!
    const at = `${project}/${name}`
    if (lists.has(at)) return lists.get(at)!
    const parseOne = parse?.[name]
    const list = collectionItems(
      items.filter((i) => i.project === project && i.collection === name),
      contributedTo(config.read(), project, name, contributors),
    ).flatMap((listedItem) => {
        const { id, size, modifiedAt, from } = listedItem
        const item = { id, tag: tagOf(id), size, modifiedAt }
        if (!parseOne) return [{ ...item, parsed: undefined }]
        const key = `${at}/${from ?? ''}/${id}`
        const held = parsedBy.get(key)
        if (held?.modifiedAt === modifiedAt) return [{ ...item, parsed: held.parsed }]
        const text = containedText(paths, listedItem, (err) => itemOutside(from!, name, err))
        if (text === undefined) return []
        const parsed = parsedOf(parseOne, text, item, key)
        parsedBy.set(key, { modifiedAt, parsed })
        return [{ ...item, parsed }]
      })
    lists.set(at, Object.freeze(list.map((i) => Object.freeze(i))) as ParsedItem[])
    return lists.get(at)!
  }

  /** A session fact of its own logged through the host, its value as given (whoever calls checks it), `by` who wrote it when known. */
  const writeFact = async (session: string, name: string, value: unknown, by: string | undefined) => {
    if (!live.session(session)) throw new Error(`no session ${session}`)
    const reply = await hostRequest(paths, { t: 'fact', id: session, fact: towerFact(extensionFactName(provides, name), { value, ...(by !== undefined && { by }) }) })
    if (reply.t === 'error') throw new Error(reply.message)
  }

  /**
   * A fact of stream `name` as its own manifest holds it, the one rule its append and its fold both check by: its code
   * declares no schema (`unknown`), it fails the code's schema or then its kind's (`off`, `what` failed), or it holds,
   * `value` as the code's schema parsed it.
   */
  const ownFact = (name: string, code: string, fact: unknown): OwnFact => {
    const schema = a.schemas.streams.get(name)!.get(code)
    if (!schema) return { t: 'unknown' }
    const parsed = schema.safeParse(fact)
    if (!parsed.success) return { t: 'off', what: `${name} ${code}`, issues: parsed.error.issues }
    const kind = manifest.streams![name].facts[code].kind as FactKind | undefined
    const ofKind = kind ? KIND_SCHEMAS[kind].safeParse(parsed.data) : undefined
    if (ofKind?.success === false) return { t: 'off', what: `${name} ${code}, of kind ${kind}`, issues: ofKind.error.issues }
    return { t: 'held', value: parsed.data }
  }

  /** Why a fact of stream `name` is read past its reduce: it doesn't hold as its own append would check it. */
  const offOwnSchema = (name: string) => ([, code, fact]: StreamFact): ReadPast | undefined => {
    const own = ownFact(name, code, fact)
    return own.t === 'held' ? undefined : own.t === 'unknown' ? own : offSchema(own.issues)
  }

  const ctx: StoresCtx = {
    streams: {
      append: async (name, at, code, fact) => {
        const { stream, dir } = streamOf(name, at)
        const own = ownFact(name, code, fact)
        if (own.t === 'unknown') throw new Error(`${name} declares no fact code ${code}`)
        if (own.t === 'off') throw new Error(`${own.what}: ${issueWords(own.issues)}`)
        appendFact(dir, stream, Date.now(), code, own.value)
      },
      read: (name, at, window = {}) => {
        const { dir } = streamOf(name, at)
        const { from = -Infinity, to = Infinity } = window
        return (async function* (): AsyncGenerator<StreamFact> {
          if (!existsSync(dir)) return
          for (const file of logFilesIn(readdirSync(dir).filter((f) => MONTH_FILE.test(f))).sort()) {
            const [year, month] = file.slice(0, 7).split('-').map(Number)
            if (Date.UTC(year, month - 1, 1) >= to || Date.UTC(year, month, 1) <= from) continue
            for (const fact of streamFacts(logBytes(path.join(dir, file)).toString('utf8')).facts) if (fact[0] >= from && fact[0] < to) yield fact
          }
        })()
      },
    },
    facts: {
      append: async (session, name, value) => {
        const schema = a.schemas.facts.get(name)
        if (!schema) throw new Error(`${provides} declares no fact ${name}`)
        await writeFact(session, name, checked(schema, value, name), undefined)
      },
    },
    collections: {
      list: (project, name) => {
        collectionOf(project, name)
        return unionIn(project, name).map(({ id, size, modifiedAt }) => ({ id, tag: tagOf(id), size, modifiedAt }))
      },
      read: async (project, name, id) => {
        collectionOf(project, name)
        const item = unionIn(project, name).find((i) => i.id === id)
        const text = item && itemText(paths, item)
        if (text === undefined) throw new Error(`${project}/${name} holds no item "${id}"`)
        return text
      },
      create: async (project, name, item) => {
        collectionOf(project, name)
        return itemOf(project, name, createItem(paths, project, name, item.name, item.ext, item.content).id)
      },
      write: async (project, name, id, content, modifiedAt) => {
        collectionOf(project, name)
        const item = found(project, name, id)
        if (item.modifiedAt !== modifiedAt) throw new Error(`${project}/${name}/${id} changed since version ${modifiedAt}`)
        if (item.from) putItem(paths, project, name, id, content)
        else writeItem(paths, project, name, id, content)
        return itemOf(project, name, id)
      },
      put: async (project, name, id, content) => {
        collectionOf(project, name)
        putItem(paths, project, name, id, content)
        return itemOf(project, name, id)
      },
      rename: async (project, name, id, to) => {
        collectionOf(project, name)
        storeItem(project, name, id)
        if (existsSync(itemPath(paths, project, name, to))) throw new Error(`${project}/${name} holds an item "${to}" already`)
        renameItem(paths, project, name, id, to)
        return itemOf(project, name, to)
      },
      delete: async (project, name, id) => {
        collectionOf(project, name)
        storeItem(project, name, id)
        deleteItem(paths, project, name, id)
      },
    },
    own: {
      streams: (name, project) => {
        const fold = folds.get(name)
        if (!fold) throw new Error(`${provides} folds no stream ${name}: its start returns no reduce for it`)
        if ((manifest.streams![name].scope === 'project') !== (project !== undefined)) throw new Error(`${name} is a ${manifest.streams![name].scope} stream`)
        return fold.state(project)
      },
      collections: (project, name): ParsedItem[] => {
        collectionOf(project, name)
        return parsedItems(project, name)
      },
      facts: (session) => {
        const found = live.session(session)
        if (!found) throw new Error(`no session ${session}`)
        const sessions = live.sessions()
        const before = continuations(sessions, chainsOf(sessions))
        return sessionFacts(provides, lineage(found, (s) => before.get(s)))
      },
    },
  }

  return {
    ctx,
    writeFact,
    /** Folds each stream `started` returns a `reduce` for, and keeps its `parse`. */
    attach: (started: Started) => {
      parse = started.parse
      listed = new WeakMap()
      for (const [name, reduce] of Object.entries(started.reduce ?? {}))
        folds.set(name, live.foldStream({ stream: streamFolder(`${provides}.${name}`), scope: manifest.streams![name].scope, init: reduce.init, step: (state, fact) => reduce.step(state, fact), readsPast: offOwnSchema(name), label: a.id }))
    },
    /**
     * What a fold gets as `own` at a subject, from what `own` reads: a stream's state on the floor (system streams alone
     * without one), the floor's collections, and the lineage's facts on a card. Each is read only when the fold reads it.
     */
    foldOwn: ({ project, lineage }: OwnAt): FoldCtx['own'] =>
      lazily({
        streams: () =>
          Object.fromEntries(
            [...folds]
              .filter(([name]) => project !== undefined || manifest.streams![name].scope === 'system')
              .map(([name, fold]) => [name, fold.state(manifest.streams![name].scope === 'project' ? project : undefined)]),
          ),
        collections: () => (project === undefined ? {} : Object.fromEntries(Object.keys(manifest.collections ?? {}).map((name) => [name, parsedItems(project, name)]))),
        ...(lineage && { facts: () => sessionFacts(provides, lineage.flatMap((id) => live.session(id) ?? [])) }),
      }),
    /** Each stream fold stopped before a fact its step threw on, and why. */
    threw: () => [...folds].flatMap(([name, fold]) => fold.threw().map((t) => ({ stream: name, ...t }))),
    /** The facts each stream fold read past, by code. */
    readPast: () => [...folds].flatMap(([name, fold]) => fold.readPast().map((t) => ({ stream: name, ...t }))),
    stop: () => {
      for (const fold of folds.values()) fold.stop()
      folds.clear()
    },
  }
}

/** An object whose every member is read once, when first read. */
const lazily = <T extends Record<string, unknown>>(getters: { [K in keyof T]: () => T[K] }): T => {
  const out = {} as T
  for (const [key, get] of Object.entries(getters) as [keyof T, () => T[keyof T]][]) {
    let value: T[keyof T]
    let read = false
    Object.defineProperty(out, key, { enumerable: true, get: () => (read ? value : ((read = true), (value = get()))) })
  }
  return out
}
