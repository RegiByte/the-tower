import type { AskKind, Happening, NormalEvent } from './events.ts'
import { blockedBy, type BlockedKind } from './blocked.ts'

/**
 * What a worker does now.
 *
 * `blocked`: held before it starts by one of Claude's screens until the user answers it. `watching`: the
 * main loop's turn ended while something it started can start its next turn without the user (a background task, a
 * `/loop`, a cron); `done`: it ended with nothing but the user to wake it. `failed`: the main loop's last turn ended in
 * an API error or a refusal, with no answer to review.
 */
export type Status = 'booting' | 'blocked' | 'idle' | 'working' | 'needs_input' | 'watching' | 'done' | 'failed' | 'exited' | 'lost'

type Unblocked = Exclude<Status, 'blocked'>

/**
 * The compaction in progress: its trigger decides what its end means. A manual one that started
 * while the session was watching `resumes` watching when it ends.
 */
type Compaction = { trigger: 'auto' } | { trigger: 'manual'; resumes?: 'watching' }

/**
 * What the session waits on the user to answer, in the order the runtime shows them: a runtime can ask about several
 * calls at once and shows them one after another (opencode). `queued`: its call returned at once and the loop goes on
 * while the question waits (Codex), so an ask that stops the loop comes before it. `call`: the tool call it asks about. `request`: the
 * runtime's own id for it, which its answer names. `agent`: the subagent whose loop asked. `since`: seconds into the
 * session.
 */
export type Ask = { kind: AskKind; since: number; queued?: true; call?: string; request?: string; agent?: string; as?: string }

/**
 * A tool call in flight: its tool and the input it was called with, which is what an ask about it asks, the subagent
 * whose loop called it, whether the user may be asked about it (its permission check said so, or its runtime asks
 * with no check), and the folder its runtime resolves its relative paths against, where it names one.
 * `reviewed`: its runtime raised a permission check about it (`permission.review`), whose answer no event says.
 */
type CallInFlight = { call: string; tool: string; input: Record<string, unknown>; agent?: string; asked?: true; folder?: string; reviewed?: true }

/**
 * `since` is when the session entered `status`, in seconds since its start. `blocked`: the screen a `blocked` session
 * shows, which has started nothing to compact. `asks`: what it waits on the user to answer, none when absent.
 * `reviews`: the permission checks raised that may yet show a dialog, oldest first, each keyed by its call's tool and
 * input (`reviewsAfter`).
 * `calls`: the tool calls in flight whose permission check is to come or said the user will be asked, until each
 * ends, and those a queued ask is about, until it is answered: Claude's `PermissionRequest` names no call, only its tool and input, which name the call. `loop`: while its asks hold it
 * `needs_input`, the status its loops are in beneath them, which it goes back to once they are answered.
 */
export type SessionState =
  | { status: 'blocked'; since: number; blocked: BlockedKind; compaction?: undefined; reviews?: undefined; asks?: undefined; calls?: undefined }
  | { status: Unblocked; since: number; compaction?: Compaction; blocked?: undefined; reviews?: readonly string[]; asks?: readonly Ask[]; calls?: readonly CallInFlight[]; loop?: Unblocked }

/**
 * The status the main loop's event moves it to, when it moves it. A turn the user interrupts ends with no stop (Esc
 * aborts it, a denied permission abandons its tool call), and Claude raises no stop after a failed turn. Claude awaits
 * each of its posts in turn, so they reach the log in the order Claude raised them. A turn starting is working: Claude
 * opens one on prompts it queued, once a turn ends or an Esc stops it, with no prompt of its own (recorded on 2.1.349).
 */
const statusOf = (event: Happening): Unblocked | undefined => {
  switch (event.t) {
    case 'ready':
      return 'idle'
    case 'turn.started':
    case 'prompt.accepted':
    case 'permission.answered':
    case 'tool.started':
    case 'tool.done':
    case 'tool.failed':
      return 'working'
    case 'turn.stopped':
      return event.wakes ? 'watching' : 'done'
    case 'turn.ended':
      return event.reason === 'aborted' ? 'idle' : event.reason === 'error' || event.reason === 'refusal' ? 'failed' : undefined
    case 'tool.abandoned':
      return 'idle'
    default:
      return undefined
  }
}

/** Only the main loop's events move the status: a subagent's, its compactions included, are left out. */
const ofMainLoop = (event: Happening) => !('agent' in event) || event.agent === undefined

/**
 * Only a session that hasn't started has its output read for a blocking screen, which shows before its runtime raises
 * any hook. What a runtime's output says past that is its normalizer's (Codex's failed turn).
 */
