import { attachedHtml, attachmentCss, sizeImagePairs, sizeLoadedPair } from './posted.ts'
import { QUOTE, notesWords, watchNotes } from './notes.ts'
import { SUBJECT_CSS, subjectBlock } from './subject-block.ts'
import { retryReads } from './retry.ts'
import '/lib-ui/dialog.js'
import { zoomImage } from '/lib-ui/zoom.js'
import '/lib-ui/popover.js'
import '/lib-ui/menu.js'
import '/lib-ui/toolbar.js'
import '/lib-ui/split.js'
import { type Board, type Card, type Subject, cardSubject, directSubject, isBadKey, isSharedHome, linesSubject, messageSubject, subjectKey, threadSubject, threadKinds, subjectAt, workerCardOf, workerKeyOf } from '/lib/board.js'
import { actionId, actionWords, addedActions, glyphHtml, glyphOf } from '/lib/layout.js'
import { type MenuLine, type MenuPick, menuItemOf, subjectMenu } from '/lib/palette.js'
import { badgeHtml, optedBadges } from '/lib/layout.js'
import { archivedWorker, lampOf, pastReadsOf, statusWord } from '/lib/cards.js'
import { failureOf } from '/lib/machine.js'
import { clientOf } from '/lib/client.js'
import { reducedMotion } from '/lib/viewer.js'
import { popoverButtonHtml, popoverHtml } from '/lib/elements.js'
import { copyLabel, type DocumentLink, labelledSubjects, linkReferences, linkSubjects, messageReferences, referenceCss, type RefLinks, sourcesHtml, subjectLabelHtml, threadHome } from '/lib/view.js'
import { markdownCss, markdownLined, markdownMentionsLined } from '/lib/markdown.js'
import { composerTools } from '/lib-ui/composer.js'
import type { ComposerSend } from '/lib-ui/composer.js'
import { offerMentions } from '/lib/mentions.js'
import '/lib-ui/worker-card.js'
import { morph } from '/lib/morph.js'
import { type Mount, type Picked, type RegionHandle, type ViewCtx, ICON, badgeCss, componentsLayer, copyWithStatus, pageSource, pickPassages, runtimeIcon, sourceLinesIn, viewLayer } from '/lib/view.js'
import type { WorkerActDetail } from '/lib-ui/worker-card.js'
import { dayHeading, dayKey, esc } from '/lib/words.js'
import {
  type Label,
  type MessageView,
  type Party,
  type Place,
  type Row,
  type Thread,
  USER,
  WAITING,
  argsOf,
  atOf,
  clockOf,
  mentionedIn,
  type MentionHome,
  homeOf,
  isDirect,
  latestOf,
  placeOf,
  placesOf,
  reasonWords,
  repliersOf,
  replyOf,
  aboutIn,
  aboutLength,
  aboutLine,
  rowsOf,
  threadsOf,
  documentWords,
  type Seen,
  withAttachments,
  type Drawn,
  changesDrawn,
} from './model.ts'
import { attachRefusal, DRAWN, heldInPage, keepAttachment } from './attachments.ts'
import { RECENT, recentOf } from './emoji.ts'
import { FIXED, PICKER_CSS, pickerOf } from './picker.ts'

const inbox = await clientOf<{
  homesSeenOn(board: Board): Seen | undefined
  isMuted(board: Board, home: string): boolean
  homeSeenCall(home: string, through: number): readonly [string, unknown]
  muteCall(home: string): readonly [string, unknown]
  unmuteCall(home: string): readonly [string, unknown]
}>('/x/inbox/inbox.js', {
  homesSeenOn: () => undefined,
  isMuted: () => false,
})

/**
 * `comms/home`: one place of Messages in the main pane. A home (a channel, a document, the direct messages with a
 * worker) lists its threads, oldest first, with a box to start one; `waiting` lists what waits on the user across
 * every home. A thread opens beside it with a box to reply. The place's head is one row across the top, over the list
 * and the thread, so resizing them never moves it. Each worker's name carries the badges extensions give it that set
 * it apart (a role other than the default, whose work it reviews). The place is the location's args (`placeOf`), so a link, a reload and Back keep it;
 * everything drawn is read from messaging and read again as its log moves.
 */

const ID = 'comms/home'

/** How many messages a home reads: its latest. */
const PAGE = 500

const PERSON = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.8"/><path d="M2.5 14c.6-2.9 2.8-4.3 5.5-4.3s4.9 1.4 5.5 4.3"/></svg>'

/** A thread's head where the thread takes the whole width: its Back to the place leads, in place of its ✕ and its home link there. */
const ONE_COLUMN_HEAD = `
    & .detail .head { padding-inline-start: var(--sp-s); }
    & .detail .head :is(h2, .about.here, .close) { display: none; }
    & .detail .head .back { display: inline-flex; margin-inline-end: auto; min-width: 0; color: var(--ink); font: var(--display-weight) var(--fs-xl)/1.2 var(--display); }
    & .detail .head .back span { overflow: hidden; text-overflow: ellipsis; }
    & .detail .head .back .icon { width: var(--icon-m); height: var(--icon-m); color: var(--accent); }`

const STYLE = `
tower-dialog.image-preview {
  & .reading-col { height: 100%; display: flex; flex-direction: column; background: var(--panel); }
  & .reading-bar { flex: none; display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-s) var(--sp-2xs) var(--sp-l); border-block-end: 1px solid var(--line); color: var(--muted); font-size: var(--fs-s); }
  & .reading-bar .where { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  & .reading-bar .open-main { background: none; border: none; color: var(--accent); cursor: pointer; font: inherit; }
  @media (max-width: 639px) { & .reading-bar .open-main { display: none; } }
  & .drawn .doc-head { display: none; }
  & .reading-bar .thread-toggle { display: flex; align-items: center; gap: var(--sp-xs); min-height: var(--control); padding-inline: var(--sp-s); font-variant-numeric: tabular-nums; }
  & .reading-bar .thread-toggle .unsent:not([hidden]) { display: flex; align-items: center; gap: var(--sp-xs); margin-left: var(--sp-xs); white-space: nowrap; }
  & .reading-bar .thread-toggle[aria-pressed="true"] { color: var(--ink); background: var(--selected-fill); }
  & .reading { height: 100%; background: var(--panel); }
  & .reading-col > .reading { flex: 1; min-height: 0; height: auto; container-type: inline-size; }
  & .reading article { display: flex; flex-direction: column; overflow: auto; padding: var(--sp-l) var(--sp-xl); }
  & tower-split.reading [data-discussion] { border-inline-start: 1px solid var(--line); }
  & .reading [data-discussion] > div, & .reading[data-discussion] > div { height: 100%; }
  & .reading .comms { border: none; border-radius: 0; }
  & .reading article.document { padding: 0; overflow: hidden; }
  & .reading article.document > .drawn { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  & .reading article.document > .drawn > * { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  & .reading-col:not(.thread-open) tower-split :is(ui-resizable-handle, ui-resizable-panel:last-of-type) { display: none !important; }
  & .reading-col:not(.thread-open) tower-split ui-resizable-panel:first-of-type { flex: 1 1 100% !important; }
  & .reading-col tower-split ui-resizable { position: relative; }
  @container (max-width: 640px) {
    & .reading-col tower-split ui-resizable-handle { display: none !important; }
    & .reading-col tower-split ui-resizable-panel:first-of-type { flex: 1 1 100% !important; }
    & .reading-col.thread-open tower-split ui-resizable-panel:last-of-type { position: absolute; inset-block: 0; inset-inline-end: 0; z-index: 2;
      width: min(100%, 380px); flex: none !important; background: var(--panel); box-shadow: var(--shadow); }
  }
  @container (max-width: 427px) {
    & .reading-col.thread-open tower-split ui-resizable-panel:last-of-type { width: 100%; box-shadow: none; }
    & .reading-col.thread-open [data-discussion] { border-inline-start: 0; }
  }
  & .reading .detail { grid-row: 1 / -1; border-inline-start: 0; }
  & .reading { ${ONE_COLUMN_HEAD} }
  & .reading .detail .head .about:has([data-discussion-home]) { display: none; }
  & .reading .comms.failed > .detail { display: none; }
  & .reading .comms:not(.failed):has(.detail) > :is(.head, .pane:not(.detail)) { display: none; }
}
:where([data-view="${ID}"]) {
  display: flex; min-height: 0; font: var(--fs-l)/1.5 var(--ui); color: var(--ink);
  ${referenceCss}
  ${SUBJECT_CSS}
  & .comms { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); background: var(--panel);
    border: var(--fit-hair) solid var(--line); border-radius: var(--fit-outer); overflow: hidden; container: comms / inline-size; }
  & .comms > :not(.head) { grid-row: 2; }
  & .detail .head .back { display: none; }
  @container comms (max-width: 639px) {
    & .comms:not(.failed):has(.detail) > .head, & .comms:not(.failed) tower-split :is(ui-resizable-handle, ui-resizable-panel:first-of-type) { display: none !important; }
    & .comms:not(.failed) tower-split ui-resizable-panel:last-of-type { flex: 1 1 100% !important; }
    & .comms.failed tower-split :is(ui-resizable-handle, ui-resizable-panel:last-of-type) { display: none !important; }
    & .comms.failed tower-split ui-resizable-panel:first-of-type { flex: 1 1 100% !important; }
    & .comms .detail { border-inline-start: 0; }
    ${ONE_COLUMN_HEAD}
  }
  & .pane { --shot-limit: 50cqh; display: flex; flex-direction: column; min-width: 0; min-height: 0; container-type: size; }
  & .detail { border-inline-start: 1px solid var(--line); }
  & .head { display: flex; align-items: center; gap: var(--sp-l); min-height: 52px; padding: var(--sp-s) var(--sp-l) var(--sp-s) var(--sp-xl);
    border-bottom: 1px solid var(--line); flex: none; }
  & .head:empty { display: none; }
  & .head h2 { margin: 0; font: var(--display-weight) var(--fs-xl)/1.2 var(--display); white-space: nowrap; display: flex; align-items: center; gap: var(--sp-s); }
  & .head h2 > .icon { flex: none; width: var(--icon-m); height: var(--icon-m); color: var(--muted); }
  & .head .about { flex: 1; min-width: 0; color: var(--faint); font-size: var(--fs-m); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @container (max-width: 559px) {
    & .head { flex-wrap: wrap; row-gap: 0; }
    & .head h2 { margin-inline-end: auto; }
    & .head .about { order: 1; flex-basis: 100%; white-space: normal; }
  }
  & .channel-editor [data-slot="dialog-content"] { width: min(26rem, calc(100vw - 2 * var(--gutter))); height: fit-content; max-height: calc(100dvh - 2 * var(--gutter)); }
  & .channel-editor :is(form, label) { display: grid; gap: var(--sp-xs); }
  & .channel-editor form { gap: var(--sp-m); }
  & .channel-editor :is(input, textarea) { min-width: 0; padding: var(--sp-s) var(--sp-m); font: inherit; color: var(--ink);
    background: var(--panel-2); border: 1px solid var(--line-strong); border-radius: var(--radius-control); }
  & .channel-editor textarea { resize: vertical; }
  & .channel-editor :is(input, textarea):focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
  & .channel-editor footer { display: flex; justify-content: flex-end; gap: var(--sp-s); }
  & .channel-editor footer button { min-height: var(--control); padding-inline: var(--sp-l); }
  & .channel-editor [role="alert"]:empty { display: none; }
  & .head .about button { color: inherit; }
  & .head .about [data-discussion-home] { max-width: 100%; color: var(--accent); }
  & .detail .head .about.here:has([data-discussion-home]) { display: none; }
  & .head .about [data-discussion-home] span { overflow: hidden; text-overflow: ellipsis; }
  & .head .about [data-discussion-home] .icon { flex: none; }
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
  ${PICKER_CSS}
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
  & .item { position: relative; display: grid; grid-template-columns: 36px minmax(0, 1fr); column-gap: var(--sp-m); padding: var(--sp-l) var(--sp-xl); border-bottom: 1px solid var(--line); cursor: pointer; }
  & .item:hover { background: var(--hover); }
  & .item .cover { position: absolute; inset: 0; }
  & .item .cover:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .item :is(.av, .who, .acts, .mention, .labels) { position: relative; }
  & .item[aria-current] { background: var(--panel-2); }
  & .item .text { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; color: var(--muted); }
  & .item .where { margin-top: var(--sp-xs); color: var(--faint); font-size: var(--fs-s); }
  & .item .acts { display: flex; gap: var(--sp-2xs); margin: var(--sp-s) 0 0 calc(-1 * var(--sp-m)); }
  & .empty { margin: var(--sp-3xl) var(--sp-xl); color: var(--faint); text-align: center; }
  & .failed { margin: var(--sp-l) var(--sp-xl); color: var(--ink); }
  & .comms.failed .composer { display: none; }
  & .composer { flex: none; margin: 0 var(--sp-xl) var(--sp-l); }
  & .att { display: inline-flex; align-items: center; gap: var(--sp-xs); height: 48px; max-width: 260px; padding-right: var(--sp-2xs);
    border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--muted); font-size: var(--fs-s); overflow: hidden; }
  & .att img, & .att .thumb { width: 48px; height: 100%; flex: none; object-fit: cover; }
  & .att .thumb { display: grid; place-items: center; background: var(--panel-2); }
  & .att .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .att .act { min-height: 24px; padding: 0 var(--sp-xs); }
  & .composer .say.refused { color: var(--ink); }
  & :where(.comms) .icon { width: 16px; height: 16px; flex: none; }
}`

