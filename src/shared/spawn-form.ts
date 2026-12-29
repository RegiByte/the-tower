import type { Board, BoardRuntime, Floor } from '../bridge/board.ts'
import type { Call, Replies, Verbs } from './api.ts'
import { glyphHtml, viewGlyphOf } from './adds.ts'
import { callsignMalformed, callsignRefused } from './callsign.ts'
import { comboboxHtml, type ComboboxOption, popoverButtonHtml, popoverHtml } from './elements.ts'
import { base, esc, modelName } from './format.ts'
import type { SpawnFieldWords, SpawnOption } from './extensions.ts'
import { domId } from './dom-id.ts'
import { ICON } from './icons.ts'
import { can, offeredCall } from './offered.ts'
import { WORKTREE_STATE_NAME, worktreeBranch } from './worktree-words.ts'

/**
 * The new-worker form: its values, defaults and request, the html both renderers put in their dialog, and where a
 * shell can start.
 */

/**
 * Where a new worker starts: a new worktree of its own in every repo, a worktree the floor already has, or a main
 * checkout, shared with the user and every worker there.
 */
export type Where = 'new' | 'worktree' | 'main'

/**
 * The new-worker form's values, named as its fields are. `worktree`: an existing worktree's first folder; `checkout`:
 * a main checkout. An empty `callsign`, `name`, `branch` or `base` is left to the tower (drawn at random, the callsign,
 * the prefix, origin's default), an empty `model` or `effort` to the runtime. `x`: the extensions' spawn fields by
 * capability, named `x.<cap>.<field>` in the form; an empty one is left out.
 */
export type SpawnForm = {
  /** The runtime to start, by its id in `board.runtimes`: the floor's first, Claude, unless another is picked. @since 2.3 */
  runtime: string
  where: Where
  worktree: string
  checkout: string
  callsign: string
  name: string
  branch: string
  base: string
  model: string
  effort: string
  /** The `argv` command to start under, by name; empty is left to the floor's resolved default. */
  command: string
  prompt: string
  x: Record<string, Record<string, string>>
}

/** An extension's spawn field as the form draws it on a floor: its choices read from the extension's floor part, or typed. */
export type FormField = { cap: string; name: string; words: SpawnFieldWords; options?: SpawnOption[] }

/** The value at a dotted path below `value`: `undefined` where it holds none. */
const at = (value: unknown, path: string[]): unknown => path.reduce<unknown>((v, key) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined), value)

/**
 * The spawn fields the form draws on `f`, in the board's order: each running extension's on a floor it is on, its
 * options read from `f`'s part at the path it names (`floor.x.roles.options`).
 */
export const formFields = (board: Board, f: Floor): FormField[] =>
  board.extensions
    .filter((e) => e.state === 'started' && !e.off?.includes(f.id))
    .flatMap((e) =>
      (e.spawn?.fields ?? []).map((field) => {
        const options = field.options === undefined ? undefined : at(f, field.options.split('.').slice(1))
        return { cap: e.provides, name: field.name, words: field.words, ...(field.options !== undefined && { options: Array.isArray(options) ? (options as SpawnOption[]) : [] }) }
      }),
    )

/**
 * Why `f` offers no cut, `undefined` while it does: the host is down, a dir's first read failed (what git said), its
 * git is still being read, or a dir is no git repo or has no origin branch.
 */
export const cutWhy = (f: Floor): string | undefined => {
  if (can(f, 'cut')) return undefined
  if (!can(f, 'spawn')) return 'the host is down'
  const failed = failedRead(f)
  if (failed) return failed
  const blocked = f.cutBlockedBy
  if (!blocked) {
    if (f.reading) return 'its git is still being read'
    return f.git ? 'no repo has an origin branch' : 'a directory is not a git repo'
  }
  return blocked.reason === 'not-git'
    ? `${base(blocked.dir)} is not a git repo. Use a Git clone with an origin branch.`
    : `${base(blocked.dir)} has no origin branch. Configure origin if needed, then push a first commit or fetch an existing branch.`
}