export const readsOutput = ({ status }: SessionState) => status === 'booting' || status === 'blocked'

const screenAfter = (state: SessionState, event: NormalEvent): BlockedKind | undefined =>
  event[1] === 'o' && readsOutput(state) ? (blockedBy(event[2]) ?? state.blocked) : state.blocked

/** The status a session moves to as if no screen held it: a blocked session is one that hasn't started. */
/**
 * A stop with no turn running ends none: a runtime that runs a manual `/compact` as a turn of its own stops after it.
 * A manual `/compact` works between turns and leaves the session idle when it ends, or watching when it was watching:
 * what can wake the main loop still runs. Any other compaction leaves the status as it was: an automatic one runs
 * inside a turn, which carries on after it, or gives up with no end, and an idle one summarizes the conversation of a
 * session that waits, which keeps waiting.
 */
const statusAfter = (status: Unblocked, compaction: Compaction | undefined, event: NormalEvent): Unblocked => {
  if (event[1] === 'x') return 'exited'
  if (event[1] !== 'e' || !ofMainLoop(event[2])) return status
  const happening = event[2]
  if (happening.t === 'compaction.started') return happening.trigger === 'manual' ? 'working' : status
  if (happening.t === 'compaction.ended' || happening.t === 'compaction.failed') return compaction?.trigger === 'manual' ? (compaction.resumes ?? 'idle') : status
  if (happening.t === 'turn.stopped' && status === 'idle') return status
  if (happening.t === 'composer.drawn') return status === 'booting' ? 'idle' : status
  return statusOf(happening) ?? status
}

const AUTO: Compaction = { trigger: 'auto' }
const MANUAL: Compaction = { trigger: 'manual' }
const MANUAL_FROM_WATCHING: Compaction = { trigger: 'manual', resumes: 'watching' }

/**
 * A compaction ends with its end, or, when it gives up, with the main loop's next step of the turn. A subagent's
 * compaction names its subagent (Claude's since 2.1.323) and is left out. Claude's before it name none: an automatic
 * start during a manual `/compact` can only be a subagent's, and keeps the manual compaction.
 */
const compactionAfter = ({ status, compaction }: SessionState, event: NormalEvent): Compaction | undefined => {
  if (event[1] === 'x') return undefined
  if (event[1] !== 'e' || !ofMainLoop(event[2])) return compaction
  switch (event[2].t) {
    case 'compaction.started':
      if (compaction?.trigger === 'manual') return compaction
      if (event[2].trigger === 'auto') return AUTO
      return status === 'watching' ? MANUAL_FROM_WATCHING : MANUAL
    case 'compaction.ended':
    case 'compaction.failed':
    case 'turn.step':
    case 'turn.ended':
      return undefined
    default:
      return compaction
  }
}

export const BOOTING: SessionState = { status: 'booting', since: 0 }

const without = (asks: readonly Ask[] | undefined, gone: (ask: Ask) => boolean): readonly Ask[] | undefined => {
  if (!asks?.some(gone)) return asks
  const left = asks.filter((ask) => !gone(ask))
  return left.length ? left : undefined
}