/** What a read of the place gives, drawn as it is. */
type Read = {
  /** The home its list reads, as messaging's read answered it, by its key: the user's inbox for their own direct messages. */
  home?: string
  title: string
  about?: string
  channel?: number
  channels: Channel[]
  /** The worker the direct messages are with, for its lamp and its status. */
  with?: Party
  follows: ReadonlySet<string>
  pending: ReadonlyMap<number, string[]>
  rows: Row[]
  /** The newest message's number the place's read holds, 0 for what waits on the user, which is no place to mark seen. */
  latest: number
  waiting: { m: MessageView; reasons: string[]; where: string }[]
  /** The messages that wait on the user in the place, by number: what its Clear acknowledges. */
  here: number[]
  open?: Thread & { where: string }
  mentions?: MentionHome
  threadMentions?: MentionHome
  /** The key of the document a discussion is about, as its menu is drawn by, while one of its copies is on disk. */
  document?: string
}

/** Every message a read shows, in its list, its open thread and what waits on the user. */
const shownMessages = (read: Read): MessageView[] => [...read.rows.flatMap((r) => [r.root, ...r.replies]), ...(read.open ? [read.open.root, ...read.open.replies] : []), ...read.waiting.map((w) => w.m)]

/**
 * The homes a read's new messages arrive at: a direct conversation's at the user's inbox, since one at the other
 * worker's is the user's own or a reply in a thread the read shows.
 */
const homesOf = (read: Read) => (read.with ? [`inbox:${USER}`] : read.home ? [read.home] : [])

/**
 * What a read draws from the log: its home, its open thread's, and those of the documents its messages name, whose
 * counts it shows; every thread and message it shows; and, for what waits on the user, every message that reaches them.
 */
const drawnOf = (read: Read, feed: boolean): Drawn => {
  const shown = shownMessages(read)
  return {
    homes: new Set([...homesOf(read), ...(read.open ? [read.open.root.home] : []), ...shown.flatMap((m) => m.documents?.map((d) => d.home) ?? [])]),
    roots: new Set([...read.rows.map((r) => r.root.n), ...(read.open ? [read.open.root.n] : [])]),
    messages: new Set(shown.map((m) => m.n)),
    reached: feed,
  }
}

/** The workers a read shows, by key: whose lamps and names the board can change. */
const shownWorkers = (read: Read): string[] => [...new Set([...shownMessages(read).map((m) => m.author.w), ...(read.with ? [read.with.w] : [])])]

const ringOf = (board: Board, card: Card | undefined) => {
  if (!card?.onDuty || card.context === undefined) return { cls: '', style: '' }
  const budget = board.floors.find((floor) => floor.id === card.project)?.context?.budget
  const over = budget !== undefined && card.context > budget
  return { cls: over ? ' ring over' : ' ring', style: `--ctx:${card.context}${over ? `;--budget:${budget}` : ''}` }
}

/** What the board says of the workers a read shows: a draw needs redoing only when it changes. */
const lampsOf = (board: Board, read: Read): string =>
  shownWorkers(read)
    .map((w) => {
      const card = workerCardOf(board, w)
      return card ? `${w}:${lampOf(card)}:${statusWord(card)}:${card.callsign}:${ringOf(board, card).style}` : w
    })
    .join('|')

/** A runtime change redraws the small reply faces too, which have no lamp to update. */
const authorsKeyOf = (board: Board, read: Read): string => shownWorkers(read).map((w) => `${w}:${faceRuntimeOf(board, w) ?? ''}:${badgesBesideHtml(board, w)}`).join('|')

/** A link's attributes to a thread of the place, by its root's number: its href, and the place it goes to. */
type Link = (root: number) => string

/** A link's attributes to a place. */
type To = (place: Place) => string
type Channel = { home: string; name: string; about: string }
/** The picker's `<tower-popover>` (`/lib-ui/popover.js`). */
type TowerPopover = HTMLElementTagNameMap['tower-popover']

/** `failed` with `again` is a read that threw, read again until one lands; without it, nothing to read (no such channel). */
type Shown = { t: 'reading' } | { t: 'read'; read: Read } | { t: 'failed'; message: string; again?: true }


/**
 * The runtime whose mark is the face of `w`: its card's, none for the user, an extension, or a worker the board no
 * longer holds a card of, whose face is a shell.
 */
const faceRuntimeOf = (board: Board, w: string) => (w === USER || w.startsWith('x:') ? undefined : workerCardOf(board, w)?.runtime)

const faceOf = (board: Board, w: string) => {
  if (w === USER) return PERSON
  if (w.startsWith('x:')) return ICON.collection
  const runtime = faceRuntimeOf(board, w)
  return runtime === undefined ? ICON.shell : runtimeIcon(runtime)
}

/** The class of the lamp on an avatar of the worker `w`, none while the board has no card of it. */
const lampClassOf = (card: Card | undefined) => card && `lamp ${lampOf(card)}`

