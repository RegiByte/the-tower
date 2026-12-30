/**
 * What launch contributors add to a session, merged (decision `extensions`): each contributor's parts read as a runtime
 * places them, then joined in fold order. Text parts are concatenated; a flag, an env key, a `defaults` member or a
 * `reportsTo` given twice, a flag the core or the config's `argv` passes, or an env key the config's `env` sets, refuses
 * the launch, naming both sides.
 */
import { z } from 'zod'
import type { LaunchParts } from '../shared/extensions.ts'
import { withoutParentSession } from '../shared/env.ts'
import { codexBrief, codexInstructions, codexSkillEntry, codexSkillsBlock } from '../shared/launch-codex.ts'
import { opencodeBrief, opencodeInstructions } from '../shared/launch-opencode.ts'
import { claudeBrief, claudeInstructions, flagName, utf8Bytes, worktreeLine, type Contributed, type Launch, type LaunchPart, type LaunchText, type ResumeLaunch, type SpawnLaunch, type WorktreeBrief } from '../shared/launch.ts'
import { skillId, type Skill } from '../shared/skills.ts'
import { CORE_FLAGS } from '../shared/launches.ts'
import { RUNTIMES, type ModEvent, type Runtime } from '../shared/model.ts'
import { ASKED, EXEMPT, PROMPTED_BY, REPORTS_TO, RESTRICTED, STARTED_FROM, type Session, type StartedFrom } from './facts.ts'
import { RESUMES, towerFact } from './events.ts'
import type { CompiledField } from './extensions.ts'
import { extensionFactName } from './stores.ts'

/** A runtime's flag as a contributor passes it: `--flag` or `--flag=value`, so no value is ever read as a positional. */
const FLAG = /^--?[A-Za-z0-9][\w.-]*(=[\s\S]*)?$/

const Parts = z.strictObject({
  systemPrompt: z.array(z.string()).optional(),
  prompt: z.array(z.string()).optional(),
  env: z.record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'an environment variable name'), z.string()).optional(),
  defaults: z.strictObject({ model: z.string().min(1).optional(), effort: z.string().min(1).optional() }).optional(),
  args: z
    .strictObject(Object.fromEntries(RUNTIMES.map((runtime) => [runtime, z.array(z.string().regex(FLAG, 'one flag: --flag or --flag=value')).optional()])))
    .optional(),
  exempt: z.array(z.literal('hiring')).optional(),
  reportsTo: z.string().min(1).optional(),
  stays: z.literal(true).optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
  restricts: z.literal(true).optional(),
})
  .refine((parts) => !parts.stays || parts.reportsTo !== undefined, { message: 'stays is about the crew reportsTo names: give reportsTo with it', path: ['stays'] }) satisfies z.ZodType<LaunchParts>

/** What a contributor returned, as parts the runtime places, or why it can't place them. */
export const placeable = (returned: unknown): { ok: true; parts: LaunchParts } | { ok: false; why: string } => {
  const parsed = Parts.safeParse(returned ?? {})
  return parsed.success ? { ok: true, parts: parsed.data } : { ok: false, why: z.prettifyError(parsed.error) }
}

/**
 * `values` for `cap`'s spawn fields, each parsed by its field's schema, or why one can't be: a field `cap` doesn't
 * declare, or a value off its schema, named as `x.<cap>.<field>`.
 */
export const parsedFields = (cap: string, declared: Map<string, CompiledField>, values: Record<string, unknown>): { ok: true; values: Record<string, unknown> } | { ok: false; why: string } => {
  const parsed: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(values)) {
    const field = declared.get(name)
    if (!field) return { ok: false, why: `x.${cap}.${name}: ${cap} declares no spawn field ${name}` }
    const ok = field.schema.safeParse(value)
    if (!ok.success) return { ok: false, why: `x.${cap}.${name}: ${z.prettifyError(ok.error)}` }
    parsed[name] = ok.data
  }
  return { ok: true, values: parsed }
}

/**
 * Placed parts with a spawn's `fields` kept to those the spawn left unset (`set`: the values it gave `cap`'s fields),
 * each parsed by `cap`'s declared field: a field it doesn't declare, or a value off its schema, can't be placed.
 */
export const withFields = (
  kind: SpawnLaunch['kind'] | ResumeLaunch['kind'],
  cap: string,
  declared: Map<string, CompiledField>,
  set: Record<string, unknown> | undefined,
  placed: ReturnType<typeof placeable>,
): ReturnType<typeof placeable> => {
  if (!placed.ok || !placed.parts.fields || kind !== 'spawn') return placed
  const fields = parsedFields(cap, declared, Object.fromEntries(Object.entries(placed.parts.fields).filter(([name]) => !(set && name in set))))
  return fields.ok ? { ok: true, parts: { ...placed.parts, fields: fields.values } } : fields
}

