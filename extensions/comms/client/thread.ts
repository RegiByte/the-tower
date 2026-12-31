import { attachedHtml, attachmentCss } from './posted.ts'
import { type Board, type Card, cardSubject, subjectAt, workerCardOf } from '/lib/board.js'
import { badgeHtml, optedBadges } from '/lib/layout.js'
import { lampOf } from '/lib/cards.js'
import { popoverButtonHtml } from '/lib/elements.js'
import { ICON, labelledSubjects, linkReferences, linkSubjects, linksIn, referenceCss, type RefLinks, runtimeIcon, sourcesHtml, subjectLabelHtml } from '/lib/view.js'
import { markdownLined, markdownMentionsLined } from '/lib/markdown.js'
import { esc } from '/lib/words.js'
import { type Label, type MessageView, type Party, USER, clockOf, mentionedIn } from './model.ts'

/**
 * How Messages draws a message and a thread's replies, published so any view that shows messages draws them as
 * Messages does: a reply to a reply sits under its parent, one level deep, and a settled message folds to one line
 * that opens to the whole of it. The drawing is pure: the host keeps which folds are open and answers each press on
 * what it draws (`data-worker`, `data-subject-ref`, `data-label-m`, `data-label-subject`, `data-copy-id`,
 * `data-unfold`). Its rules are `MESSAGE_CSS`, nested under the host's own scope. The comms extension's client, served
 * at `/x/comms/thread.js`.
 * @since 1.%NEXT:comms%
 */

