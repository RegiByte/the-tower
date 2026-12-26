/**
 * The command palette as data every renderer draws alike: `paletteEntries` lists what a viewer can go to, do or learn
 * from where they stand, `rankPalette` orders them for what they typed. An entry's `does` is a tagged message the
 * renderer runs through the same handlers as its buttons and keys; nothing here runs anything.
 */
import type { Board, Card, Floor, FloorItem } from '../bridge/board.ts'
import type { CardVerb, ConversationVerb, FloorVerb, ResourceVerb } from '../bridge/verbs.ts'
import type { Capability } from './capabilities.ts'
import { actionWords, addedActions, unboundCommands } from './adds.ts'
import { gistLine } from './status-words.ts'
import { offersReap, reapLine } from './tidy.ts'
import { heededWaits, type Heed } from './waits.ts'
import type { Action, Added, Words } from './extensions.ts'
import { type Subject, boardSubject, cardSubject, floorSubject, itemKey, itemSubject, shownSubject } from './subjects.ts'
import { shownTitle } from './worker-details.ts'
import { offDutyVerb } from './duty.ts'
import { chordsOf, COMMANDS, panesOf } from './keymap.ts'
import { earlierLabel, VERB_WORDS, verbHint, verbId, type VerbId } from './verb-words.ts'

/**
 * Where going takes the viewer: a worker, a floor, a shelf entry, or a kept item by its subject's key (@since 2.85).
 * `draft` comes only of a context with `draftsOf`.
 */
export type GoTarget =
  | { t: 'worker'; id: string }
  | { t: 'floor'; project: string }
  | { t: 'shelf'; project: string; n: number }
  | { t: 'draft'; project: string; id: string }
  | { t: 'item'; subject: string }
  /** A showing of a worker's, by its subject's key (`shown:<card>/<at>`). @since 2.%NEXT:tower% */
  | { t: 'shown'; subject: string }

export type ActionPick =
  | { t: 'action'; subject: 'card'; verb: CardVerb; id: string }
  | { t: 'action'; subject: 'floor'; verb: FloorVerb; project: string }
  | { t: 'action'; subject: 'conversation'; verb: ConversationVerb; id: string; conversation: string }
  | { t: 'action'; subject: 'resource'; verb: ResourceVerb; id: string; pid: number }

/** An action an extension added, on the subject `subject` names: its verb called, or its command run (decision `extensions`). */
export type AddedPick = { t: 'added'; subject: string; action: Added<Action> }

/**
 * What picking an entry does: a keymap command, a verb a thing on the board offers, an extension's action, going
 * somewhere, the patterns sheet, or a capability shown. A renderer that can't import modules leaves out the entries
 * whose action is a command (`isCommand`).
 */
/** A view displaying the subject `subject` names, by its id (`views.ts`). @since 1.104 */
export type OpenPick = { t: 'open'; subject: string; view: string }

/** Reloading the page, which runs code the tower no longer serves (`tower.stale()`). @since 1.144 */
export type ReloadPick = { t: 'reload' }

/** What picking an entry does, for the renderer to carry out. */
export type Pick = { t: 'command'; id: string } | ActionPick | AddedPick | OpenPick | ReloadPick | { t: 'go'; target: GoTarget } | { t: 'patterns' } | { t: 'learn'; id: string }

/** A view a renderer offers to open on a subject, as "Open <label>" in `group` (where it opens), about the floor `project` when it has one. @since 1.104 */
export type Openable = { subject: string; view: string; words: Words; group: string; project?: string }

/**
 * One line of the palette. `chords`: the keymap's chords that do the same, as `board.keys` writes them. `card` and
 * `project`: the worker and the floor it is about, which ranking favours when they are the viewer's.
 */
export type Entry = {
  id: string
  group: string
  label: string
  hint?: string
  keywords: string[]
  chords?: string[]
  destructive?: true
  learn?: true
  card?: string
  project?: string
  does: Pick
}

