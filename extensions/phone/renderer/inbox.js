/**
 * The Inbox screen: what needs the user first, as cards, each answered in place only where one tap answers it (a
 * permission that writes nothing, Claude's trust screen); anything more opens the ask sheet. Then the news, one row
 * each, with Done. Pure: html from the board and the Inbox the `inbox` extension derives.
 */
import { answerKind } from '/lib/answer.js'
import { lampOf } from '/lib/cards.js'
import { actionWords } from '/lib/layout.js'
import { domId } from '/lib/morph.js'
import { esc, span } from '/lib/words.js'

/**
 * @import { Board, Card, Wait } from '/lib/board.js'
 * @import { BoardAsk } from '/lib/extension.js'
 * @import { InboxItem } from '/x/inbox/inbox.js'
 */

/**
 * What the screen reads besides the board: a worker by id, a floor's name and colour as html, the hash of the screen a
 * subject opens on (undefined where the phone has none), a shown document's title, and the waits an answer is on its way for.
 * @typedef {{ card: (id: string) => Card | undefined, floorHtml: (project: string) => string, hrefOf: (subject: string) => string | undefined, shownTitle: (subject: string) => string | undefined, sending: Set<string> }} InboxDeps
 */

/** A worker's terminal, as the phone names it: it shows none. */
export const TERMINAL = 'its terminal on the computer'

/** @param {number} n @param {string} one */
const counted = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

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
const linesSaid = (writes) => ('lines' in writes ? `+${writes.lines} lines` : `${counted(writes.edits, 'edit')} · +${writes.new} −${writes.old}`)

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

/** The head of a card about a worker: its lamp, callsign, floor and how long ago. @param {Card} c @param {number} at @param {string} why */
const workerHead = (c, at, why) =>
  `<a class="head" href="#w/${encodeURIComponent(c.id)}"><span class="lamp"></span><span class="call">${esc(c.callsign)}</span><span class="floors"></span><span class="age">${esc(ago(at))}</span></a><p class="why">${esc(why)}</p>`

/**
 * A message pending for the user: who wrote it, its words, and Done, which acknowledges it. Its author's name opens
 * their worker, where they have one.
 * @param {Extract<InboxItem, { t: 'mail' }>} item @param {InboxDeps} deps
 */
const mailHtml = (item, deps) => {
  const c = item.subject.startsWith('card:') ? deps.card(item.subject.slice('card:'.length)) : undefined
  const who = `<span class="call">${esc(item.author)}</span>${c ? deps.floorHtml(c.project) : ''}<span class="age">${esc(ago(item.at))}</span>`
  const head = c ? `<a class="head" href="#w/${encodeURIComponent(c.id)}"><span class="lamp"></span>${who}</a>` : `<span class="head">${who}</span>`
  return `<article class="need mail${c ? ` ${esc(lampOf(c))}` : ''}" id="${domId('need', item.key)}">${head}<p class="why">wrote to you · m${item.m}</p><p class="what">${esc(item.text)}</p><div class="acts">${btn(`data-done="${esc(item.key)}"`, 'Done', 'wide')}</div></article>`
}