/** The rules a host nests under its own scope (`:where([data-view="…"]) { … }`) to draw messages as Messages does. */
export const MESSAGE_CSS = `
  ${referenceCss}
  & .act { display: inline-flex; align-items: center; gap: var(--sp-xs); min-height: 28px; padding: 0 var(--sp-m); border: 0; border-radius: var(--radius-control);
    background: none; color: var(--muted); font: var(--fs-m)/1 var(--ui); white-space: nowrap; cursor: pointer; }
  & .act:hover { background: var(--hover); color: var(--ink); }
  & a.act, & .replies a { text-decoration: none; }
  & .act:focus-visible, & .msg:focus-visible, & .replies a:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .act .icon { width: 14px; height: 14px; }
  & .msgs { flex: 1; min-height: 0; overflow: auto; padding: var(--sp-s) 0 var(--sp-l); }
  & .day { position: relative; display: flex; justify-content: center; margin: var(--sp-l) 0 var(--sp-xs); }
  & .msgs:has(> .day-group) { padding-top: 0; }
  & .day-group { display: flow-root; }
  & .day-group > .day:first-child { position: sticky; top: 0; z-index: 2; margin: 0; padding-block: var(--sp-xs); background: var(--panel); }
  & .day::before { content: ''; position: absolute; inset: 50% 0 auto; border-top: 1px solid var(--line); }
  & .day span { position: relative; padding: 1px var(--sp-l); border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--panel);
    font-size: var(--fs-s); font-weight: 700; color: var(--muted); }
  & .msg { position: relative; display: grid; grid-template-columns: 36px minmax(0, 1fr); column-gap: var(--sp-m); padding: var(--sp-s) var(--sp-xl); }
  & .msg.cont { padding-top: 0; }
  & .msg:hover { background: color-mix(in oklab, var(--hover) 70%, transparent); }
  & .msg.open { background: var(--hover); }
  & .msg { --arrived: color-mix(in oklab, var(--accent) 24%, transparent); }
  & .msg.sending { opacity: 0.6; }
  & .msg.sending .num { visibility: hidden; }
  & .unread-mark { display: inline-block; align-self: center; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); opacity: .45; flex: none; }
  & .gutter { display: flex; justify-content: flex-end; align-items: center; height: 1.5em; padding-right: var(--sp-xs); }
  & .msg-acts { position: absolute; top: var(--sp-2xs); right: var(--sp-xl); display: flex; align-items: center; gap: var(--sp-2xs);
    padding: 1px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel);
    opacity: 0; pointer-events: none; z-index: 1; }
  & .msg.cont .msg-acts { top: calc(-1 * var(--sp-l)); }
  & .msg-acts .act { min-height: 22px; padding: 0 var(--sp-s); font-size: var(--fs-s); }
  & .msg:is(:hover, :focus-within, .open) .msg-acts, & .msg-acts:has([aria-expanded="true"]) { opacity: 1; pointer-events: auto; }
  & .msg-acts .icon-btn { min-width: 22px; min-height: 22px; }
  & .touch-acts { display: none; }
  @media (hover: none) {
    & .msg:has(.touch-acts) { padding-inline-end: calc(var(--sp-s) + 40px); }
    & .msg-acts { display: none; }
    & .touch-acts { display: block; position: absolute; top: 0; right: var(--sp-s); }
  }
  & :is(.msg-acts, .reacts) .icon-btn[aria-expanded="true"] { background: var(--selected-fill); color: var(--ink); }
  & .av { cursor: pointer; }
  & .av.sm { width: 22px; height: 22px; padding: 0; cursor: default; }
  & .av.sm .icon { width: 13px; height: 13px; }
  & .meta { display: flex; align-items: baseline; gap: var(--sp-m); line-height: 1.3; min-width: 0; }
  & .meta:has(.badge) { flex-wrap: wrap; row-gap: var(--sp-2xs); }
  & .meta :is(.who, .when) { white-space: nowrap; }
  & .meta .badge { align-self: center; }
  & .labels { display: inline-flex; flex-wrap: wrap; gap: var(--sp-2xs) var(--sp-xs); align-self: center; min-width: 0; }
  & .labels .word { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  & .labels .badge { max-width: 100%; }
  & .msg:has(.msg-acts) .meta:has(.labels) { padding-right: calc(var(--sp-xl) + 7em); }
  & .detail .msg:has(.msg-acts) .meta:has(.labels) { padding-right: calc(var(--sp-xl) + 3.5em); }
  @media (hover: none) { & :is(.comms, .detail) .msg:has(.msg-acts) .meta:has(.labels) { padding-right: 0; } }
  & button.badge { background: none; font-family: inherit; cursor: pointer; }
  & button.badge:hover { background: color-mix(in oklab, var(--c) 12%, transparent); }
  & .badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  & .who { padding: 0; border: 0; background: none; color: var(--ink); font: 700 var(--fs-l)/1.3 var(--ui); cursor: pointer; }
  & .who:hover { text-decoration: underline; }
  & .when { color: var(--faint); font-size: var(--fs-s); font-variant-numeric: tabular-nums; }
  & .msg-acts .num { padding: 0 var(--sp-xs); font: var(--fs-xs)/1 var(--mono); }
  & .num:hover { text-decoration: underline; }
  & .msg-copy { position: relative; }
  & .msg-copy .tower-copy-status {
    inset-inline-end: calc(100% + var(--sp-xs)); top: 50%; transform: translateY(-50%);
  }
  & .text { min-width: 0; overflow-wrap: anywhere; }
  & .text > :first-child { margin-top: 0; } & .text > :last-child { margin-bottom: 0; }
  & .text details { margin: var(--sp-s) 0 2px; }
  & .text details + p { margin-top: 0; }
  & .text summary { display: flex; align-items: center; gap: var(--sp-xs); cursor: pointer; color: var(--muted);
    font-size: var(--fs-s); border-radius: var(--radius-control); padding: 1px 2px; }
  & .text summary::-webkit-details-marker { display: none; }
  & .text summary .icon { width: 11px; height: 11px; flex: none; }
  & .text details:not([open]) summary .icon { transform: rotate(-90deg); }
  & .text summary:is(:hover, :focus-visible) { color: var(--ink); }
  & .text summary:focus-visible { outline: 2px solid var(--accent); }
  & .text details blockquote { margin: var(--sp-xs) 0 var(--sp-xs) var(--sp-l); padding-left: var(--sp-m); }
  & .text details blockquote p { margin: 0; }
  ${attachmentCss}
  & .item .text button.shot { width: 96px; height: 64px; }
  & .reacts { display: flex; flex-wrap: wrap; gap: var(--sp-xs); margin-top: var(--sp-xs); }
  & .reacts .icon-btn { min-width: 24px; min-height: 24px; }
  & .react { display: inline-flex; align-items: center; gap: var(--sp-xs); height: 24px; padding: 0 var(--sp-m); border: 0; border-radius: var(--radius-pill);
    background: var(--panel-2); color: var(--muted); font: var(--fs-s)/1 var(--ui); cursor: pointer; }
  & .react.mine { background: color-mix(in oklab, var(--accent) 14%, var(--panel)); color: var(--ink); box-shadow: inset 0 0 0 1px var(--accent); }
  & .replies { display: flex; align-items: center; gap: var(--sp-xs); margin-top: var(--sp-xs); font-size: var(--fs-m); }
  & .replies a { padding: 0 0 0 var(--sp-xs); color: var(--accent); font: 700 var(--fs-m)/1.4 var(--ui); }
  & .replies a:hover { text-decoration: underline; }
  & .replies span { color: var(--faint); }
  & .nest { margin-inline: calc(var(--sp-xl) + 18px) var(--sp-xl); padding-inline-start: var(--sp-xs); border-inline-start: 2px solid var(--line); }
  & .nest .msg { padding-inline: var(--sp-m) var(--sp-l); }
  & .nest .msg-acts { right: var(--sp-l); }
  & .nest .fold-line { padding-inline: var(--sp-m) var(--sp-l); }
  & .fold-line { display: flex; align-items: center; gap: var(--sp-s); width: 100%; min-height: var(--control); padding: var(--sp-2xs) var(--sp-xl); border: 0; background: none;
    color: var(--muted); font: var(--fs-m)/1.3 var(--ui); text-align: start; cursor: pointer; }
  & .fold-line:hover { background: color-mix(in oklab, var(--hover) 70%, transparent); color: var(--ink); }
  & .fold-line:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .fold-line > .icon { width: 14px; height: 14px; flex: none; }
  & .fold-line .first { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  & .fold-line .settled { flex: none; color: var(--faint); font-size: var(--fs-s); }
  & .fold-line .badge { flex: none; }
  @media (pointer: coarse) { & .fold-line { min-height: 44px; } }
`