/**
 * What the palette is drawn from: the board, the worker selected, the capabilities, the entry ids the viewer picked,
 * the latest first, the waits the viewer dismissed (`new Set(viewer.dismissed)`, of `readViewer`'s `Viewer` in
 * `/lib/viewer.js`), and a kept item's title as the renderer has read it (`itemTitle`,
 * `keptTitles`' of `/lib/view.js`, @since 2.85), with which the palette lists the items of every collection that asks
 * for it (`palette`).
 */
export type PaletteContext = {
  board: Board
  selected: string | undefined
  capabilities: readonly Capability[]
  recent: readonly string[]
  heed: { dismissed: Heed['dismissed'] }
  itemTitle?: (project: string, collection: string, item: FloorItem) => string
  /** A floor's drafts, listed where the context has no `itemTitle`. @deprecated since 2.85, read until 3.0: give `itemTitle`. */
  draftsOf?: (f: Floor) => { items: FloorItem[] } | undefined
  /** A draft's title, for `draftsOf`. @deprecated since 2.85, read until 3.0: give `itemTitle`. */
  draftTitle?: (project: string, item: FloorItem) => string
  /** The views the renderer offers to open where the viewer stands (`openable` in `views.ts`); none without it. @since 1.104 */
  opens?: readonly Openable[]
  /** Whether the page runs code the tower no longer serves (`tower.stale()`): the palette offers to reload it. @since 1.144 */
  stale?: boolean
}

/** What ranking favours: the worker selected and its floor, the ids picked lately, and who waits on the viewer, in the order to go to them. */
export type Ranking = { selected: string | undefined; floor: string | undefined; recent: readonly string[]; waiting: readonly string[] }

/**
 * The scorer's weights. A match on the label scores its tier; on a keyword, its tier times `keyword`. Each tier is
 * more than the next plus every boost an entry can get, so a better label match always ranks first. A keyword counts
 * for less: its prefix, with every boost, stays below a word start on a label. A query matching nothing as typed is
 * tried again without a trailing "s", at its tier times `plural`. A Learn entry scores its match times `learn`, so
 * what can be gone to or done comes first.
 */
export const WEIGHTS = {
  prefix: 100,
  wordStart: 70,
  substring: 40,
  subsequence: 10,
  keyword: 0.45,
  plural: 0.9,
  learn: 0.5,
  selected: 12,
  floor: 6,
  recent: 8,
  groupCap: 5,
  learnCap: 2,
}

export const PATTERNS_ENTRY = 'patterns'

/** The entry that reloads a page running code the tower no longer serves. */
export const RELOAD_ENTRY: Entry = {
  id: 'reload',
  group: 'Tower',
  label: 'Reload: the tower was updated',
  hint: 'The tower restarted on new code; this page still runs the code it loaded with.',
  keywords: ['refresh', 'update', 'stale', 'new version'],
  does: { t: 'reload' },
}

/**
 * Verbs the palette leaves out: a prompt is typed in the worker's terminal, a worker is ended by sending it home, a
 * worktree is chosen in the new-worker form.
 */
const UNLISTED: ReadonlySet<VerbId> = new Set(['card/submit', 'card/prompt', 'card/clear-and-prompt', 'card/kill', 'floor/cut'])

/**
 * Commands reached elsewhere: the palette's own, `spawn` by each
 * floor's entry, `send-home` by the selected worker's own Send home or Let go while it offers one.
 * Only the passage toolbar and its frame can act on a pick. Opening the palette takes focus away from both.
 */
const RUN_ELSEWHERE: ReadonlySet<string> = new Set(['palette', 'spawn', 'send-home', 'note-passage'])

/** Commands only a terminal or a text field runs, and those reached elsewhere, are not listed in it. */
const listedCommand = (id: string, scope: string) => scope === 'global' && !RUN_ELSEWHERE.has(id)

const PANE_COMMANDS: ReadonlySet<string> = new Set(COMMANDS.filter((c) => c.group === 'Panes').map((c) => c.id))

const capitalized = (text: string) => text.replace(/^./, (c) => c.toUpperCase())

