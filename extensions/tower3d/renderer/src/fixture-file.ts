import type { Board, Card } from './api.ts'
import type { RepoChanges } from '/lib/changes.js'
import type { AnchorStates } from '../../../reviews/client/reviews.ts'

/**
 * A fixture board's file (`fixtures/<name>.json`, written by `npm run tower3d:fixtures`): the boards the door's `advance`
 * delivers in order, each with its floors' archived cards as `GET /archive/<project>` would serve them, and what the page
 * reads beside them. `at` is the instant it was built at, the page's wall clock on the fixture.
 */
export type FixtureFile = {
  at: string
  boards: { board: Board; archive: Card[] }[]
  /** Review threads' texts, by `<project>/<id>`. */
  threads: Record<string, string>
  /** Drafts' texts, by `<project>/<id>`. */
  drafts: Record<string, string>
  /** Games' files, by `<project>/<id>`. */
  games: Record<string, string>
  /** A worker's Changes, by its session id. */
  changes: Record<string, RepoChanges[]>
  /** Where each worker's thread's anchors stand among its Changes, by its session id, as `reviews/anchors/<project>?card=<id>` answers. */
  anchors: Record<string, AnchorStates>
}

export type Fixture = Awaited<ReturnType<typeof startFixture>>

/** A fixture's name: `?board=` is whatever a link says, and a path in it would read another file the tower serves as a board. */
const FIXTURE_NAME = /^[a-z0-9-]+$/

/** The fixture `name`'s file, and its boards as the door delivers them, one after another, the first on load. */
export async function startFixture(name: string) {
  if (!FIXTURE_NAME.test(name)) throw new Error(`no fixture board ${JSON.stringify(name)}: a fixture's name is lowercase letters, digits and dashes`)
  const res = await fetch(new URL(`fixtures/${name}.json`, import.meta.url))
  if (!res.ok) throw new Error(`no fixture board "${name}": fixtures/${name}.json answered ${res.status}. The fixtures are extensions/tower3d/renderer/fixtures/*.json, copied by npm run tower3d`)
  const file = (await res.json()) as FixtureFile
  let at = 0
  return {
    name,
    file,
    /** The board delivered last, with its floors' archived cards, newest first. */
    delivered: () => file.boards[at],
    /** The next board, delivered now. */
    advance(): Board {
      const next = file.boards[at + 1]
      if (!next) throw new Error(`the ${name} fixture has ${file.boards.length} board${file.boards.length === 1 ? '' : 's'}, all delivered`)
      at++
      return next.board
    },
  }
}
