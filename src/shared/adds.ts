import type { Board, Card } from '../bridge/board.ts'
import { commandOf, towerOf } from './added-commands.ts'
import { exemptionWords } from './crews.ts'
import type { Action, Added, AddedLine, AddedMark, Badge, BadgeTone, CommandAction, ExtensionCommand, VerbAction, Words } from './extensions.ts'
import { esc } from './format.ts'
import { ICON, SVG_PATH } from './icons.ts'
import { accepted } from './media.ts'
import { onKind, type Subject, type Text } from './subjects.ts'
import type { Hold, LayoutEntry } from './regions.ts'

/**
 * What extensions add to the board's subjects, as every renderer draws it (decision `extensions`): a subject's actions
 * and badges beside the core's, each action's words, and running one. A renderer names a subject with `/subjects.js`'s
 * constructors, served here too (`cardSubject`, `floorSubject`, `itemSubject`, …).
 */

export * from './subjects.ts'

/** A command's action, tagged with the capability whose client module runs it. */
export const isCommand = (action: Action): action is CommandAction => 'command' in action

/** Whether `command` is offered on `subject`: its `on` holds its kind, and its `accepts`, when it has one, its type. */
const offers = (command: ExtensionCommand, subject: Subject) =>
  !!command.on && onKind(command.on, subject.kind) && (!command.accepts || accepted(command.accepts, (subject.value as Text).type))

/** The commands offered on `subject` with no fold: each running extension's that offers it, on a floor it is on. */
const offeredCommands = (board: Board, subject: Subject): Added<CommandAction>[] =>
  board.extensions
    .filter((e) => e.state === 'started' && !(subject.project !== undefined && e.off?.includes(subject.project)))
    .flatMap((e) => e.commands.filter((c) => offers(c, subject)).map((c) => ({ command: c.name, cap: e.provides })))

/** The commands offered on no subject kind: each running extension's that has no `on`, run on the board, from a palette. */
export const unboundCommands = (board: Board): Added<CommandAction>[] =>
  board.extensions.filter((e) => e.state === 'started').flatMap((e) => e.commands.filter((c) => !c.on).map((c) => ({ command: c.name, cap: e.provides })))

/** What extensions offer on `subject`: their folds' actions, in fold order, then the commands offered on its kind. */
export const addedActions = (board: Board, subject: Subject): Added<Action>[] => [...(board.adds[subject.key]?.actions ?? []), ...offeredCommands(board, subject)]

/**
 * The badges extensions show beside `subject`: on a card, each exemption a launch contributor gave its worker, so no
 * limit is lifted unseen; then what folds add, most severe first (`rankedBadges`). Every region draws them in this order.
 */
export const badgesOf = (board: Board, subject: Subject): Added<Badge>[] => [...exemptionsOf(board, subject), ...rankedBadges(board, subject)]

/**
 * The actions a region holding `holds` draws, as `landing` places them: a command where it holds commands, a verb
 * where it holds verbs. @since 1.142
 */
export const heldActions = (holds: readonly Hold[], actions: Added<Action>[]): Added<Action>[] => actions.filter((a) => holds.includes(isCommand(a) ? 'commands' : 'verbs'))

/**
 * The id an action is pinned, hidden and seen by (decision `region-overflow`): a command's `<cap>/<command>`, a verb's
 * own qualified name. Every action with that verb or command on a subject shares it, so they pin, hide and clear
 * together. @since 1.138
 */
export const actionId = (action: Added<Action>): string => (isCommand(action) ? `${action.cap}/${action.command}` : action.verb)

/** The id an extension's lines are pinned and hidden by: its capability, so they rank as one. @since 1.138 */
export const lineId = (line: AddedLine): string => line.cap

/** The badge tones from most to least severe; `broken` and `needs` are severe. @since 1.138 */
export const SEVERITY: readonly BadgeTone[] = ['broken', 'needs', 'working', 'offered', 'ready', 'quiet']

const SEVERE: readonly BadgeTone[] = ['broken', 'needs']

/** A badge's tone, `quiet` when it names none. */
const toneOf = (badge: Badge): BadgeTone => badge.tone ?? 'quiet'

/** An action as a region ranks it: the action, its id and whether the layout pins it. @since 1.138 */
export type Ranked = { action: Added<Action>; id: string; pinned: boolean }

/** `items` less those `entry` hides, the pinned first in `pinned`'s order, then the rest in their own. */
const ranked = <T>(items: T[], idOf: (item: T) => string, entry: LayoutEntry | undefined): T[] => {
  const shown = items.filter((item) => !entry?.hidden?.includes(idOf(item)))
  const pins = entry?.pinned ?? []
  return [...pins.flatMap((pin) => shown.filter((item) => idOf(item) === pin)), ...shown.filter((item) => !pins.includes(idOf(item)))]
}