/** What git said of the first of `f`'s dirs whose first read failed, none when none did. */
const failedRead = (f: Floor): string | undefined => {
  const failed = f.reading?.find((r) => r.failed !== undefined)
  return failed && `git couldn't read ${base(failed.dir)}: ${failed.failed}`
}

/** Why a hire using the floor's default cannot start in its own worktree, or `undefined` if it can proceed. */
export const hireBlocked = (f: Floor): string | undefined => {
  if (!f.cutByDefault || can(f, 'cut')) return undefined
  const failed = failedRead(f)
  if (failed) return `${f.name}'s repos can't all be read, so no worktree can be cut: ${failed}`
  if (f.cutBlockedBy) return `Cannot cut a worktree on ${f.name}: ${cutWhy(f)} To hire in the hub, set projects.${f.id}.worktrees.cutByDefault to false.`
  if (f.reading) return `${f.name}'s repos are still being read: hire again in a moment`
  return undefined
}

/** Where a worker starts unless told: its own worktree when the floor cuts by default and can cut now, else the hub. */
export const defaultWhere = (f: Floor): Where => (f.cutByDefault && can(f, 'cut') ? 'new' : 'main')

/** The worktrees a worker can join: every one whose folders are still there. */
const joinable = (f: Floor) => f.worktrees.filter((w) => w.state !== 'lost')

/** A directory a shell can start in: a floor's hub or repo, or a repo of one of its worktrees. */
export type ShellPlace = { project: string; dir: string; name: string; worktree?: string }

/**
 * Where a new shell can start, floor by floor, `first`'s floor ahead of the rest (the one in view): each floor that
 * offers `shell`, its hub and repos, then each worktree's repos.
 */
export const shellPlaces = (floors: Floor[], first?: string): ShellPlace[] =>
  [...floors.filter((f) => f.id === first), ...floors.filter((f) => f.id !== first)]
    .filter((f) => can(f, 'shell'))
    .flatMap((f) => [
      ...[f.hub, ...f.repos].map((dir) => ({ project: f.id, dir, name: base(dir) })),
      ...joinable(f).flatMap((w) => w.repos.map((r) => ({ project: f.id, dir: r.path, name: base(r.dir), worktree: w.name }))),
    ])

/** The runtime a worker starts on unless another is picked: the first the config runs, Claude. */
export const defaultRuntime = (f: Floor): string => Object.keys(f.runtimes)[0]

/** The form on `runtime` with everything else left to its default. */
const defaultsOn = (f: Floor, runtime: string, prompt: string): SpawnForm => ({
  runtime, where: defaultWhere(f), worktree: joinable(f)[0]?.repos[0].path ?? '', checkout: f.hub, callsign: '', name: '', branch: '', base: '', model: '', effort: '', command: f.runtimes[runtime]?.command ?? '', prompt, x: {},
})

/** The form as it opens, and as a quick hire sends it: everything left to its default. */
export const spawnDefaults = (f: Floor, prompt = ''): SpawnForm => defaultsOn(f, defaultRuntime(f), prompt)

/** The name an extension's field has in the form. */
const fieldName = (cap: string, name: string) => `x.${cap}.${name}`

/**
 * The form's values from its fields' entries (`new FormData(form)`), the defaults under them; `x.<cap>.<field>` gathered
 * in `x`. A capability holds no dot and a field name may, so the capability ends at the first dot after `x.`.
 */
export const spawnForm = (f: Floor, entries: Iterable<[string, unknown]>): SpawnForm => {
  const all = [...entries].map(([k, v]): [string, string] => [k, String(v)])
  const x: SpawnForm['x'] = {}
  for (const [key, value] of all.filter(([k]) => k.startsWith('x.'))) {
    const [cap, ...name] = key.slice(2).split('.')
    x[cap] = { ...x[cap], [name.join('.')]: value }
  }
  const runtime = all.findLast(([k]) => k === 'runtime')?.[1] ?? defaultRuntime(f)
  return { ...defaultsOn(f, runtime, ''), ...Object.fromEntries(all.filter(([k]) => !k.startsWith('x.'))), x }
}

