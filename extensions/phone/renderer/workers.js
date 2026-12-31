/**
 * The Workers screen and the gone-home list: every worker on duty by what it wants of you, each row its lamp, its last
 * tool line and how long ago it was heard; and a floor's past workers, from its archive, found by callsign, prompt,
 * answer or id. Pure: html from the board, the floor picked and the archive read.
 */
import { can } from '/lib/board.js'
import { drawnTitle, gistLineHtml, gistRepeatsHead, headName, headOf, hueOf, lampOf, pastCount, pastCrews, pastMatching } from '/lib/cards.js'
import { domId } from '/lib/morph.js'
import { huedTextHtml, floorPickHtml, ICON } from '/lib/view.js'
import { esc, plain, when } from '/lib/words.js'
import { ago } from './inbox.js'

/**
 * @import { Board, Card, Floor } from '/lib/board.js'
 * @import { PastCrew } from '/lib/cards.js'
 */

/** The groups a worker on duty falls in, in the order drawn: by its attention, a worker in trouble apart. */
const GROUPS = /** @type {const} */ ([
  ['look', 'Needs a look'],
  ['asks', 'Asks you'],
  ['working', 'Working'],
  ['done', 'Done'],
])

/** Whether a worker needs a look: its turn failed, it was stopped while on duty, or it has said nothing for a while at work. @param {Card} c */
export const needsLook = (c) => c.attention === 'broken' || c.stranded || c.stuck

/** @param {Card} c @returns {typeof GROUPS[number][0]} */
const groupOf = (c) => (needsLook(c) ? 'look' : c.attention === 'needs' ? 'asks' : c.attention === 'working' ? 'working' : 'done')

/** Workers on duty: running, or stopped and resumable. @param {Board} board */
export const onDuty = (board) => board.floors.flatMap((f) => f.cards.filter((c) => c.onDuty))

/**
 * A worker's row: its title (`headOf`) over its callsign, its floor and how long ago it was heard, then its extensions'
 * first line, the tab line, and its gist, left out while it only repeats the title. Its hue (`hueOf`) is a square before
 * its title, or before its callsign when it has none.
 * @param {Board} board @param {Card} c @param {(project: string) => string} floorHtml @param {number} unread
 */
export const workerRowHtml = (board, c, floorHtml, unread) => {
  const head = headOf(board, c)
  const hue = hueOf(board, c)
  const line = board.adds[`card:${c.id}`]?.lines?.[0]?.text
  const gist = c.tool == null ? (gistRepeatsHead(c, head) ? '' : gistLineHtml(c)) : esc(c.tool)
  return `<a class="row ${esc(lampOf(c))}" id="${domId('worker', c.id)}" href="#w/${encodeURIComponent(c.id)}"${head ? ` aria-label="${esc(headName(head, c.callsign))}"` : ''}><span class="lamp"></span><span class="main">
    ${head ? `<span class="title">${huedTextHtml(hue, drawnTitle(board, c, head))}</span>` : ''}
    <span class="top"><span class="call">${head ? esc(c.callsign) : huedTextHtml(hue, c.callsign)}</span>${floorHtml(c.project)}${unread ? `<span class="unread" aria-label="${unread} unread">${unread}</span>` : ''}<span class="age">${esc(ago(c.heardAt ?? c.enteredAt))}</span></span>
    ${line ? `<span class="line">${esc(line)}</span>` : ''}
    ${gist ? `<span class="gist">${gist}</span>` : ''}</span></a>`
}

/**
 * The head of the Workers screen: the floor shown, all of them unless one is picked, and New worker, opening the sheet
 * on that floor when it can start one there, on the only floor that can when there is one, on no floor yet otherwise.
 * @param {Floor[]} floors @param {Floor | undefined} chosen
 */
const headHtml = (floors, chosen) => {
  const pick = floors.length < 2 ? '' : floorPickHtml(chosen, 'All floors')
  const spawnable = floors.filter((f) => can(f, 'spawn'))
  const preset = chosen && can(chosen, 'spawn') ? chosen.id : spawnable.length === 1 ? spawnable[0].id : ''
  const spawn = spawnable.length ? `<button type="button" class="new-worker" data-spawn="${esc(preset)}">${ICON.plus}<span>New worker</span></button>` : ''
  return pick || spawn ? `<div class="workers-head">${pick}${spawn}</div>` : ''
}

/**
 * The Workers screen: the floor shown and New worker, the workers on duty by group, a worker gone home with an answer
 * the user hasn't seen (`board.finished`) among those done, and the way to each floor's past workers.
 * @param {Board} board @param {string} picked the floor shown, empty for all @param {(project: string) => string} floorHtml @param {(c: Card) => number} unread
 */