/** One contributor's parts, by the capability that gave them. */
export type Contribution = { cap: string; parts: LaunchParts }

/** A flag or an env key something already sets, and who: the tower, or the config at a key. */
type Taken = { name: string; by: string }

/** What no contributor may set: `flags`, by name; `env`, by key. */
type TakenParts = { flags: Taken[]; env: Taken[] }

/** The flags no contributor may pass on `runtime`: the core's, and those the command of its config's `argv` passes. */
export const takenFlags = (runtime: Runtime, argv: string[]): Taken[] => [
  ...CORE_FLAGS[runtime].map((name) => ({ name, by: 'the tower' })),
  ...argv.flatMap((arg, i) => (i > 0 && arg.startsWith('-') ? [{ name: flagName(arg), by: `the config's runtimes.${runtime}.argv[${i}] (${arg})` }] : [])),
]

/** The env keys no contributor may set: those the config's `env` sets, which a contributed one would override in silence. */
export const takenEnv = (env: Record<string, string> | undefined): Taken[] => Object.keys(env ?? {}).map((name) => ({ name, by: `the config's env.${name}` }))

/** A crew edge as a contributor gives it: the callsign the new worker reports to. */
type ReportsTo = { callsign: string; by: string; stays?: true }

/**
 * What every contributor added, merged: what the runtime places, and a spawn's defaults, exemptions, crew edge and
 * `fields`, each contributor's values for its own spawn fields the spawn left unset, by capability.
 */
export type Merged = {
  t: 'merged'
  contributed: Contributed
  defaults: { model?: string; effort?: string }
  exempt: { from: 'hiring'; by: string }[]
  reportsTo?: ReportsTo
  fields: Map<string, Record<string, unknown>>
  /** The capabilities whose contributors restricted the launch. */
  restricted: string[]
}

/** Two contributors on one name, or one on a name the core or the config passes: `caps`, the contributors named. */
type Conflict = { t: 'conflict'; message: string; caps: string[] }

/**
 * The parts of a spawn only: a resume or fork keeps its transcript's prompt and model, its worker's crew and limits, and
 * the field facts its lineage holds.
 */
const spawnOnly = ({ prompt, defaults, exempt, reportsTo, stays, fields, ...rest }: LaunchParts, kind: SpawnLaunch['kind'] | ResumeLaunch['kind']): LaunchParts =>
  kind === 'spawn' ? { ...rest, prompt, defaults, exempt, reportsTo, stays, fields } : rest

/** The first name two contributors both give: `seen` holds who gave each so far. */
const twice = (seen: Map<string, string>, cap: string, names: string[]): [string, string] | undefined => {
  for (const name of names) {
    const first = seen.get(name)
    if (first !== undefined && first !== cap) return [first, name]
    seen.set(name, cap)
  }
  return undefined
}

/** A contributor's system prompt as the runtime places it: its parts as one text, none when it gives none. */
const systemPromptOf = (parts: LaunchParts): string | undefined => (parts.systemPrompt?.length ? parts.systemPrompt.join('\n\n') : undefined)