/**
 * Why `runtime` can't start a worker: the tower knows no such runtime, or the config doesn't run it. Empty when it
 * can. `known`: every runtime the tower knows (`RUNTIMES`).
 */
export const runtimeRefusal = (board: Board, runtime: string, known: readonly string[]): string => {
  if (board.runtimes[runtime] && !board.runtimes[runtime].unconfigured) return ''
  if (!known.includes(runtime)) return `The tower knows no runtime "${runtime}": it runs ${known.join(', ')}.`
  return `The config doesn't run ${runtime}: add "runtimes": {"${runtime}": {"argv": ["${runtime}"]}} to config.json (docs/config.md), then \`tower config check\`.`
}

/** The efforts a form offers on `model`: that model's when it is listed, else every listed model's. */
export const effortsOn = (runtime: BoardRuntime, model: string): string[] => {
  const listed = runtime.models.find((m) => m.id === model)
  return listed ? listed.efforts : [...new Set(runtime.models.flatMap((m) => m.efforts))]
}

/**
 * What a form says of `model` on a runtime whose list may miss models it runs (`modelList` absent): that the list is
 * empty, or that the model isn't in it. Empty for a listed model, or none typed.
 */
export const modelNote = (runtime: BoardRuntime, model: string): string => {
  const { label, models } = runtime
  if (!model.trim() || !runtime.absent.includes('modelList') || models.some((m) => m.id === model.trim())) return ''
  return models.length
    ? `Not in ${label}'s list. A model you defined yourself still runs; if it doesn't exist, ${label} runs its default.`
    : `${label} has listed no models yet: its first session reports them. If this one doesn't exist, ${label} runs its default.`
}

/** The request a form sends: a cut, or a start in the directory picked. Throws once the floor no longer offers it (`offeredCall`). */
export const spawnCall = (f: Floor, v: SpawnForm): [Call<'spawn'>, Partial<Verbs['spawn']>] => {
  const given = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, x]) => x.trim()).map(([k, x]) => [k, x.trim()]))
  const x = Object.fromEntries(Object.entries(v.x).flatMap(([cap, fields]) => (Object.keys(given(fields)).length ? [[cap, given(fields)]] : [])))
  const launch = { ...given({ runtime: v.runtime, callsign: v.callsign, model: v.model, effort: v.effort, prompt: v.prompt, command: v.command }), ...(Object.keys(x).length && { x }) }
  if (v.where === 'new') return [offeredCall(f, 'cut', f.name), { ...launch, cut: given({ name: v.name, branch: v.branch, base: v.base }) }]
  return [offeredCall(f, 'spawn', f.name), { ...launch, cwd: v.where === 'worktree' ? v.worktree : v.checkout }]
}

/** A cut's worktree in words, as a spawn's reply tells it. */
export const cutLine = (cut: NonNullable<Replies['spawn']['cut']>) => `worktree ${cut.name} on ${cut.branch}, from ${[...new Set(cut.bases.map((b) => b.base))].join(', ')}`

/** The branch a cut gets when its field is left empty; `name`: the cut's (`cutNameOf`). */
export const branchPlaceholder = (f: Floor, name: string) => `${f.branchPrefix}${name.trim() || '<callsign>'}`

/** The name a form's cut gets: the one typed, else the callsign typed, lowercased; empty when the tower draws it. */
export const cutNameOf = (v: SpawnForm) => v.name.trim() || formCallsign(v).toLowerCase()

/** Why the form's callsign can't be had (`callsignRefused`, against the workers on duty); empty when it can, or none is typed. */
export const callsignRefusal = (board: Board, v: SpawnForm): string =>
  (v.callsign.trim() && callsignRefused(v.callsign, board.floors.flatMap((f) => f.cards.flatMap((c) => (c.onDuty ? [c.callsign] : []))))) || ''

/** The callsign a form names, as the tower stamps it: a name typed without a number gets the new session id's, at Start. */
const formCallsign = (v: SpawnForm) => {
  const given = v.callsign.trim().toUpperCase()
  return !given || given.includes('-') ? given : `${given}-<nn>`
}