/** A message's parts beside its words: what goes under it, a class, its actions, a muted unread mark, and marks drawn before its labels. */
export type MessageParts = { under?: string; cls?: string; actions?: Acts; unread?: boolean; marks?: string }

/** The label that settles a message: anyone may set it, and Messages folds what has it. */
const RESOLVED = 'resolved'

/**
 * Why a message drawn folded is settled, in words after its first line (`resolved by m12`), and the marks drawn before
 * that line, which say what it was (a finding's word).
 */
export type Fold = { settled: string; marks?: string }

/** A message's fold when it holds the label `resolved`: by the message its label points at, else by who set it. */
export const resolvedFold = (m: MessageView): Fold | undefined => {
  const l = m.labels?.find((l) => l.word === RESOLVED)
  if (!l) return undefined
  return { settled: `resolved by ${l.ref?.t === 'message' ? `m${l.ref.m}` : l.by.w === USER ? 'you' : l.by.name}` }
}

/** A settled message as one line: its marks, its first words and why it is settled; pressing it opens the whole message in its place. */
const foldedHtml = (m: MessageView, fold: Fold) => {
  const first = m.text.split('\n').find((l) => l.trim()) ?? ''
  return `<div class="folded" data-row="${m.n}"><button type="button" class="fold-line" data-unfold="${m.n}" aria-expanded="false" aria-label="${esc(`m${m.n} by ${m.author.w === USER ? 'you' : m.author.name}, ${fold.settled}: show it`)}">${ICON.check}${fold.marks ?? ''}<span class="first">${esc(first.replace(/[*_`#>]/g, ''))}</span><span class="settled">${esc(fold.settled)}</span></button></div>`
}

/**
 * How a host draws a thread's replies: `one` draws a message whole, `top` when it starts a run; `sameRun` says whether
 * a message goes on the run of the one before it; `foldOf` says why a message is settled, to draw it folded unless the
 * reader opened it (`opened`).
 */
export type RepliesDraw = {
  one: (m: MessageView, top: boolean) => string
  sameRun: (before: MessageView, m: MessageView) => boolean
  foldOf: (m: MessageView) => Fold | undefined
  /** A reply a folded message must not hide: its nest is drawn under the folded line while it holds one. */
  keeps: (m: MessageView) => boolean
  opened: ReadonlySet<number>
}

/**
 * A thread's replies as drawn, oldest first, each with the replies it holds under it: a reply to the root, or to none,
 * leads; a reply to a reply sits under the reply that leads its chain, in order, one level deep. A folded message
 * holds its replies folded with it, unless one is a reply the host keeps in sight. A lead drawn after another's nest starts its own run, its author named again.
 */
