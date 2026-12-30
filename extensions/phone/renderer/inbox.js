/**
 * What needs the user on the Inbox screen, as cards: a worker's ask or failure, an extension's offer, a worker stranded
 * on duty. Each is answered in place only where one tap answers it (a permission that writes nothing, Claude's trust
 * screen, an offer's choice); anything more opens the ask sheet. Pure: html from the board and the Inbox the `inbox`
 * extension derives.
 */
import { answerKind } from '/lib/answer.js'
import { drawnTitle, headName, headOf, lampOf, snoozeSaid } from '/lib/cards.js'
import { ICON } from '/lib/view.js'
import { actionWords } from '/lib/layout.js'
import { domId } from '/lib/morph.js'
import { esc, plural, span } from '/lib/words.js'

/**
 * @import { Board, Card, Wait } from '/lib/board.js'
 * @import { BoardAsk } from '/lib/extension.js'
 * @import { InboxItem } from '/x/inbox/inbox.js'
 */

/**
 * What the cards read besides the board: a worker by id, a floor's name and colour as html, and the waits an answer is
 * on its way for.
 * @typedef {{ card: (id: string) => Card | undefined, floorHtml: (project: string) => string, sending: Set<string> }} InboxDeps
 */

/** A worker's terminal, as the phone names it: it shows none. */
export const TERMINAL = 'its terminal on the computer'

/** How long ago `at` was, as a row says it. @param {number} at */
export const ago = (at) => {
  const ms = Date.now() - at
  return ms < 60_000 ? 'now' : span(ms)
}

/** Why a worker waits on you, in a few words: what its wait asks, a permission by the tool it asks to run. @param {Card} c @param {Wait | undefined} w */
export const whyOf = (c, w) => {
  const kind = answerKind(c, w)
  const ask = w?.asked
  if (c.blocked === 'login') return "held by Claude's sign-in"
  if (kind === 'trust') return "held by Claude's trust screen"
  if (kind === 'question') return ask?.t === 'question' && ask.questions.length > 1 ? `asks ${ask.questions.length} questions` : 'asks a question'
  if (kind === 'plan') return 'wants its plan approved'
  if (kind === 'permission' && ask?.t === 'permission') return ask.writes ? `asks to edit ${ask.writes.path.split('/').pop()}` : `asks to run ${ask.tool}`
  return 'asks you'
}

/** What a permission writes, by its lines. @param {import('/lib/board.js').WritesLines} writes */
const linesSaid = (writes) => ('lines' in writes ? `+${writes.lines} lines` : `${plural(writes.edits, 'edit')} · +${writes.new} −${writes.old}`)

/** @param {string} attrs @param {string} label @param {string} [cls] */
const btn = (attrs, label, cls = '') => `<button type="button" class="act ${cls}" ${attrs}>${esc(label)}</button>`

/** The body of a worker's ask card: what it asks, and the one-tap answer or the way into the sheet. @param {Card} c @param {Wait | undefined} w @param {InboxDeps} deps */
const askBody = (c, w, deps) => {
  const kind = answerKind(c, w)
  const off = w && deps.sending.has(w.key) ? ' disabled' : ''
  const id = esc(c.id)
  const open = (/** @type {string} */ label) => `<div class="acts">${btn(`data-ask="${id}"`, label, 'wide')}</div>`
  if (kind === 'trust') return `<p class="what">Trust the files in ${esc(c.cwd.split('/').pop() ?? c.cwd)}? In a git repository this trusts all of it, and its settings can run commands.</p><div class="acts">${btn(`data-row-answer="trust" data-card="${id}"${off}`, 'Yes, I trust it', 'primary wide')}</div>`
  if (c.blocked === 'login') return `<p class="what">Claude needs a sign-in on the computer the tower runs on.</p>`
  if (!kind) return `<p class="what">It asks in a way the phone can't answer: answer it in ${TERMINAL}.</p>`
  const ask = /** @type {NonNullable<Wait['asked']>} */ (w?.asked)
  if (ask.t === 'question') {
    const first = ask.questions[0]
    return `<p class="what">${esc(first?.text ?? '')}</p>${open(ask.questions.length > 1 ? `Answer ${ask.questions.length} questions` : 'Answer')}`
  }
  if (ask.t === 'plan') return `<p class="what">${esc(ask.plan.split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean) ?? '')}</p>${open('Read the plan')}`
  if (ask.writes) return `<p class="code">${esc(ask.writes.path)} · ${esc(linesSaid(ask.writes))}</p>${open('Review the change')}`
  return `${ask.description ? `<p class="what">${esc(ask.description)}</p>` : ''}<pre class="code">${esc(ask.touches.value)}</pre><div class="acts pair">${btn(`data-row-answer="deny" data-card="${id}"${off}`, 'Deny', 'deny')}${btn(`data-row-answer="allow" data-card="${id}"${off}`, 'Allow', 'primary')}</div>`
}

