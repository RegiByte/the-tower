/**
 * Every list of objects on the board is diffed item by item or declared atomic. A `/board/changes` stream diffs a list
 * by id only when each of its objects has a unique string `id` (`src/shared/board-patch.ts`); any other list is sent
 * whole on every change to it, however small. This walks the board's schema and the board parts every extension's
 * manifest declares, and fails on a list of objects whose items don't require a string `id`, unless `ATOMIC` names it
 * with the reason it is sent whole.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

type Schema = { [k: string]: unknown }

const OFFERS = 'the offers of the item it sits in, a few, derived from its state and changing with it'
const REPOS = "one entry per directory of the floor, one or two, read by git together with the rest of its worktree or branch"
const DECLARED = "read from an extension's manifest, changing only when the extension loads again"
const ADDS = "an extension's contributions to one subject, a few, recomputed together by its fold"
const ASKED = 'fixed when the worker asks, never changing while it waits'
/**
 * Lists sent whole on purpose, each by its path as a failure names it (`[]` a list's items, `{}` a map's values, `|n`
 * the n-th of a choice), with why.
 */
const ATOMIC: Record<string, string> = {
  'board.machine.heaviest': 'three sessions at most, there only while the machine is short of memory or disk',
  'board.floors[].shelf': "the floor's shelf as the config lists it, changing only when the user edits it",
  'board.floors[].cards[].exempt': "a worker's exemptions from Tidy, rare, changing when one is granted",
  'board.floors[].cards[].shown': 'growing by one when the worker shows something, a few times a session',
  'board.floors[].cards[].queued': 'the prompts waiting in a working runtime\'s queue, usually none and rarely more than two, each gone at the next step',
  'board.floors[].cards[].resources[].actions': OFFERS,
  'board.floors[].cards[].conversations[].actions': OFFERS,
  'board.floors[].cards[].actions': OFFERS,
  'board.floors[].worktrees[].repos': REPOS,
  'board.floors[].worktrees[].actions': OFFERS,
  'board.floors[].branches[].repos': REPOS,
  'board.floors[].branches[].actions': OFFERS,
  'board.floors[].main.unread': "the main checkouts git couldn't read, usually none",
  'board.floors[].reading': "the floor's directories not read yet, listed only while it first loads",
  'board.floors[].tidy.streams': 'old stream logs Tidy would remove, changing when a log ages past the line or is removed',
  'board.floors[].actions': OFFERS,
  'board.waiting[].asked|1|0.questions': ASKED,
  'board.waiting[].asked|1|0.questions[].options': ASKED,
  'board.limits': "one entry per command, one or two, each from the probe that reads that command's limits",
  'board.limits[].rateLimits': 'the windows of one probe, read together',
  'board.limits[].turnLimits.limits': 'the windows of one probe, read together',
  'board.extensions[].offeredSettings': DECLARED,
  'board.extensions[].offeredSettings[].choices': DECLARED,
  'board.extensions[].problems': "an extension's problems, usually none, each a count of its latest occurrences",
  'board.extensions[].verbs': DECLARED,
  'board.extensions[].reads': DECLARED,
  'board.extensions[].facts': DECLARED,
  'board.extensions[].commands': DECLARED,
  'board.extensions[].slots': DECLARED,
  'board.extensions[].subjects': DECLARED,
  'board.extensions[].spawn.fields': DECLARED,
  'board.adds{}.actions': ADDS,
  'board.adds{}.badges': ADDS,
  'board.adds{}.tidy': ADDS,
  'board.adds{}.lines': ADDS,
  'board.adds{}.slots': ADDS,
  'board.adds{}.marks': ADDS,
  'board.asks': "the extensions' asks, a few at a time, each coming and going by the user's action",
  'board.asks[].actions': OFFERS,
  'board.floors[].x.autotidy.going': 'the workers going home in the last two minutes, usually none',
  'board.x.floors.clones': 'the clone jobs the board holds, usually none',
  'board.x.pins.pins': 'the pinned workers, changing when the user pins or unpins one',
  'board.x.pins.shown': 'the pinned documents, changing when the user pins or unpins one',
  'board.floors[].x.policies.policies': "the floor's policies as kept, changing when one is kept or runs",
  'board.floors[].x.policies.offers': OFFERS,
  'board.x.quota.commands': "one entry per command, one or two, each from the probe that reads that command's limits",
  'board.x.registries.sources': 'the registries the user trusts, a few, changing when one is checked',
  'board.x.registries.invalid': 'the registry sources that cannot be fetched, usually none',
  'board.x.registries.notices': 'what changed in a registry since the user looked, usually none',
  'board.x.registries.reviewing': 'the registry reviews in progress, usually none',
  'board.x.registries.stopped': 'the registry reviews that stopped without a verdict, usually none',
  'board.x.registries.installed': 'the extensions a registry installed, changing when one is installed, updated or removed',
  'board.x.registries.acts': 'the registry installs in progress or failed, usually none',
  'board.floors[].cards[].x.narrate.memos': "a worker's latest memos, growing by one when it narrates",
  'board.floors[].cards[].x.pr-status.also': "the pull requests of a worktree's other repos, one or two",
  'board.floors[].x.roles.options': 'the roles a hire can take, from the settings',
}