/** What a worktree name may be: a letter or digit, then letters, digits, `.`, `_` or `-`, as git and the tower take it. */
const WORKTREE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** Why the form's worktree name can't be had, in words that say what to type; empty when it can, or none is typed. */
export const nameRefusal = (v: SpawnForm): string =>
  v.where === 'new' && v.name.trim() && !WORKTREE_NAME.test(v.name.trim()) ? 'A worktree name starts with a letter or digit, then letters, digits, dots, dashes or underscores.' : ''

/**
 * One topic of how the worker starts, as its chip says it: `value` and `detail` its face (html, `value` empty for an
 * extension's field drawn as its icon alone), `words` the same for a screen reader, `tip` what the chip is, `broken`
 * the word said in place of the detail while its field refuses what was typed (`taken`, `invalid`).
 */
export type Chip = { id: string; label: string; icon?: string; value: string; detail?: string; words: string; tip: string; broken?: string }

/** A face's parts: its value, muted while it says what the tower picks, and a muted detail, monospaced for a branch. */
const valueHtml = (words: string, unset = false) => `<span class="v${unset ? ' unset' : ''}">${esc(words)}</span>`
const detailHtml = (words: string, mono = false) => `<span class="d${mono ? ' mono' : ''}">${esc(words)}</span>`

/** The Floor chip: the floor's sign as the renderer draws it, or a floor still to pick. */
const floorChip = (f: Floor | undefined, sign: string): Chip =>
  f ? { id: 'floor', label: 'Floor', value: sign, words: f.name, tip: 'Floor' } : { id: 'floor', label: 'Floor', value: valueHtml('Pick a floor', true), words: 'none picked', tip: 'Floor' }

/** Where the worker starts, the branch it works on as the detail. */
const whereChip = (f: Floor, v: SpawnForm): Chip => {
  const joined = joinable(f).find((w) => w.repos[0].path === v.worktree)
  const name = cutNameOf(v)
  const branch = v.branch.trim() || branchPlaceholder(f, name)
  const refused = nameRefusal(v)
  const at =
    v.where === 'new'
      ? { value: valueHtml('New worktree'), detail: detailHtml(branch, true), words: `new worktree${name ? ` ${name}` : ''}, on branch ${branch}` }
      : v.where === 'worktree' && joined
        ? { value: valueHtml(`Joins ${joined.name}`), detail: detailHtml(worktreeBranch(joined), true), words: `joins worktree ${joined.name}, on branch ${worktreeBranch(joined)}` }
        : { value: valueHtml('Main checkout'), detail: detailHtml(v.checkout === f.hub ? 'shared' : `${base(v.checkout)} · shared`), words: `main checkout of ${base(v.checkout)}, shared with you and every worker there` }
  return { id: 'where', label: 'Where', icon: ICON.branch, ...at, tip: 'Where it works', ...(refused && { broken: 'invalid name' }) }
}

/** The model and its effort, on the runtime named while the config runs more than one. */
const modelChip = (board: Board, f: Floor, v: SpawnForm): Chip => {
  const { label } = board.runtimes[v.runtime]
  const several = Object.values(board.runtimes).filter((r) => !r.unconfigured).length > 1
  const model = v.model ? (several ? `${label} · ${v.model}` : v.model) : `${label}'s model`
  const detail = [v.effort && `${v.effort} effort`, v.command && v.command !== f.runtimes[v.runtime]?.command && v.command].filter(Boolean).join(' · ')
  return {
    id: 'model', label: 'Model', icon: ICON.system, value: valueHtml(model, !v.model), ...(detail && { detail: detailHtml(detail) }),
    words: `${v.model ? model : `${label}'s default model`}, ${v.effort || `${label}'s`} effort${v.command ? `, command ${v.command}` : ''}`, tip: 'Model and effort',
  }
}

/** The callsign typed, or one drawn at random; the word for a refusal says whether it is on duty or no callsign at all. */
const callsignChip = (board: Board, v: SpawnForm): Chip => {
  const callsign = formCallsign(v)
  const refused = callsignRefusal(board, v)
  return {
    id: 'callsign', label: 'Callsign', icon: ICON.person, value: callsign ? valueHtml(callsign) : valueHtml('Random callsign', true), words: callsign || 'drawn at random', tip: 'Callsign',
    ...(refused && { broken: callsignMalformed(v.callsign) ? 'invalid' : 'taken' }),
  }
}

