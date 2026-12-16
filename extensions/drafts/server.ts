/**
 * The drafts extension's part in the tower: it tells each worker on a floor where drafts is on how to keep an idea or a
 * prompt for later, deletes a draft once a worker took it as its prompt, and keeps the words typed for a worker that
 * never started.
 */
import { type Board, type Card, type FloorItem, subjectAt } from '/lib/board.js'
import type { Start, TriggerCall } from '/lib/extension.js'
import { titleOf } from './client/drafts.ts'

const DRAFTS = 'drafts'

const KEEPING =
  '- Keeping for later: an idea off the current goal, or a prompt the user wants for a later session, goes in the ' +
  "floor's drafts with `tower keep drafts` (markdown on stdin, its first line a title, written to stand on its own). " +
  'Name it to the user by the tag and title it prints, and carry on.'

/** A draft at one version of its text. */
type Version = { project: string; id: string; modifiedAt: number }

/** The draft `from` names, at the version its text was read at; `undefined` for any other subject, or with no version said. */
const draftOf = (from: Card['startedFrom']): Version | undefined => {
  const [, project, id] = from?.subject.match(/^item\.drafts:([^/]+)\/(.+)$/) ?? []
  return id === undefined || from!.modifiedAt === undefined ? undefined : { project, id, modifiedAt: from!.modifiedAt }
}

/** Whether the worker took its first prompt: its runtime reported one, which a process that never started or waits on a screen has not. */
const tookPrompt = (c: Card) => c.conversations.some((v) => v.prompt !== undefined)

/**
 * The drafts on the board that a worker took as its prompt, each still at the version it took. One edited or restored
 * since is another version, so it stays; so does one another extension contributes, whose file is not the user's. Read
 * from the board as it stands, so a worker that started while the tower was down counts on its return.
 */
const taken = (board: Board): Version[] =>
  board.floors.flatMap((f) => f.cards).flatMap((c) => {
    const draft = draftOf(c.startedFrom)
    if (!draft || !tookPrompt(c)) return []
    const item = subjectAt(board, c.startedFrom!.subject)?.value as FloorItem | undefined
    return item && !item.from && item.modifiedAt === draft.modifiedAt ? [draft] : []
  })

/** Calls for one draft each, however many workers took it. */
const deletions = (drafts: Version[]): TriggerCall[] => [...new Map(drafts.map((d) => [`${d.project}/${d.id}`, { verb: 'drafts/taken', input: d }])).values()]

type Unsent = { project: string; text: string; startedFrom?: Card['startedFrom'] }

const start: Start = ({ collections }) => {
  /** The draft on disk, still at that version. */
  const still = ({ project, id, modifiedAt }: Version) => collections.list(project, DRAFTS).some((i) => i.id === id && i.modifiedAt === modifiedAt)

  return {
    launch: () => ({ systemPrompt: [KEEPING] }),
    board: (_, next) => deletions(taken(next)),
    verbs: {
      taken: async (draft: Version) => {
        const deleted = still(draft)
        if (deleted) await collections.delete(draft.project, DRAFTS, draft.id)
        return { deleted }
      },
    },
    answers: {
      'tower/spawn.unsent': async ({ project, text, startedFrom }: Unsent) => {
        const from = draftOf(startedFrom)
        const open = from && still(from) ? from : undefined
        const kept = open
          ? await collections.write(open.project, DRAFTS, open.id, text, open.modifiedAt)
          : await collections.create(project, DRAFTS, { name: '', ext: 'md', content: text })
        return {
          note: `${open ? 'Your edits were kept in the draft' : 'Your prompt was kept as a draft'}: ${titleOf(text)} (${kept.tag})`,
          item: { project: open?.project ?? project, collection: DRAFTS, id: kept.id },
        }
      },
    },
  }
}

export default start
