/**
 * The Workers screen and the gone-home list: every worker on duty by what it wants of you, each row its lamp, its last
 * tool line and how long ago it was heard; and a floor's past workers, from its archive, found by callsign, prompt or
 * answer. Pure: html from the board, the floor picked and the archive read.
 */
import { can } from '/lib/board.js'
import { gistLine, lampOf, pastCount, pastCrews, pastMatching } from '/lib/cards.js'
import { domId } from '/lib/morph.js'
import { ICON } from '/lib/view.js'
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
export const onDuty = (board) => board.floors.flatMap((f) => f.cards.filter((c) => c.live || c.onDuty))

/** A worker's row. @param {Card} c @param {(project: string) => string} floorHtml @param {number} unread */
export const workerRowHtml = (c, floorHtml, unread) =>
  `<a class="row ${esc(lampOf(c))}" id="${domId('worker', c.id)}" href="#w/${encodeURIComponent(c.id)}"><span class="lamp"></span><span class="main">
    <span class="top"><span class="call">${esc(c.callsign)}</span>${floorHtml(c.project)}${unread ? `<span class="unread" aria-label="${unread} unread">${unread}</span>` : ''}<span class="age">${esc(ago(c.heardAt ?? c.enteredAt))}</span></span>
    <span class="gist">${esc(c.tool ?? gistLine(c))}</span></span></a>`

/** @param {Floor[]} floors @param {string} picked */
const chipsHtml = (floors, picked) =>
  floors.length < 2
    ? ''
    : `<nav class="chips" aria-label="Floor">${[['', 'All floors'], ...floors.map((f) => [f.id, f.name])]
        .map(([id, name]) => `<button type="button" data-floor="${esc(id)}" aria-pressed="${id === picked}">${esc(name)}</button>`)
        .join('')}</nav>`

/** A ➕ per floor shown that can start a worker, each opening the new-worker sheet on it. @param {Floor[]} floors */
const spawnsHtml = (floors) => {
  const open = floors.filter((f) => can(f, 'spawn'))
  return open.length
    ? `<nav class="spawns" aria-label="New worker"><span class="lbl">New worker</span>${open
        .map((f) => `<button type="button" data-spawn="${esc(f.id)}" style="${f.color ? `--p:${esc(f.color)}` : ''}" aria-label="New worker on ${esc(f.name)}">${ICON.plus}<span>${esc(f.name)}</span></button>`)
        .join('')}</nav>`
    : ''
}

/**
 * The Workers screen: the floor chips, a ➕ per floor for a new worker, the workers on duty by group, and the way to each floor's past workers.
 * @param {Board} board @param {string} picked the floor shown, empty for all @param {(project: string) => string} floorHtml @param {(c: Card) => number} unread
 */
export const workersHtml = (board, picked, floorHtml, unread) => {
  const floors = board.floors.filter((f) => !picked || f.id === picked)
  const cards = floors.flatMap((f) => f.cards.filter((c) => c.live || c.onDuty))
  const groups = GROUPS.map(([g, title]) => {
    const rows = cards.filter((c) => groupOf(c) === g).sort((a, b) => (b.heardAt ?? b.enteredAt) - (a.heardAt ?? a.enteredAt))
    return rows.length ? `<h2 class="group-h">${title} <span class="count">${rows.length}</span></h2><div>${rows.map((c) => workerRowHtml(c, floorHtml, unread(c))).join('')}</div>` : ''
  }).join('')
  const gone = floors
    .filter((f) => pastCount(f))
    .map((f) => `<a class="row" id="${domId('gone', f.id)}" href="#g/${encodeURIComponent(f.id)}"><span class="main"><span class="top"><span class="call">${esc(f.name)}</span></span><span class="gist">its past workers, and what they showed</span></span><span class="count">${pastCount(f)}</span><span class="chev" aria-hidden="true">›</span></a>`)
    .join('')
  return `<div class="scroll" data-scroller>${chipsHtml(board.floors, picked)}${spawnsHtml(floors)}${groups || '<p class="empty">No worker is on duty.</p>'}${gone ? `<h2 class="group-h">Gone home</h2><div>${gone}</div>` : ''}</div>`
}

/** What the bar says under the Workers' title. @param {Board} board */
export const workersLine = (board) => {
  const n = onDuty(board).length
  return `${n} on duty · ${board.floors.length} floor${board.floors.length === 1 ? '' : 's'}`
}

/** Crews flattened to their workers, each before its crew. @param {PastCrew[]} crews @returns {Card[]} */
const flat = (crews) => crews.flatMap(({ card, crew }) => [card, ...flat(crew)])

/** A past worker's row: its lamp, callsign, when it started, and what its last conversation was about. @param {Card} c */
const pastRowHtml = (c) => {
  const conv = c.conversations.at(-1)
  const said = conv?.answer ?? conv?.prompt
  return `<a class="row ${esc(c.attention)}" id="${domId('past', c.id)}" href="#w/${encodeURIComponent(c.id)}"><span class="lamp"></span><span class="main"><span class="top"><span class="call">${esc(c.callsign)}</span>${
    c.shown.length ? `<span class="shown">${c.shown.length} shown</span>` : ''
  }<span class="age">${esc(when(c.startedAt))}</span></span><span class="gist">${esc(said ? plain(said) : 'no conversation')}</span></span></a>`
}

/**
 * A floor's past workers matching `words`, by crew; `archive` undefined while it is read, a string why it couldn't be.
 * @param {Floor} f @param {Card[] | string | undefined} archive @param {string[]} words
 */
export const goneRowsHtml = (f, archive, words) => {
  if (archive === undefined) return '<p class="empty">Reading the archive…</p>'
  if (typeof archive === 'string') return `<p class="empty">The archive can't be read: ${esc(archive)} <button type="button" class="act" data-archive-read>Read it again</button></p>`
  const past = flat(pastMatching(pastCrews(f, archive), words))
  return past.map(pastRowHtml).join('') || `<p class="empty">${words.length ? 'No past worker matches.' : 'No worker of this floor has gone home.'}</p>`
}
