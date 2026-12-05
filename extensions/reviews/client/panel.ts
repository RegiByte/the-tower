/**
 * The Reviews panel: a checkout's thread as a place opens it, read once per version of its file, and drawn with its
 * notes' quotes marked as the Changes find them; and where a card's and a floor's threads are on the board (the
 * extension's part, `x.reviews`). The reviews extension's client, served at `/x/reviews/panel.js`.
 */
import { type Board, type Card, type Floor, callOf, sendTarget, sendTargets, workerIn } from '/lib/board.js'
import type { RepoChanges } from '/lib/changes.js'
import { checkoutDirs } from '/lib/files.js'
import { type ReadEvent, type Reads, failureOf, valueOf } from '/lib/machine.js'
import { markdownHtml } from '/lib/markdown.js'
import { menuHtml } from '/lib/elements.js'
import { domId } from '/lib/morph.js'
import { ICON, failedHtml, fileButtonsHtml, highlightLines, settledHtml } from '/lib/view.js'
import { esc, noun } from '/lib/words.js'
import { anchorWhere } from './anchors.ts'
import type { CardPart, FloorPart, FloorThread, NoteCall, ThreadState } from '../threads.ts'
import { anchorStates, langOf, parseThread, repoName, resolvedIn, resolvesOf, REVIEWS, threadId, unseenBy, type Anchor, type AnchorState, type AnchorStates, type Message, type Quote, type ReviewThread } from './reviews.ts'

/** A card's reviews part: where its thread is, how its work stands, what of it is new to it, and its note while it is live. `undefined` where reviews is off. */
export const cardReviews = (c: Card): CardPart | undefined => c.x?.[REVIEWS] as CardPart | undefined

/** A floor's review threads, each checkout's that has one; none where reviews is off. */
export const floorThreadsOf = (f: Floor): FloorThread[] => (f.x?.[REVIEWS] as FloorPart | undefined)?.threads ?? []

/** Whether a floor keeps review threads: the reviews extension is on there. */
export const keepsThreads = (f: Floor): boolean => f.x?.[REVIEWS] !== undefined

/** The checkout whose review thread is about a worker's work: a reviewer's is its author's. */
export const threadCheckout = (c: Card): string => cardReviews(c)?.thread ?? c.checkout

/** The call a worker's view adds a note with, while its thread's work is live: the renderer adds the author and the note. */
export const noteCallOf = (c: Card): NoteCall | undefined => cardReviews(c)?.note

/** A worker as the Reviews panel names it. */
type Worker = { id: string; callsign: string; checkout: string }

/**
 * The Reviews panel: `reader` is the worker whose view it is, its notes new to it marked while the work goes on; `states`
 * where its anchors stand among the reader's changes (`anchorStates`), once known; `targets` who Send may reach and `target` the one it does; `re` the note the composer answers; `user` the name
 * the composer signs with (`board.user.name`), its notes marked as the viewer's own. `failed` is why the last read
 * of the thread failed, drawn while none is read. `state`: where the checkout's work stands (the card part's `threadState`, or a
 * floor thread's `state`); `noting`: the card or floor thread offers its note, so the composer, replies and Send are drawn.
 */
export type ThreadView = {
  project: string; checkout: string; tag: string | undefined; thread: ReviewThread | undefined; failed: string | undefined; reader: Worker | undefined
  states: AnchorStates | undefined; targets: Worker[]; target: Worker | undefined; re: number | undefined; user: string
  files: ThreadFiles; state: ThreadState; noting: boolean
  /** The mount drawing it (`ctx.scope`), first in each id's place: one thread can be drawn in several views at once. */
  scope: string
}

/** Where a checkout's thread is kept (none when its floor keeps no threads), and the dirs its anchors' repos are. */
export type ThreadFiles = { thread: string | undefined; dirs: string[] }

type ThreadFloor = { hub: string; repos: string[]; collections: { id: string; dir: string }[] }

/** The `ThreadFiles` of a checkout's thread kept as item `id` (its own file, or the one Tidy filed), from its floor on the board. */
export const threadItemFiles = (floor: ThreadFloor, checkout: string, id: string): ThreadFiles => {
  const reviews = floor.collections.find((c) => c.id === REVIEWS)
  return { thread: reviews && `${reviews.dir}/${id}`, dirs: checkoutDirs(floor, checkout) }
}