export const workersHtml = (board, picked, floorHtml, unread) => {
  const floors = board.floors.filter((f) => !picked || f.id === picked)
  const finished = new Set(board.finished.map((w) => w.id))
  const cards = floors.flatMap((f) => f.cards.filter((c) => c.onDuty || finished.has(c.id)))
  const groups = GROUPS.map(([g, title]) => {
    const rows = cards.filter((c) => groupOf(c) === g).sort((a, b) => (b.heardAt ?? b.enteredAt) - (a.heardAt ?? a.enteredAt))
    return rows.length ? `<h2 class="group-h">${title} <span class="count">${rows.length}</span></h2><div>${rows.map((c) => workerRowHtml(board, c, floorHtml, unread(c))).join('')}</div>` : ''
  }).join('')
  const gone = floors
    .filter((f) => pastCount(f))
    .map((f) => `<a class="row" id="${domId('gone', f.id)}" href="#g/${encodeURIComponent(f.id)}"><span class="main"><span class="top"><span class="call">${esc(f.name)}</span></span><span class="gist">its past workers, and what they showed</span></span><span class="count">${pastCount(f)}</span><span class="chev" aria-hidden="true">›</span></a>`)
    .join('')
  return `<div class="scroll" data-scroller>${headHtml(board.floors, board.floors.find((f) => f.id === picked))}${groups || '<p class="empty">No worker is on duty.</p>'}${gone ? `<h2 class="group-h">Gone home</h2><div>${gone}</div>` : ''}</div>`
}

/** What the bar says under the Workers' title. @param {Board} board */
export const workersLine = (board) => {
  const n = onDuty(board).length
  return `${n} on duty · ${board.floors.length} floor${board.floors.length === 1 ? '' : 's'}`
}

/** Crews flattened to their workers, each before its crew, with how deep it stands. @param {PastCrew[]} crews @returns {{ card: Card, depth: number }[]} */
const flat = (crews, depth = 0) => crews.flatMap(({ card, crew }) => [{ card, depth }, ...flat(crew, depth + 1)])

/** The deepest indent a row of a crew takes: hires deeper still are drawn at it, so a narrow screen keeps room for the row. */
const DEEPEST = 3

/** A row's indent under the worker it reports to. @param {number} depth */
const depthStyle = (depth) => (depth ? ` style="--depth:${Math.min(depth, DEEPEST)}"` : '')

/** A past worker's row: its lamp, callsign, when it started, and what its last conversation was about. @param {Card} c @param {number} depth */
const pastRowHtml = (c, depth) => {
  const conv = c.conversations.at(-1)
  const said = conv?.answer ?? conv?.prompt
  return `<a class="row past ${esc(c.attention)}" id="${domId('past', c.id)}" href="#w/${encodeURIComponent(c.id)}"${depthStyle(depth)}><span class="lamp"></span><span class="main"><span class="top"><span class="call">${esc(c.callsign)}</span>${
    c.shown.length ? `<span class="shown">${c.shown.length} shown</span>` : ''
  }<span class="age">${esc(when(c.startedAt))}</span></span><span class="gist">${esc(said ? plain(said) : 'no conversation')}</span></span></a>`
}

/** A worker on duty heading past workers it hired: its lamp and callsign, and that it is on duty. @param {Card} c @param {number} depth */
const hirerRowHtml = (c, depth) =>
  `<a class="row past ${esc(lampOf(c))}" id="${domId('past', c.id)}" href="#w/${encodeURIComponent(c.id)}"${depthStyle(depth)}><span class="lamp"></span><span class="main"><span class="top"><span class="call">${esc(c.callsign)}</span><span class="age">on duty</span></span></span></a>`

/**
 * A floor's past workers matching `words`, by crew, each hire indented under the worker it reports to; `archive` undefined while it is read, a string why it couldn't be.
 * @param {Floor} f @param {Card[] | string | undefined} archive @param {string[]} words
 */
export const goneRowsHtml = (f, archive, words) => {
  if (archive === undefined) return '<p class="empty">Reading the archive…</p>'
  if (typeof archive === 'string') return `<p class="empty">The archive can't be read: ${esc(archive)} <button type="button" class="act" data-archive-read>Read it again</button></p>`
  const past = flat(pastMatching(pastCrews(f, archive), words))
  return past.map(({ card, depth }) => (card.onDuty ? hirerRowHtml(card, depth) : pastRowHtml(card, depth))).join('') || `<p class="empty">${words.length ? 'No past worker matches.' : 'No worker of this floor has gone home.'}</p>`
}
