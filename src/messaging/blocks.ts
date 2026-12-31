/**
 * Who may write a message's extension data, and in what shape (decision `message-blocks`). `x.<cap>` on a post or a
 * reply is `<cap>`'s: only code the tower runs as `<cap>` writes it, from a place of its manifest that declares the
 * block's shape as `message`, and only a block on that shape. A post by hand, or by another extension's code, is
 * refused whatever its manifest says. The shape half refuses only an extension requiring the tower it arrived in or a
 * later one; an older one is warned, and its write goes through.
 */
import { z } from 'zod'
import { apiError, type ApiError } from '../shared/api.ts'
import { messageShapeAt, versionOf, type Boundary, type Manifest } from '../shared/extensions.ts'
import { zodOf } from '../shared/json-schema.ts'
import { readStamps } from '../shared/versions.ts'

/** The tower version a manifest must require to be refused, not warned, a block off its declared shape or undeclared. */
export const MESSAGE_SHAPES = readStamps('2.%NEXT:tower%')

/** The extension providing a capability, as the tower runs it now. */
export type Provider = { id: string; manifest: Manifest }

/** What the rule makes of one block: a refusal (`link`: the link whose change of `x` it was), or a warning for its writer's extension while the write goes through. */
export type Ruling =
  | { t: 'refused'; error: ApiError; link?: { cap: string; path: string } }
  | { t: 'warned'; id: string; path: string; message: string }

/** Where a place's `message` is declared in a manifest: the root's for `start`. */
export const declaredAt = (at: string) => (at === 'start' ? 'message' : `${at}.message`)

/** Whether `version` is `since` or later, at any major. */
const reaches = (version: string, since: string): boolean => {
  const [vm, vn] = versionOf(version)
  const [sm, sn] = versionOf(since)
  return vm > sm || (vm === sm && vn >= sn)
}

/** The verbs of `cap`'s manifest that declare a message block, said as the way to write one. */
const writingVerbs = (cap: string, provider: Provider | undefined) => {
  const verbs = Object.entries(provider?.manifest.verbs ?? {}).flatMap(([name, verb]) => (verb.message ? [name] : []))
  return verbs.length ? `, or write it with ${verbs.length === 1 ? 'the verb' : 'a verb'} of ${cap} that does: ${verbs.map((v) => `\`tower x ${cap} ${v}\``).join(', ')}` : ''
}

/** Why `block`, written as `x.<cap>` from `as`, breaks the shape half of the rule, or `undefined` when it keeps it. */
const shapeProblem = (cap: string, block: unknown, as: Boundary, provider: Provider): string | undefined => {
  const path = declaredAt(as.at)
  const shape = messageShapeAt(provider.manifest, as.at)
  if (!shape) return `${as.at} of ${cap} declares no message, so its code there writes no x.${cap}: declare ${path} in its extension.json, the JSON Schema of the block`
  const schema = zodOf(shape)
  if (typeof schema === 'string') return `${path} is no JSON Schema the tower reads: ${schema}`
  const parsed = schema.safeParse(block)
  return parsed.success ? undefined : `x.${cap} is off the shape ${path} declares: ${z.prettifyError(parsed.error)}`
}

/**
 * What the rule makes of each block of `x` a message written from `as` carries, `providerOf` naming the extension that
 * provides a capability: one ruling per block that breaks it, none for a block that keeps it.
 */
export const blockRulings = (x: Record<string, unknown>, as: Boundary | undefined, providerOf: (cap: string) => Provider | undefined): Ruling[] =>
  Object.entries(x).flatMap(([cap, block]): Ruling[] => {
    const provider = providerOf(cap)
    if (as?.cap !== cap) {
      if (as?.at.startsWith('around.')) {
        const message = `Only the code of ${cap} writes x.${cap}, and this message comes from the code at ${as.at} of ${as.cap}: a link writes no block of another capability, in a message it passes on or one it posts, and a message holds one capability's block, so publish your own data about it keyed by the message`
        return [{ t: 'refused', error: apiError('refused', message), link: { cap: as.cap, path: as.at } }]
      }
      const from = as ? `, and this message comes from the code at ${as.at} of ${as.cap}` : ''
      return [{ t: 'refused', error: apiError('refused', `Only the code of ${cap} writes x.${cap}${from}: leave x.${cap} out${writingVerbs(cap, provider)}`) }]
    }
    if (!provider) return [{ t: 'refused', error: apiError('unavailable', `${cap} doesn't run now, so the tower can't check its x.${cap}: try again once it runs`) }]
    const problem = shapeProblem(cap, block, as, provider)
    if (!problem) return []
    if (reaches(provider.manifest.requires.tower, MESSAGE_SHAPES)) return [{ t: 'refused', error: apiError('invalid', problem) }]
    return [{ t: 'warned', id: provider.id, path: declaredAt(as.at), message: `${problem}. A manifest requiring tower ${MESSAGE_SHAPES} or later is refused the write` }]
  })