export const repliesHtml = (root: number, replies: readonly MessageView[], draw: RepliesDraw): { m: MessageView; html: string }[] => {
  const byN = new Map(replies.map((m) => [m.n, m]))
  const leadOf = (m: MessageView): number => {
    let at = m
    while (at.re !== undefined && at.re !== root && byN.has(at.re)) at = byN.get(at.re)!
    return at.n
  }
  const under = Map.groupBy(replies.filter((m) => leadOf(m) !== m.n), leadOf)
  const drawn = (m: MessageView, before: MessageView | undefined) => {
    const fold = draw.opened.has(m.n) ? undefined : draw.foldOf(m)
    return fold ? foldedHtml(m, fold) : draw.one(m, !before || !draw.sameRun(before, m))
  }
  const leads = replies.filter((m) => leadOf(m) === m.n)
  const nests = leads.map((m) => {
    const held = under.get(m.n) ?? []
    const folded = !draw.opened.has(m.n) && draw.foldOf(m) !== undefined
    return held.length && (!folded || held.some(draw.keeps)) ? `<div class="nest">${held.map((r, j) => drawn(r, held[j - 1])).join('')}</div>` : ''
  })
  return leads.map((m, i) => ({ m, html: drawn(m, nests[i - 1] ? undefined : leads[i - 1]) + nests[i] }))
}

const PERSON = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.8"/><path d="M2.5 14c.6-2.9 2.8-4.3 5.5-4.3s4.9 1.4 5.5 4.3"/></svg>'

export const ringOf = (board: Board, card: Card | undefined) => {
  if (!card?.onDuty || card.context === undefined) return { cls: '', style: '' }
  const budget = board.floors.find((floor) => floor.id === card.project)?.context?.budget
  const over = budget !== undefined && card.context > budget
  return { cls: over ? ' ring over' : ' ring', style: `--ctx:${card.context}${over ? `;--budget:${budget}` : ''}` }
}

/**
 * The runtime whose mark is the face of `w`: its card's, none for the user, an extension, or a worker the board no
 * longer holds a card of, whose face is a shell.
 */
export const faceRuntimeOf = (board: Board, w: string) => (w === USER || w.startsWith('x:') ? undefined : workerCardOf(board, w)?.runtime)

const faceOf = (board: Board, w: string) => {
  if (w === USER) return PERSON
  if (w.startsWith('x:')) return ICON.collection
  const runtime = faceRuntimeOf(board, w)
  return runtime === undefined ? ICON.shell : runtimeIcon(runtime)
}

/** The class of the lamp on an avatar of the worker `w`, none while the board has no card of it. */
export const lampClassOf = (card: Card | undefined) => card && `lamp ${lampOf(card)}`

/** What an avatar of the worker `w` holds: its face and its lamp. */
export const avatarInnerHtml = (board: Board, w: string, lamp: string | undefined) => {
  return `${faceOf(board, w)}${lamp ? `<span class="${lamp}"></span>` : ''}`
}

/** Whether a party is a worker, whose name opens its card: not the user, nor an extension. */
const isWorker = (p: Party) => p.w !== USER && !p.w.startsWith('x:')

/**
 * The page's button naming `p`, opening the card `who` (`<tower-worker-card>`) on hover or focus when `p` is a worker.
 * `attrs` are the button's own; a worker's button is marked owned by its attributes, which the card writes on.
 */
const namedHtml = (who: string, p: Party, attrs: string, inner: string) =>
  isWorker(p)
    ? `<tower-worker-card-trigger for="${esc(who)}" payload="${esc(p.w)}"><button ${attrs} data-owned="attributes">${inner}</button></tower-worker-card-trigger>`
    : `<button ${attrs}>${inner}</button>`

export const avatarHtml = (board: Board, who: string, p: Party, small = false) => {
  if (small) return `<span class="av worker-face sm" title="${esc(p.name)}">${faceOf(board, p.w)}</span>`
  const card = workerCardOf(board, p.w)
  const ring = ringOf(board, card)
  return namedHtml(who, p, `class="av worker-face${ring.cls}" style="${ring.style}" data-worker="${esc(p.w)}" tabindex="-1" aria-hidden="true"`, avatarInnerHtml(board, p.w, lampClassOf(card)))
}