/** What an avatar of the worker `w` holds: its face and its lamp. */
const avatarInnerHtml = (board: Board, w: string, lamp: string | undefined) => {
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

const avatarHtml = (board: Board, who: string, p: Party, small = false) => {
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
const badgesBesideHtml = (board: Board, w: string) => {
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
const labelsHtml = (board: Board, m: MessageView) => {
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

const authorHtml = (who: string, p: Party) => namedHtml(who, p, `class="who" data-worker="${esc(p.w)}"`, esc(p.w === USER ? 'You' : p.name))

/** A message's action that opens the picker `picker` for it. */
const pickHtml = (picker: string, m: MessageView) =>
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
const textHtml = (board: Board, who: string, m: MessageView, links: RefLinks) => {
  const html = linkSubjects(passagesHtml(attachedHtml(wordsHtml(who, m), board, m.images ?? [])), m.subjects, links)
  return m.documents || /#|m[1-9]/.test(m.text) ? linkReferences(html, links, m.documents) : html
}

const CHECK = ICON.check
const CLOSE = ICON.close

/** How many homes were mounted on this page: each one's picker gets an id of its own. */
let mounts = 0

/** The message numbered `n` among those a read shows. */
const messageOf = (read: Read, n: number): MessageView | undefined =>
  [...read.rows.flatMap((r) => [r.root, ...r.replies]), ...(read.open ? [read.open.root, ...read.open.replies] : [])].find((m) => m.n === n)

/** Whether the user has reacted to `m` with `emoji`. */
const mineOf = (m: MessageView, emoji: string) => !!m.reactions?.some((r) => r.emoji === emoji && r.by.some((p) => p.w === USER))

/** The `<tower-menu>` holding a message's actions on touch, one per mount, named after the mount's picker. */
const touchMenuId = (picker: string) => `${picker}-acts`
/** The menu of the document a discussion is about, run by Messages where the renderer lends no subject menu. */
const documentMenuId = (picker: string) => `${picker}-doc`

/** Where a message's actions are drawn: a thread's root is drawn in its home's list and atop the open thread. */
type ActsPane = 'list' | 'thread'

/** A message's hover actions, `html`, and the pane they are drawn in, which its ⋯ on touch names in its payload. */
type Acts = { html: string; pane: ActsPane }

/**
 * A message as a list draws it, `top` when it starts a run, with what goes under it, hover actions and a muted unread
 * mark. On touch the actions are behind a ⋯ of their own, since a toolbar that waits for a hover makes iOS spend the
 * first tap on a link in the row showing it.
 */
const messageHtml = (board: Board, picker: string, who: string, m: MessageView, refLinks: RefLinks, top: boolean, under = '', cls = '', actions?: Acts, unread = false) => {
  const mark = unread ? '<span class="unread-mark" title="In Messages for you" aria-label="In Messages for you"></span>' : ''
  const lead = top ? avatarHtml(board, who, m.author) : unread ? `<span class="gutter">${mark}</span>` : '<span></span>'
  const acts = actions ? `<div class="msg-acts"><span class="msg-copy"><button type="button" class="act num" data-copy-id="m${m.n}" aria-label="Copy m${m.n}" data-tip="Copy m${m.n}">m${m.n}</button><span class="tower-copy-status" role="status" data-owned="children"></span></span>${actions.html}</div><tower-menu-button class="touch-acts" for="${touchMenuId(picker)}" payload="${actions.pane}:${m.n}" label="m${m.n}: actions" data-owned="children"></tower-menu-button>` : ''
  return `<div class="msg${top ? '' : ' cont'}${cls}" data-row="${m.n}" tabindex="-1">
  ${lead}
  <div>
    ${top ? `<div class="meta">${authorHtml(who, m.author)}<span class="when">${esc(clockOf(m))}</span>${mark}${badgesBesideHtml(board, m.author.w)}${labelsHtml(board, m)}</div>` : labelsHtml(board, m) ? `<div class="meta">${labelsHtml(board, m)}</div>` : ''}
    <div class="text md">${textHtml(board, who, m, refLinks)}</div>
    ${sourcesHtml(m.refs, m.subjects, refLinks)}${reactsHtml(picker, m)}${under}
  </div>${acts}</div>`
}

/** A message's ⋯, opening its subject menu where the renderer lends one. */
type MenuOf = (m: MessageView) => string

const rowHtml = (board: Board, picker: string, who: string, read: Read, row: Row, link: Link, refLinks: RefLinks, menu: MenuOf) => {
  const { root } = row
  const repliers = repliersOf(row)
  const last = row.replies.at(-1)
  const replies = row.replies.length
    ? `<div class="replies">${repliers.slice(0, 3).map((p) => avatarHtml(board, who, p, true)).join('')}<a ${link(root.n)}>${row.replies.length} ${row.replies.length === 1 ? 'reply' : 'replies'}</a><span>last ${esc(clockOf(last!))}</span></div>`
    : ''
  const { ack } = replyOf(row, new Set(read.pending.keys()))
  const clear = ack.length ? `<button class="act" data-clear="${ack.join(',')}">${CHECK}Clear</button>` : ''
  const acts = `${pickHtml(picker, root)}<a class="act" ${link(root.n)}>Reply</a>${clear}${menu(root)}`
  const cls = read.open?.root.n === root.n ? ' open' : ''
  return messageHtml(board, picker, who, root, refLinks, !row.cont, replies, cls, { html: acts, pane: 'list' }, ack.length > 0)
}

/**
 * What following `on` does, in words: what is posted there comes to the user. Every channel's posts count as unread
 * while the Inbox keeps marks, followed or not; a document is listed among Documents while followed, or while something
 * of it waits on the user.
 */
const followTip = (board: Board, on: string, following: boolean) => {
  if (on.startsWith('thread:')) return following ? 'Following: new replies here appear in Messages for you.' : 'Follow: new replies here appear in Messages for you.'
  if (on.startsWith('channel:')) {
    const unread = !following && inbox.homesSeenOn(board) ? ' Without it you still see them as unread.' : ''
    return `${following ? 'Following' : 'Follow'}: new posts here appear in Messages for you.${unread}`
  }
  return following
    ? 'Following: new posts here appear in Messages for you and this document stays in Documents.'
    : 'Follow: new posts here appear in Messages for you and this document stays in Documents.'
}

const followHtml = (board: Board, on: string, following: boolean) =>
  `<button class="act" data-follow="${esc(on)}" data-following="${following}" data-tip="${esc(followTip(board, on, following))}">${following ? `${CHECK}Following` : 'Follow'}</button>`

/**
 * Mute or Muted on a place, while the Inbox keeps marks: in a muted place nothing is new to the user, and what reaches
 * them still waits.
 */
const muteHtml = (board: Board, home: string) => {
  if (!inbox.homesSeenOn(board)) return ''
  const muted = inbox.isMuted(board, home)
  return `<button class="act" data-mute="${esc(home)}" data-muted="${muted}" title="${muted ? 'Unmute: what is written here is new to you again' : 'Mute: nothing written here counts as new; messages for you still appear in Messages for you'}">${muted ? `${CHECK}Muted` : 'Mute'}</button>`
}

/**
 * Clear on a place or a thread, while more than one message there waits on the user (`ids`): it acknowledges them
 * all. One waiting message has its own Clear.
 */
const clearHtml = (ids: readonly number[], where: string) =>
  ids.length > 1
    ? `<button class="act" data-clear="${ids.join(',')}" title="${esc(`Clear the ${ids.length} messages for you ${where}`)}">${CHECK}Clear</button>`
    : ''

const directCommands = (board: Board, read: Read) => read.with ? commandsHtml(board, directSubject(read.with.w)) : ''

const headCommands = (board: Board, read: Read) =>
  directCommands(board, read) +
  (read.open ? commandsHtml(board, threadSubject(read.open.root.n)) : '')

const commandsHtml = (board: Board, subject: Subject) =>
  addedActions(board, subject).map((action) => {
    const glyph = glyphOf(board, action)
    const label = esc(`${actionWords(board, action).label} this ${subject.kind === 'thread' ? 'thread' : 'conversation'}`)
    return `<button type="button" class="icon-btn" data-message-command="${esc(actionId(action))}" data-on="${esc(subject.key)}" aria-label="${label}" data-tip="${label}">${glyph ? glyphHtml(glyph) : ICON.extensions}</button>`
  }).join('')

/** `menu`: the ⋯ of the document a discussion is about, opening its subject menu, given its key. */
const homeHeadHtml = (board: Board, place: Place, read: Read, menu: (key: string) => string) => {
  const card = read.with && workerCardOf(board, read.with.w)
  const lamp = card ? `<span class="lamp ${lampOf(card)}"></span>` : ''
  const about = card ? `${esc(statusWord(card))} · <button class="act" data-worker="${esc(card ? workerKeyOf(card) : '')}">Open worker</button>` : esc(read.about ?? '')
  const edit = read.channel === undefined ? '' : `<button type="button" class="icon-btn" data-edit-channel aria-label="Edit channel" data-tip="Edit channel" aria-haspopup="dialog">${ICON.draft}</button>`
  const doc = documentWords(place.home)
  const face = doc ? ICON.doc : lamp
  return `<h2${doc ? ` title="${esc(doc.where)}"` : ''}>${face}${esc(read.title)}</h2><span class="about">${about}</span>${edit}${directCommands(board, read)}${clearHtml(read.here, 'here')}${muteHtml(board, place.home)}${isSharedHome(place.home, threadKinds(board)) ? followHtml(board, place.home, read.follows.has(place.home)) : ''}${read.document ? menu(read.document) : ''}`
}

/** Keeps each separator inside the messages it labels, so the next group scrolls it away. */
const datedHtml = (rows: readonly { day?: string; html: string }[], now: number) => {
  const parts: string[] = []
  for (const { day, html } of rows) {
    if (day) {
      if (parts.length) parts.push('</div>')
      parts.push(`<div class="day-group"><div class="day"><span>${esc(dayHeading(new Date(day).getTime(), now))}</span></div>`)
    }
    parts.push(html)
  }
  return parts.length ? parts.join('') + '</div>' : ''
}

/** A message the user sent that no read holds yet, drawn as theirs, muted, with nothing to act on. */
const sentHtml = (board: Board, picker: string, who: string, m: MessageView, refLinks: RefLinks, top: boolean) =>
  messageHtml(board, picker, who, m, refLinks, top, '', ' sending')

/** A home's threads, then what the user sent there that the read doesn't hold yet (`sent`), each run and day as one. */
const listHtml = (board: Board, picker: string, who: string, read: Read, sent: readonly MessageView[], now: number, link: Link, refLinks: RefLinks, menu: MenuOf) => {
  const rows = sent.length ? rowsOf([...read.rows, ...sent.map((root) => ({ root, replies: [] }))]) : read.rows
  return rows.length
    ? datedHtml(rows.map((r) => ({ day: r.day, html: r.root.n < 0 ? sentHtml(board, picker, who, r.root, refLinks, !r.cont) : rowHtml(board, picker, who, read, r, link, refLinks, menu) })), now)
    : '<p class="empty">Nothing written here yet: write the first message below.</p>'
}

const waitingHeadHtml = (read: Read) => {
  const clear = read.waiting.length
    ? `<button class="act" data-clear="${read.waiting.map(({ m }) => m.n).join(',')}" title="Clear every message listed here">${CHECK}Clear all</button>`
    : ''
  return `<h2>${esc(read.title)}</h2><span class="about">${esc(read.about ?? '')}</span>${clear}`
}

const waitingHtml = (board: Board, who: string, read: Read, link: Link, refLinks: RefLinks, menu: MenuOf) =>
  read.waiting.length
    ? read.waiting
        .map(
          ({ m, reasons, where }) => `<div class="item" data-row="${m.n}" id="waiting-m${m.n}"${read.open?.root.n === m.root ? ' aria-current="true"' : ''}>
    <a class="cover" ${link(m.root)} aria-label="${esc(`Open the thread of m${m.n}`)}"></a>
    ${avatarHtml(board, who, m.author)}
    <div><div class="meta">${authorHtml(who, m.author)}<span class="when">${esc(clockOf(m))}</span>${badgesBesideHtml(board, m.author.w)}${labelsHtml(board, m)}</div>
    <div class="text md">${textHtml(board, who, m, refLinks)}</div>
    <div class="where">${esc(where)} · ${esc(reasonWords(reasons))}</div>
    <div class="acts"><a class="act" ${link(m.root)}>Reply</a><button class="act" data-clear="${m.n}">${CHECK}Clear</button>${menu(m)}</div></div></div>`,
        )
        .join('')
    : '<p class="empty">No messages for you.</p>'

/**
 * The open thread's head; `back` names the place its Back returns to, drawn where the thread takes the whole width.
 * `atTop`: the place shows its document at its top, so a thread of that document's own discussion leaves out its way
 * there, as a thread of the channel on screen does.
 */
const threadHeadHtml = (board: Board, read: Read, place: Place, to: To, back: string, atTop: boolean) => {
  const open = read.open!
  const on = `thread:${open.root.n}`
  const home = homeOf(open.root)
  const target = home.startsWith('doc:')
    ? `<button class="act" data-discussion-home="${esc(home)}" title="Open document and discussion" aria-label="Open document and discussion: ${esc(open.where)}">${ICON.doc}<span>${esc(open.where)}</span></button>`
    : `<a class="act" ${to({ home, open: open.root.n })}>${esc(open.where)}</a>`
  return `<a class="act back" ${to({ home: place.home })} aria-label="Back to ${esc(back)}">${ICON.back}<span>${esc(back)}</span></a><h2>Thread</h2><span class="about${home === place.home && (atTop || !home.startsWith('doc:')) ? ' here' : ''}">${target}</span>${commandsHtml(board, threadSubject(open.root.n))}${clearHtml(replyOf(open, new Set(read.pending.keys())).ack, 'in this thread')}${isSharedHome(open.root.home, threadKinds(board)) ? followHtml(board, on, read.follows.has(on)) : ''}<a class="act close" ${to({ home: place.home })} aria-label="Close the thread" title="Close the thread">${CLOSE}</a>`
}

/** The open thread, then the replies the user sent in it that the read doesn't hold yet (`sent`). */
const threadHtml = (board: Board, picker: string, who: string, read: Read, sent: readonly MessageView[], now: number, refLinks: RefLinks, menu: MenuOf) => {
  const { root, replies } = read.open!
  const one = (m: MessageView, top: boolean) => {
    const waiting = read.pending.has(m.n)
    const acts = `${pickHtml(picker, m)}<button type="button" class="act" data-reply-to="${m.n}">Reply</button>${waiting ? `<button class="act" data-clear="${m.n}">${CHECK}Clear</button>` : ''}${menu(m)}`
    return messageHtml(board, picker, who, m, refLinks, top, '', '', { html: acts, pane: 'thread' }, waiting)
  }
  const count = replies.length ? `<div class="day"><span>${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}</span></div>` : ''
  const all = [...replies, ...sent]
  return datedHtml([{ day: dayKey(atOf(root)), html: one(root, true) + count }, ...all.map((m, i) => {
    const before = i === 0 ? root : all[i - 1]
    const day = dayKey(atOf(m))
    const changedDay = day !== dayKey(atOf(before))
    const top = i === 0 || changedDay || before.author.w !== m.author.w
    return { day: changedDay ? day : undefined, html: m.n < 0 ? sentHtml(board, picker, who, m, refLinks, top) : one(m, top) }
  })], now)
}

const composerHtml = (kind: 'home' | 'thread', placeholder: string) => `<tower-composer class="composer" data-composer="${kind}" data-owned="children" chars="@ #" placeholder="${esc(placeholder)}" label="${kind === 'home' ? 'Send' : 'Reply'}">
  <span slot="head" class="say"></span><div slot="items" data-pending></div>
</tower-composer>`

/** A file waiting in a composer to go with its message: `url` draws it while it waits, `path` is where it was kept once sent. */
type Attached = { file: File; url?: string; path?: string }

/**
 * A message the user sent from a composer, drawn at once while the place's read doesn't hold it yet: `n` once the tower
 * has written it, and gone once a read holds that `n`, or once the send fails.
 */
type Echo = { key: number; text: string; at: string; n?: number }

/** Pending files, files still being read, in-flight sends and their echoes belong to the draft across view mounts. */
const attachmentDrafts = new Map<string, { files: Attached[]; reading: number; sending: boolean; error: string; echoes: Echo[]; changes: EventTarget }>()

let echoes = 0

/** The draft a composer keeps under `key`, made the first time it is asked for. */
const draftOf = (key: string) => {
  const draft = attachmentDrafts.get(key) ?? { files: [], reading: 0, sending: false, error: '', echoes: [], changes: new EventTarget() }
  attachmentDrafts.set(key, draft)
  return draft
}

/** An echo as the list draws a message: the user's, numbered below zero so it is no message a read holds. */
const echoView = (e: Echo, home: string, root: number | undefined): MessageView => ({
  n: -e.key,
  at: e.at,
  t: root === undefined ? 'post' : 'reply',
  text: e.text,
  root: root ?? -e.key,
  home,
  author: { w: USER, name: USER, onDuty: true, live: true },
})

const pendingHtml = (attached: readonly Attached[]) =>
  attached
    .map(({ file, url }, i) => {
      const name = esc(file.name)
      const label = `<span class="name" title="${name}">${name}</span>`
      const item = url
        ? `<button type="button" data-preview-src="${esc(url)}" title="${name}" aria-label="Preview ${name}" aria-haspopup="dialog"><img src="${esc(url)}" alt="">${label}</button>`
        : `<span class="thumb">${ICON.doc}</span>${label}`
      return `<span class="att">${item}<button type="button" class="act" data-unattach="${i}" aria-label="Remove ${name}" data-tip="Remove">${CLOSE}</button></span>`
    })
    .join('')

/** The words for a home as a person names it, from a read's `names`, the home's key when they have none. */
const named = (names: Record<string, string>, home: string) => names[home] ?? home

type Tower = ViewCtx['tower']

const q = encodeURIComponent

const isChannel = (home: string) => home.startsWith('channel:')

/** Who follows a channel, by worker key; nobody for any other home, which `@` doesn't rank by its followers. */
const followersOn = async (tower: Tower, home: string): Promise<ReadonlySet<string>> =>
  isChannel(home) ? new Set((await tower.get(`messaging/followers?on=${q(home)}` as 'messaging/followers')).followers.map((party) => party.w)) : new Set()

const mentionPlaceOf = (home: string, followers: ReadonlySet<string>, latest: MessageView[]): MentionHome => ({
  floor: home.startsWith('doc:') ? home.slice(4).split('/')[0] : undefined,
  followers,
  history: isChannel(home) ? latest : [],
})

/** How many of the log's facts a read of the user's reactions asks for at once, and how many reads it makes at most. */
const REACTIONS_PAGE = 1000
const REACTIONS_PAGES = 5

/**
 * The emoji of the user's reactions among the log's facts up to `last`, oldest first: read back from the end a page at
 * a time, until they hold `RECENT` emoji past the fixed picks or the log's latest `REACTIONS_PAGE * REACTIONS_PAGES`
 * facts are read, since only recent ones are offered.
 */
const readReactions = async (tower: Tower, last: number) => {
  const given: string[] = []
  for (let through = last, pages = 0; through > 0 && pages < REACTIONS_PAGES && recentOf(given, FIXED).length < RECENT; through -= REACTIONS_PAGE, pages++) {
    const after = Math.max(0, through - REACTIONS_PAGE)
    const { facts } = await tower.get(`messaging/facts?after=${after}&limit=${through - after}` as 'messaging/facts')
    given.unshift(...facts.flatMap((f) => (f.t === 'react' && f.w === USER ? [f.emoji] : [])))
  }
  return given
}

/** The page shares the scan in flight. Live reactions can arrive before its older picks. */
type Reactions = { through: number; recent: string[] }
let reactions: Reactions | undefined

const reactionsAt = (tower: Tower, last: number, failed: (err: Error) => void) => {
  if (reactions) return reactions
  const page: Reactions = { through: last, recent: [] }
  reactions = page
  void readReactions(tower, last).then(
    (given) => {
      page.recent = recentOf([...given, ...page.recent.toReversed()], FIXED)
    },
    (err) => {
      reactions = undefined
      failed(err)
    },
  )
  return page
}

const historyOf = (tower: Tower, home: string) => tower.get(`messaging/history?home=${q(home)}&limit=${PAGE}` as 'messaging/history')

/**
 * Reads everything the place draws, in two rounds at most: whatever the place's args name, together, then what only
 * its answers name (the home a thread opened over what waits is in, a channel named `#name`).
 */
const readPlace = async (tower: Tower, place: Place, preview: Preview | undefined): Promise<Shown> => {
  /** Nothing, for a channel the place names that doesn't exist: said below as no channel, not as a failed read. */
  const noChannel = (err: Error & { code?: string }) => {
    if (err.code === 'not_found' && (isChannel(place.home) || place.home.startsWith('#'))) return undefined
    throw err
  }
  try {
    const feed = place.home === WAITING
    const image = preview?.t === 'image'
    const [pending, follows, opened, history, followers, directory, documents] = await Promise.all([
      tower.get('messaging/pending?worker=@user' as 'messaging/pending'),
      tower.get('messaging/follows?worker=@user' as 'messaging/follows'),
      place.open === undefined ? undefined : tower.get(`messaging/thread/${place.open}?limit=${PAGE}` as 'messaging/thread/<m>'),
      feed || image ? undefined : historyOf(tower, place.home).catch(noChannel),
      feed ? undefined : followersOn(tower, place.home).catch(noChannel),
      tower.get('messaging/channels'),
      place.home.startsWith('doc:') && !preview ? tower.get(`messaging/documents?names=${q(place.home)}` as 'messaging/documents') : undefined,
    ])
    const waitingOn = new Map(pending.messages.map((m) => [m.n, m.reasons]))
    const open = opened && { ...threadsOf(opened.messages)[0], where: named(opened.names, opened.home) }
    const base = { channels: directory.channels, follows: new Set(follows.follows.map((f) => f.on)), pending: waitingOn, ...(open && { open }) }
    if (image && opened) {
      const threadMentions = mentionPlaceOf(opened.home, followers!, opened.messages)
      return { t: 'read', read: { ...base, threadMentions, title: preview.name, rows: [], latest: 0, waiting: [], here: [] } }
    }
    if (feed) {
      const waiting = pending.messages.toReversed().map((m) => ({ m, reasons: m.reasons, where: m.home === `inbox:${USER}` ? 'Direct message' : named(pending.names, m.home) }))
      const threadMentions =
        opened &&
        (await Promise.all([followersOn(tower, opened.home), isChannel(opened.home) ? historyOf(tower, opened.home) : undefined]).then(([by, around]) =>
          mentionPlaceOf(opened.home, by, around?.messages ?? []),
        ))
      return { t: 'read', read: { ...base, threadMentions, title: 'Messages for you', about: 'Messages stay here until you reply, react, or select Clear.', rows: [], latest: 0, waiting, here: [] } }
    }
    if (!history) return { t: 'failed', message: `No channel ${place.home}: pick one in Messages' column or start one.` }
    const mentions = mentionPlaceOf(history.home, history.home === place.home ? followers! : await followersOn(tower, history.home), history.messages)
    const rows = rowsOf(threadsOf(history.messages))
    const latest = latestOf(history.messages)
    const placed = placesOf([...history.messages, ...pending.messages])
    const here = pending.messages.filter((m) => placed(m) === place.home).map((m) => m.n)
    if (isDirect(place.home)) return { t: 'read', read: { ...base, home: history.home, mentions, title: history.with?.name ?? place.home.slice(1), with: history.with, rows, latest, waiting: [], here } }
    const channel = isChannel(place.home) ? directory.channels.find((c) => c.home === place.home) : undefined
    const doc = documentWords(place.home)
    const title = channel ? `#${channel.name}` : doc ? doc.name : named(history.names, place.home)
    const about = documents?.documents[place.home]
    const document = about && about.location.t !== 'gone' ? documentKey({ ...about, word: place.home }) : undefined
    return { t: 'read', read: { ...base, home: history.home, mentions, title, ...(document && { document }), channel: channel && Number(channel.home.slice('channel:'.length)), about: channel?.about ?? (doc ? `${doc.where} · discussion` : ''), rows, latest, waiting: [], here } }
  } catch (err) {
    return { t: 'failed', message: `Messages couldn't be read: ${(err as Error).message}`, again: true }
  }
}

/** How long a burst of facts rests before the place is read again. */
const SETTLE_MS = 120

type Preview = { t: 'document'; doc: DocumentLink } | { t: 'image'; src: string; name: string; message: number }
type Inside = { preview: Preview; show(target: Preview, place: Place): void }

/** Goes on with a document's discussion at its home, its composer started on `section` when one is named. */
type Discussing = (section?: string) => void

/**
 * Where each document's discussion goes on in this page, by the key of the document drawn: an open dialog drawing it,
 * else the Discuss button in its head (`toolbar`). `dialogsAt` holds each open dialog by the home it discusses, so a
 * Discuss button drawn inside it goes on there instead of opening another over it. Each key holds every holder drawn
 * now, the latest last, so one closing uncovers the one drawn before it (one document in two panes).
 */
type Holders = Map<string, Discussing[]>
const dialogsOn: Holders = new Map()
const buttonsOn: Holders = new Map()
const dialogsAt: Holders = new Map()

const held = (map: Holders, key: string, fn: Discussing) => {
  map.set(key, [...(map.get(key) ?? []), fn])
  return () => {
    const rest = (map.get(key) ?? []).filter((f) => f !== fn)
    if (rest.length) map.set(key, rest)
    else map.delete(key)
  }
}

const topOf = (map: Holders, key: string): Discussing | undefined => map.get(key)?.at(-1)

const rememberDiscussionWidth = (split: HTMLElement, store: ViewCtx['tower']['store']) => {
  const key = 'comms.discussion.split'
  let committed = false
  const apply = (size: number | null) => {
    if (size === null) split.removeAttribute('size')
    else split.setAttribute('size', `${size}px`)
  }
  void store.get(key).then((size) => {
    if (!committed && split.isConnected && typeof size === 'number') apply(size)
  })
  split.addEventListener('sizecommit', (event) => {
    if (event.target !== split) return
    committed = true
    const { value } = (event as CustomEvent<{ value: number | null }>).detail
    apply(value)
    store.set(key, value)
  })
}

/**
 * The key a document link is drawn by: its copy in the checkout it was found in, else its home. The same file is the
 * same document wherever it is shown.
 */
const documentKey = (doc: DocumentLink) =>
  doc.location.t === 'worktree' && doc.location.checkout ? `doc-copy:${doc.location.checkout}/${doc.home.slice(4)}` : doc.home

/** Whether the discussion beside a document or an image starts shown, as the viewer last chose it. */
const THREAD_SHOWN = 'comms.discussion.shown'

/** What a discussion holds, as its controls say it: `3 messages`, `no messages yet`. */
const messagesWords = (count: number) => (count ? `${count} message${count === 1 ? '' : 's'}` : 'no messages yet')

/** What a document's unsent notes add to its control's words: ` · 2 unsent notes`, nothing with none. */
const unsentWords = (unsent: number) => (unsent ? ` · ${unsent} unsent note${unsent === 1 ? '' : 's'}` : '')

/**
 * How many messages a discussion holds, told to `told` now and again as it changes: every thread at a document's
 * `home`, or the one thread of an attached image, by its `root`. It is counted again as a thread starts at that home or
 * a reply names a counted thread's root (one naming another reply in it waits for the next). It follows the log before
 * its first read, so nothing written between the two goes uncounted. An answer to an earlier read, arriving after a
 * later one, is dropped. Answers what stops it, and `counted`, settled once the first read is told or failed.
 */
const watchMessageCount = (tower: ViewCtx['tower'], at: { home: string } | { root: number }, told: (count: number) => void, toast: (text: string) => void) => {
  let closed = false
  /** The roots of the threads counted, whose replies change the count. */
  let roots = new Set<number>()
  /** The latest count asked for. */
  let asked = 0
  const read = 'root' in at ? `messaging/threads?q=m${at.root}&limit=1` : `messaging/threads?home=${q(at.home)}&limit=500`
  const recount = () => {
    const n = ++asked
    return tower.get(read as 'messaging/threads').then(({ threads }) => {
      if (closed || n !== asked) return
      roots = new Set(threads.map((t) => t.root))
      told(threads.reduce((sum, t) => sum + t.size, 0))
    }, (err: Error) => toast(`The discussion's messages couldn't be counted: ${err.message}`))
  }
  let unwatch: (() => void) | undefined
  const counted = tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts').then(({ last: from }) => {
    if (closed) return
    unwatch = tower.messaging(from, (msg) => {
      if (msg.t !== 'fact') return toast(msg.message)
      const { fact } = msg
      if ((fact.t === 'post' && 'home' in at && fact.home === at.home) || (fact.t === 'reply' && roots.has(fact.re))) void recount()
    })
    return recount()
  }, (err: Error) => toast(`The discussion's messages couldn't be followed: ${err.message}`))
  return { stop: () => ((closed = true), unwatch?.()), counted }
}

/** A document's unsent notes, shown beside its discussion's count: a quote mark and `2 notes`. */
const UNSENT_HTML = `<span class="unsent" hidden>${QUOTE}<span></span></span>`

const drawUnsent = (button: HTMLElement, unsent: number) => {
  const notes = button.querySelector<HTMLElement>('.unsent')!
  notes.hidden = !unsent
  notes.querySelector('span')!.textContent = unsent ? notesWords(unsent) : ''
}

/**
 * The toggle at the end of the dialog's bar that shows and hides the discussion beside what it opened, starting as
 * the viewer last chose it (hidden at first), its words saying how many messages the discussion holds
 * (`watchMessageCount`) and, for a document, how many notes on it are unsent. `show` opens it without changing that
 * choice, for a press that starts a message in it.
 */
const threadToggle = (col: HTMLElement, tower: ViewCtx['tower'], toast: (text: string) => void, preview: Preview, place: Place) => {
  const button = col.querySelector<HTMLButtonElement>('.thread-toggle')!
  let open = false
  let chosen = false
  let count = 0
  let unsent = 0
  const draw = () => {
    col.classList.toggle('thread-open', open)
    button.setAttribute('aria-pressed', String(open))
    button.querySelector('span')!.textContent = count ? String(count) : ''
    drawUnsent(button, unsent)
    button.ariaLabel = button.dataset.tip = `${open ? 'Hide' : 'Show'} the discussion · ${messagesWords(count)}${unsentWords(unsent)}`
  }
  const set = (on: boolean) => {
    chosen = true
    open = on
    draw()
  }
  button.onclick = () => {
    set(!open)
    tower.store.set(THREAD_SHOWN, open)
  }
  void tower.store.get(THREAD_SHOWN).then((stored) => {
    if (!chosen && stored === true) ((open = true), draw())
  })
  const at = preview.t === 'image' ? { root: place.open! } : { home: place.home }
  const { stop: uncount } = watchMessageCount(tower, at, (next) => ((count = next), draw()), toast)
  const unstore = preview.t === 'document' ? watchNotes(tower, (notes) => ((unsent = notes[preview.doc.home] ?? 0), draw())) : () => {}
  draw()
  return {
    show: () => set(true),
    close: () => (uncount(), unstore()),
  }
}

export const discussion = (ctx: ViewCtx) => {
  const dialog = document.createElement('tower-dialog')
  dialog.className = 'image-preview'
  document.body.append(dialog)
  let board = ctx.board
  let current: Awaited<ReturnType<Mount>> | undefined
  /** The document the dialog draws, by the view the renderer picks for its type, and its key on the board. */
  let drawn: { key: string; region: ReturnType<ViewCtx['kit']['region']> } | undefined
  let unhold: (() => void)[] = []
  const frameEscape = (event: MessageEvent) => {
    const msg = event.data
    if (msg?.t !== 'key' || msg.key !== 'Escape' || msg.mods?.length !== 0) return
    const frames = [...dialog.body.querySelectorAll('article iframe')]
    if (!frames.some((f) => f instanceof HTMLIFrameElement && event.source === f.contentWindow && document.activeElement === f)) return
    dialog.open = false
    clear()
  }
  const clear = () => {
    window.removeEventListener('message', frameEscape)
    unhold.forEach((fn) => fn())
    unhold = []
    current?.close()
    current = undefined
    drawn?.region.close()
    drawn = undefined
    dialog.body.replaceChildren()
  }
  dialog.addEventListener('openchange', (event) => {
    if (event.target === dialog && !(event as CustomEvent).detail.value) clear()
  })
  /**
   * A document frame the drawn view wrote (a srcdoc where nothing runs) keeps its keys from the page, so Escape pressed
   * in it closes the dialog here, heard on its document at each load. WebKit runs no listener in such a document.
   */
  dialog.addEventListener('load', (event) => {
    const frame = event.target
    if (!(frame instanceof HTMLIFrameElement) || frame.sandbox.contains('allow-scripts') || frame.contentDocument?.URL !== 'about:srcdoc') return
    frame.contentDocument.addEventListener('keydown', (key) => {
      if (key.key !== 'Escape' || key.defaultPrevented || key.altKey || key.ctrlKey || key.metaKey || key.shiftKey) return
      dialog.open = false
      clear()
    })
  }, true)

  const show = (preview: Preview, place: Place) => {
    clear()
    const discussionOnly = preview.t === 'document' && preview.doc.home.startsWith('path:')
    dialog.body.innerHTML = discussionOnly ? '<div class="reading" data-discussion></div>' : `<div class="reading-col">
      <div class="reading-bar"><span class="where"></span><button type="button" class="icon-btn thread-toggle" aria-pressed="false">${ICON.thread}<span></span>${UNSENT_HTML}</button></div>
      <tower-split class="reading" data-owned="children" sized="last" step="0" label="Discussion width"
        tip="Drag to resize the discussion · double-click for its usual width"
        default-size="calc(100% / 2.4)" min="min(340px, 45%)" max="calc(100% - min(320px, 45%))">
        <article></article><div data-discussion></div>
      </tower-split></div>`
    const split = dialog.body.querySelector('tower-split')
    if (split) rememberDiscussionWidth(split, ctx.tower.store)
    const article = dialog.body.querySelector('article')
    const pane = dialog.body.querySelector<HTMLElement>('[data-discussion]')!
    const thread = split && threadToggle(dialog.body.querySelector<HTMLElement>('.reading-col')!, ctx.tower, ctx.kit.toast, preview, place)
    if (thread) unhold.push(thread.close)
    /** Where the pane is, and its mount once it settles. */
    let at = place
    let mounting: Promise<void> = Promise.resolve()
    const drawPane = (to: Place) => {
      current?.close()
      current = undefined
      at = to
      const next = document.createElement('div')
      next.dataset.view = ID
      pane.replaceChildren(next)
      mounting = messages(next, { ...ctx, board, args: argsOf(to) }, { preview, show: navigate }).then((mounted) => {
        if (!next.isConnected) return mounted.close()
        current = mounted
        mounted.update(board, ctx.subject)
      }).catch((err: Error) => ctx.kit.toast(err.message))
    }
    const navigate = (target: Preview, to: Place) => {
      if (target !== preview) return show(target, to)
      drawPane(to)
      dialog.querySelector<HTMLElement>('ui-dialog-content')!.focus()
    }
    const name = preview.t === 'image' ? preview.name : preview.doc.home.split('/').pop()!
    dialog.setAttribute('label', name)
    if (preview.t === 'image') {
      article!.append(zoomImage(preview.src, name))
    } else {
      const { doc } = preview
      const home = doc.home
      const discuss: Discussing = (section) => {
        thread?.show()
        if (at.home !== home || at.open !== undefined) drawPane({ home })
        void mounting.then(() => {
          const box = pane.querySelector<HTMLTextAreaElement>('[data-composer="home"] textarea')
          if (!box) return
          if (section) box.setRangeText(`About “${section}” — `, 0, 0, 'end')
          box.dispatchEvent(new Event('input', { bubbles: true }))
          box.focus()
        })
      }
      unhold.push(held(dialogsAt, home, discuss))
      if (article) {
        const key = documentKey(doc)
        const subject = subjectAt(board, key)!
        const gone = doc.location.t === 'gone'
        const where = dialog.body.querySelector<HTMLElement>('.reading-bar .where')!
        const copy = copyLabel(doc) || 'in the hub'
        where.textContent = `${home.slice(4, home.lastIndexOf('/'))} · ${copy}`
        where.title = `${home.slice(4)} · ${copy}`
        if (!gone) {
          where.insertAdjacentHTML('afterend', `<button type="button" class="open-main">Open in the main pane</button>${ctx.kit.menuButton?.(`${ctx.scope}/dialog`, key, `${name}: menu`) ?? ''}`)
          dialog.body.querySelector('.reading-bar .open-main')!.addEventListener('click', () => {
            dialog.open = false
            clear()
            ctx.kit.display(subject)
          })
        }
        article.classList.add('document')
        article.innerHTML = '<div class="drawn"></div>'
        const body = article.querySelector<HTMLElement>('.drawn')!
        if (gone) body.textContent = 'This file is gone. Its discussion is still here.'
        else {
          drawn = { key, region: ctx.kit.region(body, 'board.main', subject) }
          unhold.push(held(dialogsOn, key, discuss))
          window.addEventListener('message', frameEscape)
        }
      }
    }
    drawPane(place)
    if (dialog.open) dialog.querySelector<HTMLElement>('ui-dialog-content')!.focus()
    else dialog.open = true
    return thread
  }
  return {
    show,
    /** Shows what `preview` holds with its discussion shown, whatever the viewer last chose for the toggle. */
    discuss: (preview: Preview, place: Place) => show(preview, place)?.show(),
    update(next: Board) {
      board = next
      current?.update(next, ctx.subject)
      if (drawn) drawn.region.update(subjectAt(next, drawn.key)!)
    },
    close() {
      dialog.open = false
      clear()
      dialog.remove()
    },
  }
}

/**
 * "Discuss this section", on each section and sub-section of a document: the document's discussion, its home's
 * composer started on the heading, in the dialog drawing the document or by the document's Discuss button.
 */
export const discussSection = ({ target, kit }: { target: Subject; kit: Pick<ViewCtx['kit'], 'toast'> }) => {
  const { of, heading, title } = target.value as { of: string; heading?: string; title?: string }
  const go = topOf(dialogsOn, of) ?? topOf(buttonsOn, of)
  if (!go) return kit.toast('This document has no discussion here: open it where its Discuss button is.')
  go(heading ?? title)
}

export const mount: Mount = (host, ctx) => messages(host, ctx, undefined)

const messages = async (host: HTMLElement, ctx: ViewCtx, inside: Inside | undefined): Promise<Awaited<ReturnType<Mount>>> => {

  const { tower, kit } = ctx
  const place = placeOf(ctx.args)
  let board = ctx.board
  let shown: Shown = { t: 'reading' }
  const feed = place.home === WAITING
  const picker = `comms-react-${++mounts}`
  const who = `comms-who-${mounts}`
  const splitKey = 'comms.split'
  const homeDraftKey = `draft:home:${place.home}`
  const threadDraftKey = `draft:thread:${argsOf({ home: place.home, open: place.open }).join('/')}`
  /** Where `ctx.state` keeps a draft in `tower.store`: under this view's own id, Messages' or a document's Discussion's. */
  const keptDraft = (key: string) => ({ t: 'kept' as const, key: `view.comms/${inside ? 'discussion' : 'home'}.${key}` })
  /** What each composer writes to: the thread open, or the place, a direct conversation or a document by its key. */
  const homeTo = isDirect(place.home) ? directSubject(place.home.slice(1)).key : place.home.startsWith('doc:') ? place.home : 'board'
  /** What extensions put beside each composer's Attach (`composer.tools`), each mounted once its draft is restored. */
  const tools: RegionHandle[] = []
  const split = place.open !== undefined
  const saved = split && !inside ? await tower.store.get(splitKey) : undefined
  const owner = inside ? undefined : discussion(ctx)
  const show = inside?.show ?? owner!.show
  const size = typeof saved === 'number' ? ` size="${saved}px"` : ''
  /**
   * A document's discussion in the main pane shows the document at its top (`subjectBlock`): inside the document's
   * dialog, the document is beside it.
   */
  const subjectHome = !inside && place.home.startsWith('doc:') ? place.home : undefined
  const listPane = `<section class="pane">${subjectHome ? '<div class="subject-slot"></div>' : ''}<div class="msgs" data-list></div>${feed || inside?.preview.t === 'image' ? '' : composerHtml('home', 'Message')}</section>`
  const detailPane = `<section class="pane detail"><header class="head" data-thead></header><div class="msgs" data-tlist></div>${composerHtml('thread', 'Reply in the thread')}</section>`
  host.innerHTML = `<style>${viewLayer(STYLE)}${componentsLayer(markdownCss + badgeCss)}</style>
  <div class="comms"><header class="head" data-head></header>${inside && split ? listPane + detailPane : split ? `<tower-split step="0" label="Resize message list" default-size="${feed ? '36%' : '60%'}" min="min(280px, 45%)" max="calc(100% - min(320px, 45%))"${size} data-owned="children">${listPane}${detailPane}</tower-split>` : listPane}</div>${popoverHtml(picker, 'Add reaction', { align: 'end' }, 'picker')}<tower-menu id="${touchMenuId(picker)}" presentation="auto" data-owned="children"></tower-menu><tower-menu id="${documentMenuId(picker)}" presentation="auto" data-owned="children"></tower-menu><tower-worker-card id="${who}" acts="open message" data-owned="children"></tower-worker-card>`
  const splitter = host.querySelector('tower-split')
  splitter?.addEventListener('sizecommit', (event) => {
    if (event.target === splitter) tower.store.set(splitKey, (event as CustomEvent<{ value: number | null }>).detail.value)
  })
  if (place.home.startsWith('channel:')) {
    host.insertAdjacentHTML('beforeend', '<tower-dialog class="channel-editor" label="Edit channel" data-owned="children"></tower-dialog>')
    const editor = host.querySelector<HTMLElementTagNameMap['tower-dialog']>('.channel-editor')!
    editor.body.innerHTML = `<form>
      <label>Name <input name="name" type="text" required pattern="[a-z0-9][a-z0-9\\-]*" title="Start with a lowercase letter or digit. Use lowercase letters, digits and dashes." autocomplete="off" spellcheck="false"></label>
      <label>About <textarea name="about" rows="3"></textarea></label>
      <div role="alert"></div>
      <footer><button class="secondary" type="button">Cancel</button><button class="primary" type="submit">Save</button></footer>
    </form>`
    const form = editor.body.querySelector('form')!
    const name = form.querySelector('input')!
    const about = form.querySelector('textarea')!
    const error = form.querySelector('[role="alert"]')!
    const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!
    form.querySelector('button[type="button"]')!.addEventListener('click', () => { editor.open = false })
    host.querySelector('[data-head]')!.addEventListener('click', (event) => {
      const trigger = (event.target as Element).closest<HTMLButtonElement>('[data-edit-channel]')
      if (!trigger || save.disabled || shown.t !== 'read') return
      name.value = shown.read.title.slice(1)
      about.value = shown.read.about ?? ''
      error.textContent = ''
      trigger.focus()
      editor.open = true
    })
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (save.disabled || shown.t !== 'read' || shown.read.channel === undefined) return
      save.disabled = true
      error.textContent = ''
      await tower.call('messaging/describe', { channel: shown.read.channel, name: name.value, about: about.value }).then(
        () => { editor.open = false },
        (err: Error) => { error.textContent = err.message },
      )
      save.disabled = false
    })
  }
  const pop = host.querySelector<TowerPopover>(`#${picker}`)!
  let page: Reactions
  /** The message the picker is open for. */
  let picking: { message: MessageView; trigger: HTMLElement } | undefined
  /** Reacts to the message the picker is open for with `emoji`, or takes the user's reaction back, and closes the picker. */
  const react = (emoji: string) => {
    if (!picking) return
    const { message, trigger } = picking
    const mine = mineOf(message, emoji)
    pop.open = false
    const last = mine && message.reactions?.length === 1 && message.reactions[0]?.by.length === 1
    const focus = last && trigger.closest('.reacts') ? trigger.closest<HTMLElement>('.msg') : trigger
    focus?.focus({ preventScroll: true })
    void call(mine ? 'messaging/unreact' : 'messaging/react', { m: message.n, emoji }).catch(failed)
  }
  const picks = pickerOf(pop, picker, react, (err) => failed(err))
  const $ = (sel: string) => host.querySelector<HTMLElement>(sel)
  const list = $('[data-list]')!
  const tlist = $('[data-tlist]')
  let placed = false

  const atBottom = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 40
  /** Keeps a list at its end as an image in it loads and grows it, while the reader is at its end. */
  const keepEnd = (el: HTMLElement) => {
    let pinned = true
    el.addEventListener('scroll', () => void (pinned = atBottom(el)), { passive: true })
    el.addEventListener('load', ({ target }) => {
      if (target instanceof HTMLImageElement) sizeLoadedPair(target)
      if (pinned) el.scrollTop = el.scrollHeight
    }, true)
  }
  if (!feed) keepEnd(list)
  if (tlist) keepEnd(tlist)
  /**
   * What the user sent under the draft `key` that the read doesn't hold yet, as the list draws messages: an echo the
   * read holds by its number is dropped from the draft here.
   */
  const sentOf = (key: string, read: Read, root: number | undefined) => {
    const draft = draftOf(key)
    draft.echoes = draft.echoes.filter((e) => e.n === undefined || !messageOf(read, e.n))
    return draft.echoes.map((e) => echoView(e, place.home, root))
  }
  /** The list the user just sent in, so the draw that shows what they sent scrolls it to the end wherever it was. */
  let toEnd: HTMLElement | null = null
  const documentMenu = (key: string) => {
    const label = `${documentWords(place.home)?.name ?? key}: menu`
    return kit.menuButton?.(`${ctx.scope}/head`, key, label) ?? `<tower-menu-button for="${documentMenuId(picker)}" payload="${esc(key)}" label="${esc(label)}" data-owned="children"></tower-menu-button>`
  }
  const head = (read: Read) => inside?.preview.t === 'document'
    ? homeHeadHtml(board, place, { ...read, title: 'Discussion' }, documentMenu)
    : feed ? waitingHeadHtml(read) : homeHeadHtml(board, place, read, documentMenu)
  /** The ⋯ on a message, opening its subject menu: its markdown copied, extensions' actions on it. */
  const menu: MenuOf = (m) => kit.menuButton?.('comms/message', `message:${m.n}`, `m${m.n}: menu`) ?? ''
  /** The messages drawn, each published on the page's bus, by key, as a subject its menu and passages are on. */
  let published = new Set<string>()
  const publish = (messages: readonly MessageView[]) => {
    const drawn = new Map(messages.filter((m) => m.n > 0).map((m) => [`message:${m.n}`, m]))
    for (const key of published) if (!drawn.has(key)) kit.bus.clear(key)
    for (const [key, m] of drawn) if (!published.has(key)) kit.bus.publish(messageSubject({ n: m.n, root: m.root, home: m.home, author: m.author.w, text: m.text }), `thread:${m.root}`)
    published = new Set(drawn.keys())
  }
  /**
   * What a range picked in a list is a pick of: the message whose words hold it all, and the source lines of the
   * blocks it spans there. A range that runs on past the words without picking more, as a triple-click on a message's last paragraph
   * does, is in them.
   */
  const pickedIn = (range: Range): { of: Subject; picked: Picked } | undefined => {
    const textOf = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-row] .text')
    const text = textOf(range.startContainer)
    if (!text || shown.t !== 'read') return undefined
    if (textOf(range.endContainer) !== text) {
      const past = range.cloneRange()
      past.setStartAfter(text)
      if (past.toString().trim() !== '') return undefined
    }
    const n = Number(text.closest<HTMLElement>('[data-row]')!.dataset.row)
    const m = n > 0 ? shownMessages(shown.read).find((m) => m.n === n) : undefined
    if (!m) return undefined
    const quote = range.toString().trim()
    return { of: messageSubject({ n: m.n, root: m.root, home: m.home, author: m.author.w, text: m.text }), picked: { quote, ...sourceLinesIn(text, range) } }
  }
  const passages = [list, tlist].flatMap((el) => (el ? [pickPassages(el, host, kit, pageSource(el, pickedIn))] : []))
  const subjectSlot = host.querySelector<HTMLElement>('.subject-slot')
  const subject = subjectSlot && subjectHome ? subjectBlock(subjectSlot, ctx, subjectHome, `${picker}-glance`, () => void previewDocument(subjectHome, subjectHome).catch(failed)) : undefined
  /** The document at the top drawn as the board has it now, once the read has said which copy it is. */
  const drawSubject = (read: Read) => subject?.show(read.document ? subjectAt(board, read.document) : undefined)
  const draw = () => {
    const now = kit.now?.() ?? Date.now()
    const stick = [list, tlist].map((el) => !!el && (el === toEnd || !placed || atBottom(el)))
    toEnd = null
    $('.comms')!.classList.toggle('failed', shown.t === 'failed')
    publish(shown.t === 'read' ? shownMessages(shown.read) : [])
    if (shown.t !== 'read') {
      morph($('[data-head]')!, '')
      morph(list, shown.t === 'failed' ? `<p class="failed">${esc(shown.message)}</p>` : '')
      if (tlist) {
        morph($('[data-thead]')!, '')
        morph(tlist, '')
      }
      return
    }
    const { read } = shown
    const channels = new Map(read.channels.map((channel) => [channel.name, channel.home]))
    const refLinks: RefLinks = {
      channel: (name) => {
        const home = channels.get(name)
        return home && to({ home })
      },
      message: (n) => {
        const where = placesOfMessages.get(n)
        return where ? to(where) : undefined
      },
    }
    const focused = host.querySelector('.reacts :focus')?.closest<HTMLElement>('.msg')
    const focusedMessage = focused && messageOf(read, Number(focused.dataset.row))
    morph($('[data-head]')!, head(read))
    drawSubject(read)
    morph(list, feed ? waitingHtml(board, who, read, link, refLinks, menu) : listHtml(board, picker, who, read, sentOf(homeDraftKey, read, undefined), now, link, refLinks, menu))
    const composer = host.querySelector<HTMLElement>('[data-composer="home"]')
    composer?.setAttribute('placeholder', inside?.preview.t === 'document' ? `Message about ${place.home.split('/').pop()}` : `Message ${read.title}`)
    if (tlist && read.open) {
      morph($('[data-thead]')!, threadHeadHtml(board, read, place, to, inside?.preview.t === 'document' ? 'Discussion' : read.title, !!subject))
      morph(tlist, threadHtml(board, picker, who, read, sentOf(threadDraftKey, read, read.open.root.n), now, refLinks, menu))
      if (inside?.preview.t === 'image') {
        const { message, src } = inside.preview
        for (const img of tlist.querySelectorAll<HTMLImageElement>(`[data-row="${message}"] [data-image] img`)) {
          if (img.src === src) img.parentElement!.remove()
        }
        $('[data-thead]')!.querySelectorAll('.back, .close').forEach((link) => link.remove())
      }
      const { ack } = replyOf(read.open, new Set(read.pending.keys()))
      const say = host.querySelector<HTMLElement>('[data-composer="thread"] .say')
      if (say && !say.classList.contains('refused')) say.textContent = ack.length ? `Replying clears ${ack.map((n) => `m${n}`).join(', ')} from Messages for you` : ''
    }
    for (const pane of [list, tlist]) if (pane) sizeImagePairs(pane)
    if (focusedMessage && !focusedMessage.reactions?.length) focused?.focus({ preventScroll: true })
    if (!feed && stick[0]) list.scrollTop = list.scrollHeight
    if (tlist && stick[1]) tlist.scrollTop = tlist.scrollHeight
    if (!placed && place.open !== undefined && !feed) list.querySelector(`[data-row="${place.open}"]`)?.scrollIntoView({ block: 'center' })
    if (!placed && place.at !== undefined) arrive(place.at)
    placed = true
  }

  /** What of a drawn read the board changes, drawn again: the head, and each avatar's lamp and context ring. */
  const relamp = (read: Read) => {
    morph($('[data-head]')!, head(read))
    const faces = new Map(shownWorkers(read).map((w) => {
      const card = workerCardOf(board, w)
      return [w, { lamp: lampClassOf(card), ring: ringOf(board, card) }]
    }))
    for (const av of host.querySelectorAll<HTMLElement>('button.av[data-worker]')) {
      const w = av.dataset.worker!
      // A local echo can precede the user's first appearance in the read.
      if (w === USER) continue
      const { lamp, ring } = faces.get(w)!
      if (av.getAttribute('style') !== ring.style) {
        av.setAttribute('style', ring.style)
        const cls = `av worker-face${ring.cls}`
        if (av.className !== cls) av.className = cls
      }
      if (av.querySelector('.lamp')?.className !== lamp) morph(av, avatarInnerHtml(board, w, lamp))
    }
  }

  let reading: Promise<void> | undefined
  let again = false
  const reread = (): Promise<void> => {
    if (reading) return ((again = true), reading)
    reading = readPlace(tower, place, inside?.preview)
      .then((next) => {
        reading = undefined
        if (closed || !host.isConnected) return
        shown = next
        if (shown.t === 'failed' && shown.again) retry.failed()
        else retry.landed()
        draw()
        if (shown.t === 'read') void placeMessages(shown.read)
        for (const offer of offers) offer.refresh()
        markSeen()
        if (again) return ((again = false), reread())
      })
    return reading
  }
  const retry = retryReads(() => void reread())
  let settle: ReturnType<typeof setTimeout> | undefined
  const soon = () => {
    clearTimeout(settle)
    settle = setTimeout(reread, SETTLE_MS)
  }

  const locationOf = (to: Place) => ({ view: ID, subject: 'board', args: argsOf(to) })
  const to: To = (p) => `href="${esc(kit.href?.(locationOf(p)) ?? '#')}" data-go="${esc(JSON.stringify(argsOf(p)))}"`
  const link: Link = (root) => to({ home: place.home, open: root })
  /** Goes to a place as a link to it would, since this view reads its place once and a renderer's `go` may follow it in place. */
  const goTo = (p: Place) => {
    const href = kit.href?.(locationOf(p))
    if (href) return location.assign(href)
    kit.go(locationOf(p))
  }
  const call = (verb: string, body: unknown) => (tower.call as (v: string, b: unknown) => Promise<unknown>)(verb, body)
  const failed = (err: Error) => kit.toast(err.message)

  /** A null place keeps a pending or missing reference as plain text. */
  const placesOfMessages = new Map<number, Place | null>()
  const placeMessages = async (read: Read) => {
    const named = new Set(shownMessages(read).flatMap((m) => [
      ...[...messageReferences(m.text)].map((r) => Number(r[1])),
      ...(m.subjects ?? []).filter((s) => !s.gone && (s.kind === 'message' || s.kind === 'thread')).map((s) => Number(s.key.slice(s.kind.length + 1))),
    ]))
    const unread = [...named].filter((n) => Number.isSafeInteger(n) && !placesOfMessages.has(n))
    if (!unread.length) return
    for (const n of unread) placesOfMessages.set(n, null)
    // Even sixteen-digit ids and their commas fit the query's 12,000-character limit.
    while (unread.length) {
      try {
        const ids = unread.splice(0, 700).join(',')
        const { locations } = await tower.get(`messaging/locations?ids=${ids}` as 'messaging/locations')
        if (closed || !host.isConnected) return
        for (const { n, root, home, author, peers } of locations) {
          placesOfMessages.set(n, { home: threadHome(home, author, peers[0]), open: root, at: n })
        }
      } catch (err) {
        if (!closed && host.isConnected) failed(err as Error)
        break
      }
    }
    if (!closed && host.isConnected) draw()
  }

  /**
   * Reply on a message in the open thread: the thread's box starts with "About m<n>" on a line of its own, in place of
   * the one an earlier Reply put there, what the user wrote kept after it, and takes the focus at the end of its text.
   * Sent with that line, the reply answers message `n`, so its author hears back (`aboutIn`).
   */
  const replyTo = (n: number) => {
    const box = host.querySelector<HTMLTextAreaElement>('[data-composer="thread"] textarea')!
    box.setRangeText(aboutLine(n), 0, aboutLength(box.value))
    box.dispatchEvent(new Event('input', { bubbles: true }))
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }
  /** Scrolls to the message numbered `n` in each pane that shows it, and flashes it there so the eye finds it. */
  const arrive = (n: number) => {
    for (const row of host.querySelectorAll<HTMLElement>(`[data-row="${n}"]`)) {
      row.scrollIntoView({ block: 'center' })
      const style = getComputedStyle(row)
      const tint = style.getPropertyValue('--arrived')
      row.animate([{ backgroundColor: tint }, { backgroundColor: tint, offset: 0.4 }, { backgroundColor: style.backgroundColor }], { duration: 2400, easing: reducedMotion() ? 'step-end' : 'ease-out' })
    }
  }

  /** Hidden while another tab or rail entry is shown over it: nothing it holds is seen then. */
  let hidden = false
  /** Once the view is closed: a send it started still ends, but reads nothing into it. */
  let closed = false
  /** The message the place was last marked seen up to from here, so a board still behind doesn't ask twice. */
  let marked = 0
  /** Marks the place seen up to its newest message while it is open and seen, when the Inbox keeps marks. */
  const markSeen = () => {
    if (hidden || document.visibilityState !== 'visible' || shown.t !== 'read' || !shown.read.latest) return
    const seen = inbox.homesSeenOn(board)
    const through = shown.read.latest
    if (!seen || through <= Math.max(marked, seen.seen[place.home] ?? 0)) return
    marked = through
    void call(...inbox.homeSeenCall(place.home, through)).catch(failed)
  }
  document.addEventListener('visibilitychange', markSeen)

  /** The workers and channels each composer suggests, ranked by where it writes: the place, or the thread open in it. */
  const offers = [...host.querySelectorAll('tower-trigger-menu')].map((menu) => offerMentions(menu, {
    tower,
    board: () => board,
    place: () => {
      const read = shown.t === 'read' ? shown.read : undefined
      const at = read?.mentions ?? { floor: undefined, followers: new Set<string>(), history: [] }
      const thread = menu.closest('[data-composer="thread"]') ? read?.open : undefined
      const context = (thread && read?.threadMentions) || at
      return { ...context, floor: context.floor ?? ctx.subject.project, thread: thread ? [thread.root, ...thread.replies] : [] }
    },
    failed,
  }))

  const composerListeners = new AbortController()
  /** The echoes of either composer drawn again as they come and go, wherever the send that made them started. */
  for (const key of [homeDraftKey, threadDraftKey]) draftOf(key).changes.addEventListener('echo', () => draw(), { signal: composerListeners.signal })
  for (const composer of host.querySelectorAll('tower-composer')) {
    const kind = composer.dataset.composer!
    const box = composer.box
    const say = composer.querySelector<HTMLElement>('.say')!
    const pending = composer.querySelector<HTMLElement>('[data-pending]')!
    const draftKey = kind === 'home' ? homeDraftKey : threadDraftKey
    const draft = draftOf(draftKey)
    const attached = draft.files
    composer.items = attached
    const drawPending = () => {
      morph(pending, pendingHtml(attached))
      composer.toggleAttribute('disabled', draft.sending || draft.reading > 0)
    }
    const changed = () => draft.changes.dispatchEvent(new Event('change'))
    draft.changes.addEventListener('change', drawPending, { signal: composerListeners.signal })
    drawPending()
    const drawStatus = () => {
      say.textContent = draft.error
      say.classList.toggle('refused', Boolean(draft.error))
    }
    let restoreWords = true
    draft.changes.addEventListener('sent', (event) => {
      restoreWords = false
      box.value = (event as CustomEvent<string>).detail
    }, { signal: composerListeners.signal })
    draft.changes.addEventListener('status', drawStatus, { signal: composerListeners.signal })
    drawStatus()
    const attach = async (files: File[]) => {
      const taken = files.filter((file) => !attachRefusal(file))
      draft.reading++
      changed()
      const read = await Promise.allSettled(taken.map(heldInPage))
      draft.reading--
      const unread = read.flatMap((r, i) => (r.status === 'rejected' ? [`${taken[i]!.name} could not be read (${(r.reason as Error).message}): attach it again`] : []))
      draft.error = [...files.map(attachRefusal).filter(Boolean), ...unread].join(' · ')
      draft.changes.dispatchEvent(new Event('status'))
      for (const r of read) if (r.status === 'fulfilled') attached.push({ file: r.value, ...(DRAWN.test(r.value.type) && { url: URL.createObjectURL(r.value) }) })
      changed()
      if (box.isConnected) box.focus()
    }
    const unattach = (i: number) => {
      if (draft.sending) return
      const [gone] = attached.splice(i, 1)
      if (gone?.url) URL.revokeObjectURL(gone.url)
      changed()
    }
    const keepAll = async (going: readonly Attached[]) => {
      const lines = []
      for (const a of going) lines.push(await keepAttachment(tower, board, a))
      return lines
    }
    composer.addEventListener('attach', (e) => void attach((e as CustomEvent<File[]>).detail))
    pending.addEventListener('click', (e) => {
      const at = (e.target as Element).closest<HTMLElement>('[data-unattach]')
      if (at) unattach(Number(at.dataset.unattach))
    })
    void ctx.state.get(draftKey).then((kept) => {
      if (closed) return
      if (restoreWords && typeof kept === 'string' && !box.value) box.value = kept
      tools.push(composerTools(composer, kit, keptDraft(draftKey), kind === 'thread' && place.open !== undefined ? threadSubject(place.open).key : homeTo))
    })
    draft.changes.addEventListener('words', (event) => {
      const words = (event as CustomEvent<string>).detail
      if (box.value !== words) box.value = words
    }, { signal: composerListeners.signal })
    box.addEventListener('input', () => {
      ctx.state.set(draftKey, box.value)
      draft.changes.dispatchEvent(new CustomEvent('words', { detail: box.value }))
    })
    composer.addEventListener('send', async (e) => {
      if (shown.t !== 'read') return
      const { text, items: going } = (e as CustomEvent<ComposerSend<Attached>>).detail
      const words = text.trim()
      draft.sending = true
      changed()
      draft.error = ''
      draft.changes.dispatchEvent(new Event('status'))
      const open = shown.read.open
      const waiting = new Set(shown.read.pending.keys())
      /** Drawn as soon as its text is whole, attachments kept, while the tower writes it. */
      let echo: Echo | undefined
      const echoed = () => draft.changes.dispatchEvent(new Event('echo'))
      const unecho = () => {
        if (!echo) return
        draft.echoes = draft.echoes.filter((e) => e !== echo)
        echoed()
      }
      const written = keepAll(going).then((lines) => {
        const text = withAttachments(words, lines)
        echo = { key: ++echoes, text, at: new Date(kit.now?.() ?? Date.now()).toISOString() }
        draft.echoes.push(echo)
        toEnd = kind === 'thread' ? tlist : list
        echoed()
        const about = open && aboutIn(open, text)
        return (kind === 'thread' && open
          ? call('messaging/reply', { text, ...replyOf(open, waiting), ...(about !== undefined && { re: about }), ...(inside?.preview.t === 'image' && { re: inside.preview.message }) })
          : call('messaging/post', { home: place.home, text })) as Promise<{ n: number }>
      })
      await written.then(
        ({ n }) => {
          /** Words written while it was sent, typed or handed in by a tool, stay in the box. */
          const left = box.value.startsWith(text) ? box.value.slice(text.length).trimStart() : box.value
          ctx.state.set(draftKey, left)
          draft.changes.dispatchEvent(new CustomEvent('sent', { detail: left }))
          for (const a of going) {
            if (a.url) URL.revokeObjectURL(a.url)
            attached.splice(attached.indexOf(a), 1)
          }
          echo!.n = n
          /**
           * The place is read again now and the echo goes once that read is drawn. A view closed meanwhile leaves the
           * echo in the draft and says its number, so the view open now draws again and drops it if its read already
           * holds the message, or with the first read that does.
           */
          if (closed) echoed()
          else void reread().then(unecho)
        },
        (err: Error) => {
          unecho()
          draft.error = `Not sent: ${err.message}`
          draft.changes.dispatchEvent(new Event('status'))
        },
      )
      draft.sending = false
      changed()
      if (box.isConnected) box.focus()
    })
  }

  host.addEventListener('click', (e) => {
    const trigger = (e.target as Element).closest<HTMLElement>('[data-pick]')
    if (!trigger || shown.t !== 'read') return
    pop.setAttribute('align', trigger.closest('.reacts') ? 'start' : 'end')
    const message = messageOf(shown.read, Number(trigger.dataset.pick))
    picking = message && { message, trigger }
    picks.offer(page.recent, (emoji) => !!message && mineOf(message, emoji))
  }, true)

  /**
   * A message's ⋯ on touch: its toolbar's own buttons, each pressed for it as a click would, then its subject menu's
   * lines (its markdown copied, extensions' actions), drawn as a sheet on a small screen. Its reaction picker opens at
   * the ⋯, since the toolbar's button is not drawn there.
   */
  const touchMenu = host.querySelector<HTMLElementTagNameMap['tower-menu']>(`#${touchMenuId(picker)}`)!
  const panes: Record<ActsPane, string> = { list: '[data-list]', thread: '[data-tlist]' }
  let touched: { n: number; msg: HTMLElement | undefined; own: HTMLElement[]; lines: Map<string, MenuLine> } = { n: 0, msg: undefined, own: [], lines: new Map() }
  touchMenu.addEventListener('payloadchange', (e) => {
    const [pane, at] = (e as CustomEvent<{ value: string }>).detail.value.split(':') as [ActsPane, string]
    const n = Number(at)
    const msg = host.querySelector<HTMLElement>(`${panes[pane]} .msg[data-row="${n}"]`)!
    const acts = msg.querySelector('.msg-acts')!
    const own = [...acts.querySelectorAll<HTMLElement>('.act:not(.num)')]
    const groups = linesOf(`message:${n}`, "A message's menu")
    const lines = new Map(groups.flat().map((l) => [l.id, l]))
    touched = { n, msg, own, lines }
    touchMenu.items = [
      { value: 'react', label: 'Add reaction' },
      ...own.map((b, i) => ({ value: `own:${i}`, label: b.textContent!.trim() })),
      { type: 'separator' as const },
      { value: 'copy-id', label: `Copy m${n}`, hint: 'Its id, to name it elsewhere' },
      ...menuItems(groups),
    ]
  })
  const copied = (text: string, words: string) => navigator.clipboard.writeText(text).then(() => kit.toast(words), failed)
  /** Runs a line of a subject menu that Messages draws itself, for a renderer that lends no subject menu. */
  const runLine = (does: MenuPick, where: string) => {
    if (does.t === 'copy') return void copied(does.text, `Copied ${does.what}`)
    if (does.t === 'added') return void kit.run(actionId(does.action), subjectAt(board, does.subject) ?? kit.bus.at(does.subject)!).catch(failed)
    if (does.t === 'link') return void open(does.href, '_blank', 'noopener')
    if (does.t === 'file') return void (tower.call as (v: string, b: unknown) => Promise<unknown>)(does.verb, { path: does.path }).catch(failed)
    throw new Error(`${where} can't run a "${does.t}" line`)
  }
  /** Each group of a subject menu after a separator, as a `<tower-menu>`'s items: `line:<id>` each. */
  const menuItems = (lines: readonly MenuLine[][]) =>
    lines.flatMap((group) => [{ type: 'separator' as const }, ...group.map((l) => ({ ...menuItemOf(board, l), value: `line:${l.id}` }))])
  /** The lines of a subject's menu, by group; a submenu is not drawn by Messages' own menus. */
  const linesOf = (key: string, where: string): MenuLine[][] =>
    (subjectMenu(board, key, { open: [], origins: {}, held: (k) => kit.bus.at(k) })?.groups ?? []).map((g) =>
      g.lines.map((l) => {
        if ('lines' in l) throw new Error(`${where} has a submenu, "${l.label}", which Messages' own menu does not draw`)
        return l
      }),
    )
  const docMenu = host.querySelector<HTMLElementTagNameMap['tower-menu']>(`#${documentMenuId(picker)}`)!
  let docLines = new Map<string, MenuLine>()
  docMenu.addEventListener('payloadchange', (e) => {
    const groups = linesOf((e as CustomEvent<{ value: string }>).detail.value, "A document's menu")
    docLines = new Map(groups.flat().map((l) => [l.id, l]))
    docMenu.items = menuItems(groups).slice(1)
  })
  docMenu.addEventListener('action', (e) => runLine(docLines.get((e as CustomEvent<{ value: string }>).detail.value.slice(5))!.does, "A document's menu"))
  touchMenu.addEventListener('action', (e) => {
    const value = (e as CustomEvent<{ value: string }>).detail.value
    const { n, msg, own, lines } = touched
    if (value === 'react') {
      const trigger = msg!.querySelector<HTMLElement>('.touch-acts')!
      const message = shown.t === 'read' ? messageOf(shown.read, n) : undefined
      picking = message && { message, trigger }
      pop.setAttribute('align', 'end')
      picks.offer(page.recent, (emoji) => !!message && mineOf(message, emoji))
      return void pop.openAt(trigger)
    }
    // The menu gives the focus back to its ⋯ as it closes: a button that moves the focus (Reply) is pressed after that.
    if (value.startsWith('own:')) return void requestAnimationFrame(() => own[Number(value.slice(4))].click())
    if (value === 'copy-id') return void copied(`m${n}`, `Copied m${n}`)
    runLine(lines.get(value.slice(5))!.does, "A message's ⋯ on touch")
  })

  host.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLButtonElement>('[data-discussion-home]')
    if (link) {
      link.focus({ preventScroll: true })
      const home = link.dataset.discussionHome!
      if (inside?.preview.t === 'document' && inside.preview.doc.home === home) return show(inside.preview, { home })
      return void previewDocument(home, home).catch(failed)
    }
    const opener = (e.target as Element).closest<HTMLElement>('[data-document],[data-image]')
    if (opener && shown.t === 'read') {
      const n = Number(opener.closest<HTMLElement>('[data-row]')!.dataset.row)
      const m = messageOf(shown.read, n) ?? shown.read.waiting.find((row) => row.m.n === n)?.m
      if (!m) return
      opener.focus({ preventScroll: true })
      const doc = m.documents?.find((d) => d.word === opener.dataset.document)
      if (doc) return show({ t: 'document', doc }, { home: doc.home })
      const img = opener.querySelector('img')!
      return show({ t: 'image', message: n, src: img.src, name: img.alt || 'Attached image' }, { home: homeOf(m), open: m.root })
    }
    const at = (e.target as Element).closest<HTMLElement>('[data-message-command],[data-go],[data-clear],[data-react],[data-emoji-pick],[data-follow],[data-mute],[data-worker],[data-copy-id],[data-label-m],[data-label-subject],[data-subject-ref],[data-reply-to]')
    if (!at) return
    const d = at.dataset
    if (d.replyTo) return replyTo(Number(d.replyTo))
    if (d.messageCommand) return void kit.run(d.messageCommand, subjectAt(board, d.on!)!).catch(failed)
    if (d.labelSubject) {
      const subject = subjectAt(board, d.labelSubject)
      if (subject) return kit.display(subject)
      if (d.labelSubject.startsWith('card:')) return void openWorker(d.labelSubject.slice('card:'.length))
      return kit.toast(`${d.labelSubject} is not on the board now.`)
    }
    if (d.subjectRef) return void openSubject(d.subjectRef, at.getAttribute('aria-disabled') === 'true' ? at.dataset.tip : undefined).catch(failed)
    if (d.labelM)
      return void tower
        .get(`messaging/thread/${d.labelM}?after=0&limit=1` as 'messaging/thread/<m>')
        .then(({ messages: [root] }) => goTo({ home: homeOf(root as MessageView), open: root.n }))
        .catch(failed)
    if (d.copyId) return void copyWithStatus(d.copyId, at.nextElementSibling as HTMLElement)
    if (d.go) {
      const goes = placeOf(JSON.parse(d.go) as string[])
      if (inside?.preview.t === 'document' && goes.home === place.home && goes.open !== place.open) {
        e.preventDefault()
        return inside.show(inside.preview, goes)
      }
      const here = goes.home === place.home && goes.open === place.open
      if (here || !kit.href) e.preventDefault()
      if (here && goes.at !== undefined) return arrive(goes.at)
      if (here) return void host.querySelector<HTMLTextAreaElement>('[data-composer="thread"] textarea')?.focus()
      if (!kit.href) kit.go(locationOf(goes))
      return
    }
    if (d.clear) return void call('messaging/ack', { ids: d.clear.split(',').map(Number) }).then(markSeen, failed)
    if (d.react && shown.t === 'read') {
      const m = Number(d.react)
      const mine = at.classList.contains('mine')
      return void call(mine ? 'messaging/unreact' : 'messaging/react', { m, emoji: d.emoji }).catch(failed)
    }
    if (d.emojiPick) return react(d.emojiPick)
    if (d.mute) return void call(...(d.muted === 'true' ? inbox.unmuteCall(d.mute) : inbox.muteCall(d.mute))).catch(failed)
    if (d.follow) return void call(d.following === 'true' ? 'messaging/unfollow' : 'messaging/follow', { on: d.follow }).catch(failed)
    if (d.worker) return void openWorker(d.worker)
  })

  /**
   * Displays the worker a key names, where the renderer displays a worker: on the board, else its latest session in its
   * floor's archive, read on a miss, those that failed read again, handed whole. A read that fails is said as it failed,
   * not as a conversation gone. The user is no worker.
   */
  const openWorker = async (worker: string) => {
    if (worker === USER) return
    const past = pastReadsOf(tower)
    const found = () => workerCardOf(board, worker) ?? archivedWorker(past.state(), worker)
    if (!found()) await past.readAll(board)
    const card = found()
    if (card) return kit.display(cardSubject(card))
    const failed = board.floors.map((f) => failureOf(past.state().held[f.id])).find(Boolean)
    kit.toast(failed ?? 'This worker’s conversation is no longer kept.')
  }

  /**
   * Opens what a message's subject key names (decision `typed-references`): a message where it lives, scrolled to it, or
   * a thread, a worker or the direct messages with it, a worker's lines in its Changes, a file of its checkout or a
   * document by its copy, anything else the board holds where the renderer displays it. One that went away says why.
   */
  const openSubject = async (key: string, gone: string | undefined) => {
    if (gone) return kit.toast(gone)
    const read = subjectKey(key)
    if (isBadKey(read)) return kit.toast(`${read.message}: ${read.fix}`)
    const rest = read.subject.slice(read.kind.length + 1)
    if (read.kind === 'message' || read.kind === 'thread') {
      const { locations: [at] } = await tower.get(`messaging/locations?ids=${rest}` as 'messaging/locations')
      if (!at) return kit.toast(`m${rest} is no message.`)
      return goTo({ home: threadHome(at.home, at.author, at.peers[0]), open: at.root, at: at.n })
    }
    if (read.kind === 'direct') return goTo({ home: `@${rest}` })
    const cards = board.floors.flatMap((f) => f.cards)
    if (read.kind === 'card') {
      const card = cards.find((c) => c.id === rest)
      return card ? kit.display(cardSubject(card)) : openWorker(rest)
    }
    if (read.kind === 'file' || read.kind === 'lines') {
      const [session, repo, ...parts] = rest.replace(/#\d+-\d+$/, '').split('/')
      const card = cards.find((c) => c.id === session)
      if (!card) return kit.toast('The worker whose checkout holds it is no longer on the board.')
      const range = read.kind === 'lines' ? /#(\d+)-(\d+)$/.exec(rest) : undefined
      if (range) return kit.display(linesSubject({ card: card.id, project: card.project, repo: repo!, path: parts.join('/'), from: Number(range[1]), to: Number(range[2]) }))
      const copy = subjectAt(board, `doc-copy:${card.checkout}/${card.project}/${repo}/${parts.join('/')}`)
      return copy ? kit.display(copy) : kit.toast(`${parts.join('/')} can't be opened here.`)
    }
    const subject = subjectAt(board, read.subject)
    if (subject) return kit.display(subject)
    kit.toast(`${read.subject} is not on the board now.`)
  }

  /** What a worker's card asks for: the worker itself, or the direct messages with it. */
  host.addEventListener('act', (e) => {
    const { act, worker, card } = (e as CustomEvent<WorkerActDetail>).detail
    if (act === 'open') return kit.display(cardSubject(card))
    const direct = { home: `@${worker}` }
    if (direct.home === place.home) return void host.querySelector<HTMLTextAreaElement>('[data-composer="home"] textarea')?.focus()
    goTo(direct)
  })

  const previewDocument = async (home: string, key: string) => {
    const { documents } = await tower.get(`messaging/documents?names=${q(key)}` as 'messaging/documents')
    const doc = documents[key]
    if (!closed && host.isConnected && doc?.home === home)
      show({ t: 'document', doc: { ...doc, word: key } }, { home: doc.home })
  }

  const start = async () => {
    const last = (await tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts')).last
    if (!host.isConnected) return
    page = reactionsAt(tower, last, failed)
    await reread()
    if (!host.isConnected) return
    // On touch a focused box raises the keyboard over the thread being opened to read; Reply there still focuses it.
    if (place.open !== undefined && !matchMedia('(hover: none)').matches) host.querySelector<HTMLTextAreaElement>('[data-composer="thread"] textarea')?.focus()
    // Catch up across mounts as well as reconnects. The place itself only needs changes after its own cursor.
    return tower.messaging(Math.min(last, page.through), (msg) => {
      if (msg.t === 'fact') {
        const { fact } = msg
        if (fact.n > page.through) {
          page.through = fact.n
          if (fact.t === 'react' && fact.w === USER) page.recent = recentOf([...page.recent.toReversed(), fact.emoji], FIXED)
        }
        if (fact.n <= last) return
        if (shown.t !== 'read' || changesDrawn(fact, drawnOf(shown.read, feed))) soon()
      } else {
        shown = { t: 'failed', message: `Messages stopped following the log: ${msg.message}` }
        draw()
      }
    })
  }
  const unwatch = await start()
  if (owner && ctx.args?.[1] === 'preview' && ctx.args[2]) void previewDocument(place.home, ctx.args[2]).catch(failed)

  return {
    update(next) {
      owner?.update(next)
      for (const p of passages) p.update()
      const read = shown.t === 'read' ? shown.read : undefined
      const before = read && { commands: headCommands(board, read), lamps: lampsOf(board, read), authors: authorsKeyOf(board, read), muted: inbox.isMuted(board, place.home), marks: !!inbox.homesSeenOn(board) }
      board = next
      for (const offer of offers) offer.refresh()
      if (read) drawSubject(read)
      if (read && before) {
        if (headCommands(board, read) !== before.commands || authorsKeyOf(board, read) !== before.authors || !!inbox.homesSeenOn(board) !== before.marks) draw()
        else if (lampsOf(board, read) !== before.lamps || inbox.isMuted(board, place.home) !== before.muted) relamp(read)
      }
      markSeen()
    },
    visible(on) {
      hidden = !on
      for (const p of passages) p.visible(on)
      markSeen()
    },
    close() {
      closed = true
      subject?.close()
      for (const p of passages) p.close()
      publish([])
      owner?.close()
      for (const t of tools) t.close()
      composerListeners.abort()
      document.removeEventListener('visibilitychange', markSeen)
      clearTimeout(settle)
      retry.stop()
      unwatch?.()
    },
  }
}

/**
 * Document toolbar contribution: a button with the messages of the discussion at the document's shared home
 * (`watchMessageCount`) and its unsent notes, as the dialog's toggle counts them. A press opens the discussion dialog
 * with its discussion shown: the document is already on screen where the button is. Drawn inside a discussion dialog,
 * it draws nothing: the dialog's own toggle shows and hides the same discussion.
 */
export const toolbar: Mount = async (host, ctx) => {
  if (host.closest('tower-dialog.image-preview')) return { update() {}, close() {} }
  const { tower, kit } = ctx
  const { source } = ctx.subject.value as { source: string }
  const names = source.startsWith('/') ? `${source}\npath:${source}` : source
  const { documents } = await tower.get(`messaging/documents?names=${q(names)}` as 'messaging/documents')
  const doc = documents[source] ?? documents[`path:${source}`]
  if (!doc) return { update() {}, close() {} }
  const state = {
    get: (key: string) => tower.store.get(`view.${ID}.${key}`),
    set: (key: string, value: unknown) => tower.store.set(`view.${ID}.${key}`, value),
  }
  let count = 0
  let drawn = false
  const counting = watchMessageCount(tower, { home: doc.home }, (next) => ((count = next), drawn && draw()), kit.toast)
  await counting.counted
  const preview = discussion({ ...ctx, state })
  const control = `[data-view="comms/discussion"] > button.icon-btn[aria-haspopup] {
    display: flex; align-items: center; gap: var(--sp-xs); padding-inline: var(--sp-s); font-variant-numeric: tabular-nums;
    & .unsent:not([hidden]) { display: flex; align-items: center; gap: var(--sp-xs); margin-left: var(--sp-xs); white-space: nowrap; }
  }`
  host.innerHTML = `<style>${viewLayer(STYLE + control)}</style><button type="button" class="icon-btn" aria-haspopup="dialog">${ICON.thread}<span></span>${UNSENT_HTML}</button>`
  const button = host.querySelector('button')!
  let unsent = 0
  const draw = () => {
    button.querySelector('span')!.textContent = count ? String(count) : 'Discuss'
    drawUnsent(button, unsent)
    button.ariaLabel = button.dataset.tip = `${count ? `Discussion: ${messagesWords(count)}` : 'Discuss'}${unsentWords(unsent)}`
  }
  drawn = true
  draw()
  const unstore = watchNotes(tower, (notes) => {
    unsent = notes[doc.home] ?? 0
    draw()
  })
  const discuss: Discussing = (section) => {
    const open = topOf(dialogsAt, doc.home)
    if (open) return open(section)
    preview.discuss({ t: 'document', doc: { ...doc, word: source } }, { home: doc.home })
    if (section) topOf(dialogsAt, doc.home)?.(section)
  }
  const unhold = held(buttonsOn, (ctx.subject.value as { of: Subject }).of.key, discuss)
  button.onclick = () => {
    button.focus({ preventScroll: true })
    discuss()
  }
  return {
    update: preview.update,
    close() {
      counting.stop()
      unstore()
      unhold()
      preview.close()
    },
  }
}
