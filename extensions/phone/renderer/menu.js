/**
 * The phone's own ⋯ menu, on itself from its tabs' screens, as entries drawn in a drawer from the bottom, and the lines
 * it adds to a worker's shared subject menu about what waits on the user. Pure: the entries, and their html.
 */
import { otherScheme } from '/lib/design.js'
import { snoozeItems, WAKE, waitsOnYouOf } from '/lib/cards.js'
import { ICON } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Card } from '/lib/board.js'
 * @typedef {'scheme'} MenuAct
 * @typedef {{ act: MenuAct, icon: string, label: string, line?: string, code?: boolean, destructive?: boolean }} MenuEntry `line` is drawn as code where `code`.
 * @typedef {{ act: string, icon: import('/lib/view.js').IconName, label: string, hint?: string, key?: string }} WaitLine `key`: on Dismiss or Done, the wait it marks, as the menu was filled.
 */

/**
 * What a worker's menu offers about what waits on the user at `now`, ahead of its shared lines: waking it, while
 * snoozed; each snooze of how long, with the time it wakes; and Dismiss for what it holds you on, or Done for an answer
 * you haven't seen, with the key of the wait it marks. Only on a worker a snooze means something for: on duty, or with
 * an answer waiting.
 * @param {Board} board @param {Card} c @param {number} now @returns {WaitLine[]}
 */
export const waitMenu = (board, c, now) => {
  const onYou = waitsOnYouOf(board)
  const held = [...onYou.waits, ...onYou.stranded].find((w) => w.id === c.id)
  const answer = onYou.finished.find((w) => w.id === c.id)
  const snoozed = board.snoozed.some((s) => s.id === c.id)
  if (!c.onDuty && !answer && !snoozed) return []
  return [
    ...snoozeItems(board, c.id, now).map((i) =>
      i.value === WAKE ? { act: 'wake', icon: /** @type {const} */ ('light'), label: i.label, hint: i.hint } : { act: `snooze:${i.value}`, icon: /** @type {const} */ ('snooze'), label: `Snooze: ${i.label.toLowerCase()}`, hint: i.hint },
    ),
    ...(held ? [{ act: 'dismiss', icon: /** @type {const} */ ('close'), label: 'Dismiss', hint: 'out of your way until it waits again', key: held.key }] : answer ? [{ act: 'dismiss', icon: /** @type {const} */ ('check'), label: 'Done', hint: 'mark its answer seen', key: answer.key }] : []),
  ]
}

/**
 * What the phone's own menu offers: the other colour scheme than `drawn`, kept for this browser as the tower page's
 * button keeps it.
 * @param {'light' | 'dark'} drawn @returns {MenuEntry[]}
 */
export const phoneMenu = (drawn) => {
  const to = otherScheme(drawn)
  return [{ act: 'scheme', icon: ICON[to], label: to === 'dark' ? 'Dark scheme' : 'Light scheme' }]
}

/** @param {MenuEntry[]} entries */
export const menuHtml = (entries) =>
  `<div class="menu" role="menu">${entries
    .map(
      (e) =>
        `<button type="button" role="menuitem" class="entry${e.destructive ? ' destructive' : ''}" data-menu-act="${esc(e.act)}">${e.icon}<span class="label"><b>${esc(e.label)}</b>${e.line ? `<small${e.code ? ' class="code"' : ''}>${esc(e.line)}</small>` : ''}</span></button>`,
    )
    .join('')}</div>`

/**
 * What a confirm's sheet holds under its question: what it means, and Cancel beside the verb that goes ahead.
 * @param {string} said @param {string} verb
 */
export const confirmHtml = (said, verb) =>
  `<div class="confirm">${said ? `<p class="said">${esc(said)}</p>` : ''}<div class="acts pair"><button type="button" class="act" data-confirm="no">Cancel</button><button type="button" class="act primary" data-confirm="yes">${esc(verb)}</button></div></div>`