/** A checkout's `ThreadFiles`, from its floor on the board. */
export const threadFiles = (floor: ThreadFloor, checkout: string): ThreadFiles => threadItemFiles(floor, checkout, threadId(checkout))

/**
 * A thread as a place opens it: its checkout, its item `id`, where its work stands, the call its note is written with
 * while the work is live, and its `reader`, the worker whose view it is. A thread belongs to its author's checkout, but what is new in it depends
 * on whose view is open: an author and its reviewer each read the other's notes since their own last one as new.
 */
export type ThreadPlace = {
  project: string; checkout: string; id: string; state: ThreadState; note: NoteCall | undefined; reader: Card | undefined
}

/**
 * The thread a worker's view (its card, tab or desk) shows, read as that worker: its work's, or the one Tidy filed once
 * it landed. Only on a floor keeping threads (`keepsThreads`).
 */
export const cardThread = (c: Card): ThreadPlace => {
  const { thread: checkout, threadState: state, note } = cardReviews(c)!
  const filed = state.is === 'landed' ? state.filed : undefined
  return { project: c.project, checkout, id: filed?.id ?? threadId(checkout), state, note, reader: c }
}

/** A floor's thread opened where no worker's view is (a list of the floor's threads), read as the worker on duty in its checkout. */
export const floorThread = (f: Floor, t: FloorThread): ThreadPlace => {
  const worker = workerIn(f, t.checkout)
  return { project: f.id, checkout: t.checkout, id: t.id, state: t.state, note: callOf(t, 'note'), reader: worker?.onDuty ? worker : undefined }
}

/** Where a thread is: its project and its item's id in the floor's `reviews`. */
export type ThreadAt = Pick<ThreadPlace, 'project' | 'checkout' | 'id'>

/** A thread's slot among the viewer's thread reads (`heldHandlers`), read at the `modifiedAt` of its file. */
export const threadSlot = (at: ThreadAt) => `${at.project}/${at.id}`
const threadFile = (floors: Floor[], at: ThreadAt) =>
  floors.find((f) => f.id === at.project)?.collections.find((c) => c.id === REVIEWS)?.items.find((i) => i.id === at.id)

/** The read a thread wants at the version of its file the board names; none while it has no file. */
export const threadWant = (floors: Floor[], at: ThreadAt): Extract<ReadEvent<ReviewThread>, { type: 'want' }> | undefined => {
  const item = threadFile(floors, at)
  return item && { type: 'want', slot: threadSlot(at), key: String(item.modifiedAt) }
}

/** A thread as held: empty while it has no file, `undefined` until its file is first read. */
export const heldThread = (reads: Reads<ReviewThread>, floors: Floor[], at: ThreadAt): ReviewThread | undefined =>
  threadFile(floors, at) ? valueOf(reads.held[threadSlot(at)]) : { checkout: at.checkout, messages: [] }

/** Why a thread couldn't be read, while none is held. */
export const threadFailure = (reads: Reads<ReviewThread>, at: ThreadAt) => failureOf(reads.held[threadSlot(at)])

/** Reads the thread a slot names, its file's text through `text` (`tower.text`). */
export const readThread = (text: (path: string) => Promise<string>) => (slot: string) => {
  const at = slot.indexOf('/')
  return text(`collection/${slot.slice(0, at)}/${REVIEWS}/${encodeURIComponent(slot.slice(at + 1))}`).then(parseThread)
}

/**
 * What the viewer holds of a thread: the thread as last read (`failed`, why that read failed), the reader's Changes,
 * the worker it picked to send to, the note its composer answers, and the scope of the mount drawing it.
 */
export type ThreadViewer = {
  thread: ReviewThread | undefined; failed: string | undefined; changes: RepoChanges[] | undefined; picked: string | undefined; re: number | undefined; scope: string
}

/** What the viewer holds of a thread, its anchors' states read as the reviews extension reads them (`anchors/<project>`). @since 1.116 */
export type ThreadStates = Omit<ThreadViewer, 'changes'> & { states: AnchorStates | undefined }

