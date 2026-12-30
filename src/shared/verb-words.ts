/**
 * The words for every verb the board offers, its human facet: what a button or a palette entry calls it (`label`), what
 * it does and when (`hint`), and whether it asks first because it can't be taken back (`destructive`). A verb is named
 * by its subject and its name, `<subject>/<verb>` (`card/send-home`, `worktree/recut`): one name means different
 * things on different subjects. `api` is the renderer API's verb its call makes, whose description and input schema in
 * `VERBS` (`/schema`, `tower api`) are its agent facet; moves within a renderer have none. `command` is the keymap
 * command (`keymap.ts`) that does the same for the selected worker: `send-home` for both ways off duty, doing whichever
 * `offDutyVerb` picks. `keywords` are other words a search finds it by. `icon` is the one it is drawn with (`ICON`),
 * where it has one (`icon` @since 2.%NEXT:tower%).
 */
import type { Card } from '../bridge/board.ts'
import type { BranchVerb, CardVerb, ConversationVerb, FloorVerb, ResourceVerb, WorktreeVerb } from '../bridge/verbs.ts'
import type { Verb } from './api.ts'
import { ICON, type IconName } from './icons.ts'
import { clipped } from './format.ts'
import type { CommandId } from './keymap.ts'

/** What each subject on the board offers, by the name its `actions` carry. */
export type SubjectVerbs = {
  card: CardVerb
  floor: FloorVerb
  conversation: ConversationVerb
  resource: ResourceVerb
  worktree: WorktreeVerb
  branch: BranchVerb
}

export type Subject = keyof SubjectVerbs

/** A verb as `<subject>/<verb>`, for every verb any subject offers. */
export type VerbId = { [S in Subject]: `${S}/${SubjectVerbs[S]}` }[Subject]

export type VerbWords = { label: string; hint: string; destructive?: true; api?: Verb; command?: CommandId; keywords?: readonly string[]; icon?: IconName }

export const verbId = <S extends Subject>(subject: S, verb: SubjectVerbs[S]) => `${subject}/${verb}` as VerbId

/**
 * Verbs no list of a subject's verbs offers: a prompt is typed in the worker's terminal, a worker is ended by sending it
 * home, a worktree is chosen in the new-worker form.
 */
export const UNLISTED_VERBS: ReadonlySet<VerbId> = new Set(['card/submit', 'card/prompt', 'card/clear-and-prompt', 'card/follow-up', 'card/kill', 'floor/cut'])