/**
 * `actions` as a region draws them under its layout `entry`: less the hidden, the pinned first in `pinned`'s order,
 * then the rest in board order. A renderer passes what it draws, after leaving out what its holder omits. @since 1.138
 */
export const rankedActions = (actions: Added<Action>[], entry: LayoutEntry | undefined): Ranked[] => {
  const pins = entry?.pinned ?? []
  return ranked(actions, actionId, entry).map((action) => ({ action, id: actionId(action), pinned: pins.includes(actionId(action)) }))
}

/** The badges folds add beside `subject`, most severe first, in board order within a tone. Exemptions are apart: `exemptionsOf`. @since 1.138 */
export const rankedBadges = (board: Board, subject: Subject): Added<Badge>[] =>
  (board.adds[subject.key]?.badges ?? []).toSorted((a, b) => SEVERITY.indexOf(toneOf(a)) - SEVERITY.indexOf(toneOf(b)))

/**
 * The badges folds add beside `subject` that the opt-in region `region` draws: those of the extensions whose fold on
 * its kind names the region in its `optsInto`, ranked as `rankedBadges` ranks them. @since 2.%NEXT:tower%
 */
export const optedBadges = (board: Board, subject: Subject, region: string): Added<Badge>[] => {
  const opted = new Set(board.extensions.filter((e) => e.optsInto?.[subject.kind]?.includes(region)).map((e) => e.provides))
  return rankedBadges(board, subject).filter((b) => opted.has(b.cap))
}

/** A card's exemptions as badges: drawn with its identity and never tucked, so no lifted limit goes unseen. @since 1.138 */
export const exemptionsOf = (board: Board, subject: Subject): Added<Badge>[] =>
  subject.kind === 'card' ? ((subject.value as Card).exempt ?? []).map((e) => ({ label: 'exempt', tone: 'offered' as const, hint: exemptionWords(e), cap: e.by })) : []

/** The lines extensions add to the worker of `card` under its layout `entry`: less the hidden, pinned capabilities first, then fold order. @since 1.138 */
export const rankedLines = (board: Board, card: string, entry: LayoutEntry | undefined): AddedLine[] => ranked(board.adds[`card:${card}`]?.lines ?? [], lineId, entry)

/** Every verb and command id an extension on the board declares, whatever its state: what can be new to a viewer. @since 1.138 */
export const offeredIds = (board: Board): string[] =>
  board.extensions.flatMap((e) => [...e.verbs.map((v) => v.name), ...e.commands.map((c) => `${e.provides}/${c.name}`)])

/** Whether `id` is new to the viewer: an extension declares it (`offered`) and `seen` doesn't hold it. It never ranks. @since 1.138 */
export const isFresh = (offered: readonly string[], seen: readonly string[], id: string): boolean => offered.includes(id) && !seen.includes(id)

/** An item of a head's fill order. @since 1.138 */
export type HeadItem = { t: 'badge'; badge: Added<Badge> } | { t: 'action'; ranked: Ranked }

/** A head's fill order: the severe badges, the pinned actions, the other badges, the other actions. @since 1.138 */
export const headRanked = (badges: Added<Badge>[], actions: Ranked[]): HeadItem[] => {
  const badge = (b: Added<Badge>): HeadItem => ({ t: 'badge', badge: b })
  const action = (r: Ranked): HeadItem => ({ t: 'action', ranked: r })
  const severe = (b: Added<Badge>) => SEVERE.includes(toneOf(b))
  return [...badges.filter(severe).map(badge), ...actions.filter((r) => r.pinned).map(action), ...badges.filter((b) => !severe(b)).map(badge), ...actions.filter((r) => !r.pinned).map(action)]
}

/** The lines extensions add to what `tower whoami` prints for the worker of `card`. */
export const linesOf = (board: Board, card: string): string[] => (board.adds[`card:${card}`]?.lines ?? []).map((l) => l.text)

/** The marks extensions put on the lines the worker of `card` changed, in fold order. @since 1.116 */
export const marksOf = (board: Board, card: string): AddedMark[] => board.adds[`card:${card}`]?.marks ?? []

/** An action in words: its own, as its fold gave them; else its verb's, as its provider's manifest says them, or its command's; its name when it has none. */
export const actionWords = (board: Board, action: Added<Action>): Words => {
  if (action.words) return action.words
  if (isCommand(action)) return commandOf(board, action)?.words ?? { label: action.command }
  return verbOf(board, action.verb)?.words ?? { label: action.verb.slice(action.verb.indexOf('/') + 1) }
}