/** The Reviews panel's view of a thread opened at `at`, from the board and what the viewer holds, its anchors' states as read. @since 1.116 */
export function threadViewAt(board: Board, at: ThreadPlace, viewer: ThreadStates): ThreadView {
  const f = board.floors.find((f) => f.id === at.project)!
  return {
    project: at.project, checkout: at.checkout, tag: f.collections.find((c) => c.id === REVIEWS)?.items.find((i) => i.id === at.id)?.tag, thread: viewer.thread, failed: viewer.failed,
    reader: at.reader, states: viewer.states, targets: sendTargets(f, at.checkout), target: sendTarget(f, at.checkout, viewer.picked), re: viewer.re,
    user: board.user.name, files: threadItemFiles(f, at.checkout, at.id), state: at.state, noting: at.note !== undefined, scope: viewer.scope,
  }
}

/** The Reviews panel's view of a thread opened at `at`, from the board and what the viewer holds, its anchors looked for in the reader's Changes. */
export const threadViewOf = (board: Board, at: ThreadPlace, { changes, ...viewer }: ThreadViewer): ThreadView =>
  threadViewAt(board, at, { ...viewer, states: viewer.thread && changes && anchorStates(viewer.thread, changes) })

const ANCHOR_STATE: Partial<Record<AnchorState, string>> = { changed: 'changed since', gone: 'no longer in the diff' }

const QUOTE_ROW: Record<string, string> = { '+': 'plus', '-': 'minus' }

/** A quote's lines with their syntax marked: a `diff` quote in its file's language, each line on its mark's row. */
function quoteHtml(path: string, quote: Quote) {
  if (quote.lang !== 'diff') return `<pre>${highlightLines(quote.lines, quote.lang).map((l) => `<span class="row">${l}</span>`).join('')}</pre>`
  const code = highlightLines(quote.lines.map((l) => l.slice(1)), langOf(path))
  return `<pre>${quote.lines.map((l, i) => `<span class="row ${QUOTE_ROW[l[0]] ?? ''}"><span class="m">${esc(l[0])}</span>${code[i]}</span>`).join('')}</pre>`
}

function anchorHtml(v: ThreadView, a: Anchor, i: number, n: number) {
  const state = v.states?.[`${n}|${i}`]
  const dir = v.files.dirs.find((d) => repoName(d) === a.repo)
  return `<div class="anchor ${state ?? ''}"><div class="where"><button class="go" data-anchor="${n}|${i}" data-tip="show these lines in Changes"><code>${esc(anchorWhere(a))}</code>${
    state && ANCHOR_STATE[state] ? `<span class="state">${ANCHOR_STATE[state]}</span>` : ''}</button>${dir ? fileButtonsHtml(`${dir}/${a.path}`, a.from) : ''}</div>${a.quote ? quoteHtml(a.path, a.quote) : ''}</div>`
}

/** What a Resolve on note `n` of the view's thread calls, signed by the viewer. @since 1.94 */
export const resolveAction = (v: Pick<ThreadView, 'project' | 'checkout' | 'user'>, n: number) =>
  ({ verb: 'reviews/resolve', call: { project: v.project, checkout: v.checkout, author: v.user, notes: [n] } }) as const

/** `resolvedBy`: the note that resolved this one, when one did. A note can be resolved while the work goes on, unless it is a resolution. */
const noteHtml = (v: ThreadView, m: Message, fresh: boolean, resolvedBy: number | undefined) => `<article class="note ${fresh ? 'new' : ''} ${m.author === v.user ? 'mine' : ''} ${resolvedBy ? 'resolved' : ''}" id="${esc(domId(`${v.scope}/note`, String(m.n)))}" data-note="${m.n}">
  <header><b>${esc(m.author)}</b><span>${esc(m.at)}</span><span class="n">n${m.n}</span>${m.re ? `<button class="re" data-to-note="${m.re}">re n${m.re}</button>` : ''}${
    resolvedBy ? `<button class="resolved-mark" data-to-note="${resolvedBy}" data-tip="resolved by n${resolvedBy}">resolved</button>` : ''}${
    fresh ? `<span class="new-mark" data-tip="${esc(v.reader!.callsign)} hasn't seen it">new</span>` : ''}${v.noting ? `<button data-reply="${m.n}">reply</button>` : ''}${
    v.noting && !resolvedBy && !resolvesOf(m).length ? `<button data-resolve="${m.n}" data-tip="mark n${m.n} resolved, with a note of its own">resolve</button>` : ''}</header>
  ${m.anchors.map((a, i) => anchorHtml(v, a, i, m.n)).join('')}${m.body ? `<div class="body md">${markdownHtml(m.body)}</div>` : ''}</article>`

