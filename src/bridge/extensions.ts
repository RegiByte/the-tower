/**
 * Extensions resolved before any of them runs (decision `extensions`): every manifest read, then refused when it can't
 * load (invalid, out of range, unmet, in a cycle, in conflict) and its required dependents skipped, so only an acyclic,
 * fully met graph reaches braided. The registry, what the board and `GET /extensions` show, is derived from what was
 * resolved and how each start went.
 */
import { contributionsOf, previewContributions } from './contributions.ts'
import { shapesOf, xProperties } from './shapes.ts'
import { FIELDS_MARK, PROVENANCE } from '../shared/fields.ts'
import { isBadKey, keyOf, subjectKey } from '../shared/subject-keys.ts'
import { offeredSettings } from '../shared/settings-offered.ts'
import { closedAt, zodOf } from '../shared/json-schema.ts'
import { CLOSES, narrowings } from '../shared/narrowings.ts'
import { readStamps } from '../shared/versions.ts'
import path from 'node:path'
import { z } from 'zod'
import { SVG_PATH } from '../shared/icons.ts'
import { BUNDLED, capabilityOf, type ExtensionPreview, type PreviewOutcome, GuidanceConfig, type Guided, matchRead, STARTED_KEYS, Manifest, MANIFEST_SCHEMA, meets, messageShapes, paramsOf, qualifiedOf, versionOf, type Add, type ExtensionProblem, type ExtensionView, type FoldCtx, type Part } from '../shared/extensions.ts'
import { stateName, PROBLEM_FIX, problemLine } from '../shared/extension-words.ts'
import { HOOKS, VERBS, type Query } from '../shared/api.ts'
import { wordsOf, type Word, type WordField } from '../shared/cli-words.ts'
import { BUILT_IN_RENDERERS, RUNTIMES, type ContributedRenderer } from '../shared/model.ts'
import { USER_LAYOUT_KEYS, type RendererRegions } from '../shared/regions.ts'
import { CORE_VIEWS } from '../shared/views.ts'
import { FACT_KINDS } from '../shared/rate-limits.ts'
import type { Config, ExtensionConfig } from '../shared/model.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { offOn, type ContributedItems, type ExtensionStores } from './stores.ts'
import { declaredAt, MESSAGE_SHAPES } from '../messaging/blocks.ts'
import { issueWords } from './own-facts.ts'
import type { Card } from './board.ts'

/**
 * An extension folder the tower found: a bundled one, or one the config names. `text`: its `extension.json`, when there
 * is one; `contract`: its `contract.json`, when there is one; `shapes`: its `contract.schemas.json`, when there is one; `claudePluginLack`: what the Claude plugin its manifest
 * names lacks, when it lacks anything; `skillLacks`: why its skills folder, or a folder in it, gives no skill;
 * `escapes`: each link by which its manifest, its contract or a path its manifest names (`key`) leads outside the
 * folder, in words; a folder with any is read no further.
 */
export type Found = { id: string; bundled: boolean; offUntilOn?: true; dir?: string; text?: string; contract?: string; shapes?: string; client?: ClientRead; claudePluginLack?: 'folder' | 'plugin.json'; skills?: string[]; skillLacks?: string[]; items?: ContributedItems; escapes?: { key: string; message: string }[] }

/**
 * A client folder's modules as discovery read them: each by the path it is served at below `/x/<cap>/` (a `.ts` as
 * `.js`), with the names it exports, and each module that couldn't be read, with why; `imports`, the `/x/` paths each
 * module that imports any imports; `svgs`, its SVG files' paths.
 */
export type ClientRead = { exports: Record<string, string[]>; imports: Record<string, string[]>; unreadable: Record<string, string>; svgs: string[] }

/** What `contract.json` holds: the names of a capability's contract at a major, which leave only when the major moves. */
export type Contract = { provides: string; major: number; names: string[] }

const ContractFile = z.strictObject({ provides: z.string(), major: z.int().nonnegative(), names: z.array(z.string()) })

/** A word's name and shape as contract names: `words.note`, each flag, what takes stdin, each positional, what it prints. */
const wordContractNames = (word: Word): string[] => {
  if (word.kind === 'door' || word.word === undefined) return []
  const at = `words.${word.word}`
  return [
    at,
    ...word.fields.map((f) => `${at}.--${f.name}`),
    ...(word.stdin ? [`${at}.stdin.${word.stdin}`] : []),
    ...word.positional.map((name, i) => `${at}.positional.${i}.${name}`),
    ...(word.print ? [`${at}.print.${word.print}`] : []),
  ]
}

/**
 * The names of a manifest's contract, each by its kind: `verbs.<name>`, `reads.<path>`, `facts.<name>`,
 * `streams.<name>.<code>`, `collections.<name>`, its client modules' exports, `client.<module>#<export>`, its words,
 * `hooks.<name>`, `subjects.<kind>`, `regions.<id>`, and each top-level property of the `x` its folds declare,
 * `x.<at>.<property>`, and each message block a place writes, `message.<at>`.
 */
const contractNames = (manifest: Manifest, client: ClientRead | undefined): string[] => [
  ...Object.keys(manifest.verbs ?? {}).map((name) => `verbs.${name}`),
  ...Object.keys(manifest.reads ?? {}).map((name) => `reads.${name}`),
  ...Object.keys(manifest.facts ?? {}).map((name) => `facts.${name}`),
  ...Object.entries(manifest.streams ?? {}).flatMap(([name, stream]) => Object.keys(stream.facts).map((code) => `streams.${name}.${code}`)),
  ...Object.keys(manifest.collections ?? {}).map((name) => `collections.${name}`),
  ...Object.entries(client?.exports ?? {}).flatMap(([module, names]) => names.map((name) => `client.${module}#${name}`)),
  ...wordsOf(manifest).flatMap(wordContractNames),
  ...Object.keys(manifest.hooks ?? {}).map((name) => `hooks.${name}`),
  ...Object.keys(manifest.subjects ?? {}).map((kind) => `subjects.${kind}`),
  ...Object.keys(manifest.regions ?? {}).map((id) => `regions.${id}`),
  ...xProperties(manifest).map(({ at, property }) => `x.${at}.${property}`),
  ...messageShapes(manifest).map(([at]) => `message.${at}`),
]

/** The kinds of contract name this tower derives: a newer tower's contract may hold kinds it doesn't, which it reads past. */
const NAME_KINDS = ['verbs', 'reads', 'facts', 'streams', 'collections', 'client', 'words', 'hooks', 'subjects', 'regions', 'x', 'message']

/** A manifest's contract as `tower extensions freeze` writes it, with the exports of its client folder as `client` read them. */
export const contractOf = (manifest: Manifest, client: ClientRead | undefined): Contract => ({ provides: capabilityOf(manifest), major: versionOf(manifest.version)[0], names: contractNames(manifest, client) })

/**
 * What `contract.schemas.json` holds: the JSON Schema of each stored shape of a capability's contract at a major, by
 * its contract name (`streams.log.a`, `facts.reviews`, `x.floor.threads`), as first frozen at that major. Read
 * loosely, so a newer tower's file with more keys still reads.
 */
type Shapes = { provides: string; major: number; schemas: Record<string, Record<string, unknown>> }

const ShapesFile = z.looseObject({ provides: z.string(), major: z.int().nonnegative(), schemas: z.record(z.string(), z.record(z.string(), z.unknown())) })

/** The `x` names of a manifest's projections: each is the schema of the fact it projects, compared under the fact's own name. */
const projectedNames = (manifest: Manifest): Set<string> =>
  new Set(Object.entries(manifest.folds ?? {}).flatMap(([at, spec]) => Object.values(spec.project ?? {}).map((p) => `x.${at}.${p!.from.slice('fact:'.length)}`)))

/** Where a shape's schema sits in its manifest, from its contract name: `streams.log.a` at `streams.log.facts.a.schema`. */
const shapePath = (name: string): string => {
  const [kind, ...rest] = name.split('.')
  if (kind === 'streams') return `streams.${rest[0]}.facts.${rest.slice(1).join('.')}.schema`
  if (kind === 'spawn') return `spawn.fields.${rest.join('.')}.schema`
  if (kind === 'x') return `folds.${rest.slice(0, -1).join('.')}.x.properties.${rest.at(-1)}`
  if (kind === 'message') return rest.join('.') === 'start' ? 'message' : `${rest.join('.')}.message`
  return `${name}.schema`
}

/** A `contract.schemas.json` as shapes, or why it is none. */
export const parseShapes = (text: string): Shapes | string => {
  try {
    const parsed = ShapesFile.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : z.prettifyError(parsed.error)
  } catch (err) {
    return (err as Error).message
  }
}

/**
 * How a stored shape narrows an earlier one, as a load says it: but for a fact's object it closes, since `closedFacts`
 * says each closed object of a stream fact, a session fact, a spawn field and a message block on its own, so it isn't
 * said twice.
 */
const loadNarrowings = (name: string, was: Record<string, unknown>, schema: Record<string, unknown>) =>
  narrowings(was, schema).filter((n) => !(n.words.startsWith(CLOSES) && /^(streams|facts|spawn|message)\./.test(name)))

/**
 * The shapes `tower extensions freeze` writes beside the contract: each stored shape's schema as the manifest declares
 * it, except where `held`, frozen before at the same major, takes values it no longer does: there the earlier schema
 * stays, since a value's type is fixed when it is first declared. `narrowed` names each kept.
 */
export const frozenShapes = (manifest: Manifest, held: Shapes | undefined): { shapes: Shapes; narrowed: string[] } => {
  const major = versionOf(manifest.version)[0]
  const before = held && held.major === major && held.provides === capabilityOf(manifest) ? held.schemas : {}
  const narrowed: string[] = []
  const projected = projectedNames(manifest)
  const schemas = Object.fromEntries(
    Object.entries(shapesOf(manifest)).map(([name, schema]) => {
      const was = before[name]
      const lost = was ? narrowings(was, schema) : []
      if (!projected.has(name)) narrowed.push(...lost.map((n) => `${n.at ? `${name}.${n.at}` : name} ${n.words}`))
      return [name, lost.length ? was : schema]
    }),
  )
  return { shapes: { provides: capabilityOf(manifest), major, schemas }, narrowed }
}

/**
 * Where a manifest's stored shapes take less than `shapes`, frozen by `whose` at the same major: a warning per shape,
 * since what was written to the earlier shape may no longer be read. Widening says nothing, and nothing is refused.
 */
const narrowedShapes = (manifest: Manifest, shapes: Shapes, whose: string): LoadProblem[] => {
  if (versionOf(manifest.version)[0] !== shapes.major || capabilityOf(manifest) !== shapes.provides) return []
  const projected = projectedNames(manifest)
  return Object.entries(shapesOf(manifest)).flatMap(([name, schema]) => {
    if (projected.has(name)) return []
    const was = shapes.schemas[name]
    const lost = was ? loadNarrowings(name, was, schema) : []
    return lost.length
      ? [warn('contract', `${name} takes less than ${whose} froze at ${shapes.provides} ${shapes.major}.x: ${lost.map((n) => `${n.at || 'the value'} ${n.words}`).join('; ')}. What was written to it before may no longer be read: widen it back, or write the narrower shape under a new name`, shapePath(name))]
      : []
  })
}

/** What a found folder's `contract.schemas.json` narrows in `manifest`, said as `whose`; nothing when it has none or it doesn't read, which its own load says. */
const shapesProblems = (manifest: Manifest, found: Found, whose: string): LoadProblem[] => {
  if (found.shapes === undefined) return []
  const shapes = parseShapes(found.shapes)
  return typeof shapes === 'string' ? [] : narrowedShapes(manifest, shapes, whose)
}

/** Why an extension's own `contract.schemas.json` doesn't hold: unreadable, or a shape narrowed against it. A warning, bundled or not. */
const ownShapesProblems = (found: Found, manifest: Manifest): LoadProblem[] => {
  if (found.shapes === undefined) return []
  const shapes = parseShapes(found.shapes)
  return typeof shapes === 'string'
    ? [warn('contract', `contract.schemas.json is no shapes file, so its stored shapes go unchecked: ${shapes}. Run tower extensions freeze again once it is fixed or deleted`)]
    : narrowedShapes(manifest, shapes, 'its own contract.schemas.json')
}

/** A `contract.json` as a contract, or why it is none. */
export const parseContract = (text: string): Contract | string => {
  try {
    const parsed = ContractFile.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : z.prettifyError(parsed.error)
  } catch (err) {
    return (err as Error).message
  }
}

/** The names `contract` holds that `manifest` lacks, while its major is the contract's: none at another major, and none of a kind this tower doesn't derive. */
export const goneFrom = (contract: Contract, manifest: Manifest, client: ClientRead | undefined): string[] => {
  if (versionOf(manifest.version)[0] !== contract.major) return []
  const names = contractNames(manifest, client)
  return contract.names.filter((name) => NAME_KINDS.includes(name.split('.')[0]) && !names.includes(name))
}

/** Why an extension's own `contract.json` doesn't hold: unreadable, or a name gone at its major. An error when bundled, else a warning. */
const ownContractProblems = (found: Found, manifest: Manifest): LoadProblem[] => {
  if (found.contract === undefined) return []
  const level = found.bundled ? error : warn
  const contract = parseContract(found.contract)
  if (typeof contract === 'string') return [level('contract', `contract.json is no contract: ${contract}`)]
  const gone = goneFrom(contract, manifest, found.client)
  return [
    ...(gone.length ? [level('contract', `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} in contract.json at ${contract.provides} ${contract.major}.x and gone from its manifest: put ${gone.length === 1 ? 'it' : 'them'} back, or move its major and say what to use instead`)] : []),
    ...ownShapesProblems(found, manifest),
  ]
}

/** A problem as loading finds it: the registry stamps when and how many times. */
export type LoadProblem = Omit<ExtensionProblem, 'at' | 'count'>

/** A verb of a manifest, its input and reply schemas as zod. */
export type CompiledVerb = { spec: NonNullable<Manifest['verbs']>[string]; input: z.ZodType; reply: z.ZodType }

/** A read of a manifest, its query and reply schemas as zod. */
export type CompiledRead = { spec: NonNullable<Manifest['reads']>[string]; query?: z.ZodType; reply: z.ZodType }

/** What a read that serves a file answers: the file, by its absolute path. */
const FILE_SERVED = z.strictObject({ file: z.string().refine((file) => path.isAbsolute(file), 'an absolute path') })

/** What a read that serves bytes answers: `ReadBytes`, a media type and the bytes it made. */
const BYTES_SERVED = z.strictObject({ t: z.literal('bytes'), type: z.string().regex(/^[\w.+-]+\/[\w.+-]+$/, 'a media type, such as application/zip'), bytes: z.instanceof(Uint8Array) })

/**
 * A fold a manifest declares: the zod of the `x` it makes (a projection's, the facts it projects), what it adds, and the
 * projection itself when the manifest projects it.
 */