/** A command's hint: the capabilities that name it, else `otherwise`. */
const commandHint = (capabilities: readonly Capability[], id: string, otherwise: string) =>
  capabilities.filter((c) => c.command === id).map((c) => c.text).join(' ') || otherwise

const cardOf = (board: Board, id: string | undefined): Card | undefined => (id === undefined ? undefined : board.floors.flatMap((f) => f.cards).find((c) => c.id === id))

/**
 * The selected worker's verbs: those a keymap command does run as that command, with its chords; of Send home and Let go,
 * the one `send-home` does now (`offDutyVerb`), the other as itself. Its processes are one
 * entry, `End 3 processes…`, found by their pids and ports too; none while it works (`offersReap`).
 */
const cardEntries = (board: Board, capabilities: readonly Capability[], c: Card): Entry[] => {
  const verbs = c.actions.filter((a) => !UNLISTED.has(verbId('card', a.verb)) && (a.verb !== 'reap' || offersReap(c))).map((a): Entry => {
    const words = VERB_WORDS[verbId('card', a.verb)]
    const command = words.command === 'send-home' && offDutyVerb(c) !== a.verb ? undefined : words.command
    return {
      id: verbId('card', a.verb),
      group: c.callsign,
      label: a.verb === 'reap' ? reapLine(c) : words.label,
      hint: command ? commandHint(capabilities, command, words.hint) : verbHint('card', a.verb, c),
      keywords: [c.callsign, a.verb, ...(words.keywords ?? []), ...(a.verb === 'reap' ? c.resources.flatMap((r) => [String(r.pid), ...r.ports.map(String)]) : [])],
      chords: command && chordsOf(board.keys, command),
      destructive: words.destructive,
      card: c.id,
      project: c.project,
      does: command ? { t: 'command', id: command } : { t: 'action', subject: 'card', verb: a.verb, id: c.id },
    }
  })
  const latest = c.conversations.at(-1)
  const earlier = c.conversations.filter((v) => v !== latest).flatMap((v) => v.actions.map((a): Entry => ({
    id: `${verbId('conversation', a.verb)}@${v.id}`,
    group: c.callsign,
    label: earlierLabel(a.verb, v),
    hint: v.prompt ?? verbHint('conversation', a.verb, c),
    keywords: [c.callsign, a.verb, v.prompt ?? ''],
    card: c.id,
    project: c.project,
    does: { t: 'action', subject: 'conversation', verb: a.verb, id: c.id, conversation: v.id },
  })))
  return [...verbs, ...earlier]
}

/** What the selected worker showed, the latest first, each an entry that opens it as its tab does. */
const shownEntries = (c: Card): Entry[] =>
  [...c.shown].reverse().map((s) => {
    const subject = shownSubject(c, s)
    return {
      id: subject.key,
      group: c.callsign,
      label: shownTitle(s),
      hint: s.target,
      keywords: [c.callsign, s.target, 'shown'],
      card: c.id,
      project: c.project,
      does: { t: 'go', target: { t: 'shown', subject: subject.key } },
    }
  })

/** What extensions offer on `subject`, each an entry in `group`, about the worker `card` and the floor `project` when it has them. */
const addedEntries = (board: Board, subject: Subject, actions: Added<Action>[], group: string, about: { card?: string; project?: string }): Entry[] =>
  actions.map((action, n) => {
    const words = actionWords(board, action)
    const name = 'verb' in action ? action.verb : `${action.cap}/${action.command}`
    const chords = 'command' in action ? board.keys[name] : undefined
    return { id: `added:${subject.key}:${name}#${n}`, group, label: words.label, hint: words.hint, keywords: [action.cap, name, group], destructive: words.destructive, ...(chords?.length && { chords }), ...about, does: { t: 'added', subject: subject.key, action } }
  })

