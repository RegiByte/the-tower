/**
 * What can be done right now with each thing on the board, as data: renderers map a verb to a label, and never decide
 * availability themselves. Lists are in a fixed order, the first being the thing's primary verb. Each verb that is a
 * request of the renderer API comes with its call (`actions`); `drive`, `brief` and `goto` are moves within the
 * renderer and have none.
 */
import type { Call } from '../shared/api.ts'
import type { AddedTidy } from '../shared/extensions.ts'
import { CARRY_ON } from '../shared/launch.ts'
import type { SessionRef } from './chains.ts'
import { AT_COMPOSER, AT_PROMPT } from './composer.ts'
import type { Status } from './status.ts'
import type { TidyPlan } from './board.ts'
import type { WorktreeState } from './worktrees.ts'

/**
 * `drive` opens the terminal; `submit` sends the worker a prompt from outside its terminal, queued while it works;
 * `prompt` sends one only while it sits at its prompt with nothing in its composer, checked as it is sent; `clear-and-prompt`
 * clears what its composer holds first; `follow-up` sends one with nothing in its composer while it works, into its
 * runtime's own queue or running turn, or at its prompt; `goto` goes to the
 * session that resumed the conversation; `send-home`
 * ends the worker and every worker under it that runs (`crewOf`), alone when nobody runs under it; `let-go` takes a
 * stranded worker off duty, its conversation left resumable; `carry-on` resumes a worker the host cut off mid-turn on a
 * prompt telling it so; `interrupt` stops its running turn.
 */
export type CardVerb = 'drive' | 'submit' | 'prompt' | 'clear-and-prompt' | 'follow-up' | 'interrupt' | 'resume' | 'carry-on' | 'goto' | 'brief' | 'reap' | 'kill' | 'let-go' | 'send-home'
export type ConversationVerb = 'resume' | 'goto'
/** A process a session left running can always be ended on its own. */
export type ResourceVerb = 'reap'
/**
 * `spawn` starts a session, `cut` one in a new worktree of every dir, `shell` a shell in one of the floor's dirs, `editor`
 * opens a dir in the user's editor, `tidy` applies the floor's `TidyPlan` as listed: worktrees and kept branches, landed review
 * threads, leftover processes and idle workers.
 */
export type FloorVerb = 'spawn' | 'cut' | 'shell' | 'editor' | 'tidy'
/**
 * `recut` restores a lost worktree's folders from its branch, `prune` forgets them while nobody is in it; `remove` is offered only when nothing
 * would be lost, or its work landed as copies (`carried`); `discard` throws away work that never landed, its tips named
 * on the checkout's review thread first.
 */
export type WorktreeVerb = 'recut' | 'prune' | 'remove' | 'discard'
/** `delete` is offered only on a branch absorbed into its base, or carried there as copies. */
export type BranchVerb = 'recut' | 'delete'

const LIVE: ReadonlySet<Status> = new Set(['booting', 'blocked', 'idle', 'working', 'needs_input', 'watching', 'done', 'failed'])

/** The session's PTY is running: its screen is live and it takes keys. */
export const isLive = (status: Status) => LIVE.has(status)

/**
 * A conversation goes on in whoever resumed it, else it can be resumed once its session is no longer running, where
 * it ran (`resumable`: its cwd is still one of its floor's folders).
 */
const conversationVerbs = (live: boolean, resumable: boolean, resumedBy: SessionRef | undefined): ConversationVerb[] =>
  resumedBy ? ['goto'] : live || !resumable ? [] : ['resume']

/**
 * `prompt` is offered while the worker sits at its prompt (`AT_PROMPT`): whether its composer holds text is read off
 * its screen when the prompt is sent, the log alone counting keys that left nothing. `clear-and-prompt` too where the
 * tower reads the runtime's composer off the screen (`readsComposer`), which clearing it needs. `follow-up` at its prompt
 * too, and while it works where its runtime takes a prompt typed mid-turn (`takesMidTurn`). `awaitsResume`: stranded, on duty until its latest conversation
 * is resumed or it is let go. `cutOff`: stranded mid-turn. `readable`: its log folds to its end, so a turn's end will
 * show: `interrupt` waits for that, and a broken log's status never moves. Every worker offers its `brief`, empty until its first
 * turn, so every card has the same tabs whatever its state and a composer there can send a running worker's first prompt.
 */