export type CompiledFold = { x?: z.ZodType; adds: Add[]; projected?: Projection }

/** A fact's newest value a projection shows and leaves out of its x, since the fact's schema no longer takes it: the fact's name and the first issue. */
export type Outside = { name: string; why: string }

/** A card's fold that the manifest projects: the part it contributes, and each value it shows but leaves out of x. */
export type Projection = (card: Card, ctx: FoldCtx) => { part: Part; outside: Outside[] }

/**
 * A card's fold that the manifest projects: each kind the newest value of its fact over the card's lineage, none when
 * that is blank (empty or only whitespace), null or never written; its x those values by their facts' names that `x`
 * (`projectedX`) takes, none when none is. A value logged under an older, wider schema still shows, stays out of x, and
 * is named in `outside`.
 */
const projectionOf =
  (project: Projected, x: z.ZodType | undefined): Projection =>
  (_card, { own }) => {
    const shown = Object.entries(project).flatMap(([kind, spec]) => {
      const name = spec!.from.slice('fact:'.length)
      const fact = own.facts?.findLast((f) => f.name === name)
      const value = fact?.value
      return value === undefined || value === null || (typeof value === 'string' && !value.trim()) ? [] : [{ kind, name, value, by: fact!.by }]
    })
    if (!shown.length) return { part: {}, outside: [] }
    const checked = shown.map((s) => ({ ...s, held: x?.safeParse({ [s.name]: s.value }) }))
    const published = checked.filter(({ held }) => held?.success)
    const outside = [...new Map(checked.flatMap(({ name, held }) => (held && !held.success ? [[name, { name, why: issueWords(held.error.issues) }] as const] : []))).values()]
    const contributed = shown.map(({ kind, value, by }) => [kind, kind === 'title' ? { text: value, ...(by !== undefined && { by }) } : [value]])
    return { part: { ...Object.fromEntries(contributed), ...(published.length && { x: Object.fromEntries(published.map(({ name, value }) => [name, value])) }) }, outside }
  }

/** The x a projection publishes: each fact it projects, optional, by its fact's schema. */
const projectedX = (manifest: Manifest, project: Projected): z.ZodType | string => {
  const facts = [...new Set(Object.values(project).map((spec) => spec!.from.slice('fact:'.length)))]
  return zodOf({ type: 'object', additionalProperties: false, properties: Object.fromEntries(facts.map((name) => [name, manifest.facts![name]!.schema])) })
}

type Projected = NonNullable<NonNullable<Manifest['folds']>[string]['project']>
/** A hook of a manifest, its payload and answer schemas as zod. */
type CompiledHook = { spec: NonNullable<Manifest['hooks']>[string]; payload: z.ZodType; answer: z.ZodType }

/** A spawn field of a manifest, its value's schema as zod. */
export type CompiledField = { spec: NonNullable<NonNullable<Manifest['spawn']>['fields']>[string]; schema: z.ZodType }

/** An extension that may start. `requires` and `wants`: the capabilities it starts after, the core aside. `off`: its floors off. */
export type Accepted = {
  skills?: string[]
  id: string
  bundled: boolean
  /** A bundled extension that ships off, turned on by the config. */
  offUntilOn?: true
  dir: string
  text: string
  manifest: Manifest
  provides: string
  /** The system's settings parsed by `schema`, with its defaults. */
  settings: unknown
  /** The settings of each floor that sets its own, over the system's and parsed the same way. */
  floorSettings: Record<string, unknown>
  schema?: z.ZodType
  /** Its stores' schemas as zod. */
  schemas: StoreSchemas
  requires: string[]
  wants: string[]
  /** Its verbs and reads by name, as the manifest declares them. */
  verbs: Map<string, CompiledVerb>
  reads: Map<string, CompiledRead>
  /** Its folds by subject kind, as the manifest declares them. */
  folds: Map<string, CompiledFold>
  hooks: Map<string, CompiledHook>
  /** Its spawn fields by name, as the manifest declares them. */
  fields: Map<string, CompiledField>
  /** Its capability and every one it requires, directly or not: it is off on a floor where any of them is. */
  chain: string[]
  off: string[]
  problems: LoadProblem[]
  /** The items it contributes, by collection, read in place: only to collections it may add to. */
  contributed: ContributedItems
  /** What it tells the workers, the config's over its manifest's. */
  guidance?: Guided
}

/** A manifest's store schemas as zod: each session fact's by name, each stream's codes by stream. */
type StoreSchemas = { facts: Map<string, z.ZodType>; streams: Map<string, Map<string, z.ZodType>> }

/** An extension that may not start, and why. */
export type Refusal = { skills?: string[]; id: string; bundled: boolean; offUntilOn?: true; dir?: string; state: 'refused' | 'skipped' | 'off'; manifest?: Manifest; renderers: string[]; problems: LoadProblem[] }

/** `order`: the accepted, each after what it depends on. */
export type Resolved = { order: string[]; accepted: Map<string, Accepted>; refused: Map<string, Refusal> }

/** How an accepted extension's last start went, and its last halt when that threw. `at`: epoch ms. */
export type Outcome = { at: number; error?: { code: 'failed' | 'mismatch'; message: string }; halt?: string }

/**
 * What the board and `GET /extensions` show of every extension, the stores of those the tower accepted, and of those
 * that started: the chain around each verb or hook they wrap, its capabilities outermost first, and each hook's
 * answerers in fold order.
 * `launchers`: the capabilities whose launch contributors run, in resolved order.
 */
export type Registry = { extensions: ExtensionView[]; stores: ExtensionStores[]; chains: Record<string, string[]>; answers: Record<string, string[]>; launchers: string[] }

export const NO_EXTENSIONS: Registry = { extensions: [], stores: [], chains: {}, answers: {}, launchers: [] }

const error = (code: LoadProblem['code'], message: string, at?: string): LoadProblem => ({ lane: 'load', level: 'error', code, message, ...(at && { path: at }) })
const warn = (code: LoadProblem['code'], message: string, at?: string): LoadProblem => ({ lane: 'load', level: 'warn', code, message, ...(at && { path: at }) })


const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Each issue of a failed parse, at its path below `at`. */
const issuesOf = (issues: z.core.$ZodIssue[]): { path: string; message: string }[] =>
  issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ path: [...issue.path, key].join('.'), message: `unknown key ${key}` }))
      : issue.code === 'invalid_key'
        ? issuesOf(issue.issues).map((inner) => ({ path: issue.path.join('.'), message: inner.message }))
        : [{ path: issue.path.join('.'), message: issue.message }],
  )

/** A floor's own settings for an extension merged over the system's per key and parsed by its schema, when it sets any. */
const parsedOnFloor = (config: Config, id: string, schema: z.ZodType, project: string) => {
  const own = config.projects[project]?.extensions?.[id]?.settings
  return own === undefined ? undefined : parseSettings(schema, { ...config.extensions?.[id]?.settings, ...own }, `projects.${project}.extensions.${id}.settings`)
}

/** The settings of each floor that sets its own for an extension, and a problem for each that its schema refuses: that floor is left out. */
const floorSettingsIn = (config: Config, id: string, schema: z.ZodType): { settings: Record<string, unknown>; problems: LoadProblem[] } => {
  const parsed = Object.keys(config.projects).flatMap((project) => {
    const r = parsedOnFloor(config, id, schema, project)
    return r ? [[project, r] as const] : []
  })
  return {
    settings: Object.fromEntries(parsed.flatMap(([project, r]) => (r.ok ? [[project, r.value]] : []))),
    problems: parsed.flatMap(([, r]) => (r.ok ? [] : r.problems.map((p) => error('invalid', `${p.path}: ${p.message}`)))),
  }
}

/** A problem for each floor that sets settings on an extension that takes none. */
const floorsSettingNone = (config: Config, id: string): LoadProblem[] =>
  Object.keys(config.projects)
    .filter((project) => config.projects[project].extensions?.[id]?.settings !== undefined)
    .map((project) => error('invalid', `projects.${project}.extensions.${id}.settings: ${id} takes no settings`))

/** An extension's settings on one floor as the config stands: its own, or the system's where it sets none or its schema refuses them. */
export const settingsOn = (config: Config, a: Pick<Accepted, 'id' | 'settings' | 'schema'>, project: string): unknown => {
  const parsed = a.schema && parsedOnFloor(config, a.id, a.schema, project)
  return parsed?.ok ? parsed.value : a.settings
}

/** Settings parsed by an extension's schema: the value, or each problem at its key path below `at`. */
export const parseSettings = (schema: z.ZodType, value: unknown, at: string): { ok: true; value: unknown } | { ok: false; problems: { path: string; message: string }[] } => {
  const parsed = schema.safeParse(value)
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, problems: issuesOf(parsed.error.issues).map((i) => ({ path: [at, i.path].filter(Boolean).join('.'), message: i.message })) }
}