/** An extension's field: its icon and the option chosen; left empty, its icon alone, or its label muted when it names none. */
const fieldChip = (field: FormField, v: SpawnForm): Chip => {
  const { cap, name, words, options } = field
  const glyph = viewGlyphOf({ cap, words })
  const value = v.x[cap]?.[name]?.trim()
  const chosen = value && (options?.find((o) => o.value === value)?.label ?? value)
  return {
    id: fieldName(cap, name), label: words.label, ...(glyph && { icon: glyphHtml(glyph) }),
    value: chosen ? valueHtml(chosen) : glyph ? '' : valueHtml(words.label, true), words: chosen || 'none', tip: words.hint ? `${words.label} · ${words.hint}` : words.label,
  }
}

/**
 * The form's chips as it stands, in order: Floor, then on a floor Where, Model, Callsign and each extension's field.
 * `sign`: the floor's sign as the renderer draws it; `fields`: the extensions' (`formFields`).
 */
export const chipsOf = (board: Board, f: Floor | undefined, v: SpawnForm | undefined, sign: string, fields: FormField[] = []): Chip[] =>
  f && v ? [floorChip(f, sign), whereChip(f, v), modelChip(board, f, v), callsignChip(board, v), ...fields.map((field) => fieldChip(field, v))] : [floorChip(undefined, sign)]

/** What a chip shows: its icon, its value, then its refusal's word or its detail. */
export const chipFaceHtml = (c: Chip): string => `${c.icon ? `<span class="ic">${c.icon}</span>` : ''}${c.value}${c.broken ? `<span class="why">${esc(c.broken)}</span>` : (c.detail ?? '')}`

/** What a chip is named: its label and value, then its refusal's word. */
export const chipName = (c: Chip): string => `${c.label}: ${c.words}${c.broken ? `, ${c.broken}` : ''}`

/** The popover a chip opens, by its id: an extension field's holds dots. */
export const chipPopover = (id: string) => domId('spawn/topic', id)

/** A chip's button, opening its popover (`chipPopover`); its face and name are redrawn as the form changes, the ARIA the popover writes kept. */
const chipHtml = (c: Chip) =>
  popoverButtonHtml(
    chipPopover(c.id),
    `<button type="button" class="spawn-chip${c.value ? '' : ' icon-only'}" data-chip="${esc(c.id)}" data-owned="attributes" aria-label="${esc(chipName(c))}" data-tip="${esc(c.tip)}">${chipFaceHtml(c)}</button>`,
  )

/** A chip's popover, a sheet on a small touch screen, its field moved into its body from the `<template data-body>` beside it once it is in the page. */
const topicHtml = (c: Chip, body: string) => popoverHtml(chipPopover(c.id), c.label, { align: 'start', presentation: 'auto' }, 'spawn-topic') + `<template data-body="${esc(chipPopover(c.id))}"><div class="topic">${body}</div></template>`

/** The floors to start on, as a searchable list the renderer fills (`[data-floor-list]`). */
const floorBody = '<div class="floor-list" data-floor-list></div>'

/** The chips' row and each chip's popover, `bodies` by chip id. */
const chipsHtml = (chips: Chip[], bodies: Record<string, string>) =>
  `<div class="spawn-chips" role="group" aria-label="How it starts">${chips.map(chipHtml).join('')}</div>` + chips.map((c) => topicHtml(c, bodies[c.id])).join('')

/** Words for what the runtime picks, with what it was seen to pick when known (`BoardRuntime.defaults`). */
const defaultOption = (label: string, seen: string | undefined) => (seen ? `${seen} (default)` : `${label}'s default`)

/** A choice of where, with what picking it means; `aside`: a hint at its right, as "default". */
const choiceHtml = (where: Where, title: string, what: string, { checked = false, disabled = false, aside = '' } = {}) =>
  `<label class="choice"><input type="radio" name="where" value="${where}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}>
    <b>${title}</b>${aside && `<span class="aside eyebrow">${aside}</span>`}<small>${what}</small></label>`