/** "Open <label>" for each view the renderer offers to open. */
const openEntries = (board: Board, opens: readonly Openable[]): Entry[] =>
  opens.map((o) => ({
    id: `open:${o.subject}:${o.view}`,
    group: o.group,
    label: `Open ${o.words.label}`,
    hint: o.words.hint,
    keywords: [o.view, o.subject],
    ...(board.keys[o.view]?.length && { chords: board.keys[o.view] }),
    ...(o.project !== undefined && { project: o.project }),
    does: { t: 'open', subject: o.subject, view: o.view },
  }))

const floorEntries = (f: Floor): Entry[] =>
  f.actions.filter((a) => !UNLISTED.has(verbId('floor', a.verb))).map((a) => {
    const words = VERB_WORDS[verbId('floor', a.verb)]
    return { id: `${verbId('floor', a.verb)}@${f.id}`, group: f.name, label: words.label, hint: words.hint, keywords: [f.name, a.verb, ...(words.keywords ?? [])], destructive: words.destructive, project: f.id, does: { t: 'action', subject: 'floor', verb: a.verb, project: f.id } }
  })

/** The items of the floor's collections that ask to be listed, a group per collection. */
const itemEntries = (f: Floor, itemTitle: NonNullable<PaletteContext['itemTitle']>): Entry[] =>
  f.collections.filter((c) => c.palette).flatMap((c) =>
    c.items.map((item) => ({
      id: itemKey(f.id, c.id, item.id),
      group: c.label,
      label: itemTitle(f.id, c.id, item),
      hint: `${f.name} · ${item.tag}`,
      keywords: [item.tag, f.name],
      project: f.id,
      does: { t: 'go', target: { t: 'item', subject: itemKey(f.id, c.id, item.id) } },
    })),
  )

const draftEntries = (f: Floor, { draftsOf, draftTitle }: PaletteContext): Entry[] =>
  (draftsOf?.(f)?.items ?? []).map((item) => ({
    id: `draft:${f.id}/${item.id}`,
    group: 'Drafts',
    label: draftTitle!(f.id, item),
    hint: `${f.name} · ${item.tag}`,
    keywords: [item.tag, f.name],
    project: f.id,
    does: { t: 'go', target: { t: 'draft', project: f.id, id: item.id } },
  }))

const placeEntries = (f: Floor, ctx: PaletteContext): Entry[] => [
  { id: `floor:${f.id}`, group: 'Floors', label: f.name, hint: `${f.cards.filter((c) => c.onDuty).length} on duty`, keywords: [f.id], project: f.id, does: { t: 'go', target: { t: 'floor', project: f.id } } },
  ...(f.shelf ?? []).map((entry, n): Entry => ({ id: `shelf:${f.id}/${n}`, group: 'Shelf', label: entry.label, hint: f.name, keywords: [f.name], project: f.id, does: { t: 'go', target: { t: 'shelf', project: f.id, n } } })),
  ...(ctx.itemTitle ? itemEntries(f, ctx.itemTitle) : draftEntries(f, ctx)),
]

const workerEntry = (f: Floor, c: Card): Entry => ({
  id: `worker:${c.id}`,
  group: 'Workers',
  label: c.callsign,
  hint: [f.name, gistLine(c)].filter(Boolean).join(' · '),
  keywords: [gistLine(c), f.name, c.worktree?.name ?? ''].filter(Boolean),
  card: c.id,
  project: f.id,
  does: { t: 'go', target: { t: 'worker', id: c.id } },
})