export const VERB_WORDS: Record<VerbId, VerbWords> = {
  'card/drive': { label: 'Open terminal', hint: 'Answer in its terminal, as you would in Claude.', command: 'pane-terminal', icon: 'shell' },
  'card/submit': { label: 'Send a prompt', hint: 'Type a prompt into its composer from outside its terminal, and submit it.', api: 'submit' },
  'card/prompt': { label: 'Send at its prompt', hint: 'Type a prompt into its composer and submit it, while it waits at its prompt with nothing typed there.', api: 'submit/at-prompt' },
  'card/clear-and-prompt': { label: 'Clear it and send', hint: 'Clear what its composer holds, typed in its terminal, then send the prompt at its prompt.', api: 'submit/after-clear' },
  'card/follow-up': { label: 'Send a follow-up', hint: 'Type a prompt into its composer while it works, into its runtime\'s own queue or running turn, with nothing typed there.', api: 'submit/follow-up' },
  'card/interrupt': { label: 'Stop its turn', hint: 'Stop the turn it is working on, as Esc in its terminal would; its conversation goes on from there.', api: 'interrupt', icon: 'stop' },
  'card/resume': { label: 'Resume', hint: 'Continue its latest conversation as a new session.', api: 'resume', icon: 'resume' },
  'card/carry-on': { label: 'Carry on', hint: 'Resume it on a prompt telling it it was cut off mid-turn, so it takes the turn up again.', api: 'resume', icon: 'resume' },
  'card/goto': { label: 'Go to its resume', hint: 'Go to the worker that carries on its conversation.' },
  'card/brief': { label: 'Brief', hint: 'Its last prompts and answers, read as a chat.', command: 'pane-brief', icon: 'thread' },
  'card/reap': { label: 'End all', hint: 'End every process it left running.', destructive: true, api: 'reap' },
  'card/kill': { label: 'Kill', hint: 'End its session; its conversation can be resumed.', destructive: true, api: 'kill' },
  'card/let-go': { label: 'Let go', hint: 'Take it off duty without resuming it; its conversation stays in the archive.', destructive: true, api: 'let-go', command: 'send-home', keywords: ['archive'], icon: 'letGo' },
  'card/send-home': { label: 'Send home', hint: 'End it and every worker under it that runs; each can be resumed.', destructive: true, api: 'kill', command: 'send-home', keywords: ['archive'], icon: 'sendHome' },
  'floor/spawn': { label: 'New worker', hint: 'Start a worker on this floor, from the new-worker form.', api: 'spawn', icon: 'plus' },
  'floor/cut': { label: 'New worker in a worktree', hint: 'Start a worker in a new worktree of every repo of the floor.', api: 'spawn' },
  'floor/shell': { label: 'New shell', hint: "A login shell in the floor's hub; it keeps running after the page closes.", api: 'shell/spawn', icon: 'shell' },
  'floor/editor': { label: 'Open in editor', hint: "The floor's hub in a new window of your editor.", api: 'open', icon: 'editor' },
  'floor/tidy': { label: 'Tidy all', hint: 'Do everything the floor’s Tidy lists: landed worktrees, idle hires, old logs.', destructive: true, api: 'tidy', icon: 'tidy' },
  'conversation/resume': { label: 'Resume', hint: 'Continue this conversation as a new session.', api: 'resume', icon: 'resume' },
  'conversation/goto': { label: 'Go to its resume', hint: 'Go to the worker that carries this conversation on.' },
  'resource/reap': { label: 'End', hint: 'End this process.', api: 'reap/process' },
  'worktree/recut': { label: 'Restore worktree', hint: 'Restore the missing worktree from its branch and resume its workers.', api: 'worktree/recut' },
  'worktree/prune': { label: 'Forget', hint: 'Forget the lost worktree, deleting its branch where it is absorbed into its base.', destructive: true, api: 'worktree/prune' },
  'worktree/remove': { label: 'Remove', hint: 'Remove the worktree in every repo; nothing would be lost.', destructive: true, api: 'worktree/remove' },
  'worktree/discard': { label: 'Discard', hint: 'Throw its work away, each tip noted on its review thread first.', destructive: true, api: 'worktree/discard' },
  'branch/recut': { label: 'Recut', hint: 'A worktree again on the kept branch.', api: 'branch/recut' },
  'branch/delete': { label: 'Delete', hint: 'Delete the kept branch where it is absorbed into its base.', destructive: true, api: 'branch/delete' },
}

/** What a resume of a worker whose worktree is gone does first, and the turn it spends saying so. @since 1.140 */
export const RECUT_ON_RESUME = "Its worktree is gone: the resume recuts it first (from its branch, or from origin's default once its work landed) and tells it so in a first message."

const RESUMES: ReadonlySet<VerbId> = new Set(['card/resume', 'card/carry-on', 'conversation/resume'])

/** A verb's hint for the worker whose card offers it: a resume of one whose worktree is gone says it recuts it. @since 1.140 */
export const verbHint = <S extends 'card' | 'conversation'>(subject: S, verb: SubjectVerbs[S], card: Pick<Card, 'worktree'>): string => {
  const id = verbId(subject, verb)
  return RESUMES.has(id) && card.worktree?.gone ? `${VERB_WORDS[id].hint} ${RECUT_ON_RESUME}` : VERB_WORDS[id].hint
}

/** A verb of an earlier conversation as one line, the conversation by its first prompt: `Resume: fix the login form`. */
export const earlierLabel = (verb: ConversationVerb, v: { prompt?: string }) => `${VERB_WORDS[verbId('conversation', verb)].label}: ${v.prompt ? clipped(v.prompt, 60) : 'an earlier conversation'}`

/** A verb's label, as a button says it. */
export const verbLabel = <S extends Subject>(subject: S, verb: SubjectVerbs[S]) => VERB_WORDS[verbId(subject, verb)].label

/** A verb's icon as html (`ICON`), for a verb whose words name one. @since 2.%NEXT:tower% */
export const verbIcon = <S extends Subject>(subject: S, verb: SubjectVerbs[S]): string => {
  const name = VERB_WORDS[verbId(subject, verb)].icon
  if (!name) throw new Error(`${verbId(subject, verb)} names no icon in VERB_WORDS: give it one there, or draw it by its label`)
  return ICON[name]
}
