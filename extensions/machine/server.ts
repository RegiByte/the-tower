/**
 * Says the machine's pressure where the user already looks: badges on the cards of the workers using the most memory
 * while memory is the cause, tight or severe, and one ask while memory or disk is severe, rung beside the waits. It reads
 * `board.machine` alone and starts nothing: a person decides what to end.
 */
import type { Board, Card } from '/lib/board.js'
import type { Ask, Badge, FoldCtx, Part, Start } from '/lib/extension.js'

type Pressure = NonNullable<Board['machine']>

const gb = (mb: number) => `${(mb / 1000).toFixed(1)} GB`

/**
 * Keyed by its cause and the episode's start, so an ask the user dismissed stays dismissed until the machine has room
 * again and runs short once more, and a cause that comes up later in the episode is asked anew.
 */
export const askOf = (pressure: Pressure, callsignOf: FoldCtx['callsignOf']): Ask[] => {
  if (pressure.level !== 'severe') return []
  const cause = pressure.why === 'disk' ? `disk:${pressure.disk!.dir}` : 'memory'
  const base = { key: `severe:${cause}:${pressure.since}`, since: pressure.since, sound: 'wait' as const, actions: [] }
  if (pressure.why === 'disk') {
    const { dir, freeGb } = pressure.disk!
    return [{ ...base, subject: 'board', title: `The disk is nearly full: ${freeGb} GB free`, hint: `The volume of ${dir} has ${freeGb} GB free, where the tower and your floors write. Free some space: \`tower machine\` names each volume.` }]
  }
  const top = pressure.heaviest[0]
  const name = top && callsignOf(top.session)
  return [
    {
      ...base,
      subject: top ? `card:${top.session}` : 'board',
      title: top && name ? `Memory is severe: ${name} uses ${gb(top.mb)}` : 'Memory is severe',
      hint: 'Send a worker home, or end what it left running from its card. `tower machine` says who holds the rest, the tower and your other apps included.',
    },
  ]
}

export const badgesOf = (pressure: Pressure | undefined, session: string): Badge[] => {
  const heavy = pressure?.why === 'memory' && pressure.heaviest.find((h) => h.session === session)
  if (!heavy) return []
  return [
    {
      label: gb(heavy.mb),
      tone: pressure.level === 'severe' ? 'needs' : 'quiet',
      hint: `Among the workers using the most memory while the machine's memory is ${pressure.level}: \`tower machine\` says who holds what.`,
    },
  ]
}

const start: Start = () => ({
  folds: {
    board: (board: Board, ctx: FoldCtx): Part => (board.machine ? { asks: askOf(board.machine, ctx.callsignOf) } : {}),
    card: (card: Card, ctx: FoldCtx): Part => ({ badges: badgesOf(ctx.board.machine, card.id) }),
  },
})

export default start
