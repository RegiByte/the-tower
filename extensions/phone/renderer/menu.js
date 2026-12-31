/**
 * The ⋯ menus: what the phone offers on the worker it shows, on a document a worker showed, and on itself from its tabs'
 * screens, as entries drawn in a drawer from the bottom. Pure: the entries, and their html.
 */
import { otherScheme } from '/lib/design.js'
import { callOf } from '/lib/board.js'
import { heldActions, snoozeItems, verbIcon, verbLabel, WAKE, waitsOnYouOf } from '/lib/cards.js'
import { actionId, actionWords, addedActions, glyphHtml, glyphOf, openWithChoices, rankedActions, viewsOf } from '/lib/layout.js'
import { ICON } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Card, Subject } from '/lib/board.js'
 * @import { Layout, Region } from '/lib/layout.js'
 * @typedef {'copy-id' | 'copy-branch' | 'interrupt' | 'send-home' | 'scheme' | 'wake' | 'dismiss' | `snooze:${string}` | `added:${string}` | 'open-with' | `open-with:${string}`} MenuAct
 * @typedef {{ act: MenuAct, icon: string, label: string, line?: string, code?: boolean, destructive?: boolean }} MenuEntry `line` is drawn as code where `code`.
 */

/**
 * What extensions offer on `s` in `region`, one of the ⋯ sheets: the verbs and commands it holds, as its layout ranks
 * them, each by its id, `added:<id>`, its glyph where it names one, its hint the second line.
 * @param {Board} board @param {Region} region @param {Layout} layout @param {Subject} s @returns {MenuEntry[]}
 */
export const addedMenu = (board, region, layout, s) =>
  rankedActions(heldActions(region.holds, addedActions(board, s)), layout[region.id]).map(({ action }) => {
    const words = actionWords(board, action)
    const glyph = glyphOf(board, action)
    return {
      act: /** @type {MenuAct} */ (`added:${actionId(action)}`),
      icon: glyph ? glyphHtml(glyph) : ICON.doc,
      label: words.label,
      ...(words.hint && { line: words.hint }),
      ...(words.destructive && { destructive: true }),
    }
  })

/**
 * "Open with" on a document `s`: "As the tower picks", `open-with`, ticked while the user has picked no view for its
 * type; then an entry for each view that draws the type, by the view's id, `open-with:<id>`, ticked on the user's pick;
 * none with fewer than two views to choose between.
 * @param {Board} board @param {Subject} s @returns {MenuEntry[]}
 */
export const openWithMenu = (board, s) => {
  const choices = openWithChoices(board, viewsOf(board), s)
  if (!choices.length) return []
  const type = /** @type {{ type?: string }} */ (s.value).type
  return [
    { act: /** @type {MenuAct} */ ('open-with'), icon: choices.some((c) => c.picked) ? ICON.doc : ICON.check, label: 'Open as the tower picks', line: `each place picks the view for ${type}` },
    ...choices.map(({ view, picked }) => ({
      act: /** @type {MenuAct} */ (`open-with:${view.id}`),
      icon: picked ? ICON.check : ICON.doc,
      label: `Open with ${view.words.label}`,
      line: view.words.hint ?? view.id,
    })),
  ]
}

/** What the menu on `c` offers of its own: its branch and its id to copy, Stop its turn and Send home while each is offered. @param {Card} c @returns {MenuEntry[]} */
export const workerMenu = (c) => [
  ...(c.worktree?.branch ? [{ act: /** @type {const} */ ('copy-branch'), icon: ICON.branch, label: 'Copy its branch', line: c.worktree.branch, code: true }] : []),
  { act: 'copy-id', icon: ICON.copy, label: 'Copy its id', line: c.id, code: true },
  ...(callOf(c, 'interrupt') ? [{ act: /** @type {const} */ ('interrupt'), icon: verbIcon('card', 'interrupt'), label: verbLabel('card', 'interrupt') }] : []),
  ...(callOf(c, 'send-home') ? [{ act: /** @type {const} */ ('send-home'), icon: verbIcon('card', 'send-home'), label: verbLabel('card', 'send-home'), destructive: true }] : []),
]

/**
 * What the menu on `c` offers about what waits on the user at `now`: waking it, while snoozed; each snooze of how long,
 * with the time it wakes; and Dismiss for what it holds you on, or Done for an answer you haven't seen. Only on a worker
 * a snooze means something for: on duty, or with an answer waiting.
 * @param {Board} board @param {Card} c @param {number} now @returns {MenuEntry[]}
 */
export const waitMenu = (board, c, now) => {
  const onYou = waitsOnYouOf(board)
  const held = [...onYou.waits, ...onYou.stranded].find((w) => w.id === c.id)
  const answer = onYou.finished.find((w) => w.id === c.id)
  const snoozed = board.snoozed.some((s) => s.id === c.id)
  if (!c.onDuty && !answer && !snoozed) return []
  return [
    ...snoozeItems(board, c.id, now).map((i) =>
      i.value === WAKE ? { act: /** @type {const} */ ('wake'), icon: ICON.light, label: i.label, line: i.hint } : { act: /** @type {MenuAct} */ (`snooze:${i.value}`), icon: ICON.snooze, label: `Snooze: ${i.label.toLowerCase()}`, line: i.hint },
    ),
    ...(held ? [{ act: /** @type {const} */ ('dismiss'), icon: ICON.close, label: 'Dismiss', line: 'out of your way until it waits again' }] : answer ? [{ act: /** @type {const} */ ('dismiss'), icon: ICON.check, label: 'Done', line: 'mark its answer seen' }] : []),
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
