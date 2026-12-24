import { DISMISS_ASK_TITLE } from '/lib/cards.js'
import { addedButtonHtml, badgeHtml } from '/lib/layout.js'
import { ICON, drawCount, actionsHtml, badgesHtml, iconButtonsHtml } from '/lib/view.js'
import { domId } from '/lib/morph.js'
import { esc, span } from '/lib/words.js'

/**
 * What extensions add to a subject, as the page draws it beside the core's own: badges, and actions as buttons whose
 * press the page runs through `runAddedAt`; and the asks, as rows beside the offers.
 * @import { Board } from '/lib/board.js'
 * @import { BoardAsk } from '/lib/extension.js'
 */

export { badgeHtml, drawCount, actionsHtml, badgesHtml, iconButtonsHtml }

/**
 * The "+n" of one or more `drawCount` results, as the region shows it: `mark` is the "+n" as plain text, not focusable and
 * hidden from assistive tech, its tip listing what was left out; `note` is the same list as text hidden from browsing with the `id`
 * given, which the focusable thing of the row names in its `aria-describedby` (`by`). All three are empty when nothing
 * was left out.
 * @param {string} id
 * @param {{ left: number, rest: string }[]} counts
 */
export const moreOf = (id, counts) => {
  const left = counts.reduce((n, c) => n + c.left, 0)
  if (!left) return { mark: '', note: '', by: '' }
  const rests = counts.map((c) => c.rest).filter(Boolean)
  return {
    mark: `<span class="more" aria-hidden="true" data-tip="${esc(['also:', ...rests].join('\n'))}">+${left}</span>`,
    note: `<span hidden id="${esc(id)}">${esc(`also: ${rests.join('; ')}`)}</span>`,
    by: ` aria-describedby="${esc(id)}"`,
  }
}

/**
 * Asks as rows: what is asked and by whom, which opens its subject and says its hint on hover, its actions on its
 * subject, and ✕ to dismiss it, each by its key (`domId('ask', key)`).
 * @param {Board} board @param {BoardAsk[]} asks @param {number} now
 */
export const asksHtml = (board, asks, now) =>
  asks.length
    ? `<div class="offers">${asks
        .map(
          (a) => `<div class="offer-row ask-row ${a.sound === 'wait' ? 'needs' : 'offered'}" id="${esc(domId('ask', a.key))}" data-hold="ask:${esc(a.key)}"><button class="what" data-open-view="${esc(JSON.stringify({ subject: a.subject }))}"${a.hint ? ` data-tip="${esc(a.hint)}"` : ''}><b>${esc(a.title)}</b> <span>${esc(a.cap)} asks · ${esc(span(now - a.since))} ago</span></button>
    <span class="acts">${a.actions.map((action) => addedButtonHtml(board, a.subject, action, '', '')).join('')}</span>
    <button class="icon-btn" data-dismiss="${esc(a.key)}" aria-label="${DISMISS_ASK_TITLE}" data-tip="${DISMISS_ASK_TITLE}">${ICON.close}</button></div>`,
        )
        .join('')}</div>`
    : ''