/** Every entry the palette can show from where the viewer stands, before ranking. */
export const paletteEntries = (ctx: PaletteContext): Entry[] => {
  const { board, capabilities } = ctx
  const c = cardOf(board, ctx.selected)
  const actions = c ? [...cardEntries(board, capabilities, c), ...addedEntries(board, cardSubject(c), addedActions(board, cardSubject(c)), c.callsign, { card: c.id, project: c.project })] : []
  const ranAsCommand = new Set(actions.flatMap((e) => (e.does.t === 'command' ? [e.does.id] : [])))
  const commands = COMMANDS.filter((k) => listedCommand(k.id, k.scope) && !ranAsCommand.has(k.id) && (c || !PANE_COMMANDS.has(k.id))).map((k): Entry => ({
    id: `command:${k.id}`,
    group: 'Commands',
    label: k.label,
    hint: commandHint(capabilities, k.id, `${capitalized(k.does)}.`),
    keywords: [k.does],
    chords: chordsOf(board.keys, k.id),
    does: { t: 'command', id: k.id },
  }))
  const panes = !c ? [] : panesOf(board).filter((p) => !p.name).map((p): Entry => ({
    id: `command:${p.command}`,
    group: 'Commands',
    label: p.label,
    hint: `${capitalized(p.does)}.`,
    keywords: [p.does],
    chords: board.keys[p.command],
    does: { t: 'command', id: p.command },
  }))
  const learn: Entry[] = [
    ...capabilities.filter((k) => !k.command).map((k): Entry => ({ id: `learn:${k.id}`, group: 'Learn', label: k.text, keywords: [k.id], learn: true, does: { t: 'learn', id: k.id } })),
    { id: PATTERNS_ENTRY, group: 'Learn', label: 'Patterns users are discovering', hint: 'What users found doing with the tower, as short stories.', keywords: ['stories', 'tips'], learn: true, does: { t: 'patterns' } },
  ]
  const itemEntries = (f: Floor) =>
    f.collections.flatMap((c) =>
      c.items.flatMap((item) => {
        const subject = itemSubject(f.id, c.id, item)
        return addedEntries(board, subject, addedActions(board, subject), c.label, { project: f.id }).map((e) => ({ ...e, label: `${e.label}: ${item.tag}`, keywords: [...e.keywords, item.tag, f.name] }))
      }),
    )
  const extensions = [
    ...board.floors.flatMap((f) => addedEntries(board, floorSubject(f), addedActions(board, floorSubject(f)), f.name, { project: f.id })),
    ...board.floors.flatMap(itemEntries),
    ...addedEntries(board, boardSubject(board), [...addedActions(board, boardSubject(board)), ...unboundCommands(board)], 'Extensions', {}),
  ]
  return [
    ...(ctx.stale ? [RELOAD_ENTRY] : []),
    ...actions,
    ...(c ? shownEntries(c) : []),
    ...board.floors.flatMap(floorEntries),
    ...extensions,
    ...openEntries(board, ctx.opens ?? []),
    ...commands,
    ...panes,
    ...board.floors.flatMap((f) => f.cards.filter((w) => w.onDuty).map((w) => workerEntry(f, w))),
    ...board.floors.flatMap((f) => placeEntries(f, ctx)),
    ...learn,
  ]
}

/** What ranking reads from where the viewer stands. */
export const rankingOf = (ctx: PaletteContext): Ranking => ({
  selected: ctx.selected,
  floor: cardOf(ctx.board, ctx.selected)?.project,
  recent: ctx.recent,
  waiting: heededWaits(ctx.board, ctx.heed).map((w) => w.id),
})

const isWordStart = (text: string, at: number) => at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])

/** How well `query` matches `text`, ignoring case: a prefix, a word's start, anywhere, its letters in order; 0 when not at all. */
export const matchScore = (text: string, query: string): number => {
  const t = text.toLowerCase()
  const q = query.toLowerCase()
  if (!q) return 0
  if (t.startsWith(q)) return WEIGHTS.prefix
  let at = t.indexOf(q)
  if (at >= 0) {
    for (let from = at; from >= 0; from = t.indexOf(q, from + 1)) if (isWordStart(t, from)) return WEIGHTS.wordStart
    return WEIGHTS.substring
  }
  at = 0
  for (const ch of q) {
    at = t.indexOf(ch, at) + 1
    if (!at) return 0
  }
  return WEIGHTS.subsequence
}

/** What favours an entry where the viewer stands: their worker, else its floor, and a pick of theirs lately. */
const boostOf = (e: Entry, r: Ranking) =>
  (r.selected !== undefined && e.card === r.selected ? WEIGHTS.selected : r.floor !== undefined && e.project === r.floor ? WEIGHTS.floor : 0) + (r.recent.includes(e.id) ? WEIGHTS.recent : 0)

