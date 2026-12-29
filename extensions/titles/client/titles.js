/**
 * Titles' one command, run by renderers that import client modules: asks for the worker's title and writes it through
 * the fact's door, `titles/facts/title`. The title on the card is the tower's projection of that fact.
 */
import { floorSettingsOf } from '/lib/board.js'

/** The longest title the floor's settings take. @param {import('/lib/board.js').Board} board @param {string} floor */
const lengthOf = (board, floor) => /** @type {{ length?: number } | undefined} */ (floorSettingsOf(board, 'titles', floor))?.length ?? 60

/** The worker's title as its card shows it, when this extension set it. */
const titleOf = (board, card) => {
  const title = board.adds[`card:${card}`]?.title
  return title?.cap === 'titles' ? title.text : ''
}

/** Asks for a title in a small modal `<dialog>`: answers the text, or `null` when the viewer cancels. */
const askTitle = (label, was, max) =>
  new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.innerHTML = `<form method="dialog" style="display:flex;flex-direction:column;gap:8px;min-width:320px">
      <label style="font:inherit"><span></span><input name="title" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;font:inherit;padding:4px 6px"></label>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button value="cancel">Cancel</button><button value="ok">Save</button></div>
    </form>`
    dialog.querySelector('label span').textContent = label
    const input = dialog.querySelector('input')
    input.maxLength = max
    input.value = was
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      dialog.close('ok')
    })
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(dialog.returnValue === 'ok' ? input.value : null)
    })
    document.body.append(dialog)
    dialog.showModal()
    input.select()
  })

/** Titles the worker: an empty title clears it, and the card shows its first prompt's line again. */
export async function set({ tower, board, target }) {
  const card = target.value
  const title = await askTitle(`What ${card.callsign} is for (empty clears it)`, titleOf(board, card.id), lengthOf(board, card.project))
  if (title === null) return
  const reply = await tower.call('titles/facts/title', { session: card.id, value: title.trim() || null })
  if (reply?.t === 'error') throw new Error(reply.message)
}