const cardVerbs = (status: Status, readsComposer: boolean, takesMidTurn: boolean, resumable: boolean, conversations: { resumedBy?: SessionRef }[], leftovers: number, awaitsResume: boolean, cutOff: boolean, readable: boolean): CardVerb[] => {
  const live = isLive(status)
  const latest = conversations.at(-1)
  return [
    ...(live ? ['drive' as const] : []),
    ...(AT_COMPOSER.has(status) ? ['submit' as const] : []),
    ...(AT_PROMPT.has(status) ? ['prompt' as const] : []),
    ...(AT_PROMPT.has(status) && readsComposer ? ['clear-and-prompt' as const] : []),
    ...(AT_PROMPT.has(status) || (status === 'working' && takesMidTurn) ? ['follow-up' as const] : []),
    ...(status === 'working' && readable ? ['interrupt' as const] : []),
    ...(latest ? conversationVerbs(live, resumable, latest.resumedBy) : []),
    ...(awaitsResume && cutOff ? ['carry-on' as const] : []),
    'brief',
    ...(leftovers > 0 ? ['reap' as const] : []),
    ...(live ? ['kill' as const] : []),
    ...(awaitsResume ? ['let-go' as const] : []),
  ]
}

/** `canCut`: every dir of the project is a git repo with an origin branch (`cutBlocker`). `tidyable`: its Tidy lists something. */
const floorVerbs = (hostUp: boolean, termsUp: boolean, canCut: boolean, tidyable: boolean): FloorVerb[] => [
  ...(hostUp ? ['spawn' as const] : []),
  ...(hostUp && canCut ? ['cut' as const] : []),
  ...(termsUp ? ['shell' as const] : []),
  'editor',
  ...(tidyable ? ['tidy' as const] : []),
]

/**
 * A worktree in use offers nothing, nor one git can't read. Work at risk is discarded only on a floor keeping review threads, where its tips are noted, and only with a commit in every repo to note: a branch with none yet is committed to or cleared first.
 * `occupied`: someone is in it (`FloorWorktree.sessions`), so a lost one is recut for them, never pruned under them.
 */
const worktreeVerbs = (state: WorktreeState, occupied: boolean, recordsDiscards: boolean): WorktreeVerb[] =>
  state === 'lost' ? (occupied ? ['recut'] : ['recut', 'prune']) : state === 'removable' || state === 'carried' ? ['remove'] : state === 'at-risk' && recordsDiscards ? ['discard'] : []

/** `send-home` moves each worker that stays up a crew, then kills each other running worker, the deepest first. */
type CardCalls = { submit?: Call<'submit'>; prompt?: Call<'submit/at-prompt'>; 'follow-up'?: Call<'submit/follow-up'>; interrupt?: Call<'interrupt'>; resume?: Call<'resume'>; 'carry-on'?: Call<'resume'>; reap?: Call<'reap'>; kill?: Call<'kill'>; 'let-go'?: Call<'let-go'>; 'send-home'?: (Call<'crew/move'> | Call<'kill'>)[] }
type ConversationCalls = { resume?: Call<'resume'> }
type ResourceCalls = { reap: Call<'reap/process'> }
/** `spawn` and `shell` take the directory the user picks, `editor` too; `cut` takes the name, branch and base the user picks, or none. */
type FloorCalls = { spawn?: Call<'spawn'>; cut?: Call<'spawn'>; shell?: Call<'shell/spawn'>; editor?: Call<'open'>; tidy?: Call<'tidy'> }
/** `discard` carries what each repo held as shown, refused once it moved; it takes the author of its note. */
type WorktreeCalls = { recut?: Call<'worktree/recut'>; prune?: Call<'worktree/prune'>; remove?: Call<'worktree/remove'>; discard?: Call<'worktree/discard'> }
type BranchCalls = { recut?: Call<'branch/recut'>; delete?: Call<'branch/delete'> }