/** A match better than letters in order: a sentence holds most short queries' letters in order. */
const closeScore = (text: string, query: string) => {
  const score = matchScore(text, query)
  return score === WEIGHTS.subsequence ? 0 : score
}

/** `score` for `query` as typed, else for it without a trailing "s" (`shells` finds `Shell here`), weighed by `plural`. */
const singularToo = (score: (text: string, query: string) => number) => (text: string, query: string) =>
  score(text, query) || (/[^s]s$/i.test(query) ? score(text, query.slice(0, -1)) * WEIGHTS.plural : 0)

const labelScore = singularToo(matchScore)
const sentenceScore = singularToo(closeScore)

/**
 * An entry's score for `query`: its best match on the label or a keyword, plus its boost; 0 when nothing matches.
 * Letters in order count only on the label of an entry that isn't a Learn sentence; a Learn entry's match counts for
 * less (`WEIGHTS.learn`).
 */
export const entryScore = (e: Entry, query: string, r: Ranking): number => {
  const match = Math.max((e.learn ? sentenceScore : labelScore)(e.label, query), ...e.keywords.map((k) => sentenceScore(k, query) * WEIGHTS.keyword))
  return match && match * (e.learn ? WEIGHTS.learn : 1) + boostOf(e, r)
}

/** A group of the palette's entries, under its heading. */
export type PaletteGroup = { group: string; entries: Entry[] }

/**
 * The catalog's sections in order, below the opening groups: the reload a stale page offers, workers to go to, the commands, the floors' verbs and what
 * extensions offer, then the places (floors, shelf entries, kept items), and Learn last. Going to a worker is what the palette is opened for most;
 * commands are the same on every floor; places come after what can be done.
 */
const SECTIONS = ['reload', 'go:worker', 'go:shown', 'command', 'action', 'added', 'open', 'go:floor', 'go:shelf', 'go:item', 'go:draft', 'learn']

const sectionOf = (e: Entry) => SECTIONS.indexOf(e.learn ? 'learn' : e.does.t === 'go' ? `go:${e.does.target.t}` : e.does.t)

/** A verb of the selected worker's earlier conversations, which the catalog lists apart from its own verbs. */
const isEarlier = (e: Entry) => e.does.t === 'action' && e.does.subject === 'conversation'

/**
 * Every entry not in `shown`, in groups: the sections in order, the viewer's floor first within each, and within a
 * group the viewer's floor first, then by boost. Workers are split into the viewer's floor's and the others'; the
 * selected worker's earlier conversations are a group of their own. A floor's verbs are a group per
 * floor, kept apart from any group of the same name.
 */
const catalog = (entries: Entry[], shown: ReadonlySet<string>, r: Ranking): PaletteGroup[] => {
  const here = (e: Entry) => r.floor !== undefined && e.project === r.floor
  const floorName = entries.find((e) => e.id === `floor:${r.floor}`)?.label
  const groupOf = (e: Entry) =>
    isEarlier(e) ? `${e.group}: earlier conversations`
    : e.does.t !== 'go' || e.does.target.t !== 'worker' || floorName === undefined ? e.group
    : here(e) ? `Workers on ${floorName}` : 'Workers on other floors'
  const keyOf = (e: Entry) => [sectionOf(e), e.does.t === 'action' && e.does.subject === 'floor' ? e.project : '', groupOf(e)].join('\0')
  const byFloorThenBoost = (a: Entry, b: Entry) => Number(here(b)) - Number(here(a)) || boostOf(b, r) - boostOf(a, r)
  const groups = new Map<string, PaletteGroup>()
  const rest = entries.filter((e) => !shown.has(e.id)).sort((a, b) => sectionOf(a) - sectionOf(b) || Number(here(b)) - Number(here(a)))
  for (const e of rest) groups.set(keyOf(e), { group: groupOf(e), entries: [...(groups.get(keyOf(e))?.entries ?? []), e] })
  return [...groups.values()].map((g) => ({ ...g, entries: g.entries.sort(byFloorThenBoost) }))
}