/** A label's words: the field's name, and `hint` as a tip on an info mark beside it. */
const labelWordsHtml = (name: string, hint: string | undefined) => `${name}${hint ? `<span class="hint" tabindex="0" data-tip="${esc(hint)}">ⓘ</span>` : ''}`

/**
 * A field's label, inside the `<label>` around its control. `solo`: the only field of its chip, whose sheet's title
 * already names it, so a sheet hides it; its control is named by `aria-label` too.
 */
const labelHtml = (name: string, solo = false) => `<span class="lbl eyebrow${solo ? ' solo' : ''}">${labelWordsHtml(name, undefined)}</span>`

/**
 * A field chosen from `options` in a `<tower-combobox>` submitting `name`, `value` chosen as it opens: its label drawn
 * beside it and naming it by id (`labelledby`), since a `<label>` around it would take a press in its list for one on
 * the box. A field left to its default opens empty, `none` saying what the default is, and is emptied to go back to it.
 * `wide` spans the form; `custom` takes text typed that matches no option too; `solo` as `labelHtml`'s.
 */
const choiceFieldHtml = (
  { name, label, hint, wide = false, custom = false, solo = false }: { name: string; label: string; hint?: string; wide?: boolean; custom?: boolean; solo?: boolean },
  options: ComboboxOption[],
  chosen: { value: string } | { none: string },
) =>
  `<div class="field${wide ? ' wide' : ''}"><span class="lbl eyebrow${solo ? ' solo' : ''}" id="${esc(domId('spawn/label', name))}">${labelWordsHtml(label, hint)}</span>` +
  `${comboboxHtml({ place: 'spawn', name, labelledby: domId('spawn/label', name), options, empty: 'Nothing matches', custom, ...('value' in chosen ? { value: chosen.value } : { placeholder: chosen.none }) })}</div>`

/** Values that are their own words, as options. */
const plain = (values: string[]): ComboboxOption[] => values.map((v) => ({ value: v, label: v }))

/** An extension's field, alone in its chip: a choice of its options, each found by its hint's words too, or typed; its hint as the placeholder or the empty choice. */
const formFieldHtml = ({ cap, name, words, options }: FormField) =>
  `<div class="fields">${
    options
      ? choiceFieldHtml(
          { name: fieldName(cap, name), label: words.label, wide: true, solo: true },
          options.map((o) => ({ value: o.value, label: o.label, ...(o.hint && { keywords: [o.hint] }) })),
          { none: words.hint ?? 'none' },
        )
      : `<label class="wide">${labelHtml(words.label, true)}<input name="${esc(fieldName(cap, name))}" aria-label="${esc(words.label)}" autocomplete="off" spellcheck="false"${words.hint ? ` placeholder="${esc(words.hint)}"` : ''}></label>`
  }</div>`

/**
 * The form's part drawn from the runtime `id`'s declaration (`runtime`): its commands when there are several, then a
 * model and its effort, each saying the default seen beside it, the efforts to redraw from `effortChoices` as the
 * model changes. A runtime whose list holds every model it runs picks from it; one whose list may miss some
 * (`modelList` absent) takes any model and effort typed too, the lists offered as suggestions, with
 * `[data-model-note]` to fill from `modelNote`.
 */
export function providerHtml(f: Floor, id: string, runtime: BoardRuntime): string {
  const { label, defaults, commands, models } = runtime
  const command = f.runtimes[id]?.command ?? ''
  const commandHtml =
    commands && commands.length > 1
      ? choiceFieldHtml({ name: 'command', label: esc(label), hint: `The command run in the terminal to start ${label}. Named commands are configured in config.json.`, wide: true }, plain(commands), { value: command })
      : ''
  const custom = runtime.absent.includes('modelList')
  const model = custom ? (models.length ? defaultOption(label, defaults.model) : 'provider/model, typed') : defaultOption(label, modelName(defaults.model))
  const choose =
    choiceFieldHtml({ name: 'model', label: 'Model', custom }, plain(models.map((m) => m.id)), { none: model }) +
    choiceFieldHtml({ name: 'effort', label: 'Effort', custom }, effortChoices(runtime, ''), { none: defaultOption(label, defaults.effort) }) +
    (custom ? '<small class="note wide" data-model-note></small>' : '')
  return `<div class="provider" data-provider="${esc(id)}">${commandHtml}${choose}</div>`
}