/** A value as JSON with every object's keys sorted, so two logs of one input read alike. */
const sortedJson = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(sortedJson).join(',')}]`
    : value !== null && typeof value === 'object'
      ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${sortedJson((value as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(value)

/** What a call is, as its tool and input say: a permission request names its call by this alone (Claude's). */
export const identityOf = (tool: string, input: Record<string, unknown>) => `${tool} ${sortedJson(input)}`

/** A call's identity, what a permission request that names no call names it by (`identityOf`). */
const identityOfCall = (c: CallInFlight) => identityOf(c.tool, c.input)

/** An ask that names no call: no single asked call in flight is what it asks about. */
const untied = (ask: Ask) => ask.call === undefined && ask.as !== undefined

/**
 * Each untied ask names the asked call in flight that is what it asks about, once only one such call is left that no
 * ask names, and only one untied ask asks it: calls alike (one tool, one input) can't be told apart until all but one
 * have ended.
 */
const tied = (asks: readonly Ask[] | undefined, calls: readonly CallInFlight[] | undefined): readonly Ask[] | undefined => {
  if (!asks?.some(untied)) return asks
  const open = (as: string) => (calls ?? []).filter((c) => c.asked && identityOfCall(c) === as && !asks.some((ask) => ask.call === c.call))
  return asks.map((ask) => {
    if (!untied(ask)) return ask
    const candidates = open(ask.as!)
    return candidates.length === 1 && asks.filter((a) => untied(a) && a.as === ask.as).length === 1 ? { ...ask, call: candidates[0].call } : ask
  })
}

/** A queued ask stands behind those that stop the loop, which the runtime shows over it. */
const withAsk = (asks: readonly Ask[] | undefined, ask: Ask): readonly Ask[] => {
  const all = [...(asks ?? []), ask]
  return [...all.filter((a) => !a.queued), ...all.filter((a) => a.queued)]
}

/** A call ended: its ask ends, or, when an ask alike in flight left it untied, one untied ask alike in its place. */
const endedCall = (asks: readonly Ask[] | undefined, ended: CallInFlight | undefined, call: string): readonly Ask[] | undefined => {
  if (asks?.some((ask) => ask.call === call)) return without(asks, (ask) => ask.call === call)
  const alike = ended?.asked && asks?.find((ask) => untied(ask) && ask.as === identityOfCall(ended))
  return alike ? without(asks, (ask) => ask === alike) : asks
}

/**
 * An ask is answered when its runtime says so by its request, or closes the dialog of the oldest of its loop's asks
 * that shows one, or when its call ends (Claude says no more), unless it is queued: it draws no dialog of its own, and
 * its call's result says only that it was asked. None
 * outlives the turn of the loop that raised it, nor the session. A subagent's turn end ends its calls; the main loop's
 * ends every call but those an ask left standing is about (a background subagent's), as an interrupt can leave a
 * foreground subagent's call with no end. A call's end is its result, failure or abandonment:
 * Claude's `PostToolUse` names its call too, but the tail skims it to its name (`skimClaude`), and its result follows.
 */
const asksAfter = ({ asks, calls, reviews }: SessionState, event: NormalEvent): Pick<SessionState, 'asks' | 'calls'> => {
  if (event[1] === 'x') return {}
  if (event[1] !== 'e') return { asks, calls }
  const happening = event[2]
  switch (happening.t) {
    case 'tool.call':
      return { asks, calls: [...(calls ?? []), { call: happening.id, tool: happening.tool, input: happening.input, ...(happening.agent !== undefined && { agent: happening.agent }), ...(happening.askable && { asked: true as const }), ...(happening.folder !== undefined && { folder: happening.folder }) }] }
    case 'tool.checked': {
      if (happening.result.decision === 'ask') return { asks, calls: calls?.map((c) => (c.call === happening.id ? { ...c, asked: true } : c)) }
      const left = calls?.filter((c) => c.call !== happening.id)
      return { asks, calls: left?.length ? left : undefined }
    }
    case 'permission.review':
      return { asks, calls: calls?.map((c) => (identityOfCall(c) === happening.request ? { ...c, reviewed: true } : c)) }
    case 'ask.shown': {
      const review = reviews?.[0]
      if (review === undefined) return { asks, calls }
      const ask: Ask = { kind: 'permission', since: event[0], request: review, as: review }
      return { asks: tied(withAsk(asks, ask), calls), calls }
    }
    case 'permission.requested': {
      const { kind, agent, queued, request, call, asked } = happening
      const as = call === undefined && asked ? identityOf(asked.tool, asked.input) : undefined
      const ask: Ask = { kind, since: event[0], ...(queued && { queued }), ...(call !== undefined && { call }), ...(request !== undefined && { request }), ...(agent !== undefined && { agent }), ...(as !== undefined && { as }) }
      return { asks: tied(withAsk(asks, ask), calls), calls }
    }
    case 'permission.answered': {
      const answered = (ask: Ask) => ask.request !== undefined && ask.request === happening.request
      const queued = asks?.find((ask) => ask.queued && answered(ask))
      const left = queued ? calls?.filter((c) => c.call !== queued.call) : calls
      return { asks: without(asks, answered), calls: left?.length ? left : undefined }
    }
    case 'ask.closed': {
      const oldest = asks?.find((ask) => !ask.queued && ask.agent === happening.agent)
      return { asks: without(asks, (ask) => ask === oldest), calls }
    }
    case 'tool.result':
    case 'tool.failed':
    case 'tool.abandoned': {
      if (happening.t === 'tool.result' && asks?.some((ask) => ask.queued && ask.call === happening.id)) return { asks, calls }
      const ended = calls?.find((c) => c.call === happening.id)
      const left = calls?.filter((c) => c.call !== happening.id)
      const kept = left?.length ? left : undefined
      return { asks: tied(endedCall(asks, ended, happening.id), kept), calls: kept }
    }
    case 'turn.ended':
    case 'turn.stopped': {
      const left = without(asks, (ask) => ask.agent === happening.agent)
      const kept = calls?.filter((c) => (happening.agent === undefined ? left?.some((ask) => ask.call === c.call || (untied(ask) && ask.as === identityOfCall(c))) : c.agent !== happening.agent))
      return { asks: left, calls: kept?.length === calls?.length ? calls : kept?.length ? kept : undefined }
    }
    default:
      return { asks, calls }
  }
}

const withoutFirst = (reviews: readonly string[] | undefined, gone: (review: string, at: number) => boolean): readonly string[] | undefined => {
  const at = reviews?.findIndex(gone) ?? -1
  if (at === -1) return reviews
  const left = reviews!.filter((_, i) => i !== at)
  return left.length ? left : undefined
}

/**
 * A runtime that may settle a permission check itself raises each before it knows (`permission.review`): the oldest
 * still pending is the one whose dialog shows next (`ask.shown`), one at a time. A check leaves the list as its dialog
 * shows, as its call's end answers it, and with the main loop's turn; nothing else touches it, so another dialog
 * closing or another ask doesn't drop a check still to show.
 */
const reviewsAfter = (reviews: readonly string[] | undefined, event: NormalEvent): readonly string[] | undefined => {
  if (event[1] === 'x') return undefined
  if (event[1] !== 'e') return reviews
  const happening = event[2]
  switch (happening.t) {
    case 'permission.review':
      return [...(reviews ?? []), happening.request]
    case 'ask.shown':
      return withoutFirst(reviews, (_, at) => at === 0)
    case 'permission.answered':
      return withoutFirst(reviews, (review) => review === happening.request)
    case 'turn.ended':
    case 'turn.stopped':
      return happening.agent === undefined ? undefined : reviews
    default:
      return reviews
  }
}

/**
 * Asks hold the session until the last is answered, however many are raised at once and whichever loop raised them: a
 * subagent's dialog blocks its worker as the main loop's does.
 */
const holds = (asks: readonly Ask[] | undefined) => asks !== undefined

/**
 * A screen that blocks holds the session until the hook that starts it, or its exit. An ask holds it `needs_input` over
 * whatever its loops do meanwhile, and the status beneath it is followed so the session goes back to it.
 */
export const nextState = (state: SessionState, event: NormalEvent): SessionState => {
  const held = state.status === 'blocked' ? 'booting' : (state.loop ?? state.status)
  const loop = statusAfter(held, state.compaction, event)
  const screen = loop === held ? screenAfter(state, event) : undefined
  if (screen) {
    if (screen === state.blocked) return state
    return { status: 'blocked', since: state.status === 'blocked' ? state.since : event[0], blocked: screen }
  }
  const compaction = compactionAfter({ status: held, since: state.since, compaction: state.compaction }, event)
  const { asks, calls } = asksAfter(state, event)
  const reviews = reviewsAfter(state.reviews, event)
  const status = holds(asks) ? 'needs_input' : loop
  const beneath = status === loop ? undefined : loop
  if (status === state.status && compaction === state.compaction && reviews === state.reviews && asks === state.asks && calls === state.calls && beneath === state.loop) return state
  return {
    status, since: status === state.status ? state.since : event[0],
    ...(compaction && { compaction }), ...(reviews && { reviews }), ...(asks && { asks }), ...(calls && { calls }), ...(beneath && { loop: beneath }),
  }
}

/** The main loop's turn ended, answered or failed: an outcome for someone to read. */
export const isOutcome = (status: Status): boolean => status === 'done' || status === 'failed'

/**
 * Held by a screen or a question, or holding an outcome (an answer or a failure) that nobody has typed to since it
 * arrived. `typedAt` is when someone last typed into the session. Whom it waits on is the board's (`Card.waitsOn`).
 */
export const waitsOnSomeone = ({ status, since }: SessionState, typedAt: number | undefined): boolean =>
  status === 'blocked' || status === 'needs_input' || (isOutcome(status) && (typedAt === undefined || typedAt < since))

/** The main loop's turn started and hasn't ended: Claude works on it, compacts inside it, or asks the user about it. */
export const isMidTurn = (status: Status): boolean => status === 'working' || status === 'needs_input'

/** A session that never logged its exit is alive only if the host still runs it. */
export const withLiveness = (state: SessionState, id: string, live: Set<string>): SessionState => {
  if (state.status === 'exited' || live.has(id)) return state
  return { status: 'lost', since: state.since }
}
