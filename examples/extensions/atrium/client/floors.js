import { lampOf, statusName } from '/lib/cards.js'
import { esc } from '/lib/words.js'

/** @import { Board, Card } from '/lib/board.js' */

/** A link, so the browser's history and a new tab work. The time is empty: `writeSince` fills it. @param {Card} card @param {string} selected */
const workerHtml = (card, selected) => `
  <li><a href="#${esc(card.id)}" class="${lampOf(card)}"${card.id === selected ? ' aria-current="page"' : ''}>
    <span class="lamp"></span>
    <b>${esc(card.callsign)}</b>
    <small>${esc(statusName(card))} · <span translate="no" data-since="${card.enteredAt}"></span></small>
  </a></li>`

/** Every floor and its workers. @param {Board} board @param {string} selected the id of the worker open */
export const floorsHtml = (board, selected) => board.floors.map((floor) => `
  <section id="floor-${esc(floor.id)}">
    <h2 class="eyebrow">${esc(floor.name)}</h2>
    <ul>${floor.cards.map((card) => workerHtml(card, selected)).join('')}</ul>
  </section>`).join('')