/** A qualified verb (`<cap>/<name>`) as its provider's manifest declares it, while its extension runs. */
const verbOf = (board: Board, verb: string) => board.extensions.find((e) => e.provides === verb.slice(0, verb.indexOf('/')))?.verbs.find((v) => v.name === verb)

/** Where a client command's module is served. */
export const commandUrl = (cap: string, module: string) => `/x/${cap}/${module}`

/** A command's glyph: one of the core's icons by name (`ICON` of `/lib/view.js`), or an SVG its extension serves at `href`. @since 1.130 */
export type Glyph = { t: 'core'; name: keyof typeof ICON } | { t: 'svg'; href: string }

/** The glyph `icon` names: one of the core's icons by name, else an SVG served where `svgAt` says its path is. */
const glyphAt = (icon: string, svgAt: (path: string) => string): Glyph => (SVG_PATH.test(icon) ? { t: 'svg', href: svgAt(icon) } : { t: 'core', name: icon as keyof typeof ICON })

/** The glyph `icon` names for the extension `cap`: one of the core's icons by name, else an SVG it serves. */
const glyphFor = (cap: string, icon: string): Glyph => glyphAt(icon, (path) => commandUrl(cap, path))

/** The glyph a renderer's `renderer.json` names: one of the core's icons, or an SVG below its root; none when it names none. @since 2.115 */
export const rendererGlyphOf = (renderer: { name: string; icon?: string }): Glyph | undefined =>
  renderer.icon ? glyphAt(renderer.icon, (path) => `/r/${encodeURIComponent(renderer.name)}/${path}`) : undefined

/** The glyph an action's command or verb names in its manifest, while its extension runs; none when it names none. */
export const glyphOf = (board: Board, action: Added<Action>): Glyph | undefined => {
  if (isCommand(action)) {
    const icon = commandOf(board, action)?.words.icon
    return icon ? glyphFor(action.cap, icon) : undefined
  }
  const icon = verbOf(board, action.verb)?.words?.icon
  return icon ? glyphFor(action.verb.slice(0, action.verb.indexOf('/')), icon) : undefined
}

/** The glyph a view's words name: one of the core's icons, or an SVG its extension serves; none when they name none. @since 2.49 */
export const viewGlyphOf = (view: { cap: string; words: { icon?: string } }): Glyph | undefined => (view.words.icon ? glyphFor(view.cap, view.words.icon) : undefined)

/** A glyph as html: a core icon inline, an extension's SVG as a mask in the ink around it (`.glyph` of `/design.css`). @since 2.49 */
export const glyphHtml = (glyph: Glyph): string => (glyph.t === 'core' ? ICON[glyph.name] : `<span class="icon glyph" style="mask-image: url(&quot;${esc(glyph.href)}&quot;)"></span>`)

/** The glyph a badge names, drawn with it in its ink; none when it names none. @since 2.36 */
export const badgeGlyphOf = (badge: Added<Badge>): Glyph | undefined => (badge.icon ? glyphFor(badge.cap, badge.icon) : undefined)

/**
 * A badge as html, with `attrs` among its attributes: a link when it has `href`, its glyph before its label when it
 * names one, toned by its tone's class; `.badge` of `panelsCss` draws it. @since 2.125
 */
export const badgeHtmlWith = (badge: Added<Badge>, attrs: string): string => {
  const glyph = badgeGlyphOf(badge)
  const own = `class="badge ${badge.tone ?? 'quiet'}"${badge.hint ? ` data-tip="${esc(badge.hint)}"` : ''}${attrs}`
  const face = `${glyph ? glyphHtml(glyph) : ''}${esc(badge.label)}`
  return badge.href ? `<a ${own} href="${esc(badge.href)}" target="_blank" rel="noreferrer">${face}</a>` : `<span ${own}>${face}</span>`
}

/** A badge as html (`badgeHtmlWith`, no attributes of its own). @since 2.125 */
export const badgeHtml = (badge: Added<Badge>): string => badgeHtmlWith(badge, '')

/** A subject's badges: a link when one has `href`. @since 2.184 */
export const badgesHtml = (board: Board, subject: Subject) => badgesOf(board, subject).map(badgeHtml).join('')

/** Calls a verb an extension offers, with its call: no subject needed, the call holds what it acts on. */
export const runVerb = (action: VerbAction): Promise<unknown> => towerOf().call(action.verb as never, action.call as never)