/** Contributions merged in fold order for a launch of `kind` on `runtime`, or the first conflict among them. */
export const mergeParts = (kind: SpawnLaunch['kind'] | ResumeLaunch['kind'], runtime: Runtime, contributions: Contribution[], taken: TakenParts): Merged | Conflict => {
  const merged: Merged = { t: 'merged', contributed: { systemPrompt: [], prompt: [], env: {}, args: [] }, defaults: {}, exempt: [], fields: new Map(), restricted: [] }
  const flags = new Map<string, string>()
  const envs = new Map<string, string>()
  const defaults = new Map<string, string>()
  const reports = new Map<string, string>()
  for (const { cap, parts: given } of contributions) {
    const parts = spawnOnly(given, kind)
    const args = parts.args?.[runtime] ?? []
    const core = args.map(flagName).flatMap((flag) => taken.flags.filter((t) => t.name === flag))[0]
    if (core) return { t: 'conflict', message: `${cap} passes ${core.name}, which ${core.by} passes`, caps: [cap] }
    const flag = twice(flags, cap, args.map(flagName))
    if (flag) return { t: 'conflict', message: `${flag[0]} and ${cap} both pass ${flag[1]}`, caps: [flag[0], cap] }
    const env = withoutParentSession(parts.env ?? {})
    const configured = Object.keys(env).flatMap((key) => taken.env.filter((t) => t.name === key))[0]
    if (configured) return { t: 'conflict', message: `${cap} sets ${configured.name} in env, which ${configured.by} sets`, caps: [cap] }
    const key = twice(envs, cap, Object.keys(env))
    if (key) return { t: 'conflict', message: `${key[0]} and ${cap} both set ${key[1]} in env`, caps: [key[0], cap] }
    const member = twice(defaults, cap, Object.keys(parts.defaults ?? {}))
    if (member) return { t: 'conflict', message: `${member[0]} and ${cap} both give defaults.${member[1]}`, caps: [member[0], cap] }
    const edge = twice(reports, cap, parts.reportsTo === undefined ? [] : ['reportsTo'])
    if (edge) return { t: 'conflict', message: `${edge[0]} and ${cap} both give reportsTo`, caps: [edge[0], cap] }
    const { contributed } = merged
    const systemPrompt = systemPromptOf(parts)
    if (systemPrompt !== undefined) contributed.systemPrompt.push(systemPrompt)
    contributed.prompt.push(...(parts.prompt ?? []))
    contributed.args.push(...args)
    Object.assign(contributed.env, env)
    Object.assign(merged.defaults, parts.defaults)
    merged.exempt.push(...[...new Set(parts.exempt)].map((from) => ({ from, by: cap })))
    if (parts.reportsTo !== undefined) merged.reportsTo = { callsign: parts.reportsTo, by: cap, ...(parts.stays && { stays: true as const }) }
    if (parts.restricts) merged.restricted.push(cap)
    if (parts.fields && Object.keys(parts.fields).length) merged.fields.set(cap, parts.fields)
  }
  return merged
}

/** A spawn's core facts, from what its contributors gave: each exemption, and its crew edge as the session it names now. */
export const coreFacts = (merged: Merged, reportsTo: string | undefined): ModEvent[] => [
  ...merged.exempt.map(({ from, by }) => towerFact(EXEMPT, { from, by })),
  ...(merged.reportsTo && reportsTo ? [towerFact(REPORTS_TO, { callsign: merged.reportsTo.callsign, session: reportsTo, by: merged.reportsTo.by, ...(merged.reportsTo.stays && { stays: true }) })] : []),
]

/** A launch's restrictions, logged at every spawn, resume and fork its contributors restrict, before the session starts. */
export const restrictedFacts = (merged: Merged): ModEvent[] => merged.restricted.map((by) => towerFact(RESTRICTED, { by }))

/**
 * The capabilities that restricted a launch of the lineage and didn't restrict this one: each refuses a resume or fork,
 * which would otherwise run with the user's own settings on a conversation its restriction was guarding.
 */
export const unrestricted = (lineage: Session[], merged: Merged): string[] =>
  [...new Set(lineage.flatMap((s) => s.facts.restricted))].filter((cap) => !merged.restricted.includes(cap))

/**
 * A spawn on a prompt by another worker: that its first prompt is the worker's, logged with the spawn's other facts,
 * before anything the session does, so no early exit can come between the spawn and its fact.
 */
export const promptedFacts = (prompt: string | undefined, by: string | undefined): ModEvent[] => (prompt && by ? [towerFact(PROMPTED_BY, { by })] : [])

/**
 * A resume's fact: the conversation the session continues, logged before anything it does. A runtime that names its
 * conversation only once something happens in it (opencode) is read as in it from the start.
 */
export const resumesFact = (conversation: string): ModEvent => towerFact(RESUMES, { conversation })

/**
 * A spawn's fact: the model and effort it asks its runtime for, after the launch contributors', logged for every
 * runtime, as only Claude's argv says them.
 */
export const askedFact = ({ model, effort }: Launch): ModEvent => towerFact(ASKED, { ...(model !== undefined && { model }), ...(effort !== undefined && { effort }) })

/** The fact of a spawn whose prompt came from a subject. */
export const startedFromFacts = (from: StartedFrom | undefined): ModEvent[] => (from ? [towerFact(STARTED_FROM, from)] : [])

/** A spawn's field values, by capability, as the facts the host logs: `tower.x.<cap>.<field>`, each with who gave it when known. */
export const fieldFacts = (x: Record<string, Record<string, unknown>>, by: string | undefined): ModEvent[] =>
  Object.entries(x).flatMap(([cap, fields]) => Object.entries(fields).map(([name, value]) => towerFact(extensionFactName(cap, name), { value, ...(by !== undefined && { by }) })))