/**
 * The badges drawn beside the worker `w`'s name where it wrote, the region `card.author`: those of the folds that ask
 * for it (a role other than the default, whose work it reviews), which say who it is, never what it is busy with;
 * none for the user or an extension, nor a badge marked `usual`.
 */
export const badgesBesideHtml = (board: Board, w: string) => {
  const card = w !== USER && !w.startsWith('x:') && workerCardOf(board, w)
  return card ? optedBadges(board, cardSubject(card), 'card.author').filter((b) => !b.usual).map(badgeHtml).join('') : ''
}

/** A subject as the user knows it: a worker by its callsign, a kept item by its tag, anything else by its key. */
const subjectName = (board: Board, key: string): string => {
  const subject = subjectAt(board, key)
  if (subject?.kind === 'card') return (subject.value as Card).callsign
  if (subject?.kind.startsWith('item.')) return (subject.value as { tag: string }).tag
  return key
}

/** Where a label's tip says it leads. */
const labelLeads = (board: Board, ref: NonNullable<Label['ref']>) => (ref.t === 'link' ? ref.href : ref.t === 'message' ? `m${ref.m}` : subjectName(board, ref.id))

/**
 * A message's labels, drawn as the badges beside its author are: first one for each link of its words an extension
 * claimed and says something of, derived as it is drawn (`subjectLabelHtml`); then those set on it, one that points
 * somewhere opening it, a link in a new tab, a message in its thread, a subject where the page opens it, its tip saying
 * who set it. A label set on a claimed subject, by its key or its link, is drawn once, as the derived one.
 */
export const labelsHtml = (board: Board, m: MessageView) => {
  const derived = labelledSubjects(m.subjects)
  const set = (m.labels ?? []).filter((l) => !derived.some((s) => (l.ref?.t === 'link' && l.ref.href === s.link) || (l.ref?.t === 'subject' && l.ref.id === s.key)))
  return derived.length || set.length
    ? `<span class="labels">${derived.map(subjectLabelHtml).join('')}${set
        .map((l) => {
          const tip = `data-tip="${esc(`${l.word}, set by ${l.by.w === USER ? 'you' : l.by.name}${l.ref ? `: opens ${labelLeads(board, l.ref)}` : ''}`)}"`
          const face = `<span class="word">${esc(l.word)}</span>`
          if (!l.ref) return `<span class="badge quiet" ${tip}>${face}</span>`
          if (l.ref.t === 'link') return `<a class="badge quiet" href="${esc(l.ref.href)}" target="_blank" rel="noreferrer" ${tip}>${face}</a>`
          const at = l.ref.t === 'message' ? `data-label-m="${l.ref.m}"` : `data-label-subject="${esc(l.ref.id)}"`
          return `<button type="button" class="badge quiet" ${at} ${tip}>${face}</button>`
        })
        .join('')}</span>`
    : ''
}

export const authorHtml = (who: string, p: Party) => namedHtml(who, p, `class="who" data-worker="${esc(p.w)}"`, esc(p.w === USER ? 'You' : p.name))

/** A message's action that opens the picker `picker` for it. */
export const pickHtml = (picker: string, m: MessageView) =>
  popoverButtonHtml(picker, `<button type="button" class="icon-btn" data-owned="attributes" data-pick="${m.n}" aria-label="Add reaction to m${m.n}" data-tip="Add reaction">${ICON.react}</button>`)

const reactsHtml = (picker: string, m: MessageView) =>
  m.reactions?.length
    ? `<div class="reacts">${m.reactions
        .map((r) => {
          const mine = r.by.some((p) => p.w === USER)
          return `<button class="react${mine ? ' mine' : ''}" data-react="${m.n}" data-emoji="${esc(r.emoji)}" title="${esc(r.by.map((p) => (p.w === USER ? 'You' : p.name)).join(', '))}">${esc(r.emoji)} ${r.by.length}</button>`
        })
        .join('')}${pickHtml(picker, m)}</div>`
    : ''

/** A mention that addressed a worker opens it, and its card; one of the user or an extension is only named. */
const mentionHtml = (who: string, p: Party) =>
  isWorker(p) ? namedHtml(who, p, `class="mention" data-worker="${esc(p.w)}"`, `@${esc(p.name)}`) : `<span class="mention">@${esc(p.name)}</span>`