/** What the first prompt's field says while empty, for the runtime `label`. */
export const promptPlaceholder = (label: string) => `What should it work on? Left empty, ${label} boots to an idle prompt.`

/** The options of the form's effort on `model` (`effortsOn`). */
export const effortChoices = (runtime: BoardRuntime, model: string): ComboboxOption[] => plain(effortsOn(runtime, model))

/** What the form was opened on, in words: its `title` and, for a kept item, its collection's label and description. */
export type OpenedOn = { title: string; collection?: { label: string; description?: string } }

const openedOnHtml = ({ title, collection }: OpenedOn) =>
  `<span class="opened-on"${collection?.description ? ` data-tip="${esc(collection.description)}"` : ''}>on <b data-tip="${esc(title)}">${esc(title)}</b>${collection ? `, from ${esc(collection.label)}` : ''}</span>`

/** The form's head: its title, what it was opened on, and a quiet Close, as Esc. */
const headHtml = (opened: string) =>
  `<header><h2>New worker</h2>${opened}<button type="button" class="icon-btn close" data-close="cancel" aria-label="Close" data-tip="Close · Esc">${ICON.close}</button></header>`

/** The first prompt, Start in its foot: an empty one starts the worker idle. `held`: why Start waits. */
const composerHtml = (label: string, held?: string) =>
  `<tower-composer placeholder="${esc(promptPlaceholder(label))}" label="Start" allow-empty${held ? ` held="${esc(held)}"` : ''} data-owned="children"></tower-composer>`

/** What follows the chips: the files on their way up, and why the last Start failed. */
const statusHtml = '<p class="attach-status" role="status" data-attach-status></p><p class="spawn-error" role="alert" data-spawn-error></p>'