/** A found folder's manifest, when it reads and parses. */
export const manifestOf = (found: Found): Manifest | undefined => {
  if (found.text === undefined) return undefined
  try {
    const parsed = Manifest.safeParse(JSON.parse(found.text))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/** The tower version a manifest requires, refused before its keys are read when this tower can't meet it. */
const versionProblem = (required: string, tower: string): LoadProblem | undefined => {
  const [rm, rn] = versionOf(required)
  const [tm, tn] = versionOf(tower)
  if (rm > tm) return error('too-new', `needs tower ${rm}; this is ${tm}: tower update`, 'requires.tower')
  if (rm < tm) return error('too-old', `written for tower ${rm}; this is ${tm}: docs/migrating-to-${tm}.md in the tower's checkout says what changed for extensions, then raise requires.tower to "${tm}.0"`, 'requires.tower')
  if (rn > tn) return error('too-new', `needs tower ${required}; this is ${tower}: tower update`, 'requires.tower')
  return undefined
}

type SchemaNode = { properties?: Record<string, SchemaNode>; additionalProperties?: SchemaNode | boolean; 'x-since'?: string }

/** Every key the manifest uses that arrived after the tower version it requires: the outermost, not each below it. */
const newerKeys = (value: unknown, node: SchemaNode, required: string, at: string[] = []): { path: string; since: string }[] =>
  isObject(value)
    ? Object.entries(value).flatMap(([key, inner]) => {
        const child = node.properties?.[key] ?? (isObject(node.additionalProperties) ? node.additionalProperties : undefined)
        if (!child) return []
        const keyAt = [...at, key]
        const since = child['x-since']
        return since && !meets(required, since) && versionOf(since)[0] === versionOf(required)[0] ? [{ path: keyAt.join('.'), since }] : newerKeys(inner, child, required, keyAt)
      })
    : []

/** One warning per tower version the manifest's newer keys arrived in, naming them, at the first. */
const underDeclared = (raw: unknown, required: string): LoadProblem[] =>
  [...Map.groupBy(newerKeys(raw, MANIFEST_SCHEMA as SchemaNode, required), (key) => key.since)].map(([since, keys]) =>
    warn('under-declared', `uses ${keys.map((k) => k.path).join(', ')}, since ${since}, but requires tower ${required}: raise it to ${since}`, keys[0].path),
  )

/** The core's reads by name, the board among them: what a door may name of the core's. */
const CORE_READS: string[] = Object.keys({
  board: true,
  'conversations/<id>': true,
  'conversations/<id>/<conversation>': true,
  'conversations/<id>/tool/<call>': true,
  'timeline/<id>': true,
  'archive/<project>': true,
  'board/workers': true,
  'board/workers/<id>': true,
  'board/summary': true,
  perf: true,
  'perf/streams': true,
  machine: true,
  jobs: true,
  'changes/<id>': true,
  stats: true,
  landing: true,
  renderers: true,
  origins: true,
  config: true,
  patterns: true,
  'schema/shapes/<cap>': true,
  fields: true,
  'shelf/<project>/<n>': true,
  'shelf/<project>/<n>/<file>': true,
  'upload/<name>': true,
  'collection/<project>/<collection>/<item>': true,
  'titles/shelf/<project>/<n>': true,
  'titles/collection/<project>/<collection>': true,
  'shown/<id>/<path>': true,
  'thumbnail/<id>/<path>': true,
  'titles/shown/<id>': true,
  extensions: true,
  'extensions/preview': true,
  'extensions/preview/toggle': true,
  'runtimes/claude/launch': true,
  'runtimes/codex/launch': true,
  'runtimes/opencode/launch': true,
  'messaging/pending': true,
  'messaging/activity': true,
  'messaging/reach': true,
  'messaging/sent': true,
  'document/<project>/<repo>/<path>': true,
  'messaging/participants': true,
  'messaging/documents': true,
  'messaging/subjects': true,
  'messaging/refs': true,
  'messaging/locations': true,
  'messaging/threads': true,
  'messaging/thread/<m>': true,
  'messaging/history': true,
  'messaging/facts': true,
  'messaging/channels': true,
  'messaging/cooldown': true,
  'messaging/follows': true,
  'messaging/followers': true,
  'messaging/notice': true,
} satisfies Record<keyof Reads | Query | 'board', true>)

/** The doors that read a store: each names a read. The rest act on it: each names a verb of its owner's. */
const READ_DOORS = ['list', 'read']

/**
 * Why a door can't be one: a door that reads names a read of its owner's or of the core's, a door that acts names a
 * verb of its owner's, and neither names a deprecated one.
 */
const doorProblem = (manifest: Manifest, provides: string, door: string, to: string): string | undefined => {
  const { cap, name } = qualifiedOf(to)!
  const reads = READ_DOORS.includes(door)
  if (cap === 'tower') {
    if (!reads) return `${door} is a door that acts, and ${to} is the core's: it names a verb of ${provides}'s, the one writer of the store`
    return CORE_READS.includes(name) ? undefined : `${to} is no read of the core's: a door names the core's generic reads (tower/board, tower/collection/<project>/<collection>/<item>)`
  }
  if (cap !== provides) return `${to} is ${cap}'s: a door names a verb or read of ${provides} or of the core (tower/…)`
  const named = reads ? manifest.reads?.[name] : manifest.verbs?.[name]
  if (!named) return `${door} is a door that ${reads ? 'reads' : 'acts'}, and ${to} names no ${reads ? 'read' : 'verb'} of ${provides}'s manifest`
  return named.deprecated ? `${to} is deprecated since ${named.deprecated.since}: a door names what is current${named.deprecated.use ? `, ${named.deprecated.use}` : ''}` : undefined
}

/** What a manifest's checks break of the rules its schema can't say: a check's read is one of its reads, taking no params. */
const checkProblems = (manifest: Manifest): LoadProblem[] =>
  Object.entries(manifest.checks ?? {}).flatMap(([name, check]) => {
    if (check.read === undefined) return []
    const at = `checks.${name}.read`
    if (!Object.hasOwn(manifest.reads ?? {}, check.read)) return [error('invalid', `${check.read} is no read of its manifest's: a check reads one of its own reads`, at)]
    return paramsOf(check.read).length ? [error('invalid', `${check.read} takes params: a check reads one that takes none`, at)] : []
  })

/**
 * Why a stream's fact code can't declare its kind: the core folds no such kind, or the kind is the account's rate
 * limits and the stream is a floor's.
 */
const kindProblems = (manifest: Manifest): LoadProblem[] =>
  Object.entries(manifest.streams ?? {}).flatMap(([name, stream]) =>
    Object.entries(stream.facts).flatMap(([code, fact]) => {
      const at = `streams.${name}.facts.${code}.kind`
      if (fact.kind === undefined) return []
      if (!(FACT_KINDS as readonly string[]).includes(fact.kind)) return [error('invalid', `the core folds no kind ${fact.kind}: its kinds are ${FACT_KINDS.join(', ')}`, at)]
      return stream.scope === 'system' ? [] : [error('invalid', `${fact.kind} is the account's: a fact of it is in a system stream`, at)]
    }),
  )

/**
 * What a manifest's stores break of the rules its schema can't say: a collection is named `<provides>` or
 * `<provides>.<name>`, and a door names a current read (of the owner's or the core's) to read, or a verb of the owner's to act.
 */
const storeRuleProblems = (manifest: Manifest, provides: string): LoadProblem[] => {
  const doorsAt = (doors: Record<string, unknown> | undefined, at: string) =>
    Object.entries(doors ?? {}).flatMap(([door, to]) => (typeof to === 'string' ? [{ door, at: `${at}.doors.${door}`, to }] : []))
  const doors = [
    ...Object.entries(manifest.collections ?? {}).flatMap(([name, c]) => doorsAt(c.doors, `collections.${name}`)),
    ...Object.entries(manifest.streams ?? {}).flatMap(([name, s]) => doorsAt(s.doors, `streams.${name}`)),
  ]
  return [
    ...kindProblems(manifest),
    ...Object.keys(manifest.collections ?? {})
      .filter((name) => name !== provides && !name.startsWith(`${provides}.`))
      .map((name) => error('invalid', `collection ${name} is named by the capability: ${provides}, or ${provides}.<name>`, `collections.${name}`)),
    ...doors.flatMap(({ door, at, to }) => {
      const problem = doorProblem(manifest, provides, door, to)
      return problem ? [error('invalid', problem, at)] : []
    }),
  ]
}

/** Each renderer the manifest contributes that isn't named `<provides>` or `<provides>.<name>`, or takes a built-in's name. */
const rendererNameProblems = (manifest: Manifest, provides: string): LoadProblem[] =>
  Object.keys(manifest.renderers ?? {}).flatMap((name) => {
    if ((BUILT_IN_RENDERERS as readonly string[]).includes(name)) return [error('conflict', `renderer ${name} is the core's: name it ${provides} or ${provides}.<name>`, `renderers.${name}`)]
    return name === provides || new RegExp(`^${provides}\\.[a-z0-9-]+$`).test(name) ? [] : [error('invalid', `renderer ${name} is named by the capability: ${provides}, or ${provides}.<name>`, `renderers.${name}`)]
  })

/** The renderers the accepted extensions contribute, by name, each root resolved inside its extension's folder. */
export const contributedRenderers = (accepted: Iterable<Pick<Accepted, 'dir' | 'manifest' | 'provides'>>): Record<string, ContributedRenderer> =>
  Object.fromEntries(
    [...accepted].flatMap(({ dir, manifest, provides }) =>
      Object.entries(manifest.renderers ?? {}).map(([name, { root, ...rest }]) => [name, { ...rest, root: path.join(dir, root), from: provides }]),
    ),
  )

/**
 * The renderers an extension's manifest names, read as far as it goes: a manifest the tower can't take still says whose
 * a renderer is. One that is missing or no JSON says none, and stands for the one its id names.
 */
const renderersNamed = ({ found, manifest }: Pick<Read, 'found' | 'manifest'>): string[] => {
  if (manifest) return Object.keys(manifest.renderers ?? {})
  try {
    const raw: unknown = JSON.parse(found.text ?? '')
    return isObject(raw) && isObject(raw.renderers) ? Object.keys(raw.renderers) : []
  } catch {
    return [found.id]
  }
}

/** Why a renderer an extension contributes isn't served, and what the user does about it. */
export type HeldRenderer = { why: string; fix: string }

/**
 * The renderers of the extensions that don't run, by name: what their addresses, a shelf entry and the config's
 * `renderer` say in place of a name nobody declared. Of two extensions naming one, the one meant to run says why.
 */
export const heldRenderers = (refused: Iterable<Refusal>): Record<string, HeldRenderer> =>
  Object.fromEntries(
    [...refused]
      .sort((a, b) => Number(b.state === 'off') - Number(a.state === 'off'))
      .flatMap((r) => r.renderers.map((name) => [name, heldBy(r)])),
  )

/**
 * Why the config's `name` of a renderer shows nothing while its extension doesn't run, in a line, with both ways out:
 * an edit that turns the extension off is refused with this line too, and there the way out is dropping the name.
 */
export const heldLine = (name: string, { why, fix }: HeldRenderer): string => `renderer "${name}" isn't served: ${why}. What to do: drop this mention of it from the config, or ${fix}`

const heldBy = ({ id, state, offUntilOn, problems }: Refusal): HeldRenderer => {
  const whose = `it is the extension ${id}'s, which is ${stateName({ state, offUntilOn })}`
  if (state === 'off' && offUntilOn) return { why: whose, fix: `turn the extension on, setting extensions.${id}.off to false in the config` }
  if (state === 'off') return { why: whose, fix: `turn the extension on, removing extensions.${id}.off from the config` }
  const errors = problems.filter((p) => p.level === 'error')
  return { why: `${whose}: ${errors.map(problemLine).join('; ')}`, fix: PROBLEM_FIX[errors[0].code] }
}

/** A theme an accepted extension offers a renderer: `id` is `<provides>/<name>`, `file` its stylesheet inside the extension, `dir` the extension's folder. */
export type OfferedTheme = { id: string; title: string; file: string; extension: string; dir: string }

/** The themes the accepted extensions offer, by renderer, in the extensions' order. None loads until the config names it. */
export const offeredThemes = (accepted: Iterable<Pick<Accepted, 'id' | 'dir' | 'manifest' | 'provides'>>): Record<string, OfferedTheme[]> => {
  const offered: Record<string, OfferedTheme[]> = {}
  for (const { id, dir, manifest, provides } of accepted)
    for (const [renderer, themes] of Object.entries(manifest.themes ?? {}))
      offered[renderer] = [...(offered[renderer] ?? []), ...Object.entries(themes).map(([name, { title, file }]) => ({ id: `${provides}/${name}`, title, file: path.join(dir, file), extension: id, dir }))]
  return offered
}

/** Each items folder the manifest names that isn't a folder inside the extension. */
const itemFolderProblems = (manifest: Manifest, found: Found): LoadProblem[] =>
  Object.entries(manifest.items ?? {})
    .filter(([collection]) => !found.items?.[collection])
    .map(([collection, folder]) => error('invalid', `items.${collection} names "${folder}", which is no folder inside the extension`, `items.${collection}`))

/** Each link by which the manifest, the contract or a path the manifest names leads outside the extension's folder: what the tower would serve or read from there. */
const escapeProblems = (found: Found): LoadProblem[] => (found.escapes ?? []).map(({ key, message }) => error('invalid', message, key))

/**
 * Why an accepted extension's items can't join `collection`: it is no collection of its own, of the config's, or of a
 * capability it requires or wants; or another capability owns it, and only its owner writes it.
 */
const itemsRefusal = (a: Accepted, collection: string, accepted: Accepted[], config: Config): string | undefined => {
  const declarer = accepted.find((x) => Object.hasOwn(x.manifest.collections ?? {}, collection))
  if (declarer?.provides === a.provides) return undefined
  if (declarer?.manifest.collections![collection].owned) return `${declarer.provides} owns ${collection}: only it adds to it`
  const reached = [...requiredOf(a.manifest), ...Object.keys(a.manifest.wants ?? {})]
  if (declarer && reached.includes(declarer.provides)) return undefined
  const configDeclares = Object.hasOwn(config.collections ?? {}, collection) || Object.values(config.projects).some((p) => Object.hasOwn(p.collections ?? {}, collection))
  if (!declarer && configDeclares) return undefined
  return declarer
    ? `${collection} is ${declarer.provides}'s: require or want ${declarer.provides} to add to it`
    : `no extension or config entry declares a collection ${collection}`
}

/**
 * Each accepted extension with the items it may contribute, and a problem for each collection it may not add to: a
 * note while the capability it wants, whose name the collection carries, doesn't run, else the bound name it lacks.
 */
const withContributions = (accepted: Map<string, Accepted>, config: Config): Map<string, Accepted> => {
  const all = [...accepted.values()]
  return new Map(
    all.map((a) => {
      const refusals = Object.keys(a.contributed).flatMap((collection) => {
        const why = itemsRefusal(a, collection, all, config)
        return why ? [{ collection, why }] : []
      })
      if (!refusals.length) return [a.id, a]
      const contributed = Object.fromEntries(Object.entries(a.contributed).filter(([c]) => !refusals.some((r) => r.collection === c)))
      const problem = ({ collection, why }: { collection: string; why: string }): LoadProblem => {
        const cap = collection.split('.')[0]
        const path = `items.${collection}`
        if (Object.hasOwn(a.manifest.wants ?? {}, cap) && !a.wants.includes(cap)) return { lane: 'load', level: 'info', code: 'unmet', message: `items.${collection} joins no collection while ${cap}, which it wants, doesn't run`, path }
        return boundProblem(a.manifest, { cap, code: 'invalid', path, message: `items.${collection} joins no collection: ${why}` })
      }
      return [a.id, { ...a, contributed, problems: [...a.problems, ...refusals.map(problem)] }]
    }),
  )
}

/** The subject kinds the core folds: an extension's own are `<capability>.<kind>`. */
const CORE_KINDS = ['card', 'conversation', 'shown', 'collection', 'shelf', 'floor', 'board']

/** An extension's own subject kind split, `reviews.thread` into its capability and kind; `undefined` for the core's, a viewer subject's, items and one collection's. */
export const ownKindOf = (kind: string): { cap: string; kind: string } | undefined => {
  if (CORE_KINDS.includes(kind) || !kind.includes('.') || kind.startsWith('item.') || kind.startsWith('collection.')) return undefined
  const at = kind.indexOf('.')
  return { cap: kind.slice(0, at), kind: kind.slice(at + 1) }
}

/** The kinds whose subjects get their own part `x`: the rest sit in an owner's part, or are a card's conversations. */
const holdsX = (kind: string, collections: Manifest['collections']): boolean =>
  ['card', 'floor', 'board'].includes(kind) || (kind.startsWith('item.') && Object.hasOwn(collections ?? {}, kind.slice('item.'.length)))

/** Whether a JSON Schema holds an array at `list` whose entries require `key`. */
const listsKeyed = (schema: Record<string, unknown> | undefined, list: string): boolean => {
  const array = (schema?.properties as Record<string, { type?: unknown; items?: { properties?: Record<string, unknown>; required?: unknown } }> | undefined)?.[list]
  return array?.type === 'array' && Object.hasOwn(array.items?.properties ?? {}, 'key') && Array.isArray(array.items?.required) && array.items.required.includes('key')
}

/** The top-level properties of a fold's `x` its schema marks as fields maps, each with its schema. */
const fieldsMarked = (x: Record<string, unknown> | undefined): [string, Record<string, unknown>][] =>
  Object.entries((x?.properties as Record<string, Record<string, unknown>> | undefined) ?? {}).filter(([, schema]) => schema?.[FIELDS_MARK] === true)

/** Why a property marked as fields can't be one: it sits on a floor or the board, maps subject keys to objects whose properties are the fields, and names none `@`. */
const fieldsProblems = (kind: string, schema: Record<string, unknown>): string[] => {
  if (kind !== 'floor' && kind !== 'board') return [`fields are a floor's or the board's, where every renderer finds them: move this map to folds.floor.x or folds.board.x`]
  const entry = schema.additionalProperties as Record<string, unknown> | undefined
  if (schema.type !== 'object' || typeof entry !== 'object' || entry === null || typeof entry.properties !== 'object' || entry.properties === null) {
    return ['a fields map is an object keyed by subject key: type "object", with additionalProperties an object schema whose properties are the fields']
  }
  if (entry.additionalProperties === false || entry.unevaluatedProperties === false) return [`an entry of a fields map stays open, since each may hold its provenance at ${PROVENANCE}: drop additionalProperties false`]
  return Object.hasOwn(entry.properties, PROVENANCE) ? [`${PROVENANCE} is reserved for each entry's provenance, { "<field>": { writer, at } }, which the tower checks: name the field otherwise`] : []
}

/** An entry's provenance as a fields map holds it: who wrote each field and when. */
const ProvenanceShape = z.record(z.string(), z.strictObject({ writer: z.string().min(1), at: z.number() }))

/** A fold's `x` schema that also holds each fields map's keys to subject keys and its entries' provenance to its shape. */
const withFields = (x: z.ZodType, properties: string[]): z.ZodType =>
  x.superRefine((value, ctx) => {
    for (const property of properties) {
      const map = (value as Record<string, unknown> | undefined)?.[property]
      if (typeof map !== 'object' || map === null) continue
      for (const [key, entry] of Object.entries(map)) {
        const read = subjectKey(key)
        if (isBadKey(read)) ctx.addIssue({ code: 'custom', path: [property, key], message: `a fields map's keys are subject keys: ${read.message}, ${read.fix}` })
        else if (keyOf(read.subject, read.place) !== key) ctx.addIssue({ code: 'custom', path: [property, key], message: `a fields map's key is spelled as its subject's key is written, so every reader finds it: write ${keyOf(read.subject, read.place)}` })
        const provenance = (entry as Record<string, unknown> | null)?.[PROVENANCE]
        if (provenance === undefined) continue
        const checked = ProvenanceShape.safeParse(provenance)
        if (!checked.success) ctx.addIssue({ code: 'custom', path: [property, key, PROVENANCE], message: `provenance is { "<field>": { writer: "<id>@<version>", at: <epoch ms> } }: ${checked.error.issues[0]!.message}` })
      }
    }
  })

/**
 * Its folds with their `x` schemas as zod, or each rule they break: an own kind is `<provides>.<kind>` and declared in
 * `subjects`, another's is of a capability it requires or wants; a subject's `list` is an array of keyed entries in the
 * `x` of the fold at its `in`; `x` only on a card, a floor, the board, or an item of a collection it declares; `tidy`
 * only on a floor, `lines` and `marks` only on a card; a command's `on` names kinds as a fold does, and commands need `client`.
 */
export const compileFolds = (manifest: Manifest, provides: string): { folds: Map<string, CompiledFold>; problems: LoadProblem[] } => {
  const problems: LoadProblem[] = []
  const declares = (cap: string) => Object.hasOwn(manifest.requires, cap) || Object.hasOwn(manifest.wants ?? {}, cap)
  const kindProblem = (kind: string, at: string) => {
    const own = ownKindOf(kind)
    if (!own) return
    if (own.cap === provides) {
      if (!Object.hasOwn(manifest.subjects ?? {}, own.kind)) problems.push(error('invalid', `${kind} is ${provides}'s own kind, and subjects declares no ${own.kind}`, at))
    } else if (!declares(own.cap)) problems.push(error('invalid', `${kind} is a subject kind of ${own.cap}: declare requires.${own.cap}, or wants.${own.cap}`, at))
  }
  const folds = new Map<string, CompiledFold>()
  for (const [kind, spec] of Object.entries(manifest.folds ?? {})) {
    const at = `folds.${kind}`
    kindProblem(kind, at)
    const adds = spec.adds ?? []
    if (adds.includes('tidy') && kind !== 'floor') problems.push(error('invalid', 'tidy entries are a floor\'s', `${at}.adds`))
    if (adds.includes('lines') && kind !== 'card') problems.push(error('invalid', 'lines are a card\'s: tower whoami prints them', `${at}.adds`))
    if (adds.includes('title') && kind !== 'card') problems.push(error('invalid', "a title is a card's: what its worker is for", `${at}.adds`))
    if (adds.includes('hue') && kind !== 'card') problems.push(error('invalid', "a hue is a card's: its worker's identity colour", `${at}.adds`))
    if (adds.includes('marks') && kind !== 'card') problems.push(error('invalid', "marks are a card's: they sit on the lines its worker changed", `${at}.adds`))
    if (adds.includes('slots') && kind !== 'floor' && kind !== 'board') problems.push(error('invalid', "slots are a floor's or the board's: the slot loop fires them through slots['*']", `${at}.adds`))
    if (spec.x && !holdsX(kind, manifest.collections)) {
      problems.push(
        error('invalid', kind.startsWith('item.') ? `an item's x is its collection's: ${provides} declares no collection ${kind.slice('item.'.length)}` : `a ${kind} holds no x of its own: its fold adds only`, `${at}.x`),
      )
    }
    if (spec.project) {
      const wrong = projectionProblems(manifest, kind, spec)
      problems.push(...wrong)
      const x = wrong.length ? undefined : projectedX(manifest, spec.project)
      if (typeof x === 'string') problems.push(error('invalid', `no JSON Schema the tower reads: ${x}`, `${at}.project`))
      const zod = x && typeof x !== 'string' ? x : undefined
      folds.set(kind, { ...(zod && { x: zod }), adds: Object.keys(spec.project) as Add[], projected: projectionOf(spec.project, zod) })
      continue
    }
    const marked = fieldsMarked(spec.x)
    const wrongFields = marked.flatMap(([property, schema]) => fieldsProblems(kind, schema).map((why) => error('invalid', why, `${at}.x.properties.${property}`)))
    problems.push(...wrongFields)
    const x = spec.x && zodOf(spec.x)
    if (typeof x === 'string') problems.push(error('invalid', `no JSON Schema the tower reads: ${x}`, `${at}.x`))
    else folds.set(kind, { ...(x && { x: marked.length && !wrongFields.length ? withFields(x, marked.map(([property]) => property)) : x }), adds })
  }
  for (const [kind, subject] of Object.entries(manifest.subjects ?? {})) {
    if (subject.list !== undefined && !listsKeyed(manifest.folds?.[subject.in]?.x, subject.list)) {
      problems.push(error('invalid', `folds.${subject.in}.x holds no array ${subject.list} whose entries require key: where ${provides}.${kind}'s subjects sit`, `subjects.${kind}.list`))
    }
  }
  for (const [name, command] of Object.entries(manifest.commands ?? {})) for (const kind of command.on ?? []) kindProblem(kind, `commands.${name}.on`)
  for (const [name, command] of Object.entries(manifest.commands ?? {})) {
    if (command.accepts && !command.on) problems.push(error('invalid', 'accepts narrows the subjects its on offers it on: declare on', `commands.${name}.accepts`))
  }
  if (manifest.commands && !manifest.client) problems.push(error('invalid', 'commands are modules of its client folder: declare client', 'commands'))
  return { folds, problems }
}

/**
 * Why `runtimes.claude.plugins` teaches nothing: Claude skips a `--plugin-dir` it can't read and says nothing, so the
 * tower says it. A warning, since the extension's other doors work without it.
 */
const claudePluginProblems = (found: Found, manifest: Manifest): LoadProblem[] => {
  const folder = manifest.runtimes?.claude?.plugins
  if (found.claudePluginLack === 'folder') return [warn('invalid', `${folder} is no folder of this extension, so its sessions load no plugin: add the folder, or fix runtimes.claude.plugins`, 'runtimes.claude.plugins')]
  if (found.claudePluginLack === 'plugin.json') return [warn('invalid', `${folder} holds no .claude-plugin/plugin.json, so it is no Claude plugin: add one naming the plugin`, 'runtimes.claude.plugins')]
  return []
}

/** Why a session isn't given a skill the folder `skills` names should hold: a warning, since the rest of the extension works without it. */
const skillProblems = (found: Found): LoadProblem[] => (found.skillLacks ?? []).map((why) => warn('invalid', why, 'skills'))

/** A `cli` declares words for workers to type, and a worker learns a word from the guidance `tower whoami` lists. */
const unguidedWords = (manifest: Manifest, guided: Guided | undefined): LoadProblem[] => {
  const typed = [...Object.values(manifest.verbs ?? {}), ...Object.values(manifest.reads ?? {})].some((call) => call.cli)
  return typed && !guided ? [warn('cli', 'it declares words and no guidance, so no worker learns they exist: add guidance, its brief saying when to use them', 'guidance')] : []
}

/** The commands, views and verbs whose icon names an SVG its client folder doesn't hold. */
const iconProblems = (manifest: Manifest, client: ClientRead | undefined): LoadProblem[] =>
  [
    ...Object.entries(manifest.commands ?? {}).map(([name, c]) => [`commands.${name}`, c.words.icon] as const),
    ...Object.entries(manifest.views ?? {}).map(([name, v]) => [`views.${name}`, v.words.icon] as const),
    ...Object.entries(manifest.verbs ?? {}).map(([name, v]) => [`verbs.${name}`, v.words?.icon] as const),
  ].flatMap(([at, icon]) => {
    if (!icon || !SVG_PATH.test(icon) || client?.svgs.includes(icon)) return []
    return [error('invalid', `${icon} is no SVG of its client folder: add the file, or name one of the core's icons`, `${at}.words.icon`)]
  })

/**
 * Why a projected fold can't be read: it is a card's, alone on its kind (no x, no adds), and each kind it projects
 * names one of the manifest's facts, a string for `lines` and `title`.
 */
const projectionProblems = (manifest: Manifest, kind: string, spec: NonNullable<Manifest['folds']>[string]): LoadProblem[] => {
  const at = `folds.${kind}.project`
  if (kind !== 'card') return [error('invalid', "a projection reads facts over a card's lineage: only folds.card projects", at)]
  if (spec.x || spec.adds) return [error('invalid', 'a projected kind declares no x or adds: its fold is the projection, its x the facts it projects, and start returns none for it', at)]
  return Object.entries(spec.project!).flatMap(([add, projection]) => {
    const { from } = projection!
    const name = from.slice('fact:'.length)
    const fact = manifest.facts?.[name]
    if (!fact) return [error('invalid', `${from} names no fact of its manifest: declare facts.${name}`, `${at}.${add}.from`)]
    return fact.schema.type === 'string' ? [] : [error('invalid', `${add} are text: facts.${name}.schema is a string's`, `${at}.${add}.from`)]
  })
}

/**
 * The reads `tower x <capability> facts/<name>` can't reach, a writable fact's door taking that name: they stay reachable
 * by `GET`.
 */
const shadowedReads = (manifest: Manifest): LoadProblem[] =>
  Object.keys(manifest.reads ?? {}).flatMap((path) =>
    Object.entries(manifest.facts ?? {})
      .filter(([name, f]) => f.writable && matchRead(path, `facts/${name}`))
      .map(([name]) => warn('conflict', `tower x ${capabilityOf(manifest)} facts/${name} names the door of the writable fact ${name}, which this read's path takes too: the read is reached by GET only`, `reads.${path}`)),
  )

/** The stores' schemas as zod, or each that the tower can't read as a problem at its path. */
const storeSchemas = (manifest: Manifest): { schemas: StoreSchemas; problems: LoadProblem[] } => {
  const problems: LoadProblem[] = []
  const compiled = (schema: Record<string, unknown>, at: string): [z.ZodType] | [] => {
    const zod = zodOf(schema)
    if (typeof zod !== 'string') return [zod]
    problems.push(error('invalid', `${at} is no JSON Schema the tower reads: ${zod}`, at))
    return []
  }
  const facts = new Map(Object.entries(manifest.facts ?? {}).flatMap(([name, f]) => compiled(f.schema, `facts.${name}.schema`).map((zod) => [name, zod] as const)))
  const streams = new Map(
    Object.entries(manifest.streams ?? {}).map(([name, s]) => [
      name,
      new Map(Object.entries(s.facts).flatMap(([code, f]) => compiled(f.schema, `streams.${name}.facts.${code}.schema`).map((zod) => [code, zod] as const))),
    ]),
  )
  return { schemas: { facts, streams }, problems }
}

/** The tower version stream fact schemas are open from: what a manifest must require to be refused a closed one. */
const OPEN_FACTS = readStamps('2.208')

/** The tower version session fact and spawn field schemas are open from, as `OPEN_FACTS` is for stream facts. */
const OPEN_SESSION_FACTS = readStamps('2.209')

/** Whether `version` is `since` or later, at any major. */
const reaches = (version: string, since: string): boolean => {
  const [vm, vn] = versionOf(version)
  const [sm, sn] = versionOf(since)
  return vm > sm || (vm === sm && vn >= sn)
}

const OPENING = "drop this object's additionalProperties (or unevaluatedProperties) false, and keep any strictness in the fold"

/**
 * How a closed fact schema counts for a manifest requiring tower `required`: refused once it requires `since`, the
 * version the rule arrived in for that place, or a later one, warned below it, so a manifest written before the rule
 * keeps running and is told the fix.
 */
const closedFactProblem = (required: string, since: string, why: string) => (at: string): LoadProblem => {
  const fix = `${why}: ${OPENING}`
  return reaches(required, since) ? error('invalid', fix, at) : warn('invalid', `${fix}. A manifest requiring tower ${since} or later is refused for it`, at)
}

/** Each place below `schema` that closes an object, as a problem at `at` and the path into it. */
const closedIn = (schema: unknown, at: string, problem: (at: string) => LoadProblem): LoadProblem[] => closedAt(schema).map((closed) => problem(`${at}${closed ? `.${closed}` : ''}`))

/**
 * Each place a fact's schema closes an object to keys it doesn't name: a stream's facts, a session's facts, the spawn
 * fields logged as them and the message blocks its places write are their capability's, read by every implementation
 * of it, so a fact one writes with a field another doesn't name must still hold to the other's schema.
 */
const closedFacts = (manifest: Manifest): LoadProblem[] => {
  const required = manifest.requires.tower
  const stream = closedFactProblem(required, OPEN_FACTS, "a stream fact's schema is open, since every implementation of its capability reads the stream")
  const session = closedFactProblem(required, OPEN_SESSION_FACTS, "a session fact's schema is open, since every implementation of its capability reads the session's facts")
  const field = closedFactProblem(required, OPEN_SESSION_FACTS, "a spawn field's schema is open, since its value is logged as a session fact every implementation of its capability reads")
  const block = closedFactProblem(required, MESSAGE_SHAPES, "a message block's shape is open, since every implementation of its capability reads the messages its places wrote")
  return [
    ...Object.entries(manifest.streams ?? {}).flatMap(([name, s]) => Object.entries(s.facts).flatMap(([code, f]) => closedIn(f.schema, `streams.${name}.facts.${code}.schema`, stream))),
    ...Object.entries(manifest.facts ?? {}).flatMap(([name, f]) => closedIn(f!.schema, `facts.${name}.schema`, session)),
    ...Object.entries(manifest.spawn?.fields ?? {}).flatMap(([name, f]) => closedIn(f.schema, `spawn.fields.${name}.schema`, field)),
    ...messageShapes(manifest).flatMap(([at, shape]) => closedIn(shape, declaredAt(at), block)),
  ]
}

/** The JSON Schema at a dotted path of properties below `schema`, `undefined` where none is declared. */
const schemaAt = (schema: Record<string, unknown> | undefined, at: string[]): Record<string, unknown> | undefined =>
  at.reduce<Record<string, unknown> | undefined>((node, key) => (node?.properties as Record<string, Record<string, unknown>> | undefined)?.[key], schema)

/**
 * Its spawn fields with their schemas as zod, or each rule they break: a schema the tower reads, and `options.from`, a
 * path into its own floor part (`floor.x.<provides>.…`) where its floor fold's `x` declares an array.
 */
const compileFields = (manifest: Manifest, provides: string): { fields: Map<string, CompiledField>; problems: LoadProblem[] } => {
  const problems: LoadProblem[] = []
  const fields = new Map<string, CompiledField>()
  const own = `floor.x.${provides}.`
  for (const [name, spec] of Object.entries(manifest.spawn?.fields ?? {})) {
    const at = `spawn.fields.${name}`
    const from = spec.options?.from
    if (from !== undefined) {
      const path = from.startsWith(own) ? from.slice(own.length).split('.') : undefined
      if (!path) problems.push(error('invalid', `options come from its own floor part: ${own}<path>, not ${from}`, `${at}.options.from`))
      else if (schemaAt(manifest.folds?.floor?.x, path)?.type !== 'array') problems.push(error('invalid', `folds.floor.x declares no array at ${path.join('.')}: where ${from} reads the options`, `${at}.options.from`))
    }
    const schema = zodOf(spec.schema)
    if (typeof schema === 'string') problems.push(error('invalid', `no JSON Schema the tower reads: ${schema}`, `${at}.schema`))
    else fields.set(name, { spec, schema })
  }
  return { fields, problems }
}

type Read = {
  found: Found
  claims?: string
  manifest?: Manifest
  problems: LoadProblem[]
  settings?: unknown
  schema?: z.ZodType
  verbs?: Map<string, CompiledVerb>
  reads?: Map<string, CompiledRead>
  hooks?: Map<string, CompiledHook>
  schemas?: StoreSchemas
  folds?: Map<string, CompiledFold>
  fields?: Map<string, CompiledField>
  guidance?: Guided
}

/** Whether a JSON Schema takes an object that must hold `project`, a string. */
const requiresProject = (schema: Record<string, unknown> | undefined): boolean => {
  const properties = schema?.properties as Record<string, { type?: unknown }> | undefined
  return schema?.type === 'object' && properties?.project?.type === 'string' && Array.isArray(schema.required) && schema.required.includes('project')
}

type Cli = NonNullable<NonNullable<Manifest['verbs']>[string]['cli']>

/** Whether a reply field's schema is a string, or lines. */
const printsAsText = (field: Record<string, unknown>) => field.type === 'string' || (field.type === 'array' && (field.items as Record<string, unknown> | undefined)?.type === 'string')

/** Why a `cli`'s `stdin`, `positional` and `print` don't hold against the fields and the reply they name. */
const cliFieldProblems = (cli: Cli, fields: WordField[], reply: Record<string, unknown> | undefined, at: string): LoadProblem[] => {
  const field = (name: string) => fields.find((f) => f.name === name)
  const absent = (key: string, names: string[]) => names.filter((name) => !field(name)).map((name) => error('cli', `${key} names ${name}, which it has no field of`, `${at}.${key}`))
  const stdin = cli.stdin === undefined ? undefined : field(cli.stdin)
  const positional = cli.positional ?? []
  const printed = cli.print === undefined ? undefined : (reply?.properties as Record<string, Record<string, unknown>> | undefined)?.[cli.print]
  return [
    ...absent('stdin', cli.stdin === undefined ? [] : [cli.stdin]),
    ...(stdin && (stdin.takes !== 'string' || stdin.many) ? [error('cli', `stdin names ${stdin.name}, which is no string: stdin is text`, `${at}.stdin`)] : []),
    ...(stdin && positional.includes(stdin.name) ? [error('cli', `${stdin.name} is both stdin and positional`, `${at}.stdin`)] : []),
    ...absent('positional', positional),
    ...positional.slice(0, -1).filter((name) => field(name)?.many).map((name) => error('cli', `${name} is an array and takes all that is left: only the last positional may be one`, `${at}.positional`)),
    ...(new Set(positional).size === positional.length ? [] : [error('cli', 'names a field twice', `${at}.positional`)]),
    ...(cli.print !== undefined && !printed ? [error('cli', `print names ${cli.print}, which its reply has no field of`, `${at}.print`)] : []),
    ...(printed && !printsAsText(printed) ? [error('cli', `print names ${cli.print}, which is neither a string nor lines`, `${at}.print`)] : []),
  ]
}

/**
 * What breaks a manifest's `cli`: a key naming a field that is missing or of the wrong type, a usage that doesn't start
 * with its word, a read's `cli` naming no word, and a word another word or name of the extension already answers to.
 */
const cliProblems = (manifest: Manifest): LoadProblem[] => {
  const words = wordsOf(manifest)
  const entries = [
    ...Object.entries(manifest.verbs ?? {}).map(([name, v]) => ({ at: `verbs.${name}`, name, cli: v.cli, reply: v.reply })),
    ...Object.entries(manifest.reads ?? {}).map(([name, r]) => ({ at: `reads.${name}`, name, cli: r.cli, reply: r.reply })),
  ]
  return entries.flatMap(({ at, name, cli, reply }) => {
    if (!cli) return []
    const word = words.find((w) => w.name === name)!
    const typed = word.word
    if (typed === undefined) return [...cliFieldProblems(cli, word.fields, reply, at), error('cli', 'a read is a word when its cli names one: add word', at)]
    const taken = words.find((w) => w.name !== name && (w.word === typed || w.name === typed))
    return [
      ...cliFieldProblems(cli, word.fields, reply, at),
      ...(taken ? [error('cli', `${typed} is also ${taken.kind} ${taken.name}: two words may not share a name`, `${at}.word`)] : []),
      ...(cli.usage !== undefined && cli.usage !== typed && !cli.usage.startsWith(`${typed} `) ? [error('cli', `usage starts with its word, ${typed}`, `${at}.usage`)] : []),
    ]
  })
}

/**
 * A manifest's verbs, reads and hooks with their schemas as zod, or each reason they can't be: a schema the tower can't
 * read, a project-scoped one that names no floor, a verb named `read` (which `ctx.deps.<cap>.read` holds), and a name
 * two of them share, since a provider's names share one namespace.
 */
const compileCalls = (manifest: Manifest): { verbs: Map<string, CompiledVerb>; reads: Map<string, CompiledRead>; hooks: Map<string, CompiledHook>; problems: LoadProblem[] } => {
  const problems: LoadProblem[] = []
  const compiled = (schema: Record<string, unknown>, at: string): z.ZodType | undefined => {
    const zod = zodOf(schema)
    if (typeof zod !== 'string') return zod
    problems.push(error('invalid', `no JSON Schema the tower reads: ${zod}`, at))
    return undefined
  }
  const verbs = new Map<string, CompiledVerb>()
  for (const [name, spec] of Object.entries(manifest.verbs ?? {})) {
    const at = `verbs.${name}`
    if (spec.scope === 'project' && !requiresProject(spec.input)) problems.push(error('invalid', "a project-scoped verb's input requires project, a string: the floor it acts on", `${at}.input`))
    if (name === 'read') problems.push(error('invalid', 'no verb is named read: ctx.deps.<capability>.read holds its reads', at))
    if (Object.hasOwn(manifest.reads ?? {}, name)) problems.push(error('invalid', `${name} is a verb and a read: a provider's verbs and reads share one namespace`, at))
    const input = compiled(spec.input, `${at}.input`)
    const reply = compiled(spec.reply, `${at}.reply`)
    if (input && reply) verbs.set(name, { spec, input, reply })
  }
  const reads = new Map<string, CompiledRead>()
  for (const [name, spec] of Object.entries(manifest.reads ?? {})) {
    const at = `reads.${name}`
    if (spec.scope === 'project' && !paramsOf(name).includes('project') && !requiresProject(spec.query)) {
      problems.push(error('invalid', 'a project-scoped read names its floor: a <project> param, or project, a string, required in its query', at))
    }
    if (spec.serves !== undefined ? spec.reply !== undefined : spec.reply === undefined) {
      problems.push(error('invalid', spec.serves === 'file' ? 'a read that serves a file declares no reply: its handler answers {file}'
        : spec.serves === 'bytes' ? 'a read that serves bytes declares no reply: its handler answers ReadBytes' : 'a read declares its reply, unless it serves a file or bytes', at))
      continue
    }
    const query = spec.query && compiled(spec.query, `${at}.query`)
    const reply = spec.serves === 'file' ? FILE_SERVED : spec.serves === 'bytes' ? BYTES_SERVED : compiled(spec.reply!, `${at}.reply`)
    if (reply && (!spec.query || query)) reads.set(name, { spec, ...(query && { query }), reply })
  }
  const hooks = new Map<string, CompiledHook>()
  for (const [name, spec] of Object.entries(manifest.hooks ?? {})) {
    const at = `hooks.${name}`
    const shared = [Object.hasOwn(manifest.verbs ?? {}, name) && 'a verb', Object.hasOwn(manifest.reads ?? {}, name) && 'a read'].filter(Boolean)
    if (shared.length) problems.push(error('invalid', `${name} is a hook and ${shared.join(' and ')}: a provider's verbs, reads and hooks share one namespace`, at))
    const payload = compiled(spec.payload, `${at}.payload`)
    const answer = compiled(spec.answer, `${at}.answer`)
    if (payload && answer) hooks.set(name, { spec, payload, answer })
  }
  return { verbs, reads, hooks, problems }
}

/** The lanes that name other capabilities' verbs and hooks: `around` wraps a verb or a hook, `answers` answers a hook. */
const TARGET_LANES = ['around', 'answers'] as const
type TargetLane = (typeof TARGET_LANES)[number]

/** Each verb or hook a manifest wraps or answers, by lane, split into its capability and name. */
const targetsOf = (manifest: Manifest) =>
  TARGET_LANES.flatMap((lane) => Object.keys(manifest[lane] ?? {}).map((target) => ({ lane, target, ...qualifiedOf(target)! })))

/** Why `name` is no target of `lane` in a provider that declares `verbs` and `hooks`. */
const missingTarget = (lane: TargetLane, cap: string, name: string, verbs: string[], hooks: string[]): string | undefined => {
  if (lane === 'answers') return hooks.includes(name) ? undefined : `${cap} has no hook ${name}: answers names a hook`
  return verbs.includes(name) || hooks.includes(name) ? undefined : `${cap} has no verb or hook ${name}`
}

/** A name a manifest takes from another capability that its provider doesn't declare: the key that takes it, and why. */
type BoundMiss = { cap: string; code: 'unmet' | 'invalid'; path: string; message: string }

/** The provider of a capability as a dependent reads it: its id, the capability and version, for a miss to name. */
const providerWords = (provider: Read) => `${provider.found.id} provides ${capabilityOf(provider.manifest!)} ${provider.manifest!.version}, which`

/**
 * Whether `provider` declares `kind` as a subject kind of its own, or, where `regions` counts, a region over
 * `<cap>.<kind>`: a region hands its subjects to the views and commands offered in it, though they never sit on the
 * board, so a fold alone needs the declared kind.
 */
const declaresKind = (provider: Read, cap: string, kind: string, regions: boolean): boolean =>
  Object.hasOwn(provider.manifest!.subjects ?? {}, kind) || (regions && Object.values(provider.manifest!.regions ?? {}).some((region) => region.subject === `${cap}.${kind}`))

/** Each `/x/<cap>/<module>` a client folder's modules import, by the key it is said at: `client.<module>`. */
const clientImportsOf = (client: ClientRead | undefined): { path: string; cap: string; module: string }[] =>
  Object.entries(client?.imports ?? {}).flatMap(([from, imports]) =>
    imports.flatMap((spec) => {
      const match = /^\/x\/([^/]+)\/(.+)$/.exec(spec)
      return match ? [{ path: `client.${from}`, cap: match[1], module: match[2] }] : []
    }),
  )

/**
 * Every name `r`'s manifest takes from another capability that the capability's provider lacks, in five lanes: the
 * verbs and hooks it wraps and answers, the subject kinds it folds and offers commands on (both of a capability it
 * requires or wants, in range), the kinds its views mount on and its regions sit over, and the client modules its own
 * import from `/x/<cap>/`. `provider` is the capability's provider while it may run; a lane on one with none names
 * nothing, since `requires` and `wants` say that. Views, regions and imports add no edge to the graph: they are checked
 * against whatever provides the capability.
 */
const boundMisses = (r: Read, provider: (cap: string) => Read | undefined): BoundMiss[] => {
  const manifest = r.manifest!
  const own = capabilityOf(manifest)
  const declared = (cap: string) => {
    const p = provider(cap)
    const range = manifest.requires[cap] ?? manifest.wants?.[cap]
    return p && range !== undefined && meets(p.manifest!.version, range) ? p : undefined
  }
  const other = (cap: string) => cap !== 'tower' && cap !== own
  const targets = targetsOf(manifest).flatMap(({ lane, target, cap, name }): BoundMiss[] => {
    const p = other(cap) ? declared(cap) : undefined
    if (!p || !missingTarget(lane, cap, name, Object.keys(p.manifest!.verbs ?? {}), Object.keys(p.manifest!.hooks ?? {}))) return []
    const lacks = lane === 'answers' ? `hook ${name}, so this answer` : `verb or hook ${name}, so this link`
    return [{ cap, code: 'unmet', path: `${lane}.${target}`, message: `${providerWords(p)} has no ${lacks} stays idle until it does` }]
  })
  const kinds = (named: [path: string, kinds: string[]][], of: (cap: string) => Read | undefined, regions: boolean, part: string): BoundMiss[] =>
    named.flatMap(([path, list]) =>
      list.flatMap((kind): BoundMiss[] => {
        const split = ownKindOf(kind)
        const p = split && other(split.cap) ? of(split.cap) : undefined
        return p && !declaresKind(p, split!.cap, split!.kind, regions) ? [{ cap: split!.cap, code: 'unmet', path, message: `${providerWords(p)} has no subject kind ${split!.kind}, so ${part} stays idle until it does` }] : []
      }),
    )
  const folds = kinds(Object.keys(manifest.folds ?? {}).map((kind) => [`folds.${kind}`, [kind]]), declared, false, 'this fold')
  const commands = kinds(Object.entries(manifest.commands ?? {}).map(([name, c]) => [`commands.${name}.on`, c.on ?? []]), declared, true, 'this command')
  const views = kinds(Object.entries(manifest.views ?? {}).map(([name, v]) => [`views.${name}.on`, v.on]), provider, true, 'this view')
  const regions = kinds(Object.entries(manifest.regions ?? {}).map(([id, region]) => [`regions.${id}.subject`, [region.subject]]), provider, true, 'this region')
  const imports = clientImportsOf(r.found.client).flatMap(({ path, cap, module }): BoundMiss[] => {
    const p = other(cap) ? provider(cap) : undefined
    return p && !Object.hasOwn(p.found.client?.exports ?? {}, module) ? [{ cap, code: 'unmet', path, message: `imports /x/${cap}/${module}, and ${providerWords(p)} serves no client module ${module}: what uses it fails in the page` }] : []
  })
  return [...targets, ...folds, ...commands, ...views, ...regions, ...imports]
}

/**
 * What a bound name its provider lacks costs the extension of `manifest`: a warning, and the part that names it idle
 * while the rest runs, under `requires` as under `wants`. The one place its level is decided. An error here refuses an
 * extension in `resolve`'s lanes, but not for items: `withContributions` runs on extensions already accepted, so a
 * refusal there needs a place of its own.
 */
const boundProblem = (_manifest: Manifest, miss: BoundMiss): LoadProblem => warn(miss.code, miss.message, miss.path)

/** The core's verbs and hooks by name, as a target names them after `tower/`. */
const CORE_VERBS = Object.keys(VERBS)
const CORE_HOOKS = Object.keys(HOOKS)

/**
 * What a manifest's `around` and `answers` break of the rules its schema can't say: each target is the core's, its own,
 * or of a capability it requires or wants, and the core's and its own exist. Another capability's are checked against
 * its provider as the extensions resolve.
 */
const targetProblems = (manifest: Manifest, provides: string): LoadProblem[] =>
  targetsOf(manifest).flatMap(({ lane, target, cap, name }) => {
    const at = `${lane}.${target}`
    if (cap === 'tower') {
      const missing = missingTarget(lane, cap, name, CORE_VERBS, CORE_HOOKS)
      return missing ? [error('invalid', missing, at)] : []
    }
    if (cap === provides) {
      const missing = missingTarget(lane, cap, name, Object.keys(manifest.verbs ?? {}), Object.keys(manifest.hooks ?? {}))
      return missing ? [error('invalid', missing, at)] : []
    }
    if (Object.hasOwn(manifest.requires, cap) || Object.hasOwn(manifest.wants ?? {}, cap)) return []
    return [error('invalid', `${target} is ${cap}'s: declare requires.${cap} or wants.${cap} to ${lane === 'around' ? 'wrap' : 'answer'} it`, at)]
  })

/**
 * A manifest in a shape the tower no longer takes, refused with what to write instead: `plugins`, which moved under its
 * runtime in 2.0, and `themes` as a list of files per renderer, which became themes by name in 2.34.
 */
const oldShapeProblems = (raw: unknown): LoadProblem[] => [
  ...(isObject(raw) && 'plugins' in raw
    ? [error('invalid', 'plugins.claude moved to runtimes.claude.plugins in 2.0: write "runtimes": { "claude": { "plugins": "<its folder>" } } and remove plugins', 'plugins')]
    : []),
  ...(isObject(raw) && isObject(raw.themes)
    ? Object.entries(raw.themes)
        .filter(([, themes]) => Array.isArray(themes))
        .map(([renderer]) =>
          error('invalid', `themes is now { <renderer>: { <name>: { title, file } } }: a list of files was the 2.30 form. Write "${renderer}": { "<name>": { "title": "<what a picker calls it>", "file": "<its stylesheet>" } }, and users pick it with renderers.${renderer}.theme (docs/extending/renderers.md, "Write a theme")`, `themes.${renderer}`),
        )
    : []),
]

/** A view's regions are among the manifest's own, a view replaces a core view, and a region holding views says the room it gives. */
const viewProblems = (manifest: Manifest): LoadProblem[] => [
  ...Object.entries(manifest.views ?? {}).flatMap(([name, view]) =>
    (view.regions ?? []).filter((id) => !manifest.regions?.[id]).map((id) => error('invalid', `views.${name} declares region ${id}, which regions doesn't hold`, `views.${name}.regions`)),
  ),
  ...Object.entries(manifest.views ?? {}).flatMap(([name, view]) =>
    view.replaces !== undefined && !CORE_VIEWS.some((core) => core.id === view.replaces)
      ? [error('invalid', `views.${name} replaces ${view.replaces}, which is no core view: name one of ${CORE_VIEWS.map((core) => core.id).join(', ')}`, `views.${name}.replaces`)]
      : [],
  ),
  ...Object.entries(manifest.regions ?? {}).flatMap(([id, region]) =>
    region.holds.includes('views') && !region.scale ? [error('invalid', `regions.${id} holds views: give the scale each gets, chip, row, cell or pane`, `regions.${id}.scale`)] : [],
  ),
]

/** A key of a region's layout in a manifest that is the user's alone, at its path. */
const USER_LAYOUT_KEY = new RegExp(`^regions\\..+\\.layout\\.(${USER_LAYOUT_KEYS.join('|')})$`)

/**
 * Each region a manifest lays out that a renderer declares itself: an extension lays out only its own regions, so
 * that layout is ignored (decision `region-overflow`). A warning, not a refusal: its views and region still work.
 */
export const rendererLayoutProblems = (manifest: Manifest, renderers: RendererRegions): LoadProblem[] =>
  Object.entries(manifest.regions ?? {}).flatMap(([id, region]) => {
    const declaring = renderers.filter((r) => r.regions.includes(id)).map((r) => r.name)
    return region.layout && declaring.length
      ? [warn('invalid', `${manifest.id} lays out region ${id}, which ${declaring.join(' and ')} ${declaring.length > 1 ? 'declare' : 'declares'}: an extension lays out only its own regions, so this layout is ignored`, `regions.${id}.layout`)]
      : []
  })

/** `manifest` with no layout of a region one of `renderers` declares: an extension lays out only its own regions. */
const ownLayouts = (manifest: Manifest, renderers: RendererRegions): Manifest => {
  const taken = (id: string) => renderers.some((r) => r.regions.includes(id))
  if (!Object.keys(manifest.regions ?? {}).some(taken)) return manifest
  return { ...manifest, regions: Object.fromEntries(Object.entries(manifest.regions!).map(([id, { layout, ...region }]) => [id, taken(id) ? region : { ...region, ...(layout && { layout }) }])) }
}

/**
 * `resolved` as the board shows it against the regions `renderers` declare: each extension's `rendererLayoutProblems`
 * added to its problems, and its layout of those regions dropped, so no renderer reading the board lays one out.
 */
export const withRendererLayouts = (resolved: Resolved, renderers: RendererRegions): Resolved => {
  const added = <T extends { manifest?: Manifest; problems: LoadProblem[] }>(e: T): T =>
    e.manifest ? { ...e, manifest: ownLayouts(e.manifest, renderers), problems: [...e.problems, ...rendererLayoutProblems(e.manifest, renderers)] } : e
  return {
    order: resolved.order,
    accepted: new Map([...resolved.accepted].map(([id, a]) => [id, added(a)])),
    refused: new Map([...resolved.refused].map(([id, r]) => [id, added(r)])),
  }
}

/**
 * A name the manifest gives a verb, a command or a view alike: pins, hides and what a viewer has seen name each by
 * `<cap>/<name>`, one id space, so the two would pin and hide as one (decision `region-overflow`).
 */
const idSpaceProblems = (manifest: Manifest): LoadProblem[] => {
  const kinds = { verbs: manifest.verbs, commands: manifest.commands, views: manifest.views }
  const named = Object.entries(kinds).flatMap(([kind, names]) => Object.keys(names ?? {}).map((name) => ({ kind, name })))
  return [...Map.groupBy(named, (n) => n.name)]
    .filter(([, alike]) => alike.length > 1)
    .map(([name, alike]) => error('invalid', `${name} names a ${alike.map((n) => n.kind.slice(0, -1)).join(' and a ')}: pins and hides name each by ${capabilityOf(manifest)}/${name}, so give each its own name`, alike.map((n) => `${n.kind}.${name}`).join(', ')))
}

/**
 * What an extension tells the workers: the config's `brief` and `full` over the manifest's, its `also` added after the
 * full text as the user's. `undefined` when neither says anything; why, when the config adds to guidance with no brief to list it by.
 */
export const guidanceOf = (manifest: Manifest['guidance'], config: GuidanceConfig | undefined): Guided | undefined | string => {
  const brief = config?.brief ?? manifest?.brief
  const full = [config?.full ?? manifest?.full, config?.also && `The user adds: ${config.also}`].filter((text) => text !== undefined).join('\n\n')
  if (brief === undefined) return full ? 'the extension gives no brief, so give one: the line workers read in `tower whoami`' : undefined
  return { brief, ...(full && { full }) }
}

/** One extension's config entry, manifest and settings, read in that order; the first that refuses it ends the read. */
export const readOne = (found: Found, entry: ExtensionConfig | undefined, tower: string): Read => {
  const at = `extensions.${found.id}`
  if (!found.bundled && typeof entry?.path !== 'string') return { found, problems: [error('invalid', `${at} names no bundled extension, so it takes path: the absolute folder holding its extension.json`)] }
  if (!found.bundled && !path.isAbsolute(entry!.path!)) return { found, problems: [error('invalid', `${at}.path takes an absolute folder, not ${JSON.stringify(entry!.path)}`)] }
  if (found.escapes?.length) return { found, problems: escapeProblems(found) }
  if (found.text === undefined) return { found, problems: [error('invalid', `no extension.json in ${found.dir}`)] }
  let raw: unknown
  try {
    raw = JSON.parse(found.text)
  } catch (err) {
    return { found, problems: [error('invalid', `extension.json is no JSON: ${(err as Error).message}`)] }
  }
  const claims = isObject(raw) ? [raw.provides, raw.id].find((name): name is string => typeof name === 'string') : undefined
  const requiredTower = isObject(raw) && isObject(raw.requires) ? raw.requires.tower : undefined
  const tooFar = typeof requiredTower === 'string' && /^\d+\.\d+$/.test(requiredTower) ? versionProblem(requiredTower, tower) : undefined
  if (tooFar) return { found, claims, problems: [tooFar] }
  const reshaped = oldShapeProblems(raw)
  if (reshaped.length) return { found, claims, problems: reshaped }
  const parsed = Manifest.safeParse(raw)
  if (!parsed.success) {
    const unknown = (i: { path: string; message: string }) =>
      /^runtimes\.[^.]+$/.test(i.path)
        ? `${i.message}: runtimes are keyed by a runtime this tower knows, ${RUNTIMES.join(', ')}`
        : USER_LAYOUT_KEY.test(i.path)
          ? `${i.message}: ${USER_LAYOUT_KEYS.join(', ')} are the user's: a manifest's layout gives order, hidden and options`
          : `${i.message}: this tower is ${tower}. If the key is newer, raise requires.tower; otherwise it's a typo`
    return { found, claims, problems: issuesOf(parsed.error.issues).map((i) => error('invalid', i.message.startsWith('unknown key') ? unknown(i) : i.message, i.path)) }
  }
  const manifest = parsed.data
  if (!found.bundled && (BUNDLED as readonly string[]).includes(manifest.id)) return { found, claims, manifest, problems: [error('invalid', `${manifest.id} is a bundled extension's id: give yours an id of its own, with provides: "${manifest.id}" to replace the bundled one, or delete its entry if it is a copy of the bundled one`, 'id')] }
  if (manifest.id !== found.id) return { found, claims, manifest, problems: [error('invalid', `id is "${manifest.id}", but ${found.bundled ? 'its folder' : 'the config'} names it "${found.id}": a copied folder keeps the id it was written with`, 'id')] }
  const schema = manifest.settings && zodOf(manifest.settings)
  if (typeof schema === 'string') return { found, claims, manifest, problems: [error('invalid', `settings is no JSON Schema the tower reads: ${schema}`, 'settings')] }
  if (!schema && entry?.settings !== undefined) return { found, claims, manifest, problems: [error('invalid', `${at}.settings: ${found.id} takes no settings`)] }
  const marks = offeredSettings(manifest.settings).problems
  if (marks.length) return { found, claims, manifest, problems: marks.map((p) => error('invalid', p.message, p.key)) }
  const settings = schema && parseSettings(schema, entry?.settings ?? {}, `${at}.settings`)
  if (settings && !settings.ok) return { found, claims, manifest, problems: settings.problems.map((p) => error('invalid', `${p.path}: ${p.message}`)) }
  const guidance = entry?.guidance === undefined ? { success: true as const, data: undefined } : GuidanceConfig.safeParse(entry.guidance)
  if (!guidance.success) return { found, claims, manifest, problems: issuesOf(guidance.error.issues).map((i) => error('invalid', `${at}.guidance${i.path ? `.${i.path}` : ''}: ${i.message}`)) }
  const guided = guidanceOf(manifest.guidance, guidance.data)
  if (typeof guided === 'string') return { found, claims, manifest, problems: [error('invalid', `${at}.guidance: ${guided}`)] }
  const calls = compileCalls(manifest)
  if (calls.problems.length) return { found, claims, manifest, problems: calls.problems }
  const targets = targetProblems(manifest, capabilityOf(manifest))
  if (targets.length) return { found, claims, manifest, problems: targets }
  const stores = storeSchemas(manifest)
  const folds = compileFolds(manifest, capabilityOf(manifest))
  const fields = compileFields(manifest, capabilityOf(manifest))
  const closed = closedFacts(manifest)
  const broken = [...closed.filter((p) => p.level === 'error'), ...itemFolderProblems(manifest, found), ...rendererNameProblems(manifest, capabilityOf(manifest)), ...storeRuleProblems(manifest, capabilityOf(manifest)), ...stores.problems, ...folds.problems, ...checkProblems(manifest), ...cliProblems(manifest), ...fields.problems, ...viewProblems(manifest), ...idSpaceProblems(manifest), ...iconProblems(manifest, found.client), ...messageShapeProblems(manifest)]
  if (broken.length) return { found, claims, manifest, problems: broken }
  const warnings = [
    ...ownContractProblems(found, manifest),
    ...Object.entries(found.client?.unreadable ?? {}).map(([module, why]) => warn('invalid', `client module ${module} doesn't parse: ${why}`, 'client')),
    ...shadowedReads(manifest),
    ...claudePluginProblems(found, manifest),
    ...skillProblems(found),
    ...unguidedWords(manifest, guided),
    ...underDeclared(raw, manifest.requires.tower),
    ...closed.filter((p) => p.level === 'warn'),
  ]
  return { found, claims, manifest, problems: warnings, settings: settings?.value, schema, verbs: calls.verbs, reads: calls.reads, hooks: calls.hooks, schemas: stores.schemas, folds: folds.folds, fields: fields.fields, ...(guided && { guidance: guided }) }
}

/** Each `message` a manifest declares that is no JSON Schema the tower reads. */
const messageShapeProblems = (manifest: Manifest): LoadProblem[] =>
  messageShapes(manifest).flatMap(([at, shape]) => {
    const schema = zodOf(shape)
    return typeof schema === 'string' ? [error('invalid', `no JSON Schema the tower reads: ${schema}`, declaredAt(at))] : []
  })

/**
 * Why a user's extension can't replace a bundled one: the bundled `contract.json` holds a name at the major it claims
 * that its manifest lacks, so dependents would meet half a capability.
 */
export const replacementProblem = (manifest: Manifest, found: Found, bundled: Found | undefined): LoadProblem | undefined => {
  if (found.bundled || bundled?.contract === undefined) return undefined
  const contract = parseContract(bundled.contract)
  if (typeof contract === 'string') return undefined
  const gone = goneFrom(contract, manifest, found.client)
  return gone.length ? error('contract', `${found.id} provides ${contract.provides} ${manifest.version} but has no ${gone.join(', ')}, which ${contract.provides} ${contract.major}.x holds`) : undefined
}

/** Where a user's extension replacing a bundled one takes less than the bundled one's frozen shapes: warnings, never a refusal. */
export const replacedShapesProblems = (manifest: Manifest, found: Found, bundled: Found | undefined): LoadProblem[] =>
  found.bundled || !bundled ? [] : shapesProblems(manifest, bundled, `${bundled.id}, the bundled one it replaces,`)

/** An implementation of a capability found beside the one that provides it: its folder, and its manifest when it parsed. */
export type Sibling = { found: Found; manifest?: Manifest }

/**
 * What a provider lacks of another found implementation's `contract.json` of its capability: a warning per sibling,
 * at the same major and a version no later than its own, naming the names gone. A sibling is found only while the
 * config names it, so this never refuses; a bundled one is `replacementProblem`'s.
 */
export const siblingContractProblems = (manifest: Manifest, found: Found, siblings: Sibling[]): LoadProblem[] => {
  const cap = capabilityOf(manifest)
  return siblings.flatMap((sibling): LoadProblem[] => {
    if (sibling.found.bundled || sibling.found.id === found.id || sibling.found.contract === undefined || !sibling.manifest) return []
    if (capabilityOf(sibling.manifest) !== cap || !meets(manifest.version, sibling.manifest.version)) return []
    const contract = parseContract(sibling.found.contract)
    if (typeof contract === 'string' || contract.provides !== cap) return []
    const gone = goneFrom(contract, manifest, found.client)
    return [
      ...(gone.length ? [warn('contract', `${found.id} provides ${cap} ${manifest.version} but has no ${gone.join(', ')}, which the contract of ${sibling.found.id} (${cap} ${contract.major}.x) holds: whatever used ${gone.length === 1 ? 'it' : 'them'} there finds nothing here`)] : []),
      ...shapesProblems(manifest, sibling.found, sibling.found.id),
    ]
  })
}

/** The capabilities `manifest` requires, the core aside. */
const requiredOf = (manifest: Manifest) => Object.keys(manifest.requires).filter((cap) => cap !== 'tower')

/** A cycle through `start` along `edges`, staying within `members`: `a → b → a`. */
const cycleThrough = (start: string, edges: Map<string, string[]>, members: Set<string>): string => {
  const walk = [start]
  for (let at = start; ; ) {
    at = edges.get(at)!.find((next) => members.has(next))!
    const seen = walk.indexOf(at)
    walk.push(at)
    if (seen !== -1) return walk.slice(seen).join(' → ')
  }
}

/** Strongly connected components of more than one member, or of one with an edge to itself (Tarjan). */
const cyclesOf = (nodes: string[], edges: Map<string, string[]>): Set<string>[] => {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const found: Set<string>[] = []
  const visit = (node: string) => {
    index.set(node, index.size)
    low.set(node, index.get(node)!)
    stack.push(node)
    for (const next of edges.get(node) ?? []) {
      if (!index.has(next)) {
        visit(next)
        low.set(node, Math.min(low.get(node)!, low.get(next)!))
      } else if (stack.includes(next)) low.set(node, Math.min(low.get(node)!, index.get(next)!))
    }
    if (low.get(node) !== index.get(node)) return
    const component = new Set<string>()
    for (let member = stack.pop()!; ; member = stack.pop()!) {
      component.add(member)
      if (member === node) break
    }
    if (component.size > 1 || edges.get(node)?.includes(node)) found.push(component)
  }
  for (const node of nodes) if (!index.has(node)) visit(node)
  return found
}

/** `cap` and every capability it requires, directly or not. */
const chainOf = (cap: string, requires: (cap: string) => string[]): string[] => [...new Set([cap, ...requires(cap).flatMap((needed) => chainOf(needed, requires))])]

/**
 * What may start, and why each other extension may not: every manifest parsed and its config entry checked (`invalid`,
 * `too-new`, `too-old`), one provider per capability (`conflict`: a bundled one is kept), each requirement met
 * (`unmet`), no cycle among requires and wants (`cycle`), and the dependents of what is refused skipped until nothing
 * changes (`skipped`). `tower`: the API version, the core's capability.
 */
export const resolve = (found: Found[], config: Config, tower: string): Resolved => {
  const entries = config.extensions ?? {}
  const refused = new Map<string, Refusal>()
  const refuse = (read: Read, state: Refusal['state'], problems: LoadProblem[]) =>
    refused.set(read.found.id, { skills: read.found.skills, id: read.found.id, bundled: read.found.bundled, ...(read.found.offUntilOn && { offUntilOn: true }), ...(read.found.dir && { dir: read.found.dir }), state, ...(read.manifest && { manifest: read.manifest }), renderers: renderersNamed(read), problems })

  const reads = found.map((f) => readOne(f, entries[f.id], tower))
  const off = reads.filter((r) => entries[r.found.id]?.off ?? r.found.offUntilOn === true)
  for (const r of off) refuse(r, 'off', [])
  const parsed = reads.filter((r) => !off.includes(r))
  for (const r of parsed) if (r.problems.some((p) => p.level === 'error')) refuse(r, 'refused', r.problems)

  const byCap = Map.groupBy(
    parsed.filter((r) => !refused.has(r.found.id)),
    (r) => capabilityOf(r.manifest!),
  )
  const providers = new Map<string, Read>()
  for (const [cap, claimants] of byCap) {
    if (claimants.length === 1) {
      providers.set(cap, claimants[0])
      continue
    }
    const bundled = claimants.filter((r) => r.found.bundled)
    const kept = bundled.length === 1 ? bundled[0] : undefined
    const others = claimants.filter((r) => r !== kept).map((r) => r.found.id)
    const message = kept
      ? `${others.join(' and ')} and ${kept.found.id} (bundled) all provide ${cap}: set extensions.${kept.found.id}.off to replace it`
      : `${others.join(' and ')} all provide ${cap}: turn all but one off with extensions.<id>.off`
    if (kept) providers.set(cap, kept)
    for (const r of claimants) if (r !== kept) refuse(r, 'refused', [...r.problems, error('conflict', message)])
  }

  const declaring = [...providers.values()].filter((r) => !refused.has(r.found.id) && r.manifest!.regions)
  for (const [id, regions] of Map.groupBy(
    declaring.flatMap((r) => Object.entries(r.manifest!.regions!).map(([id, region]) => ({ id, region, r }))),
    (d) => d.id,
  )) {
    const shapes = new Set(regions.map((d) => JSON.stringify(regionShape(d.region))))
    if (shapes.size < 2) continue
    const message = `${regions.map((d) => d.r.found.id).join(' and ')} declare region ${id} differently: one id has one meaning, so agree on its fields or name one apart`
    for (const { r } of regions) refuse(r, 'refused', [...r.problems, error('conflict', message, `regions.${id}`)])
  }

  for (const [cap, r] of providers) {
    const bundled = reads.find((b) => b.found.bundled && b.found.id === cap)?.found
    const problem = replacementProblem(r.manifest!, r.found, bundled)
    if (problem) refuse(r, 'refused', [...r.problems, problem])
    else r.problems = [...r.problems, ...replacedShapesProblems(r.manifest!, r.found, bundled), ...siblingContractProblems(r.manifest!, r.found, reads)]
  }

  const claimed = new Set(parsed.flatMap((r) => (r.claims ? [r.claims] : [])))
  const offProvider = (cap: string) => off.find((r) => r.manifest && capabilityOf(r.manifest) === cap)
  const inRange = (cap: string, version: string) => {
    const provider = providers.get(cap)
    return provider !== undefined && meets(provider.manifest!.version, version)
  }

  const candidates = [...providers.values()].filter((r) => !refused.has(r.found.id))
  for (const r of candidates) {
    const unmet = Object.entries(r.manifest!.requires).flatMap(([cap, version]): LoadProblem[] => {
      if (cap === 'tower') return []
      const provider = providers.get(cap)
      if (!provider) {
        if (claimed.has(cap)) return []
        const offOne = offProvider(cap)
        return [error('unmet', `requires ${cap}, which no extension provides${offOne ? ` (${offOne.found.id}${offOne.found.bundled ? ', bundled,' : ''} is off${offOne.found.offUntilOn && entries[offOne.found.id]?.off === undefined ? ' until turned on' : ''})` : ''}`, `requires.${cap}`)]
      }
      return meets(provider.manifest!.version, version) ? [] : [error('unmet', `requires ${cap} ${version}; ${provider.found.id} provides ${provider.manifest!.version}`, `requires.${cap}`)]
    })
    if (unmet.length) refuse(r, 'refused', [...r.problems, ...unmet])
  }
  const met = candidates.filter((r) => !refused.has(r.found.id))
  const provided = (cap: string) => {
    const provider = providers.get(cap)
    return provider && !refused.has(provider.found.id) ? provider : undefined
  }
  for (const r of met) {
    const bound = boundMisses(r, provided).map((miss) => boundProblem(r.manifest!, miss))
    if (bound.some((p) => p.level === 'error')) refuse(r, 'refused', [...r.problems, ...bound])
    else r.problems = [...r.problems, ...bound]
  }

  const remaining = () => candidates.filter((r) => !refused.has(r.found.id))
  const edgesOf = (r: Read) => [
    ...requiredOf(r.manifest!).filter((cap) => providers.has(cap)),
    ...Object.entries(r.manifest!.wants ?? {}).flatMap(([cap, version]) => (inRange(cap, version) ? [cap] : [])),
  ]
  const edges = new Map(remaining().map((r) => [capabilityOf(r.manifest!), edgesOf(r)]))
  for (const cycle of cyclesOf([...edges.keys()].sort(), edges)) {
    const first = [...cycle].sort()[0]
    const message = `in a cycle: ${cycleThrough(first, edges, cycle)}`
    for (const cap of cycle) refuse(providers.get(cap)!, 'refused', [...providers.get(cap)!.problems, error('cycle', message)])
  }

  const running = (cap: string) => {
    const provider = providers.get(cap)
    return provider !== undefined && !refused.has(provider.found.id)
  }
  for (let changed = true; changed; ) {
    changed = false
    for (const r of remaining()) {
      const down = requiredOf(r.manifest!).filter((cap) => !running(cap))
      if (!down.length) continue
      refused.set(r.found.id, { skills: r.found.skills, id: r.found.id, bundled: r.found.bundled, ...(r.found.offUntilOn && { offUntilOn: true }), ...(r.found.dir && { dir: r.found.dir }), state: 'skipped', manifest: r.manifest, renderers: renderersNamed(r), problems: [...r.problems, ...down.map((cap) => error('skipped', `${cap} is not running: its problems first`, `requires.${cap}`))] })
      changed = true
    }
  }

  const kept = remaining()
  const replacing = kept.flatMap((r) => Object.entries(r.manifest!.views ?? {}).flatMap(([name, view]) => (view.replaces ? [{ core: view.replaces, name, r }] : [])))
  for (const [core, claims] of Map.groupBy(replacing, (c) => c.core)) {
    if (claims.length < 2) continue
    const message = `${claims.map((c) => `${c.r.found.id}'s ${c.name}`).join(' and ')} all replace ${core}, so none does and ${core} opens as it is: turn all but one off with extensions.<id>.off`
    for (const c of claims) c.r.problems = [...c.r.problems, warn('conflict', message, `views.${c.name}.replaces`)]
  }
  const requiresByCap = new Map(kept.map((r) => [capabilityOf(r.manifest!), requiredOf(r.manifest!)]))
  const accepted = new Map(
    kept.map((r): [string, Accepted] => {
      const manifest = r.manifest!
      const provides = capabilityOf(manifest)
      const chain = chainOf(provides, (cap) => requiresByCap.get(cap)!)
      const wants = Object.entries(manifest.wants ?? {}).flatMap(([cap, version]) => (inRange(cap, version) && running(cap) ? [cap] : []))
      const without = Object.entries(manifest.wants ?? {})
        .filter(([cap]) => !wants.includes(cap))
        .map(([cap, version]): LoadProblem => {
          const provider = providers.get(cap)
          const why = !provider ? 'which no extension provides' : !meets(provider.manifest!.version, version) ? `and ${provider.found.id} provides ${provider.manifest!.version}` : `and ${provider.found.id} doesn't run`
          return { lane: 'load', level: 'info', code: 'unmet', message: `wants ${cap} ${version}, ${why}: it runs without it, ctx.deps.${cap} undefined`, path: `wants.${cap}` }
        })
      const floors = r.schema ? floorSettingsIn(config, r.found.id, r.schema) : { settings: {}, problems: floorsSettingNone(config, r.found.id) }
      return [
        r.found.id,
        {
          id: r.found.id,
          bundled: r.found.bundled,
          ...(r.found.offUntilOn && { offUntilOn: true }),
          skills: r.found.skills,
          dir: r.found.dir!,
          text: r.found.text!,
          manifest,
          provides,
          settings: r.settings,
          floorSettings: floors.settings,
          ...(r.schema && { schema: r.schema }),
          schemas: r.schemas!,
          requires: requiredOf(manifest),
          wants,
          verbs: r.verbs!,
          reads: r.reads!,
          folds: r.folds!,
          hooks: r.hooks!,
          fields: r.fields!,
          chain,
          off: Object.keys(config.projects).filter((project) => offOn(config, project, chain)),
          problems: [...r.problems, ...floors.problems, ...without],
          contributed: r.found.items ?? {},
          ...(r.guidance && { guidance: r.guidance }),
        },
      ]
    }),
  )

  const order: string[] = []
  const placed = new Set<string>()
  const byCapName = [...accepted.values()].sort((a, b) => a.provides.localeCompare(b.provides))
  while (order.length < accepted.size) {
    const next = byCapName.find((a) => !placed.has(a.provides) && [...a.requires, ...a.wants].every((cap) => placed.has(cap)))!
    placed.add(next.provides)
    order.push(next.id)
  }
  return { order, accepted: withContributions(accepted, config), refused }
}

/** The most problems an extension shows. */
export const PROBLEMS_SHOWN = 20

const LEVEL_RANK: Record<ExtensionProblem['level'], number> = { error: 0, warn: 1, info: 2 }

/**
 * An extension's problems as the board shows them: errors, then warnings, then notes, each level in the order given,
 * cut to `PROBLEMS_SHOWN`, and how many of each level the cut left out, so a note never pushes out a warning.
 */
export const shownProblems = (problems: readonly ExtensionProblem[]): Pick<ExtensionView, 'problems' | 'problemsLeft'> => {
  const ordered = problems.toSorted((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level])
  const left = ordered.slice(PROBLEMS_SHOWN)
  if (!left.length) return { problems: ordered }
  const counted = Map.groupBy(left, (p) => p.level)
  return { problems: ordered.slice(0, PROBLEMS_SHOWN), problemsLeft: Object.fromEntries([...counted].map(([level, of]) => [level, of.length])) }
}

/**
 * An extension as the registry shows it with a board's fold problems put before its own, ordered and cut again: what
 * the registry's cut left out still counts in `problemsLeft`.
 */
export const withFoldProblems = (view: ExtensionView, fold: readonly ExtensionProblem[]): ExtensionView => {
  const shown = shownProblems([...fold, ...view.problems])
  const levels = (['error', 'warn', 'info'] as const).filter((level) => view.problemsLeft?.[level] || shown.problemsLeft?.[level])
  const { problemsLeft: _, ...rest } = view
  return { ...rest, problems: shown.problems, ...(levels.length && { problemsLeft: Object.fromEntries(levels.map((level) => [level, (view.problemsLeft?.[level] ?? 0) + (shown.problemsLeft?.[level] ?? 0)])) }) }
}

/** A halt that threw: the tower cleared what ctx opened all the same. */
const haltProblems = (outcome: Outcome | undefined): ExtensionProblem[] =>
  outcome?.halt !== undefined ? [{ lane: 'halt', level: 'error', code: 'failed', message: outcome.halt, at: outcome.at, count: 1 }] : []

/**
 * Problems of the calls an extension answered or made, newest first, kept by the tower as they happen: one already
 * listed (the same lane, code, path and message) counts once more, dated by its latest.
 */
export const withProblem = (problems: ExtensionProblem[], problem: Omit<ExtensionProblem, 'count'>): ExtensionProblem[] => {
  const same = problems.find((p) => p.lane === problem.lane && p.code === problem.code && p.path === problem.path && p.message === problem.message)
  return [{ ...problem, count: (same?.count ?? 0) + 1 }, ...problems.filter((p) => p !== same)].slice(0, PROBLEMS_SHOWN)
}

/** A region's fields in one order, compared across the manifests that declare it. */
const regionShape = (r: NonNullable<Manifest['regions']>[string]) => ({ subject: r.subject, holds: [...r.holds].sort(), scale: r.scale, arity: r.arity, description: r.description, layout: r.layout })

/** A link of a chain as ordering reads it: its capability, and the capabilities its manifest says it runs before and after. */
export type Link = { cap: string; before: string[]; after: string[] }

/**
 * The links around one verb or hook, outermost first: each declared `before` and `after` between them holds first;
 * then a capability runs inside every capability that depends on it (`dependsOn(a, b)`: `a` requires or wants `b`,
 * directly or not), so the owner, on whom every other link depends, is innermost; ties go to the earlier capability
 * name, outside. The links in a cycle of `before` and `after` are left out, each cycle named as its capabilities in order.
 */
export const chainOrder = (links: Link[], dependsOn: (a: string, b: string) => boolean): { order: string[]; cycles: string[] } => {
  const caps = links.map((l) => l.cap).sort()
  const inner = new Map(caps.map((cap) => [cap, [] as string[]]))
  for (const { cap, before, after } of links) {
    for (const b of before) if (inner.has(b)) inner.get(cap)!.push(b)
    for (const a of after) if (inner.has(a)) inner.get(a)!.push(cap)
  }
  const cyclic = cyclesOf(caps, inner)
  const left = new Set(cyclic.flatMap((cycle) => [...cycle]))
  const order: string[] = []
  const remaining = caps.filter((cap) => !left.has(cap))
  while (remaining.length) {
    const free = remaining.filter((cap) => !remaining.some((other) => inner.get(other)!.includes(cap)))
    const outermost = free.filter((cap) => !remaining.some((other) => other !== cap && dependsOn(other, cap)))
    const next = (outermost.length ? outermost : free)[0]
    order.push(next)
    remaining.splice(remaining.indexOf(next), 1)
  }
  return { order, cycles: cyclic.map((cycle) => cycleThrough([...cycle].sort()[0], inner, cycle)) }
}

/**
 * The chains and answerers of the started extensions, and a `cycle` problem on each link a chain leaves out, by id.
 * `started`: in fold order.
 */
const wrappingOf = (started: Accepted[], now: number) => {
  const byCap = new Map(started.map((a) => [a.provides, a]))
  const reach = (cap: string, seen = new Set<string>()): Set<string> => {
    for (const next of [...(byCap.get(cap)?.requires ?? []), ...(byCap.get(cap)?.wants ?? [])]) if (!seen.has(next)) reach(next, seen.add(next))
    return seen
  }
  const depends = new Map(started.map((a) => [a.provides, reach(a.provides)]))
  const targets = (lane: TargetLane) => [...new Set(started.flatMap((a) => Object.keys(a.manifest[lane] ?? {})))].sort()
  const problems = new Map<string, ExtensionProblem[]>()
  const chains = Object.fromEntries(
    targets('around').map((target) => {
      const links = started.flatMap((a) => {
        const around = a.manifest.around?.[target]
        return around ? [{ cap: a.provides, before: around.before ?? [], after: around.after ?? [] }] : []
      })
      const { order, cycles } = chainOrder(links, (a, b) => depends.get(a)!.has(b))
      for (const cycle of cycles) {
        for (const cap of new Set(cycle.split(' → '))) {
          const id = byCap.get(cap)!.id
          const message = `its link around ${target} is in a cycle of before and after (${cycle}): ${target} runs without it`
          problems.set(id, [...(problems.get(id) ?? []), { lane: 'around', level: 'error', code: 'cycle', message, at: now, count: 1, path: `around.${target}` }])
        }
      }
      return [target, order]
    }),
  )
  const answers = Object.fromEntries(targets('answers').map((hook) => [hook, started.filter((a) => Object.hasOwn(a.manifest.answers ?? {}, hook)).map((a) => a.provides)]))
  return { chains, answers, problems }
}

/** What `resolved` makes of the extension `id`, when it found one. */
const outcomeOf = (resolved: Resolved, id: string): PreviewOutcome | undefined => {
  const accepted = resolved.accepted.get(id)
  if (accepted) return { id, state: 'accepted', problems: accepted.problems }
  const refused = resolved.refused.get(id)
  return refused && { id, state: refused.state, problems: refused.problems }
}

/** The candidate `id`'s outcome in `after`, and each other extension's that differs from `before`, with its state there. */
export const previewOf = (before: Resolved, after: Resolved, id: string): ExtensionPreview => {
  const others = [...after.accepted.keys(), ...after.refused.keys()].filter((other) => other !== id).sort()
  const affected = others.flatMap((other) => {
    const was = outcomeOf(before, other)!
    const now = outcomeOf(after, other)!
    return JSON.stringify(was) === JSON.stringify(now) ? [] : [{ ...now, was: was.state }]
  })
  const candidate = after.accepted.get(id)
  const contributions = candidate && previewContributions(candidate.manifest, candidate.skills ?? [])
  return { ...outcomeOf(after, id)!, affected, ...(contributions && { contributions }) }
}

/** Bundled first, then by id. */
const shownOrder = (a: ExtensionView, b: ExtensionView) => Number(b.bundled) - Number(a.bundled) || a.id.localeCompare(b.id)

/**
 * Every extension as it stands: resolved, then started (`outcomes`, by id), each accepted one `skipped` when one it
 * requires isn't running, and `restarting` while a reconcile restarts it. `now`: when its load problems are dated.
 */
export const registry = (
  resolved: Resolved,
  outcomes: Map<string, Outcome>,
  now: number,
  calls: Map<string, ExtensionProblem[]> = new Map(),
  restarting: Set<string> = new Set(),
): Registry => {
  const stamp = (problems: LoadProblem[], at: number): ExtensionProblem[] => problems.map((p) => ({ ...p, at, count: 1 }))
  const states = new Map<string, ExtensionView['state']>()
  const stateOfCap = (cap: string) => states.get([...resolved.accepted.values()].find((a) => a.provides === cap)!.id)
  const started = resolved.order.map((id): ExtensionView => {
    const a = resolved.accepted.get(id)!
    const outcome = outcomes.get(id)!
    const down = a.requires.filter((cap) => stateOfCap(cap) !== 'started')
    const state = restarting.has(id) ? 'restarting' : down.length ? 'skipped' : outcome.error ? 'failed' : 'started'
    states.set(id, state)
    const without = state === 'started' ? a.wants.filter((cap) => stateOfCap(cap) !== 'started') : []
    const startProblems: ExtensionProblem[] = [
      ...without.map((cap) => ({ lane: 'start', level: 'info', code: 'unmet', message: `wants ${cap}, which didn't start: it runs without it, ctx.deps.${cap} undefined`, at: outcome.at, count: 1, path: `wants.${cap}` }) as const),
      ...haltProblems(outcome),
      ...(state === 'skipped'
        ? down.map((cap) => ({ lane: 'start', level: 'error', code: 'skipped', message: `${cap} is not running: its problems first`, at: outcome.at, count: 1 }) as const)
        : outcome.error
          ? [{ lane: 'start', level: 'error', code: outcome.error.code, message: outcome.error.message, at: outcome.at, count: 1 } as const]
          : []),
    ]
    return {
      id,
      provides: a.provides,
      version: a.manifest.version,
      title: a.manifest.title,
      bundled: a.bundled,
      ...(a.offUntilOn && { offUntilOn: true }),
      path: a.dir,
      state,
      ...(a.off.length && { off: a.off }),
      ...(a.schema && { settings: a.settings }),
      ...(Object.keys(a.floorSettings).length && { floorSettings: a.floorSettings }),
      ...contributionsOf(a.manifest, a.skills),
      problems: [...(calls.get(id) ?? []), ...startProblems, ...stamp(a.problems, now)],
      ...(a.guidance && { guidance: a.guidance }),
    }
  })
  const held = [...resolved.refused.values()].map(
    (r): ExtensionView => ({
      id: r.id,
      provides: r.manifest ? capabilityOf(r.manifest) : r.id,
      version: r.manifest?.version ?? '',
      title: r.manifest?.title ?? r.id,
      bundled: r.bundled,
      ...(r.offUntilOn && { offUntilOn: true }),
      ...(r.dir && { path: r.dir }),
      state: r.state,
      problems: [...haltProblems(outcomes.get(r.id)), ...stamp(r.problems, now)],
      ...contributionsOf(r.manifest, r.skills),
      ...(r.manifest?.guidance && { guidance: r.manifest.guidance }),
    }),
  )
  const stores = resolved.order.map((id) => {
    const { provides, chain, manifest } = resolved.accepted.get(id)!
    const { contributed } = resolved.accepted.get(id)!
    return { provides, chain, collections: manifest.collections ?? {}, contributed, shelf: manifest.shelf ?? [], answers: states.get(id) === 'started' ? Object.keys(manifest.answers ?? {}) : [] }
  })
  const wrapping = wrappingOf(
    resolved.order.filter((id) => states.get(id) === 'started').map((id) => resolved.accepted.get(id)!),
    now,
  )
  const views = started.map((view) => (wrapping.problems.has(view.id) ? { ...view, problems: [...wrapping.problems.get(view.id)!, ...view.problems] } : view))
  const launchers = resolved.order.flatMap((id) => {
    const { provides, manifest } = resolved.accepted.get(id)!
    return states.get(id) === 'started' && manifest.spawn?.launch === true ? [provides] : []
  })
  return { extensions: [...views, ...held].map((e) => ({ ...e, ...shownProblems(e.problems) })).sort(shownOrder), stores, chains: wrapping.chains, answers: wrapping.answers, launchers }
}


/** Why the handlers `start` returned for a lane don't match the names the manifest declares: each one missing, each one extra. */
const namesMismatch = (lane: 'verbs' | 'reads' | 'around' | 'answers' | 'slots', declared: string[], given: unknown): string[] => {
  if (given === undefined) return declared.length ? [`its manifest declares ${lane} ${declared.join(', ')}, and start returned no ${lane}`] : []
  if (!isObject(given)) return [`start returned ${lane} that are no object of functions`]
  const missing = declared.filter((name) => !Object.hasOwn(given, name) || typeof given[name] !== 'function')
  const extra = Object.keys(given).filter((name) => !declared.includes(name))
  return [
    ...(missing.length ? [`its manifest declares ${lane} ${missing.join(', ')}, and start returned no function for each`] : []),
    ...(extra.length ? [`start returned ${lane} ${extra.join(', ')}, which its manifest doesn't declare`] : []),
  ]
}

/** Whether a manifest's floor or board folds give slots, which `start`'s `slots['*']` fires. */
const foldsSlots = (manifest: Manifest): boolean => foldsAdd(manifest, 'slots')

const foldsAdd = (manifest: Manifest, add: Add): boolean => Object.values(manifest.folds ?? {}).some((fold) => fold.adds?.includes(add))

/** The names a lane of what `start` returned holds that the manifest doesn't declare there. */
const undeclaredIn = (lane: unknown, declared: Record<string, unknown> | undefined): string[] =>
  isObject(lane) ? Object.keys(lane).filter((name) => !Object.hasOwn(declared ?? {}, name)) : []

/**
 * Why what `start` returned doesn't match the manifest, if it doesn't: a handler for every verb, read and slot it
 * declares, no more, a board trigger exactly when it declares `triggers.board`, a launch contributor exactly when it says
 * `spawn.launch`, a fold for every subject kind it folds,
 * no more, and a `parse` or `reduce` only for a collection or stream it declares.
 */
export const mismatchOf = (started: unknown, manifest: Manifest): string | undefined => {
  if (!isObject(started)) return `start returned ${JSON.stringify(started)}: it returns an object of what its manifest declares`
  const undeclared = Object.keys(started).filter((key) => !(STARTED_KEYS as readonly string[]).includes(key))
  if (undeclared.length) return `start returned ${undeclared.join(', ')}, which its manifest doesn't declare`
  if (started.halt !== undefined && typeof started.halt !== 'function') return 'start returned a halt that is no function'
  const calls = [
    ...namesMismatch('verbs', Object.keys(manifest.verbs ?? {}), started.verbs),
    ...namesMismatch('reads', Object.keys(manifest.reads ?? {}), started.reads),
    ...namesMismatch('around', Object.keys(manifest.around ?? {}), started.around),
    ...namesMismatch('answers', Object.keys(manifest.answers ?? {}), started.answers),
    ...namesMismatch('slots', [...Object.keys(manifest.slots ?? {}), ...(foldsSlots(manifest) ? ['*'] : [])], started.slots),
  ]
  if (calls.length) return calls.join('; ')
  if (manifest.triggers?.board && typeof started.board !== 'function') return 'its manifest declares triggers.board, and start returned no board function'
  if (!manifest.triggers?.board && started.board !== undefined) return "start returned a board trigger, which its manifest doesn't declare: triggers.board"
  if (manifest.spawn?.launch === true && typeof started.launch !== 'function') return 'its manifest says spawn.launch, and start returned no launch function'
  if (manifest.spawn?.launch !== true && started.launch !== undefined) return "start returned launch, and its manifest doesn't say spawn.launch"
  const folds = isObject(started.folds) ? started.folds : {}
  const projected = Object.keys(manifest.folds ?? {}).filter((kind) => manifest.folds![kind].project)
  const both = projected.filter((kind) => Object.hasOwn(folds, kind))
  if (both.length) return `start returned folds for ${both.join(', ')}, which its manifest projects: a projected kind's fold is the manifest's`
  const unfolded = Object.keys(manifest.folds ?? {}).filter((kind) => !projected.includes(kind) && typeof folds[kind] !== 'function')
  if (unfolded.length && (started.folds === undefined || isObject(started.folds))) return `its manifest declares folds ${unfolded.join(', ')}, and start returned no function for each`
  const lanes = [
    { key: 'folds', declared: manifest.folds, what: 'folds', is: (f: unknown) => typeof f === 'function', shape: 'a function (subject, ctx)' },
    { key: 'parse', declared: manifest.collections, what: 'collections', is: (f: unknown) => typeof f === 'function', shape: 'a function (text, item)' },
    { key: 'reduce', declared: manifest.streams, what: 'streams', is: (r: unknown) => isObject(r) && 'init' in r && typeof r.step === 'function', shape: '{ init, step }' },
  ]
  for (const { key, declared, what, is, shape } of lanes) {
    const lane = started[key]
    if (lane === undefined) continue
    if (!isObject(lane)) return `start returned a ${key} that is no object: one entry per name of its ${what}`
    const extra = undeclaredIn(lane, declared)
    if (extra.length) return `start returned a ${key} for ${extra.join(', ')}, which its manifest doesn't declare under ${what}`
    const bad = Object.keys(lane).filter((name) => !is(lane[name]))
    if (bad.length) return `start returned a ${key} for ${bad.join(', ')} that is not ${shape}`
  }
  return undefined
}