/** The thread's key in its parts' ids: one composer and one Send per checkout's thread in a mount. */
const threadKey = (v: ThreadView) => `${v.project}/${v.checkout}`

/** The id of the menu of workers to send the view's thread's notes to: one per thread in a mount. */
const sendMenuId = (v: ThreadView) => domId(`${v.scope}/send-to`, threadKey(v))

/** What the menu of workers to send to offers: each worker on the checkout, its checkout as its hint, the one picked checked. */
export const sendMenuItems = (v: Pick<ThreadView, 'targets' | 'target'>) => [
  { type: 'group', label: 'Send to', items: [{ type: 'radio-group', name: 'send-to', value: v.target?.id ?? null, items: v.targets.map((t) => ({ value: t.id, label: t.callsign, hint: `in ${t.checkout}` })) }] },
]

/** Send, and beside it the button opening the menu (`sendMenuItems`) that picks another worker to send to. */
function sendHtml(v: ThreadView) {
  return `<span class="send"><button class="primary" data-send ${v.target ? '' : 'disabled'} data-tip="type a pointer to the new notes into the worker's composer">Send to <b>${v.target ? esc(v.target.callsign) : '…'}</b></button>` +
    `<tower-menu-button for="${esc(sendMenuId(v))}" payload="${esc(threadKey(v))}" data-owned="children"><button type="button" class="send-pick" aria-label="send to another worker" data-tip="send to another worker">${ICON.caret}</button></tower-menu-button>` +
    `${menuHtml(sendMenuId(v), 'send-menu')}</span>`
}

export const composerHtml = (v: ThreadView) => `<div class="composer">${v.re ? `<div class="re-chip">answering <code>n${v.re}</code><button class="icon-btn" data-reply-clear aria-label="not an answer" data-tip="not an answer">${ICON.close}</button></div>` : ''}
      <textarea id="${esc(domId(`${v.scope}/note-text`, threadKey(v)))}" data-note-text placeholder="a note on ${esc(v.checkout)} as a whole, as ${esc(v.user)} (⌘⏎ adds it)"></textarea>
      <div class="actions"><button class="primary" data-note-add>Add note</button></div></div><button class="write" data-note-write>Write a note</button>`

/** When Tidy filed the thread of landed work, said under the line saying the work landed. */
const filedHtml = (state: ThreadState) =>
  state.is === 'landed' && state.filed ? `<p class="filed">Its thread was filed ${esc(state.filed.at)}.</p>` : ''

/**
 * A checkout's thread: notes with their quotes marked as the Changes find them, and, while a note is offered, Send and a
 * composer for a note on the whole work. Once the work no longer goes on, the thread is read only, under a line saying why.
 */
export function reviewsHtml(v: ThreadView) {
  const settled = settledHtml(v.state, v.checkout) + filedHtml(v.state)
  if (!v.thread) return `<div class="reviews-panel">${settled}${v.failed ? failedHtml('the thread', v.failed, 'data-thread-read') : '<p class="none">reading the thread…</p>'}</div>`
  if (settled && !v.thread.messages.length) return `<div class="reviews-panel">${settled}<p class="none">${esc(v.checkout)} has no review thread.</p></div>`
  const unseen = new Set(v.reader && !settled ? unseenBy(v.thread, v.reader.callsign).map((m) => m.n) : [])
  const resolved = resolvedIn(v.thread)
  return `<div class="reviews-panel">${settled}<div class="reviews-head"><span>Thread of <b>${esc(v.checkout)}</b></span>${v.tag ? `<button class="tag" data-copy="${esc(v.tag)}" data-tip="copy its tag">${esc(v.tag)}</button>` : ''}${
      v.files.thread && v.thread.messages.length ? fileButtonsHtml(v.files.thread) : ''}
      <span><b>${v.thread.messages.length}</b> ${noun(v.thread.messages.length, 'note')}${resolved.size ? ` · <b>${resolved.size}</b> resolved` : ''}${unseen.size ? ` · <b>${unseen.size}</b> new to ${esc(v.reader!.callsign)}` : ''}</span>${v.noting ? sendHtml(v) : ''}</div>` +
    (v.thread.messages.map((m) => noteHtml(v, m, unseen.has(m.n), resolved.get(m.n))).join('') || '<p class="none">no notes yet: pick lines in Changes, or write one below</p>') +
    (v.noting ? composerHtml(v) : '') + '</div>'
}