/** Where the worker starts: a new worktree, one the floor has, or a main checkout, each with its own fields. */
const whereBody = (f: Floor, v: SpawnForm) => {
  const worktrees = joinable(f)
  const repos = [f.hub, ...f.repos]
  const isDefault = (w: Where) => (w === v.where ? 'default' : '')
  return `<fieldset class="where"><legend>${labelHtml('Where', true)}</legend>
        ${choiceHtml('new', 'New worktree', `its own branch, in ${esc(repos.map(base).join(' + '))}`, { checked: v.where === 'new', disabled: !can(f, 'cut'), aside: esc(cutWhy(f) ?? isDefault('new')) })}
        ${choiceHtml('worktree', 'Existing worktree', worktrees.length ? `join one of ${worktrees.length} on this floor` : 'none on this floor', { disabled: !worktrees.length })}
        ${choiceHtml('main', 'Main checkout', 'shared with you and every worker there', { checked: v.where === 'main', aside: isDefault('main') })}
      </fieldset>
      <div class="if-new fields">
        <label class="wide">${labelHtml('Worktree name')}<input name="name" autocomplete="off" spellcheck="false" placeholder="the callsign, by default"><small class="why" data-name-why></small></label>
        <label class="wide">${labelHtml('Branch')}<input name="branch" autocomplete="off" spellcheck="false" placeholder="${esc(branchPlaceholder(f, ''))}"></label>
        ${choiceFieldHtml({ name: 'base', label: 'From', wide: true }, plain(f.bases.filter((b) => b !== f.defaultBase)), { none: f.defaultBase ? `${f.defaultBase} · origin's default` : "each repo's origin default" })}
      </div>
      <fieldset class="if-worktree picks">${worktrees.map((w, i) => `<label class="pick"><input type="radio" name="worktree" value="${esc(w.repos[0].path)}"${i ? '' : ' checked'}>
        <b>${esc(w.name)}</b><span>⎇ ${esc(worktreeBranch(w))}</span><span class="st ${w.state}">${w.sessions.length && w.state !== 'unread' ? `${w.sessions.length} on duty` : WORKTREE_STATE_NAME[w.state]}</span></label>`).join('')}</fieldset>
      <fieldset class="if-main picks">${repos.map((dir, i) => `<label class="pick"><input type="radio" name="checkout" value="${esc(dir)}"${i ? '' : ' checked'}>
        <b>${esc(base(dir))}</b><span>${i ? "its own CLAUDE.md, not the hub's" : 'the hub: its CLAUDE.md and skills'}</span></label>`).join('')}</fieldset>`
}

/** The runtime when the config runs several, then the runtime's own part (`providerHtml`). */
const modelBody = (f: Floor, board: Board, v: SpawnForm) => {
  const runtimes = Object.entries(board.runtimes).filter(([, r]) => !r.unconfigured)
  return `<div class="fields">${runtimes.length > 1 ? choiceFieldHtml({ name: 'runtime', label: 'Runtime', wide: true }, runtimes.map(([id, r]) => ({ value: id, label: r.label })), { value: v.runtime }) : ''}
        ${providerHtml(f, v.runtime, board.runtimes[v.runtime])}</div>`
}

const callsignBody = `<div class="fields"><label class="wide">${labelHtml('Callsign', true)}<input name="callsign" aria-label="Callsign" autocomplete="off" spellcheck="false" placeholder="drawn at random"><small class="why" data-callsign-why></small></label></div>`

/**
 * The new-worker form every renderer puts in its dialog or sheet: the first prompt (`tower-composer`, Start in its
 * foot), then a chip per topic of how the worker starts (`chipsOf`), each opening its fields in a `<tower-popover>`.
 * `sign`: the floor's sign as the renderer draws it; `on`: what it was opened on (@since 2.85); `draft`: the title of a
 * draft it was opened on, read until 3.0; `fields`: the extensions' spawn fields on the floor (`formFields`). Once it is
 * in the page, its shell moves each `<template data-body>` into its popover's body and names the composer's box
 * `prompt`. Its Close carries `data-close="cancel"` and nothing submits. As the fields change, `[data-chip]` faces are
 * redrawn from `chipsOf`, `[name=branch]`'s placeholder from `branchPlaceholder`, `[data-callsign-why]` and
 * `[name=callsign]`'s validity from `callsignRefusal`, `[data-name-why]` and `[name=name]`'s from `nameRefusal`, and
 * `[data-provider]` from `providerHtml` when another runtime is picked.
 */
export function spawnFormHtml(f: Floor, board: Board, { sign, on, draft, fields = [] }: { sign: string; on?: OpenedOn; draft?: string; fields?: FormField[] }): string {
  const v = spawnDefaults(f)
  const opened = on ? openedOnHtml(on) : draft ? `<span class="draft">on the draft <b data-tip="${esc(draft)}">${esc(draft)}</b>, deleted once it starts</span>` : ''
  const bodies: Record<string, string> = {
    floor: floorBody, where: whereBody(f, v), model: modelBody(f, board, v), callsign: callsignBody,
    ...Object.fromEntries(fields.map((field) => [fieldName(field.cap, field.name), formFieldHtml(field)])),
  }
  return `<form class="spawn-form"${f.color ? ` style="--p:${esc(f.color)}"` : ''}>
  ${headHtml(opened)}
  ${composerHtml(board.runtimes[v.runtime].label)}
  ${chipsHtml(chipsOf(board, f, v, sign, fields), bodies)}
  ${statusHtml}
</form>`
}

/**
 * The new-worker form before a floor is picked: the first prompt, typed while the floor is still to choose, and Start
 * held until one is; the Floor chip alone, since where and how the worker starts follow the floor (`spawnFormHtml`).
 * `label`: the runtime the prompt's placeholder names.
 */
export const floorlessFormHtml = (board: Board, label: string): string => `<form class="spawn-form floorless">
  ${headHtml('')}
  ${composerHtml(label, 'Pick a floor to start')}
  ${chipsHtml(chipsOf(board, undefined, undefined, ''), { floor: floorBody })}
  ${statusHtml}
</form>`