/**
 * The head of a card about a worker: its title (`headOf`) over its lamp, callsign, floor and how long ago.
 * @param {Board} board @param {Card} c @param {number} at @param {string} why
 */
const workerHead = (board, c, at, why) => {
  const title = headOf(board, c)
  return `<a class="head${title ? ' titled' : ''}" href="#w/${encodeURIComponent(c.id)}"${title ? ` aria-label="${esc(headName(title, c.callsign))}"` : ''}>${title ? `<span class="title">${esc(drawnTitle(board, c, title))}</span>` : ''}<span class="lamp"></span><span class="call">${esc(c.callsign)}</span><span class="floors"></span><span class="age">${esc(ago(at))}</span></a><p class="why">${esc(why)}</p>`
}

/** A worker card's ⋯: its sheet, which snoozes it, dismisses what it holds you on, and the rest the worker offers. @param {Card} c */
const moreHtml = (c) => `<button class="more card-more" type="button" data-menu="${esc(c.id)}" aria-label="More on ${esc(c.callsign)}">${ICON.more}</button>`

/** @param {InboxItem} item @param {Board} board @param {InboxDeps} deps */
const needHtml = (item, board, deps) => {
  if (item.t === 'offer') {
    const ask = /** @type {BoardAsk | undefined} */ (board.asks.find((a) => a.key === item.key))
    if (!ask) return ''
    const acts = ask.actions.map((a, n) => { const words = actionWords(board, a); return btn(`data-offer="${esc(ask.key)}" data-n="${n}"`, words.label, words.destructive ? 'deny' : '') }).join('')
    return `<article class="need offer" id="${domId('need', item.key)}"><p class="why">${esc(ask.title)}</p>${ask.hint ? `<p class="what">${esc(ask.hint)}</p>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</article>`
  }
  const c = deps.card(item.subject.slice('card:'.length))
  if (!c) return ''
  const head = (/** @type {string} */ why) => workerHead(board, c, item.at, why).replace('<span class="floors"></span>', deps.floorHtml(c.project))
  const open = `<article class="need ${esc(lampOf(c))}" id="${domId('need', item.key)}">${moreHtml(c)}`
  if (item.t === 'failed') {
    const said = c.broken?.message ?? c.failure
    return `${open}${head('failed')}${said ? `<p class="what">${esc(said)}</p>` : ''}</article>`
  }
  if (item.t === 'stranded') {
    const how = c.actions.some((a) => a.verb === 'carry-on') ? 'carry-on' : 'resume'
    return `${open}${head(c.cutOff ? 'stopped before finishing its reply' : 'stopped before going home')}<div class="acts">${btn(`data-revive="${esc(c.id)}" data-verb="${how}"`, how === 'carry-on' ? 'Carry on' : 'Resume', 'wide')}</div></article>`
  }
  const w = board.waiting.find((w) => w.key === item.key)
  return `${open}${head(whyOf(c, w))}${askBody(c, w, deps)}</article>`
}

/**
 * The cards of what needs the user, under their heading; nothing when nothing does.
 * @param {Board} board @param {InboxItem[]} needs @param {InboxDeps} deps
 */
export const needsHtml = (board, needs, deps) => {
  const cards = needs.map((i) => needHtml(i, board, deps)).filter(Boolean)
  return cards.length ? `<h2 class="group-h">Needs you <span class="count">${cards.length}</span></h2><div class="need-cards">${cards.join('')}</div>` : ''
}

/**
 * The workers snoozed, folded under their heading, each with when it wakes and its ⋯, whose sheet wakes it; nothing
 * while nobody is snoozed.
 * @param {Board} board @param {InboxDeps} deps @param {number} now @param {boolean} open whether the viewer opened the fold
 */
export const snoozedHtml = (board, deps, now, open) => {
  const rows = board.snoozed.flatMap((s) => {
    const c = deps.card(s.id)
    if (!c) return []
    const title = headOf(board, c)
    return [`<li class="snoozed-row" id="${domId('snoozed', c.id)}"><a href="#w/${encodeURIComponent(c.id)}"><span class="call">${esc(title ? drawnTitle(board, c, title) : c.callsign)}</span>${title ? `<span class="who">${esc(c.callsign)}</span>` : ''}<span class="until">${esc(snoozeSaid(s, now))}</span></a>${moreHtml(c)}</li>`]
  })
  return rows.length ? `<details class="snoozed"${open ? ' open' : ''}><summary class="group-h">Snoozed <span class="count">${rows.length}</span></summary><ul>${rows.join('')}</ul></details>` : ''
}

/** What the bar says under the Inbox's title: how many things need the user, and how many messages wait on them. @param {number} needs @param {number} messages */
export const inboxLine = (needs, messages) => `${needs} need${needs === 1 ? 's' : ''} you · ${plural(messages, 'message')}`