/** @param {InboxItem} item @param {Board} board @param {InboxDeps} deps */
const needHtml = (item, board, deps) => {
  if (item.t === 'offer') {
    const ask = /** @type {BoardAsk | undefined} */ (board.asks.find((a) => a.key === item.key))
    if (!ask) return ''
    const acts = ask.actions.map((a, n) => { const words = actionWords(board, a); return btn(`data-offer="${esc(ask.key)}" data-n="${n}"`, words.label, words.destructive ? 'deny' : '') }).join('')
    return `<article class="need offer" id="${domId('need', item.key)}"><p class="why">${esc(ask.title)}</p>${ask.hint ? `<p class="what">${esc(ask.hint)}</p>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</article>`
  }
  if (item.t === 'mail') return mailHtml(item, deps)
  const c = deps.card(item.subject.slice('card:'.length))
  if (!c) return ''
  const head = (/** @type {string} */ why) => workerHead(c, item.at, why).replace('<span class="floors"></span>', deps.floorHtml(c.project))
  const open = `<article class="need ${esc(lampOf(c))}" id="${domId('need', item.key)}">`
  if (item.t === 'failed') {
    const said = c.broken?.message ?? c.failure
    return `${open}${head('failed')}${said ? `<p class="what">${esc(said)}</p>` : ''}</article>`
  }
  if (item.t === 'stranded') {
    const how = c.actions.some((a) => a.verb === 'carry-on') ? 'carry-on' : 'resume'
    return `${open}${head(c.cutOff ? 'stopped mid-turn' : 'stopped while on duty')}<div class="acts">${btn(`data-revive="${esc(c.id)}" data-verb="${how}"`, how === 'carry-on' ? 'Carry on' : 'Resume', 'wide')}</div></article>`
  }
  const w = board.waiting.find((w) => w.key === item.key)
  return `${open}${head(whyOf(c, w))}${askBody(c, w, deps)}</article>`
}

/** A row of news: what it is, where it opens, and Done. @param {InboxItem} item @param {InboxDeps} deps */
const newsHtml = (item, deps) => {
  const card = item.subject.startsWith('card:') ? deps.card(item.subject.slice('card:'.length)) : undefined
  const by = item.t === 'shown' ? deps.card(item.subject.slice('shown:'.length).split('/')[0]) : card
  const title =
    item.t === 'answer' ? `${card?.callsign ?? 'A worker'} answered` : item.t === 'shown' ? (deps.shownTitle(item.subject) ?? 'A document') : item.t === 'note' ? `Review note ${item.n}` : item.key
  const line =
    item.t === 'answer' ? (item.unread > 1 ? `${item.unread} turns you haven't read` : "a turn you haven't read") : item.t === 'shown' ? `shown by ${by?.callsign ?? 'a worker'}` : item.t === 'note' ? `from ${item.author}` : ''
  const href = deps.hrefOf(item.subject)
  const main = `<span class="main"><span class="top"><span class="call">${esc(title)}</span>${by ? deps.floorHtml(by.project) : ''}<span class="age">${esc(ago(item.at))}</span></span><span class="gist">${esc(line)}</span></span>`
  return `<div class="news ${item.t}" id="${domId('news', item.key)}">${href === undefined ? `<span class="row">${main}</span>` : `<a class="row" href="${esc(href)}">${main}</a>`}<button type="button" class="done" data-done="${esc(item.key)}" aria-label="Done">✓</button></div>`
}

/** The Inbox screen. @param {Board} board @param {InboxItem[]} items @param {(item: InboxItem) => boolean} needs @param {InboxDeps} deps */
export const inboxHtml = (board, items, needs, deps) => {
  const [need, news] = [items.filter(needs), items.filter((i) => !needs(i))]
  const needHtmls = need.map((i) => needHtml(i, board, deps)).filter(Boolean)
  return `<div class="scroll" data-scroller>${
    needHtmls.length ? `<h2 class="group-h">Needs you <span class="count">${needHtmls.length}</span></h2><div class="need-cards">${needHtmls.join('')}</div>` : ''
  }${news.length ? `<div class="group-head"><h2 class="group-h">New <span class="count">${news.length}</span></h2><button type="button" class="clear" data-clear-news>Clear all</button></div><div>${news.map((i) => newsHtml(i, deps)).join('')}</div>` : ''}${
    needHtmls.length || news.length ? '' : '<p class="empty">Nothing waits on you, and nothing is new.</p>'
  }</div>`
}

/**
 * What Clear all asks before it clears `news`: it can't be undone, a worker's mark never going back.
 * @param {InboxItem[]} news
 */
export const clearAsk = (news) => {
  const notes = news.filter((i) => i.t === 'note').length
  return `Clear ${counted(news.length, 'new item')}?\n\nEvery worker is marked seen up to its turns, with what it showed${notes ? `, and ${notes === 1 ? 'the review note is' : `the ${notes} review notes are`} marked done` : ''}, on every device. What needs you stays.`
}

/** What the bar says under the Inbox's title. @param {InboxItem[]} items @param {(item: InboxItem) => boolean} needs */
export const inboxLine = (items, needs) => {
  const n = items.filter(needs).length
  return `${n} need${n === 1 ? 's' : ''} you · ${items.length - n} new`
}
