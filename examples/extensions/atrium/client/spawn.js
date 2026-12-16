import { spawnSource, wireSpawn } from '/lib/spawn.js'
import { esc } from '/lib/words.js'

/**
 * @import {} from '/tower.js'
 * @import { Board, Subject } from '/lib/board.js'
 */

/**
 * The tower's new-worker form in a dialog of this page's. Answers the function that opens it on a subject: on its floor,
 * its text as the first prompt when it has one (a draft, a note).
 * @param {HTMLDialogElement} dialog
 * @param {{ board: () => Board, started: (id: string) => void, toast: (text: string) => void }} page
 */
export const newWorkers = (dialog, { board, started, toast }) => {
  const form = wireSpawn(dialog, {
    board,
    run: tower.run,
    unsent: (words) => tower.call('spawn/unsent', words), // what was typed and never sent, for an extension to keep
    sign: (floor) => `<b>${esc(floor.name)}</b>`,
    shown: () => {},
    started,
    toast,
  })
  return async (/** @type {Subject} */ subject) => {
    const from = await spawnSource(tower, board(), subject)
    form.dispatch({ type: 'open', project: subject.project, on: undefined, text: from?.text ?? '', from })
  }
}
