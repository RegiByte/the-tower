import type { Board, Card, Floor } from '../bridge/board.ts'
import type { Call } from './api.ts'
import type { Job } from '../bridge/jobs.ts'
import { findCard, jobsLeftBy } from './crews.ts'
import { ago, noun, shellWord } from './format.ts'
import { callOf, can, noLongerOffered } from './offered.ts'
import { statusName } from './status-words.ts'
import { KILL_COST } from './tidy.ts'

/**
 * Taking stranded workers back on duty or letting them go, and sending a worker home: what a renderer asks first and
 * tells after.
 */

/** A floor's stranded workers, waiting to be resumed or let go, the first started first. */
export const strandedOf = (f: Floor) => f.cards.filter((c) => can(c, 'let-go') && can(c, 'resume')).sort((a, b) => a.startedAt - b.startedAt)

/**
 * What the `send-home` command does to the selected worker: its Send home while it offers one, else its Let go, so one
 * chord takes any worker off duty. A stranded worker with someone under it still running offers both: the chord sends
 * home those under it, the worker itself staying stranded, and pressed again lets it go.
 * @since 2.58
 */
export const offDutyVerb = (c: Card): 'send-home' | 'let-go' | undefined => (can(c, 'send-home') ? 'send-home' : can(c, 'let-go') ? 'let-go' : undefined)

/** What letting a stranded worker go means, said before it is done. */
export const LET_GO_MEANS = "off duty, its desk freed: it moves to the floor's archive, where its conversation can still be resumed"

/** What a renderer asks before letting a worker go, and tells once it is done. */
export const letGoAsk = (c: Card) => `Let ${c.callsign} go?\n\nIt goes ${LET_GO_MEANS}.`
/** What is said once a worker was let go. */
export const letGoneLine = (c: Card) => `Let ${c.callsign} go: it is in the archive`

/** What is said once a worker's running turn was stopped (its card's `interrupt`). @since 2.%NEXT:tower% */
export const stoppedTurnLine = (c: Card) => `Stopped ${c.callsign}'s turn: it waits at its prompt`

/** What carrying on does, said where a renderer resumes a cut-off worker through its `carry-on`. */
export const CARRY_ON_MEANS = 'resume it on a prompt that tells it it was cut off mid-turn, and to carry on where it left off'

/** How a stranded worker is resumed with the rest of its floor: carried on when cut off mid-turn, else plainly. */
const resumeCallOf = (c: Card) => callOf(c, 'carry-on') ?? callOf(c, 'resume')

/** What a renderer asks before resuming every stranded worker of a floor (`strandedOf`), naming each and how it resumes. */
export const resumeAllAsk = (f: Floor, stranded: Card[]) =>
  `Resume ${stranded.length} stranded ${noun(stranded.length, 'worker')} on ${f.name}?\n\n${stranded.map((c) => `${c.callsign} · ${statusName(c)} · ${can(c, 'carry-on') ? 'carry on' : 'resume'}`).join('\n')}${
    stranded.some((c) => can(c, 'carry-on')) ? `\n\nCarry on: ${CARRY_ON_MEANS}.` : ''}`

/** Resumes each of `stranded` in turn through `run`, past any that fails, carrying on the cut-off; answers what to tell the user. */
export async function resumeStranded(stranded: Card[], run: (c: Call<'resume'>) => Promise<unknown>) {
  const failed: string[] = []
  for (const c of stranded) {
    const call = resumeCallOf(c)
    if (call) await run(call).catch((err: Error) => failed.push(`${c.callsign}: ${err.message}`))
    else failed.push(noLongerOffered(c.callsign, 'resume'))
  }
  return failed.length ? `Resumed ${stranded.length - failed.length} of ${stranded.length}; ${failed.join('; ')}` : `Resumed ${stranded.map((c) => c.callsign).join(', ')}`
}

/**
 * What a renderer asks before sending `c` home with `sent`, those its `send-home` calls end, naming who is mid-turn. A
 * stranded `c` is not among them: only those under it go.
 */
export const sendHomeAsk = (c: Card, sent: Card[]) => {
  const busy = sent.filter((h) => h.status === 'working')
  const question = sent.some((h) => h.id === c.id) ? `Send ${c.callsign} home${sent.length > 1 ? ' with everyone under it that runs' : ''}?` : `Send home everyone under ${c.callsign} that runs?`
  return `${question}\n\n${sent.map((h) => `${h.callsign} · ${statusName(h)}`).join('\n')}${
    busy.length ? `\n\n${busy.map((h) => h.callsign).join(', ')} ${busy.length === 1 ? 'is' : 'are'} working right now.` : ''}\n\n${sent.length > 1 ? 'Each stays' : 'It stays'} ${KILL_COST}.`
}

/**
 * What sending `leavers` home leaves running: each job they started that still runs, with its owner, command, folder
 * and age, and how to stop one; none when nothing runs. Going home cancels no job.
 */
export const jobsLeftWords = (jobs: Job[], leavers: Card[], now: number): string | undefined => {
  const left = jobsLeftBy(jobs, leavers)
  if (!left.length) return undefined
  const ownerOf = (j: Job) => leavers.find((c) => c.lineage.some((s) => s.id === j.owner))!.callsign
  return [
    `${left.length === 1 ? 'A job keeps' : `${left.length} jobs keep`} running after going home, until someone cancels ${left.length === 1 ? 'it' : 'them'} (\`tower job cancel <id>\`):`,
    ...left.map((j) => `  ${j.id} · ${ownerOf(j)} · ${j.argv.map(shellWord).join(' ')} · started ${ago(now - j.startedAt)} ago in ${j.cwd}`),
  ].join('\n')
}

/** The resume call for a worker just sent home or the reason it is unavailable. Reads the archive only if the worker has left the board. */
export async function resumeAfterSendHome(board: Board, worker: Card, archive: (project: string) => Promise<Card[] | undefined>) {
  const card = findCard(board, worker.id) ?? (await archive(worker.project))?.find((c) => c.id === worker.id)
  const call = card && callOf(card, 'resume')
  return call ? { call } : { why: `${worker.callsign} can't be resumed now` }
}