/** A verb offered now, with its call when it has one: `drive`, `brief` and `goto` have none. */
type Action<V extends string, C> = { [K in V]: K extends keyof C ? { verb: K; call: Exclude<C[K], undefined> } : { verb: K } }[V]
export type CardAction = Action<CardVerb, CardCalls>
export type ConversationAction = Action<ConversationVerb, ConversationCalls>
export type ResourceAction = Action<ResourceVerb, ResourceCalls>
export type FloorAction = Action<FloorVerb, FloorCalls>
export type WorktreeAction = Action<WorktreeVerb, WorktreeCalls>
export type BranchAction = Action<BranchVerb, BranchCalls>

/** What a thing offers now: each verb with its call when it has one. */
type Offers<V extends string, C> = { actions: Action<V, C>[] }

/** Each verb with its call, built by `requests` for the verbs that have one. */
const actionsOf = <V extends string, C>(verbs: V[], requests: { [K in V]?: () => unknown }): Offers<V, C> => ({
  actions: verbs.map((verb) => (requests[verb] ? { verb, call: requests[verb]() } : { verb }) as Action<V, C>),
})


export const conversationOffers = (session: string, conversation: string, live: boolean, resumable: boolean, resumedBy: SessionRef | undefined): Offers<ConversationVerb, ConversationCalls> => {
  const verbs = conversationVerbs(live, resumable, resumedBy)
  return actionsOf(verbs, { resume: (): Call<'resume'> => ['resume', { id: session, conversation }] })
}

export const cardOffers = (
  id: string,
  status: Status,
  readsComposer: boolean,
  takesMidTurn: boolean,
  resumable: boolean,
  conversations: { id: string; resumedBy?: SessionRef }[],
  leftovers: number,
  awaitsResume: boolean,
  cutOff: boolean,
  readable: boolean,
): Offers<CardVerb, CardCalls> => {
  const verbs = cardVerbs(status, readsComposer, takesMidTurn, resumable, conversations, leftovers, awaitsResume, cutOff, readable)
  return actionsOf(verbs, {
    submit: (): Call<'submit'> => ['submit', { id }],
    prompt: (): Call<'submit/at-prompt'> => ['submit/at-prompt', { id }],
    'clear-and-prompt': (): Call<'submit/after-clear'> => ['submit/after-clear', { id }],
    'follow-up': (): Call<'submit/follow-up'> => ['submit/follow-up', { id }],
    interrupt: (): Call<'interrupt'> => ['interrupt', { id }],
    resume: (): Call<'resume'> => ['resume', { id, conversation: conversations.at(-1)!.id }],
    'carry-on': (): Call<'resume'> => ['resume', { id, conversation: conversations.at(-1)!.id, prompt: CARRY_ON }],
    reap: (): Call<'reap'> => ['reap', { id }],
    kill: (): Call<'kill'> => ['kill', { id }],
    'let-go': (): Call<'let-go'> => ['let-go', { id }],
  })
}

/** A worker as `send-home` reads it: whether it runs, whom it reports to, and whether its crew edge stays. */
type Homebound = { id: string; status: Status; reportsTo?: string; crew?: { stays?: true } }

/**
 * `send-home` on a worker: `crew` is the worker and everyone under it, each before those under it, and `under` the crew
 * of one of them. A running worker whose crew edge `stays`, directly under the worker sent home, moves up to the
 * worker's own lead while that lead runs, keeping everyone under it; the rest that run are killed, the deepest first.
 * Offered while any of them runs; a worker with nobody under it ends alone.
 */