/** A message's words, each mention that addressed someone drawn as a mention; an `@` that addressed nobody stays as written. */
const wordsHtml = (who: string, m: MessageView) =>
  m.addressed?.length && m.text.includes('@')
    ? markdownMentionsLined(m.text, (word, raw) => {
        const p = mentionedIn(m, word)
        return p ? mentionHtml(who, p) : esc(raw)
      })
    : markdownLined(m.text)

/** Markdown escapes HTML in messages. Only fold a complete passage around a single quote or code block. */
const passagesHtml = (html: string) => {
  if (!html.includes('&lt;details&gt;')) return html
  const template = document.createElement('template')
  template.innerHTML = html
  for (const start of template.content.children) {
    if (start.tagName !== 'P' || start.childElementCount) continue
    const summary = /^<details><summary>(.+)<\/summary>$/.exec(start.textContent)
    const passage = start.nextElementSibling
    const end = passage?.nextElementSibling
    if (!summary || !passage?.matches('blockquote, figure.code') || !end?.matches('p') || end.childElementCount || end.textContent !== '</details>') continue
    const details = document.createElement('details')
    details.dataset.owned = 'attributes'
    details.innerHTML = `<summary>${ICON.caret}<span>${esc(summary[1]!)}</span></summary>`
    start.replaceWith(details)
    const mark = passage.previousSibling
    details.append(...(mark?.nodeType === Node.COMMENT_NODE ? [mark] : []), passage)
    end.remove()
  }
  return template.innerHTML
}

/** A message's words as drawn, with attachments, and links to the channels and messages they name. */
export const textHtml = (board: Board, who: string, m: MessageView, links: RefLinks) => {
  const html = linkSubjects(passagesHtml(attachedHtml(wordsHtml(who, m), board, m.images ?? [])), m.subjects, links)
  return m.documents || /#|m[1-9]/.test(m.text) ? linkReferences(html, linksIn(m.text, links), m.documents) : html
}

/** The `<tower-menu>` holding a message's actions on touch, one per mount, named after the mount's picker. */
export const touchMenuId = (picker: string) => `${picker}-acts`

/** Where a message's actions are drawn: a thread's root is drawn in its home's list and atop the open thread. */
export type ActsPane = 'list' | 'thread'

/** A message's hover actions, `html`, and the pane they are drawn in, which its ⋯ on touch names in its payload. */
export type Acts = { html: string; pane: ActsPane }

/**
 * A message as a list draws it, `top` when it starts a run, with what goes under it, hover actions and a muted unread
 * mark. On touch the actions are behind a ⋯ of their own, since a toolbar that waits for a hover makes iOS spend the
 * first tap on a link in the row showing it.
 */
export const messageHtml = (board: Board, picker: string, who: string, m: MessageView, refLinks: RefLinks, top: boolean, { under = '', cls = '', actions, unread = false, marks = '' }: MessageParts = {}) => {
  const mark = unread ? '<span class="unread-mark" title="In Messages for you" aria-label="In Messages for you"></span>' : ''
  const lead = top ? avatarHtml(board, who, m.author) : unread ? `<span class="gutter">${mark}</span>` : '<span></span>'
  const acts = actions ? `<div class="msg-acts"><span class="msg-copy"><button type="button" class="act num" data-copy-id="m${m.n}" aria-label="Copy m${m.n}" data-tip="Copy m${m.n}">m${m.n}</button><span class="tower-copy-status" role="status" data-owned="children"></span></span>${actions.html}</div><tower-menu-button class="touch-acts" for="${touchMenuId(picker)}" payload="${actions.pane}:${m.n}" label="m${m.n}: actions" data-owned="children"></tower-menu-button>` : ''
  return `<div class="msg${top ? '' : ' cont'}${cls}" data-row="${m.n}" tabindex="-1">
  ${lead}
  <div>
    ${top ? `<div class="meta">${authorHtml(who, m.author)}<span class="when">${esc(clockOf(m))}</span>${mark}${badgesBesideHtml(board, m.author.w)}${marks}${labelsHtml(board, m)}</div>` : marks || labelsHtml(board, m) ? `<div class="meta">${marks}${labelsHtml(board, m)}</div>` : ''}
    <div class="text md">${textHtml(board, who, m, refLinks)}</div>
    ${sourcesHtml(m.refs, m.subjects, refLinks)}${reactsHtml(picker, m)}${under}
  </div>${acts}</div>`
}
