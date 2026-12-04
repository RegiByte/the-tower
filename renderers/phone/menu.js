/**
 * The ⋯ menus: what the phone offers on the worker it shows, on a document a worker showed, and on itself from its tabs'
 * screens, as entries drawn in a drawer from the bottom. Pure: the entries, and their html.
 */
import { callOf } from '/lib/board.js'
import { verbLabel } from '/lib/cards.js'
import { actionWords, addedActions, isCommand } from '/lib/layout.js'
import { ICON } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Card, Subject } from '/lib/board.js'
 * @typedef {'copy-id' | 'send-home' | 'scheme' | `verb:${string}`} MenuAct
 * @typedef {{ act: MenuAct, icon: string, label: string, line?: string, destructive?: boolean }} MenuEntry
 */

/** What the menu on `c` offers: its id to copy, and Send home while it is offered. @param {Card} c @returns {MenuEntry[]} */
export const workerMenu = (c) => [
  { act: 'copy-id', icon: ICON.copy, label: 'Copy its id', line: c.id },
  ...(callOf(c, 'send-home') ? [{ act: /** @type {const} */ ('send-home'), icon: ICON.sendHome, label: verbLabel('card', 'send-home'), destructive: true }] : []),
]

/**
 * What the menu on a document a worker showed offers: the verbs extensions add on it (Pin document, …), each by its
 * name, `verb:<capability>/<verb>`.
 * @param {Board} board @param {Subject} s @returns {MenuEntry[]}
 */
export const shownMenu = (board, s) =>
  addedActions(board, s).flatMap((a) => {
    if (isCommand(a)) return []
    return [{ act: /** @type {MenuAct} */ (`verb:${a.verb}`), icon: '', label: actionWords(board, a).label }]
  })

/**
 * What the phone's own menu offers: the other colour scheme than `drawn`, kept for this browser as the tower page's
 * button keeps it.
 * @param {'light' | 'dark'} drawn @returns {MenuEntry[]}
 */
export const phoneMenu = (drawn) => {
  const to = drawn === 'dark' ? 'light' : 'dark'
  return [{ act: 'scheme', icon: ICON[to], label: to === 'dark' ? 'Dark scheme' : 'Light scheme' }]
}

/** @param {MenuEntry[]} entries */
export const menuHtml = (entries) =>
  `<div class="menu" role="menu">${entries
    .map(
      (e) =>
        `<button type="button" role="menuitem" class="entry${e.destructive ? ' destructive' : ''}" data-menu-act="${e.act}">${e.icon}<span class="label"><b>${esc(e.label)}</b>${e.line ? `<small>${esc(e.line)}</small>` : ''}</span></button>`,
    )
    .join('')}</div>`

/**
 * What a confirm's sheet holds under its question: what it means, and Cancel beside the verb that goes ahead.
 * @param {string} said @param {string} verb
 */
export const confirmHtml = (said, verb) =>
  `<div class="confirm">${said ? `<p class="said">${esc(said)}</p>` : ''}<div class="acts pair"><button type="button" class="act" data-confirm="no">Cancel</button><button type="button" class="act primary" data-confirm="yes">${esc(verb)}</button></div></div>`