export const sendHomeActions = <C extends Homebound>(crew: C[], under: (c: C) => C[], lead: C | undefined): CardAction[] => {
  const [head] = crew
  const adopter = lead && isLive(lead.status) ? lead : undefined
  const staying = adopter ? crew.filter((c) => c.crew?.stays && c.reportsTo === head.id && isLive(c.status)) : []
  const kept = new Set(staying.flatMap((c) => [c, ...under(c)]).map((c) => c.id))
  const running = crew.filter((c) => isLive(c.status) && !kept.has(c.id)).reverse()
  const moves = staying.map(({ id }): Call<'crew/move'> => ['crew/move', { id, to: adopter!.id }])
  const calls = [...moves, ...running.map(({ id }): Call<'kill'> => ['kill', { id }])]
  return running.length ? [{ verb: 'send-home', call: calls }] : []
}

export const resourceOffers = (session: string, pid: number): Offers<ResourceVerb, ResourceCalls> =>
  ({ actions: [{ verb: 'reap', call: ['reap/process', { id: session, pid }] }] })

const isTidy = ({ worktrees, branches, prune, logs, streams, splits, screens }: TidyPlan) =>
  !worktrees.length && !branches.length && !prune.length && !logs.length && !streams.length && !splits.length && !screens.length

/** Tidy's call carries the plan it applies: the tower refuses it once the floor's plan moved on. */
export const floorOffers = (project: string, hostUp: boolean, termsUp: boolean, canCut: boolean, tidy: TidyPlan): Offers<FloorVerb, FloorCalls> => {
  const verbs = floorVerbs(hostUp, termsUp, canCut, !isTidy(tidy))
  return actionsOf(verbs, {
    spawn: (): Call<'spawn'> => ['spawn', { project }],
    cut: (): Call<'spawn'> => ['spawn', { project, cut: {} }],
    shell: (): Call<'shell/spawn'> => ['shell/spawn', { project }],
    editor: (): Call<'open'> => ['open', {}],
    tidy: (): Call<'tidy'> => ['tidy', { project, plan: tidy }],
  })
}

/**
 * A floor's offers with the tidy entries extensions contribute to it (`board.adds['floor:<project>'].tidy`): Tidy is
 * offered while anything is listed, and its call carries each entry's key under its capability as `plan.x`.
 */
export const withAddedTidy = <F extends { id: string; tidy: TidyPlan } & Offers<FloorVerb, FloorCalls>>(f: F, entries: AddedTidy[]): F => {
  const x: Record<string, string[]> = {}
  for (const { cap, key } of entries) (x[cap] ??= []).push(key)
  const tidy: FloorAction = { verb: 'tidy', call: ['tidy', { project: f.id, plan: { ...f.tidy, x } }] }
  return { ...f, actions: f.actions.some((a) => a.verb === 'tidy') ? f.actions.map((a) => (a.verb === 'tidy' ? tidy : a)) : [...f.actions, tidy] }
}

export const worktreeOffers = (project: string, name: string, state: WorktreeState, occupied: boolean, repos: { dir: string; head?: string; dirty?: number }[], recordsDiscards: boolean): Offers<WorktreeVerb, WorktreeCalls> => {
  const verbs = worktreeVerbs(state, occupied, recordsDiscards && repos.every((r) => r.head))
  return actionsOf(verbs, {
    recut: (): Call<'worktree/recut'> => ['worktree/recut', { project, name }],
    prune: (): Call<'worktree/prune'> => ['worktree/prune', { project, name }],
    remove: (): Call<'worktree/remove'> => ['worktree/remove', { project, name }],
    discard: (): Call<'worktree/discard'> => ['worktree/discard', { project, name, held: repos.map(({ dir, head, dirty }) => ({ dir, head: head!, dirty: dirty! })) }],
  })
}

/** `landed`: absorbed or carried in every repo that has it. */
export const branchOffers = (project: string, name: string, landed: boolean): Offers<BranchVerb, BranchCalls> => {
  const verbs: BranchVerb[] = landed ? ['recut', 'delete'] : ['recut']
  return actionsOf(verbs, {
    recut: (): Call<'branch/recut'> => ['branch/recut', { project, name }],
    delete: (): Call<'branch/delete'> => ['branch/delete', { project, name }],
  })
}
