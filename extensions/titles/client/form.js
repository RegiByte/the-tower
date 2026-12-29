/**
 * `titles/form`, Set title on a worker, in the region over the page: the worker's title as this extension set it, up to
 * the floor's `length`, saved through the fact's door (`titles/facts/title`). An empty title clears it, and the card
 * shows its first prompt's line again. Saving closes the region where the renderer lends `close`; a refusal stays in
 * the form, said under the field.
 */
import { floorSettingsOf } from '/lib/board.js'
import { viewCss } from '/lib/view.js'
import { esc } from '/lib/words.js'

/** @import { Board, Card } from '/lib/board.js' */
/** @import { Mount } from '/lib/view.js' */

const ID = 'titles/form'

const STYLE = viewCss(
  ID,
  `& form { display: flex; flex-direction: column; gap: var(--sp-l); min-width: min(420px, 100%); }
  & input { min-height: 44px; box-sizing: border-box; padding: var(--sp-m) var(--sp-l); font: 400 max(16px, var(--fs-m))/1.3 var(--ui); color: var(--ink); background: var(--panel); border: 1px solid var(--line-strong); border-radius: var(--radius-control); }
  & input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  & .hint { margin: 0; color: var(--muted); font-size: var(--fs-s); }
  & .error { margin: 0; color: var(--broken-text, var(--broken)); font-size: var(--fs-s); }
  & .error:empty { display: none; }
  & footer { display: flex; justify-content: flex-end; gap: var(--sp-m); }
  @media (pointer: coarse) { & footer button { min-height: 44px; min-width: 88px; } }`,
)

/** The longest title the floor's settings take. @param {Board} board @param {string} floor */
const lengthOf = (board, floor) => /** @type {{ length?: number } | undefined} */ (floorSettingsOf(board, 'titles', floor))?.length ?? 60

/** The worker's title as its card shows it, when this extension set it. @param {Board} board @param {string} card */
const titleOf = (board, card) => {
  const title = board.adds[`card:${card}`]?.title
  return title?.cap === 'titles' ? title.text : ''
}

/** @type {Mount} */
export const mount = (host, { tower, board, subject, kit }) => {
  const card = /** @type {Card} */ (subject.value)
  const max = lengthOf(board, card.project)
  host.innerHTML = `<style>${STYLE}</style>
  <form novalidate>
    <input name="title" type="text" autocomplete="off" maxlength="${max}" value="${esc(titleOf(board, card.id))}" aria-label="Title" aria-describedby="${ID}-hint ${ID}-error">
    <p class="hint" id="${ID}-hint">What ${esc(card.callsign)} is for, above its callsign: up to ${max} characters. Empty clears it.</p>
    <p class="error" id="${ID}-error" role="alert"></p>
    <footer><button type="button" class="secondary" data-cancel>Cancel</button><button type="submit" class="primary">Save</button></footer>
  </form>`
  const form = /** @type {HTMLFormElement} */ (host.querySelector('form'))
  const input = /** @type {HTMLInputElement} */ (form.elements.namedItem('title'))
  const error = /** @type {HTMLElement} */ (host.querySelector('.error'))
  const save = /** @type {HTMLButtonElement} */ (form.querySelector('[type=submit]'))
  input.focus()
  input.select()
  form.querySelector('[data-cancel]')?.addEventListener('click', () => kit.close?.())
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (save.disabled) return
    save.disabled = true
    error.textContent = ''
    const reply = await tower.call('titles/facts/title', { session: card.id, value: input.value.trim() || null })
    save.disabled = false
    if (reply?.t === 'error') return void (error.textContent = reply.message)
    kit.close?.()
  })
  return { update() {}, close() {} }
}