const ROOT = join(import.meta.dirname, '..')
const boardSchema = JSON.parse(readFileSync(join(ROOT, 'src/shared/board.schema.json'), 'utf8')) as Schema

const definition = (ref: string): Schema => {
  const name = /^#\/definitions\/(.+)$/.exec(ref)?.[1]
  assert.ok(name, `board.schema.json refers to ${ref}, which this check doesn't resolve`)
  return (boardSchema.definitions as Record<string, Schema>)[name]!
}

const resolved = (s: Schema): Schema => (typeof s.$ref === 'string' ? resolved(definition(s.$ref)) : s)

const choices = (s: Schema): Schema[] => [...((s.anyOf ?? []) as Schema[]), ...((s.oneOf ?? []) as Schema[]), ...((s.allOf ?? []) as Schema[])]

const isObjectSchema = (s: Schema): boolean => {
  const r = resolved(s)
  return r.type === 'object' || (Array.isArray(r.type) && r.type.includes('object')) || r.properties !== undefined || choices(r).some(isObjectSchema)
}

const isStringSchema = (s: Schema | undefined): boolean => {
  if (!s) return false
  const r = resolved(s)
  return r.type === 'string' || typeof r.const === 'string' || (Array.isArray(r.enum) && r.enum.every((v) => typeof v === 'string'))
}

/** Whether every object `s` admits requires a string `id`. */
const requiresId = (s: Schema): boolean => {
  const r = resolved(s)
  const own = ((r.required ?? []) as string[]).includes('id') && isStringSchema((r.properties as Record<string, Schema> | undefined)?.id)
  if (own) return true
  const alts = [...((r.anyOf ?? []) as Schema[]), ...((r.oneOf ?? []) as Schema[])]
  return alts.length > 0 && alts.every(requiresId)
}

/** The paths of the lists of objects under `s`, at `path`, whose items don't require a string `id`. */
const unkeyedLists = (s: Schema, path: string, seen: Set<string> = new Set()): string[] => {
  if (typeof s.$ref === 'string') return seen.has(s.$ref) ? [] : unkeyedLists(definition(s.$ref), path, new Set([...seen, s.$ref]))
  const found: string[] = []
  const items = s.items as Schema | undefined
  if (items && !Array.isArray(items)) {
    if (isObjectSchema(items) && !requiresId(items)) found.push(path)
    found.push(...unkeyedLists(items, `${path}[]`, seen))
  }
  for (const [k, v] of Object.entries((s.properties ?? {}) as Record<string, Schema>)) found.push(...unkeyedLists(v, `${path}.${k}`, seen))
  if (typeof s.additionalProperties === 'object') found.push(...unkeyedLists(s.additionalProperties as Schema, `${path}{}`, seen))
  choices(s).forEach((c, i) => found.push(...unkeyedLists(c, `${path}|${i}`, seen)))
  return found
}

/** Where an extension's part of each subject kind lands on the board. */
const SUBJECT_AT: Record<string, string> = {
  board: 'board',
  floor: 'board.floors[]',
  card: 'board.floors[].cards[]',
  shown: 'board.floors[].cards[].shown[]',
}

const manifests = ['extensions', 'examples/extensions'].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => JSON.parse(readFileSync(join(ROOT, dir, e.name, 'extension.json'), 'utf8')) as { id: string; folds?: Record<string, { x?: Schema }> }),
)

const extensionLists = (): string[] =>
  manifests.flatMap((m) =>
    Object.entries(m.folds ?? {}).flatMap(([kind, fold]) => {
      if (!fold.x) return []
      const at = SUBJECT_AT[kind]
      assert.ok(at, `${m.id} folds a ${kind}, a subject kind this check doesn't place on the board: add it to SUBJECT_AT`)
      return unkeyedLists(fold.x, `${at}.x.${m.id}`)
    }),
  )

test('every list of objects on the board is diffed by id or declared atomic', () => {
  const unkeyed = [...unkeyedLists({ $ref: '#/definitions/Board' }, 'board'), ...extensionLists()]
  const undeclared = unkeyed.filter((path) => !(path in ATOMIC))
  assert.deepEqual(
    undeclared,
    [],
    `These lists of objects are sent whole on every change to them: give each item a required string \`id\`, unique in its list, so the board's changes diff it item by item, or add its path to ATOMIC in test/board-lists.test.ts with why it is sent whole.\n${undeclared.join('\n')}`,
  )
  const stale = Object.keys(ATOMIC).filter((path) => !unkeyed.includes(path))
  assert.deepEqual(stale, [], `ATOMIC names lists that are diffed by id or no longer on the board: remove them.\n${stale.join('\n')}`)
})
