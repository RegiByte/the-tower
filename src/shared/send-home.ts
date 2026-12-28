import type { Board, Card } from '../bridge/board.ts'
import { cardsOf, findCard, sentHome } from './crews.ts'
import { jobsLeftWords, resumeAfterSendHome, sendHomeAsk } from './duty.ts'
import { callOf, noLongerOffered } from './offered.ts'
import { pressingAs, type Press } from './press.ts'
import type { Tower } from './shelf-page.ts'
import { verbLabel } from './verb-words.ts'
import type { Kit } from './views.ts'

type Home = Pick<Kit, 'confirm' | 'toast'> & {
  tower: Pick<Tower, 'run' | 'archive'>
  board: () => Board
  arriving: (id: string) => void
}

async function resumeSent({ board, tower, arriving, toast }: Home, worker: Card) {
  const { call, why } = await resumeAfterSendHome(board(), worker, tower.archive)
  if (!call) return toast(why)
  const reply = await tower.run(call)
  if (reply.t === 'spawned') arriving(reply.id)
}

/**
 * Asks before sending the worker and its running crew home, deepest first. A changed offer cancels the press,
 * a failed call stops the rest, and sending just one worker home offers Resume in the toast. A held gesture
 * that already confirmed the action can answer true in confirm. @since 2.184
 */
export async function sendHome(io: Home, press: Press, worker: Card) {
  const { board, tower, confirm, toast } = io
  const current = () => findCard(board(), worker.id)
  const c = current()
  const calls = c && callOf(c, 'send-home')
  const stale = () => toast(noLongerOffered(worker.callsign, 'send-home'))
  if (!c || !calls) return stale()
  const sent = sentHome(cardsOf(board()), c)
  const left = jobsLeftWords(board().jobs, sent, Date.now())
  if (!(await confirm(`${sendHomeAsk(c, sent)}${left ? `\n\n${left}` : ''}`, verbLabel('card', 'send-home')))) return
  const now = current()
  const offered = now && callOf(now, 'send-home')
  if (!offered || offered.length !== calls.length || calls.some((call, i) => JSON.stringify(offered[i]) !== JSON.stringify(call))) return stale()
  const failed = (err: Error) => toast(err.message)
  const ended = await pressingAs(press, async () => {
    for (const call of calls) await tower.run(call)
    return true
  }).catch(failed)
  if (!ended) return
  const resume = { label: verbLabel('card', 'resume'), run: () => resumeSent(io, sent[0]!).catch(failed) }
  toast(`Sent ${sent.map((h) => h.callsign).join(', ')} home`, sent.length === 1 ? resume : undefined)
}