/**
 * What a reader may make of a message's `x.<cap>`: `checked`, written by `<cap>`'s code and on the shape the place it
 * names declares in `<cap>`'s manifest now; `unchecked`, from a message written before the rule (no `as`), for the
 * reader to trust by its own `via` check as it did; `ignored` for typed use, and why: written by other code
 * (`elsewhere`), `<cap>` doesn't run now (`not-running`), its place declares no shape now (`undeclared`), or the block
 * is off it (`off-shape`). The message reads as a message whatever its block is.
 */
export type Block =
  | { t: 'checked'; block: unknown }
  | { t: 'unchecked'; block: unknown; via?: string[] }
  | { t: 'ignored'; why: 'elsewhere' | 'not-running' | 'undeclared' | 'off-shape' }

/** A place's message shape as a reader judges blocks by it, compiled, or why there is none to judge by. */
export type SchemaAt = (cap: string, at: string) => z.ZodType | 'not-running' | 'undeclared'

/**
 * The shapes the extensions `providerOf` names declare, compiled once per place for as long as the returned function
 * is kept: one per read, so a manifest that changes is read again by the next. @since 2.%NEXT:tower%
 */
export const schemasOf = (providerOf: (cap: string) => Provider | undefined): SchemaAt => {
  const compiled = new Map<string, ReturnType<SchemaAt>>()
  return (cap, at) => {
    const key = `${cap}\0${at}`
    if (!compiled.has(key)) {
      const provider = providerOf(cap)
      const shape = provider && messageShapeAt(provider.manifest, at)
      const schema = shape && zodOf(shape)
      compiled.set(key, !provider ? 'not-running' : !schema || typeof schema === 'string' ? 'undeclared' : schema)
    }
    return compiled.get(key)!
  }
}

/** The block `x.<cap>` of `message` for typed use, by `Block`'s rule, or `undefined` when it carries none, judged by the shapes `schemaAt` gives. @since 2.%NEXT:tower% */
export const messageBlock = (message: { x?: Record<string, unknown>; as?: Boundary; via?: string[] }, cap: string, schemaAt: SchemaAt): Block | undefined => {
  if (!message.x || !Object.hasOwn(message.x, cap)) return undefined
  const block = message.x[cap]
  if (!message.as) return { t: 'unchecked', block, ...(message.via && { via: message.via }) }
  if (message.as.cap !== cap) return { t: 'ignored', why: 'elsewhere' }
  const schema = schemaAt(cap, message.as.at)
  if (typeof schema === 'string') return { t: 'ignored', why: schema }
  return schema.safeParse(block).success ? { t: 'checked', block } : { t: 'ignored', why: 'off-shape' }
}

/** A message's ruling on one of its blocks as a read serves it, beside the block in `x`: `Block` without the block. @since 2.%NEXT:tower% */
export type BlockView = { t: 'checked' } | { t: 'unchecked' } | { t: 'ignored'; why: Extract<Block, { t: 'ignored' }>['why'] }

/** The rulings on each block of `message`'s `x`, by capability, as `messageBlock` makes them by `schemaAt`: none when it carries no `x`. */
export const blockViews = (message: Parameters<typeof messageBlock>[0], schemaAt: SchemaAt): Record<string, BlockView> | undefined => {
  if (!message.x) return undefined
  const views = Object.keys(message.x).flatMap((cap): [string, BlockView][] => {
    const block = messageBlock(message, cap, schemaAt)
    return block ? [[cap, block.t === 'ignored' ? block : { t: block.t }]] : []
  })
  return views.length ? Object.fromEntries(views) : undefined
}