/** One of the selected worker's showings, which the opening lists after its verbs. */
const isShown = (e: Entry) => e.does.t === 'go' && e.does.target.t === 'shown'

/**
 * The palette before anything is typed: the selected worker's own verbs, primary first, then what it showed lately, who
 * waits on the viewer and their picks lately (Learn's left out), the last three short; then the catalog, every other
 * entry once, Learn last.
 */
const opening = (entries: Entry[], r: Ranking): PaletteGroup[] => {
  const byId = new Map(entries.map((e) => [e.id, e]))
  const mine = (e: Entry) => r.selected !== undefined && e.card === r.selected
  const verbs = entries.filter((e) => mine(e) && e.does.t !== 'go' && !isEarlier(e))
  const own = [...verbs, ...entries.filter((e) => mine(e) && isShown(e)).slice(0, WEIGHTS.groupCap)]
  const waiting = r.waiting.flatMap((id) => byId.get(`worker:${id}`) ?? []).slice(0, WEIGHTS.groupCap)
  const ownOrWaiting = new Set([...own, ...waiting].map((e) => e.id))
  const recent = r.recent.flatMap((id) => (ownOrWaiting.has(id) ? [] : byId.get(id) ?? [])).filter((e) => !e.learn).slice(0, WEIGHTS.groupCap)
  const context = [
    { group: own[0]?.group ?? '', entries: own },
    { group: 'Waiting on you', entries: waiting },
    { group: 'Recent', entries: recent },
  ].filter((g) => g.entries.length)
  return [...context, ...catalog(entries, new Set(context.flatMap((g) => g.entries.map((e) => e.id))), r)]
}

/**
 * The entries in groups for `query`: with nothing typed, the opening groups and the catalog; else each entry that
 * matches, by score within its group, the groups by their best entry, Learn's capped.
 */
export const rankPalette = (entries: Entry[], query: string, r: Ranking): PaletteGroup[] => {
  const q = query.trim()
  if (!q) return opening(entries, r)
  const scored = entries.map((e) => ({ e, score: entryScore(e, q, r) })).filter((s) => s.score > 0).sort((a, b) => b.score - a.score)
  const groups = new Map<string, Entry[]>()
  for (const { e } of scored) groups.set(e.group, [...(groups.get(e.group) ?? []), e])
  return [...groups].map(([group, list]) => ({ group, entries: list[0].learn ? list.slice(0, WEIGHTS.learnCap) : list }))
}

/**
 * The floors a worker can start on, each an entry that opens the new-worker form there: what the keymap's `spawn-pick`
 * lists. Its ids are its own, `spawn-pick@<floor>`, so its picks are recent in it alone: in the palette's Recent, one
 * would show as its floor's "New worker", which doesn't name the floor. @since 2.23
 */
export const spawnPickEntries = (board: Board): Entry[] =>
  board.floors.filter((f) => f.actions.some((a) => a.verb === 'spawn')).map((f) => ({
    id: `spawn-pick@${f.id}`,
    group: 'New worker on',
    label: f.name,
    hint: `${f.cards.filter((c) => c.onDuty).length} on duty`,
    keywords: [f.id],
    project: f.id,
    does: { t: 'action', subject: 'floor', verb: 'spawn', project: f.id },
  }))

/**
 * `spawnPickEntries` for `query`: with nothing typed, one group, the selected worker's floor first, then those picked
 * lately, the latest first, then the rest in the board's order; else ranked as the palette ranks. @since 2.23
 */
export const rankSpawnPick = (entries: Entry[], query: string, r: Ranking): PaletteGroup[] => {
  if (query.trim()) return rankPalette(entries, query, r)
  const order = (e: Entry) => (e.project === r.floor ? -1 : r.recent.includes(e.id) ? r.recent.indexOf(e.id) : r.recent.length)
  return entries.length ? [{ group: entries[0].group, entries: [...entries].sort((a, b) => order(a) - order(b)) }] : []
}