/**
 * What a fork carries of the lineage it forks (oldest first): a copy of every extension's session fact, each session's
 * once. A fork is a new worker, so the facts about a hire, its exemptions and its crew, stay behind.
 */
export const forkFacts = (lineage: Session[]): ModEvent[] =>
  [...new Map(lineage.map((s) => [s.header.id, s])).values()].flatMap((s) =>
    s.facts.extensionFacts.map(([, cap, name, value, by]) => towerFact(extensionFactName(cap, name), { value, ...(by !== undefined && { by }) })),
  )

const part = (where: LaunchPart['in'], by: string, name: string, text: string): LaunchPart => ({ in: where, by, name, bytes: utf8Bytes(text), text })

/** The tower's brief and worktree line as parts of the system prompt. */
const coreParts = (brief: string, worktree: WorktreeBrief | undefined): LaunchPart[] => [
  part('system', 'tower', 'brief', brief),
  ...(worktree ? [part('system', 'tower', 'worktree', worktreeLine(worktree))] : []),
]

/** What each contributor adds to the system prompt, as a part named by its capability. */
const addedParts = (contributions: Contribution[]): LaunchPart[] =>
  contributions.flatMap(({ cap, parts }) => {
    const text = systemPromptOf(parts)
    return text === undefined ? [] : [part('system', cap, cap, text)]
  })

/** What each contributor adds after the first prompt. */
const promptParts = (contributions: Contribution[]): LaunchPart[] =>
  contributions.flatMap(({ cap, parts }) => (parts.prompt?.length ? [part('prompt', cap, cap, parts.prompt.join('\n\n'))] : []))

/** Each skill's description, as a runtime that lists skills itself gives it to the model. */
const descriptionParts = (skills: Skill[]): LaunchPart[] => skills.map((s) => part('skill', s.cap, skillId(s), s.description))

const launchTextOf = (system: string, parts: LaunchPart[], dropped: LaunchText['dropped']): LaunchText => ({ system: { bytes: utf8Bytes(system), text: system }, parts, dropped })

/**
 * The text a Claude worker is launched with, by part (`LaunchText`): what `claudeSpawn` composes from the same brief,
 * worktree line and `contributions` of a spawn, merged without conflict, and the `skills` it is given, whose
 * descriptions Claude lists itself.
 */
export const claudeLaunchText = (user: string | undefined, worktree: WorktreeBrief | undefined, contributions: Contribution[], skills: Skill[], dropped: LaunchText['dropped']): LaunchText => {
  const added = addedParts(contributions)
  return launchTextOf(
    claudeInstructions(user, worktree, added.map((p) => p.text)),
    [...coreParts(claudeBrief(user), worktree), ...added, ...promptParts(contributions), ...descriptionParts(skills)],
    dropped,
  )
}

/**
 * The text an opencode worker is launched with, by part (`LaunchText`): `system` is what `opencodeSpawn` gives the tower
 * plugin to add to every request's system prompt, and opencode lists each skill's description itself.
 */
export const opencodeLaunchText = (user: string | undefined, worktree: WorktreeBrief | undefined, contributions: Contribution[], skills: Skill[], dropped: LaunchText['dropped']): LaunchText => {
  const added = addedParts(contributions)
  return launchTextOf(
    opencodeInstructions(user, worktree, added.map((p) => p.text)),
    [...coreParts(opencodeBrief(user), worktree), ...added, ...promptParts(contributions), ...descriptionParts(skills)],
    dropped,
  )
}

/**
 * The text a Codex worker is launched with, by part (`LaunchText`): `system` is the developer instructions `codexSpawn`
 * composes, which end with the tower's list of the skills (the `skills` part). Codex lists none of them itself, so each
 * `skill` part is a skill's entry in that list, its file included, and counts in `system` too.
 */
export const codexLaunchText = (user: string | undefined, worktree: WorktreeBrief | undefined, contributions: Contribution[], skills: Skill[], dropped: LaunchText['dropped']): LaunchText => {
  const added = addedParts(contributions)
  return launchTextOf(
    codexInstructions(user, worktree, added.map((p) => p.text), skills),
    [
      ...coreParts(codexBrief(user), worktree),
      ...added,
      part('system', 'tower', 'skills', codexSkillsBlock(skills)),
      ...promptParts(contributions),
      ...skills.map((s) => part('skill', s.cap, skillId(s), codexSkillEntry(s))),
    ],
    dropped,
  )
}

/** Each runtime's composer of the text its new worker is launched with. */
export const LAUNCH_TEXTS: Record<Runtime, typeof claudeLaunchText> = { claude: claudeLaunchText, codex: codexLaunchText, opencode: opencodeLaunchText }
