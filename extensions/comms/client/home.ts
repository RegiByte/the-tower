import '/lib-ui/dialog.js'
import '/lib-ui/zoom.js'
import '/lib-ui/popover.js'
import '/lib-ui/toolbar.js'
import '/lib-ui/split.js'
import { type Board, type Card, cardSubject, subjectAt, workerCardOf, workerKeyOf } from '/lib/board.js'
import { badgeHtml, rankedBadges } from '/lib/layout.js'
import { archivedWorker, lampOf, pastReadsOf, statusWord } from '/lib/cards.js'
import { failureOf } from '/lib/machine.js'
import { clientOf } from '/lib/client.js'
import { reducedMotion } from '/lib/viewer.js'
import { popoverButtonHtml, popoverHtml } from '/lib/elements.js'
import { markdownCss, markdownKept, markdownMentions } from '/lib/markdown.js'
import '/lib-ui/trigger-menu.js'
import '/lib-ui/worker-card.js'
import { morph } from '/lib/morph.js'
import { type Mount, type ViewCtx, ICON, badgeCss, base64Of, componentsLayer, copyWithStatus, itemPath, runtimeIcon, uploadRefusal, viewLayer } from '/lib/view.js'
import type { WorkerActDetail } from '/lib-ui/worker-card.js'
import { esc } from '/lib/words.js'
import {
  ATTACHMENTS,
  TOWER_WIDE,
  type Label,
  type MessageView,
  type Party,
  type Place,
  type Row,
  type Thread,
  USER,
  WAITING,
  argsOf,
  attachmentLine,
  attachmentsDir,
  atOf,
  channelReferences,
  clockOf,
  dayKey,
  dayLabel,
  followable,
  mentionedIn,
  mentionablesOf,
  messageReferences,
  type MentionPlace,
  homeOf,
  isDirect,
  latestOf,
  placeOf,
  reasonWords,
  repliersOf,
  replyOf,
  rowsOf,
  threadHome,
  threadsOf,
  type Seen,
  withAttachments,
} from './model.ts'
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

const STYLE = `
tower-dialog.image-preview {
  & [data-slot="dialog-content"] { width: calc(100vw - 2 * var(--gutter)); height: calc(100dvh - 2 * var(--gutter)); }
  & [data-slot="dialog-title"] { text-transform: none; letter-spacing: normal; }
  & [data-tower-dialog="body"] { padding: 0; overflow: hidden; }
  & tower-zoom { flex: 1; min-height: 0; --zoom-padding: var(--sp-l); }
  & tower-zoom img { display: block; max-width: none; }
  & .reading { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(min(45%, 340px), 1fr); height: 100%; background: var(--line); gap: 1px; }
  & .reading > * { min-height: 0; min-width: 0; background: var(--panel); }
  & .reading > article { display: flex; flex-direction: column; overflow: auto; padding: var(--sp-l) var(--sp-xl); }
  & .reading [data-discussion] > div { height: 100%; }
  & .reading .comms { border: none; border-radius: 0; }
  & .reading .where-copy { display: flex; align-items: center; gap: var(--sp-s); color: var(--muted); font-size: var(--fs-s); }
  & .where-copy span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; flex: 1; }
  & .where-copy button, & .section-talk { background: none; border: none; color: var(--accent); cursor: pointer; }
  & .section-talk { opacity: 0; vertical-align: middle; margin-inline-start: var(--sp-s); }
  & .section-talk .icon { width: 16px; height: 16px; }
  & :hover > .section-talk, & .section-talk:focus-visible { opacity: 1; }
  @media (hover: none) { & .section-talk { opacity: 1; } }
  & .reading .detail { grid-row: 1 / -1; }
  & .reading article iframe { flex: 1; width: 100%; border: 0; background: #fff; }
  & .reading article .md img { max-width: 100%; }
  & .reading .comms.failed > .detail { display: none; }
  & .reading .comms:not(.failed):has(.detail) > :is(.head, .pane:not(.detail)) { display: none; }
}
:where([data-view="${ID}"]) {
  display: flex; min-height: 0; font: var(--fs-l)/1.5 var(--ui); color: var(--ink);
  & .docref { display: inline-flex; vertical-align: bottom; align-items: center; max-width: 100%; gap: var(--sp-2xs); color: var(--accent); font: inherit; border: none; background: none; padding: 0; cursor: pointer; }
  & .docref .icon { width: 13px; height: 13px; flex: none; }
  & .docref .filename { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  & .docref:hover .filename { text-decoration: underline; }
  & .docref small { flex: none; white-space: nowrap; color: var(--muted); display: inline-flex; gap: var(--sp-2xs); align-items: center; margin-inline-start: var(--sp-xs); font: var(--fs-s)/1.5 var(--ui); font-variant-numeric: tabular-nums; }
  & .docref.gone .filename { color: var(--muted); text-decoration: line-through; }
  & .comms { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); background: var(--panel);
    border: var(--fit-hair) solid var(--line); border-radius: var(--fit-outer); overflow: hidden; }
  & .comms > :not(.head) { grid-row: 2; }
  & .pane { --shot-limit: 50cqh; display: flex; flex-direction: column; min-width: 0; min-height: 0; container-type: size; }
  & .detail { border-inline-start: 1px solid var(--line); }
  & .head { display: flex; align-items: center; gap: var(--sp-l); min-height: 52px; padding: var(--sp-s) var(--sp-l) var(--sp-s) var(--sp-xl);
    border-bottom: 1px solid var(--line); flex: none; }
  & .head:empty { display: none; }
  & .head h2 { margin: 0; font: var(--display-weight) var(--fs-xl)/1.2 var(--display); white-space: nowrap; display: flex; align-items: center; gap: var(--sp-s); }
  & .head .about { flex: 1; min-width: 0; color: var(--faint); font-size: var(--fs-m); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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
  & .msg:has(.msg-acts) .meta:has(.labels) { padding-right: calc(var(--sp-xl) + 7em); }
  & .detail .msg:has(.msg-acts) .meta:has(.labels) { padding-right: calc(var(--sp-xl) + 3.5em); }
  & button.badge { background: none; font-family: inherit; cursor: pointer; }
  & button.badge:hover { background: color-mix(in oklab, var(--c) 12%, transparent); }
  & .badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  & .who { padding: 0; border: 0; background: none; color: var(--ink); font: 700 var(--fs-l)/1.3 var(--ui); cursor: pointer; }
  & .who:hover { text-decoration: underline; }
  & .mention { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; }
  & button.mention { cursor: pointer; }
  & button.mention:hover { text-decoration: underline; }
  & .when { color: var(--faint); font-size: var(--fs-s); font-variant-numeric: tabular-nums; }
  & .msg-acts .num { padding: 0 var(--sp-xs); font: var(--fs-xs)/1 var(--mono); }
  & .num:hover { text-decoration: underline; }
  & .msg-copy { position: relative; }
  & .msg-copy .tower-copy-status {
    inset-inline-end: calc(100% + var(--sp-xs)); top: 50%; transform: translateY(-50%);
  }
  & .text { min-width: 0; overflow-wrap: anywhere; }
  & .text > :first-child { margin-top: 0; } & .text > :last-child { margin-bottom: 0; }
  & .text .shots { display: flex; flex-wrap: wrap; gap: var(--sp-xs); margin: var(--sp-xs) 0; }
  & .text button.shot { flex: none; display: block; width: 112px; max-width: 100%; height: 112px; padding: 0; border: 0; background: none; cursor: zoom-in; }
  & .text button.shot img { display: block; box-sizing: border-box; width: 100%; height: 100%; object-fit: cover; border: 1px solid var(--line); border-radius: var(--radius-card); }
  & .msg .shots:is([data-image-count="1"], [data-image-count="2"]) { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; justify-items: start; }
  & .msg .shots:is([data-image-count="1"], [data-image-count="2"]) .shot { width: fit-content; height: auto; }
  & .msg .shots:is([data-image-count="1"], [data-image-count="2"]) img { width: auto; height: auto; max-width: 100%; max-height: var(--shot-limit); }
  & .msg .shots[data-image-count="2"]:has(> :nth-child(2)) {
    max-width: calc(var(--shot-limit) * var(--pair-ratio) + var(--sp-xs));
    grid-template-columns: var(--pair-columns, repeat(2, minmax(0, 1fr)));
    & .shot, & .shot img { width: 100%; }
    & .shot img { border: 0; outline: 1px solid var(--line); outline-offset: -1px; }
    & .shot:hover img { outline-color: var(--accent); }
    & .shot:focus-visible img { outline: 2px solid var(--accent); outline-offset: -2px; }
  }
  & .text button.shot:hover img { border-color: var(--accent); }
  & .text button.shot:focus-visible img { border-color: var(--accent); outline: 2px solid var(--accent); outline-offset: -2px; }
  & .text .shots + br { display: none; }
  & .text a.file { display: inline-flex; align-items: center; gap: var(--sp-xs); }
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
  & .composer { flex: none; display: grid; gap: var(--sp-xs); margin: 0 var(--sp-xl) var(--sp-l); padding: var(--sp-m) var(--sp-l) var(--sp-s);
    border: 1px solid var(--line-strong); border-radius: var(--radius-card); }
  & .composer:focus-within { border-color: var(--accent); }
  & .composer textarea { display: block; width: 100%; min-height: 24px; max-height: 40vh; resize: none; padding: 0; border: 0; outline: none; background: none;
    color: var(--ink); font: var(--fs-l)/1.5 var(--ui); field-sizing: content; }
  & .composer textarea::placeholder { color: var(--faint); }
  & .composer.dropping { border-color: var(--accent); border-style: dashed; }
  & .composer .pending { display: flex; flex-wrap: wrap; gap: var(--sp-s); }
  & .composer .pending:empty { display: none; }
  & .att { display: inline-flex; align-items: center; gap: var(--sp-xs); height: 48px; max-width: 260px; padding-right: var(--sp-2xs);
    border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--muted); font-size: var(--fs-s); overflow: hidden; }
  & .att img, & .att .thumb { width: 48px; height: 100%; flex: none; object-fit: cover; }
  & .att .thumb { display: grid; place-items: center; background: var(--panel-2); }
  & .att .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .att .act { min-height: 24px; padding: 0 var(--sp-xs); }
  & .composer .foot .act { min-height: 28px; padding: 0 var(--sp-s); }
  & .composer .foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-xs) var(--sp-m); min-height: 28px; color: var(--faint); font-size: var(--fs-s); }
  & .composer .say { flex: 1 0 100%; min-width: 0; }
  & .composer .say:empty { display: none; }
  & .composer .hint { flex: 1; }
  & .composer .say.refused { color: var(--ink); }
  & .send { min-height: 28px; padding: 0 var(--sp-l); border: 0; border-radius: var(--radius-control); background: var(--primary); color: var(--on-primary);
    font: 700 var(--fs-m)/1 var(--ui); cursor: pointer; }
  & .send:disabled { opacity: .5; cursor: default; }
  & :where(.comms) .icon { width: 16px; height: 16px; flex: none; }
}`

/** What a read of the place gives, drawn as it is. */
type Read = {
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
  open?: Thread & { where: string }
  mentions?: MentionPlace
  threadMentions?: MentionPlace
}

/** Every message a read shows, in its list, its open thread and what waits on the user. */
const shownMessages = (read: Read): MessageView[] => [...read.rows.flatMap((r) => [r.root, ...r.replies]), ...(read.open ? [read.open.root, ...read.open.replies] : []), ...read.waiting.map((w) => w.m)]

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
/** A link's attributes to what a reference in a message's words names: a channel by its name, a message by its number; none for one that names nothing the user can open. */
type RefLinks = { channel: (name: string) => string | undefined; message: (n: number) => string | undefined }

/** The picker's `<tower-popover>` (`/lib-ui/popover.js`). */
type TowerPopover = HTMLElementTagNameMap['tower-popover']

type Shown = { t: 'reading' } | { t: 'read'; read: Read } | { t: 'failed'; message: string }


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
 * The badges extensions give the worker `w` that set it apart (a role other than the default, whose work it reviews),
 * drawn beside its name; none for the user or an extension, nor a badge marked `usual`.
 */
const badgesBesideHtml = (board: Board, w: string) => {
  const card = w !== USER && !w.startsWith('x:') && workerCardOf(board, w)
  return card ? rankedBadges(board, cardSubject(card)).filter((b) => !b.usual).map(badgeHtml).join('') : ''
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
 * A message's labels, drawn as the badges beside its author are: one that points somewhere opens it, a link in a new
 * tab, a message in its thread, a subject where the page opens it; its tip says who set it.
 */
const labelsHtml = (board: Board, m: MessageView) =>
  m.labels?.length
    ? `<span class="labels">${m.labels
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
    ? markdownMentions(m.text, (word, raw) => {
        const p = mentionedIn(m, word)
        return p ? mentionHtml(who, p) : esc(raw)
      })
    : markdownKept(m.text)

const reEscaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** Where the page reads an attachment from, by its id as `esc` wrote it in html, as an attribute's value. */
const attachmentUrl = (escaped: string) => esc(`/${itemPath(TOWER_WIDE, ATTACHMENTS, escaped.replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e]!))}`)

/**
 * A message's html with each image and link naming a file of the attachments collection (`dir`) read from the tower:
 * consecutive images share a wrapping row of previews that open whole, and any other file is a named link.
 */
const attachedHtml = (html: string, dir: string | undefined) => {
  if (!dir || !html.includes(esc(dir))) return html
  const at = reEscaped(esc(`${dir}/`))
  const image = `<img src="${at}([^"/.][^"/]*)"([^>]*)>`
  const imageRun = new RegExp(`${image}(?:(?:<br>|\\s)*${image})*`, 'g')
  const images = new RegExp(image, 'g')
  const count = [...html.matchAll(images)].length
  return html
    .replace(imageRun, (run) => {
      const cards = run.replace(images, (_, id: string, rest: string) =>
        `<button type="button" class="shot" data-image aria-haspopup="dialog"><img src="${attachmentUrl(id)}"${rest}></button>`)
      return `<span class="shots" data-image-count="${count}">${cards.replace(/<\/button>(?:<br>|\s)+(?=<button)/g, '</button>')}</span>`
    })
    .replace(new RegExp(`<a href="${at}([^"/.][^"/]*)"([^>]*)>`, 'g'), (_, id: string, rest: string) => `<a class="file" href="${attachmentUrl(id)}"${rest}>${ICON.doc}`)
}

const imagePairs = '.msg .shots[data-image-count="2"]:has(> :nth-child(2))'

/** The images' natural proportions give the columns that reach the same height. */
const sizeImagePair = (pair: HTMLElement) => {
  const ratios = [...pair.querySelectorAll('img')].map((img) => img.naturalWidth / img.naturalHeight)
  const [left, right] = ratios
  if (!left || !right) return
  pair.style.setProperty('--pair-columns', `minmax(0, ${left}fr) minmax(0, ${right}fr)`)
  pair.style.setProperty('--pair-ratio', String(left + right))
}

/** The references in a text node's words that `links` can open, in order: each one's offset, words and link attributes. */
const referencesIn = (data: string, links: RefLinks) =>
  [
    ...[...channelReferences(data)].map((m) => ({ index: m.index, words: m[0], attrs: links.channel(m[1]!) })),
    ...[...messageReferences(data)].map((m) => ({ index: m.index, words: m[0], attrs: links.message(Number(m[1])) })),
  ]
    .filter((r) => r.attrs !== undefined)
    .sort((a, b) => a.index - b.index)

type DocumentLink = NonNullable<MessageView['documents']>[number]

const copyLabel = ({ location }: Pick<DocumentLink, 'location'>) =>
  location.t === 'worktree' ? `in ${location.owner}’s worktree` : location.t === 'gone' ? 'gone' : ''

const documentLinkHtml = (doc: DocumentLink) => {
  const { home, count, location } = doc
  const name = home.split('/').pop()!
  const where = copyLabel(doc)
  const label = `${name}, ${count} message${count === 1 ? '' : 's'} about it${where && ', ' + where}`
  return `<button class="docref ${location.t}" data-document="${esc(doc.word)}" aria-haspopup="dialog" aria-label="${esc(label)}" data-tip="${esc(home.slice(4))} · ${esc(where || 'in the hub')}">${ICON.doc}<span class="filename">${esc(name)}</span><small>${ICON.thread}${count}</small>${where ? `<small>${esc(where)}</small>` : ''}</button>`
}

/** Match a whole inline code span or a complete path token in prose. */
const documentLinks = (data: string, code: boolean, docs: Map<string, DocumentLink>) => {
  if (!docs.size) return []
  const matches = code ? [{ index: 0, 0: data }] : data.matchAll(/(?<![^\s"'[(])(?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\s`"'<>()[\]]+/gu)
  return Array.from(matches, ({ index, 0: token }) => {
    const words = code ? token : token.replace(/[.,:;!?]+$/, '')
    const doc = docs.get(words)
    return doc ? [{ index, words, html: documentLinkHtml(doc) }] : []
  }).flat()
}

const linkReferences = (html: string, links: RefLinks, documents: MessageView['documents']) => {
  const docs = new Map(documents?.map((doc) => [doc.word, doc]))
  const template = document.createElement('template')
  template.innerHTML = html
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  for (const node of nodes) {
    if (node.parentElement?.closest('a, pre, button')) continue
    const code = !!node.parentElement?.closest('code')
    const fragment = document.createDocumentFragment()
    let at = 0
    const other = code ? [] : referencesIn(node.data, links).map(({ index, words, attrs }) => ({ index, words, html: `<a class="mention" ${attrs}>${esc(words)}</a>` }))
    for (const { index, words, html } of [...documentLinks(node.data, code, docs), ...other].sort((a, b) => a.index - b.index)) {
      if (index < at) continue
      const anchor = document.createElement('template')
      anchor.innerHTML = html
      fragment.append(node.data.slice(at, index), anchor.content)
      at = index + words.length
    }
    if (at) {
      fragment.append(node.data.slice(at))
      if (code) node.parentElement!.replaceWith(fragment)
      else node.replaceWith(fragment)
    }
  }
  return template.innerHTML
}

/** A message's words as drawn, with attachments, and links to the channels and messages they name. */
const textHtml = (board: Board, who: string, m: MessageView, links: RefLinks) => {
  const html = attachedHtml(wordsHtml(who, m), attachmentsDir(board))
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

/** A message as a list draws it, `top` when it starts a run, with what goes under it, hover actions and a muted unread mark. */
const messageHtml = (board: Board, picker: string, who: string, m: MessageView, refLinks: RefLinks, top: boolean, under = '', cls = '', actions = '', unread = false) => {
  const mark = unread ? '<span class="unread-mark" title="In Messages for you" aria-label="In Messages for you"></span>' : ''
  const lead = top ? avatarHtml(board, who, m.author) : unread ? `<span class="gutter">${mark}</span>` : '<span></span>'
  const acts = actions ? `<div class="msg-acts"><span class="msg-copy"><button type="button" class="act num" data-copy-id="m${m.n}" aria-label="Copy m${m.n}" data-tip="Copy m${m.n}">m${m.n}</button><span class="tower-copy-status" role="status" data-owned="children"></span></span>${actions}</div>` : ''
  return `<div class="msg${top ? '' : ' cont'}${cls}" data-row="${m.n}" tabindex="-1">
  ${lead}
  <div>
    ${top ? `<div class="meta">${authorHtml(who, m.author)}<span class="when">${esc(clockOf(m))}</span>${mark}${badgesBesideHtml(board, m.author.w)}${labelsHtml(board, m)}</div>` : m.labels?.length ? `<div class="meta">${labelsHtml(board, m)}</div>` : ''}
    <div class="text md">${textHtml(board, who, m, refLinks)}</div>
    ${reactsHtml(picker, m)}${under}
  </div>${acts}</div>`
}

const rowHtml = (board: Board, picker: string, who: string, read: Read, row: Row, link: Link, refLinks: RefLinks) => {
  const { root } = row
  const repliers = repliersOf(row)
  const last = row.replies.at(-1)
  const replies = row.replies.length
    ? `<div class="replies">${repliers.slice(0, 3).map((p) => avatarHtml(board, who, p, true)).join('')}<a ${link(root.n)}>${row.replies.length} ${row.replies.length === 1 ? 'reply' : 'replies'}</a><span>last ${esc(clockOf(last!))}</span></div>`
    : ''
  const { ack } = replyOf(row, new Set(read.pending.keys()))
  const clear = ack.length ? `<button class="act" data-clear="${ack.join(',')}">${CHECK}Clear</button>` : ''
  const acts = `${pickHtml(picker, root)}<a class="act" ${link(root.n)}>Reply</a>${clear}`
  const cls = read.open?.root.n === root.n ? ' open' : ''
  return messageHtml(board, picker, who, root, refLinks, !row.cont, replies, cls, acts, ack.length > 0)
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
    ? 'Following: new posts here appear in Messages for you and this document stays in Documents. If you unfollow, the document leaves Documents once its messages are cleared.'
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

const homeHeadHtml = (board: Board, place: Place, read: Read) => {
  const card = read.with && workerCardOf(board, read.with.w)
  const lamp = card ? `<span class="lamp ${lampOf(card)}"></span>` : ''
  const about = card ? `${esc(statusWord(card))} · <button class="act" data-worker="${esc(card ? workerKeyOf(card) : '')}">Open worker</button>` : esc(read.about ?? '')
  const edit = read.channel === undefined ? '' : `<button type="button" class="icon-btn" data-edit-channel aria-label="Edit channel" data-tip="Edit channel" aria-haspopup="dialog">${ICON.draft}</button>`
  return `<h2>${lamp}${esc(read.title)}</h2><span class="about">${about}</span>${edit}${muteHtml(board, place.home)}${followable(place.home) ? followHtml(board, place.home, read.follows.has(place.home)) : ''}`
}

/** Keeps each separator inside the messages it labels, so the next group scrolls it away. */
const datedHtml = (rows: readonly { day?: string; html: string }[], now: number) => {
  const parts: string[] = []
  for (const { day, html } of rows) {
    if (day) {
      if (parts.length) parts.push('</div>')
      parts.push(`<div class="day-group"><div class="day"><span>${esc(dayLabel(day, now))}</span></div>`)
    }
    parts.push(html)
  }
  return parts.length ? parts.join('') + '</div>' : ''
}

/** A message the user sent that no read holds yet, drawn as theirs, muted, with nothing to act on. */
const sentHtml = (board: Board, picker: string, who: string, m: MessageView, refLinks: RefLinks, top: boolean) =>
  messageHtml(board, picker, who, m, refLinks, top, '', ' sending')

/** A home's threads, then what the user sent there that the read doesn't hold yet (`sent`), each run and day as one. */
const listHtml = (board: Board, picker: string, who: string, read: Read, sent: readonly MessageView[], now: number, link: Link, refLinks: RefLinks) => {
  const rows = sent.length ? rowsOf([...read.rows, ...sent.map((root) => ({ root, replies: [] }))]) : read.rows
  return rows.length
    ? datedHtml(rows.map((r) => ({ day: r.day, html: r.root.n < 0 ? sentHtml(board, picker, who, r.root, refLinks, !r.cont) : rowHtml(board, picker, who, read, r, link, refLinks) })), now)
    : '<p class="empty">Nothing written here yet: write the first message below.</p>'
}

const waitingHeadHtml = (read: Read) => {
  const clear = read.waiting.length
    ? `<button class="act" data-clear="${read.waiting.map(({ m }) => m.n).join(',')}" title="Clear every message listed here">${CHECK}Clear all</button>`
    : ''
  return `<h2>${esc(read.title)}</h2><span class="about">${esc(read.about ?? '')}</span>${clear}`
}

const waitingHtml = (board: Board, who: string, read: Read, link: Link, refLinks: RefLinks) =>
  read.waiting.length
    ? read.waiting
        .map(
          ({ m, reasons, where }) => `<div class="item" data-row="${m.n}" id="waiting-m${m.n}"${read.open?.root.n === m.root ? ' aria-current="true"' : ''}>
    <a class="cover" ${link(m.root)} aria-label="${esc(`Open the thread of m${m.n}`)}"></a>
    ${avatarHtml(board, who, m.author)}
    <div><div class="meta">${authorHtml(who, m.author)}<span class="when">${esc(clockOf(m))}</span>${badgesBesideHtml(board, m.author.w)}${labelsHtml(board, m)}</div>
    <div class="text md">${textHtml(board, who, m, refLinks)}</div>
    <div class="where">${esc(where)} · ${esc(reasonWords(reasons))}</div>
    <div class="acts"><a class="act" ${link(m.root)}>Reply</a><button class="act" data-clear="${m.n}">${CHECK}Clear</button></div></div></div>`,
        )
        .join('')
    : '<p class="empty">No messages for you.</p>'

const threadHeadHtml = (board: Board, read: Read, place: Place, to: To) => {
  const open = read.open!
  const on = `thread:${open.root.n}`
  const home = homeOf(open.root)
  const target = home.startsWith('doc:')
    ? `<button class="act" data-discussion-home="${esc(home)}" title="Open document and discussion" aria-label="Open document and discussion: ${esc(open.where)}">${ICON.doc}<span>${esc(open.where)}</span></button>`
    : `<a class="act" ${to({ home, open: open.root.n })}>${esc(open.where)}</a>`
  return `<h2>Thread</h2><span class="about">${target}</span>${followable(open.root.home) ? followHtml(board, on, read.follows.has(on)) : ''}<a class="act" ${to({ home: place.home })} aria-label="Close the thread" title="Close the thread">${CLOSE}</a>`
}

/** The open thread, then the replies the user sent in it that the read doesn't hold yet (`sent`). */
const threadHtml = (board: Board, picker: string, who: string, read: Read, sent: readonly MessageView[], now: number, refLinks: RefLinks) => {
  const { root, replies } = read.open!
  const one = (m: MessageView, top: boolean) => {
    const waiting = read.pending.has(m.n)
    const acts = `${pickHtml(picker, m)}${waiting ? `<button class="act" data-clear="${m.n}">${CHECK}Clear</button>` : ''}`
    return messageHtml(board, picker, who, m, refLinks, top, '', '', acts, waiting)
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

const composerHtml = (kind: 'home' | 'thread', placeholder: string) => `<form class="composer" data-composer="${kind}">
  <tower-trigger-menu chars="@ #" side="top" data-owned="children"><textarea rows="1" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></textarea></tower-trigger-menu>
  <div class="pending" data-pending></div>
  <div class="foot"><span class="say"></span><button type="button" class="act" data-attach aria-label="Attach files" data-tip="Attach files, or paste or drop them here">${ICON.attach}</button><input type="file" multiple hidden data-attach-files><span class="hint">Enter sends · Shift+Enter for a new line</span><button class="send" type="submit">${kind === 'home' ? 'Send' : 'Reply'}</button></div>
</form>`

/** A file waiting in a composer to go with its message: `url` draws it while it waits, `path` is where it was kept once sent. */
type Attached = { file: File; url?: string; path?: string }

/**
 * A message the user sent from a composer, drawn at once while the place's read doesn't hold it yet: `n` once the tower
 * has written it, and gone once a read holds that `n`, or once the send fails.
 */
type Echo = { key: number; text: string; at: string; n?: number }

/** Pending files, in-flight sends and their echoes belong to the draft across view mounts. */
const attachmentDrafts = new Map<string, { files: Attached[]; sending: boolean; error: string; echoes: Echo[]; changes: EventTarget }>()

let echoes = 0

/** The draft a composer keeps under `key`, made the first time it is asked for. */
const draftOf = (key: string) => {
  const draft = attachmentDrafts.get(key) ?? { files: [], sending: false, error: '', echoes: [], changes: new EventTarget() }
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

/** The images a page draws: what an attachment of these types is drawn as inline. */
const DRAWN = /^image\/(png|jpeg|gif|webp|avif|bmp|svg\+xml)$/

/** A file's name before and after its last dot, the extension as the attachments collection takes it. */
const partsOf = (file: File) => {
  const dot = file.name.lastIndexOf('.')
  return dot > 0 ? { name: file.name.slice(0, dot), ext: file.name.slice(dot + 1).toLowerCase() } : { name: file.name, ext: '' }
}

/** Why `file` can't be attached, or `undefined` when it can. */
const attachRefusal = (file: File) =>
  uploadRefusal(file.name, file.size) ?? (/^[a-z0-9]+$/.test(partsOf(file).ext) ? undefined : `${file.name} has no extension of letters and digits: attach it under a name that has one`)

const pendingHtml = (attached: readonly Attached[]) =>
  attached
    .map(
      ({ file, url }, i) =>
        `<span class="att">${url ? `<img src="${esc(url)}" alt="">` : `<span class="thumb">${ICON.doc}</span>`}<span class="name" title="${esc(file.name)}">${esc(file.name)}</span><button type="button" class="act" data-unattach="${i}" aria-label="Remove ${esc(file.name)}" data-tip="Remove">${CLOSE}</button></span>`,
    )
    .join('')

/** The words for a home as a person names it, from a read's `names`, the home's key when they have none. */
const named = (names: Record<string, string>, home: string) => names[home] ?? home

type Tower = ViewCtx['tower']

const q = encodeURIComponent

const isChannel = (home: string) => home.startsWith('channel:')

/** Who follows a channel, by worker key; nobody for any other home, which `@` doesn't rank by its followers. */
const followersOn = async (tower: Tower, home: string): Promise<ReadonlySet<string>> =>
  isChannel(home) ? new Set((await tower.get(`messaging/followers?on=${q(home)}` as 'messaging/followers')).followers.map((party) => party.w)) : new Set()

const mentionPlaceOf = (home: string, followers: ReadonlySet<string>, latest: MessageView[]): MentionPlace => ({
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
    const [pending, follows, opened, history, followers, directory] = await Promise.all([
      tower.get('messaging/pending?worker=@user' as 'messaging/pending'),
      tower.get('messaging/follows?worker=@user' as 'messaging/follows'),
      place.open === undefined ? undefined : tower.get(`messaging/thread/${place.open}?limit=${PAGE}` as 'messaging/thread/<m>'),
      feed || image ? undefined : historyOf(tower, place.home).catch(noChannel),
      feed ? undefined : followersOn(tower, place.home).catch(noChannel),
      tower.get('messaging/channels'),
    ])
    const waitingOn = new Map(pending.messages.map((m) => [m.n, m.reasons]))
    const open = opened && { ...threadsOf(opened.messages)[0], where: named(opened.names, opened.home) }
    const base = { channels: directory.channels, follows: new Set(follows.follows.map((f) => f.on)), pending: waitingOn, ...(open && { open }) }
    if (image && opened) {
      const threadMentions = mentionPlaceOf(opened.home, followers!, opened.messages)
      return { t: 'read', read: { ...base, threadMentions, title: preview.name, rows: [], latest: 0, waiting: [] } }
    }
    if (feed) {
      const waiting = pending.messages.toReversed().map((m) => ({ m, reasons: m.reasons, where: m.home === `inbox:${USER}` ? 'Direct message' : named(pending.names, m.home) }))
      const threadMentions =
        opened &&
        (await Promise.all([followersOn(tower, opened.home), isChannel(opened.home) ? historyOf(tower, opened.home) : undefined]).then(([by, around]) =>
          mentionPlaceOf(opened.home, by, around?.messages ?? []),
        ))
      return { t: 'read', read: { ...base, threadMentions, title: 'Messages for you', about: 'Messages stay here until you reply, react, or select Clear.', rows: [], latest: 0, waiting } }
    }
    if (!history) return { t: 'failed', message: `No channel ${place.home}: pick one in Messages' column or start one.` }
    const mentions = mentionPlaceOf(history.home, history.home === place.home ? followers! : await followersOn(tower, history.home), history.messages)
    const rows = rowsOf(threadsOf(history.messages))
    const latest = latestOf(history.messages)
    if (isDirect(place.home)) return { t: 'read', read: { ...base, mentions, title: history.with?.name ?? place.home.slice(1), with: history.with, rows, latest, waiting: [] } }
    const channel = isChannel(place.home) ? directory.channels.find((c) => c.home === place.home) : undefined
    return { t: 'read', read: { ...base, mentions, title: channel ? `#${channel.name}` : named(history.names, place.home), channel: channel && Number(channel.home.slice('channel:'.length)), about: channel?.about ?? '', rows, latest, waiting: [] } }
  } catch (err) {
    return { t: 'failed', message: `Messages couldn't be read: ${(err as Error).message}` }
  }
}

/** How long a burst of facts rests before the place is read again. */
const SETTLE_MS = 120

type Preview = { t: 'document'; doc: DocumentLink } | { t: 'image'; src: string; name: string; message: number }
type Inside = { preview: Preview; show(target: Preview, place: Place): void }

export const discussion = (ctx: ViewCtx) => {
  const dialog = document.createElement('tower-dialog')
  dialog.className = 'image-preview'
  document.body.append(dialog)
  let board = ctx.board
  let current: Awaited<ReturnType<Mount>> | undefined
  const frameEscape = (event: MessageEvent) => {
    const msg = event.data
    if (msg?.t !== 'key' || msg.key !== 'Escape' || msg.mods?.length !== 0) return
    const frame = dialog.body.querySelector('article > iframe')
    if (!(frame instanceof HTMLIFrameElement) || event.source !== frame.contentWindow || document.activeElement !== frame) return
    dialog.open = false
    clear()
  }
  const clear = () => {
    window.removeEventListener('message', frameEscape)
    current?.close()
    current = undefined
    dialog.body.replaceChildren()
  }
  dialog.addEventListener('openchange', (event) => {
    if (event.target === dialog && !(event as CustomEvent).detail.value) clear()
  })

  const show = (preview: Preview, place: Place) => {
    clear()
    dialog.body.innerHTML = '<div class="reading"><article></article><div data-discussion></div></div>'
    const article = dialog.body.querySelector('article')!
    const pane = dialog.body.querySelector<HTMLElement>('[data-discussion]')!
    const drawPane = (at: Place) => {
      current?.close()
      current = undefined
      const next = document.createElement('div')
      next.dataset.view = ID
      pane.replaceChildren(next)
      void messages(next, { ...ctx, board, args: argsOf(at) }, { preview, show: navigate }).then((mounted) => {
        if (!next.isConnected) return mounted.close()
        current = mounted
        mounted.update(board, ctx.subject)
      }).catch((err: Error) => ctx.kit.toast(err.message))
    }
    const navigate = (target: Preview, at: Place) => {
      if (target !== preview) return show(target, at)
      drawPane(at)
      dialog.querySelector<HTMLElement>('ui-dialog-content')!.focus()
    }
    const startSection = (box: HTMLTextAreaElement, title: string) => {
      box.setRangeText(`About “${title}” — `, 0, 0, 'end')
      box.dispatchEvent(new Event('input', { bubbles: true }))
      box.focus()
    }
    const name = preview.t === 'image' ? preview.name : preview.doc.home.split('/').pop()!
    dialog.setAttribute('label', name)
    if (preview.t === 'image') {
      const zoom = document.createElement('tower-zoom')
      zoom.setAttribute('label', name)
      const full = new Image()
      full.src = preview.src
      full.alt = name
      zoom.append(full)
      article.append(zoom)
    } else {
      const { doc } = preview
      const key = doc.location.t === 'worktree' && doc.location.checkout
        ? `doc-copy:${doc.location.checkout}/${doc.home.slice(4)}` : doc.home
      const subject = subjectAt(board, key)!
      const { text, type } = subject.value as { text: string; type: string }
      const where = esc(doc.home.slice(4))
      const gone = doc.location.t === 'gone'
      article.innerHTML = `<div class="where-copy"><span title="${where}">${where}</span>${gone ? '' : '<button>Open in a tab</button>'}</div><div class="md"></div>`
      const label = article.querySelector('.where-copy span') as HTMLElement
      label.textContent = label.title = `${doc.home.slice(4)} · ${copyLabel(doc) || 'in the hub'}`
      article.querySelector('button')?.addEventListener('click', () => {
        dialog.open = false
        clear()
        ctx.kit.display(subject)
      })
      const body = article.querySelector<HTMLElement>('.md')!
      if (gone) body.textContent = 'This file is gone. Its discussion is still here.'
      else if (type === 'text/html') {
        const frame = document.createElement('iframe')
        frame.title = name
        frame.sandbox.value = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock'
        frame.allow = 'clipboard-write'
        frame.src = `/${text}`
        body.replaceWith(frame)
        window.addEventListener('message', frameEscape)
      } else if (type.startsWith('image/')) body.innerHTML = `<img src="/${esc(text)}" alt="${esc(name)}">`
      else if (type.startsWith('text/')) void ctx.tower.text(text).then((source) => {
        if (!body.isConnected) return
        body.innerHTML = type === 'text/markdown' ? markdownKept(source) : `<pre>${esc(source)}</pre>`
        for (const heading of body.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
          const title = heading.textContent
          const button = document.createElement('button')
          button.className = 'section-talk'
          button.ariaLabel = button.title = 'Discuss this section'
          button.innerHTML = ICON.thread
          button.onclick = () => {
            if (pane.querySelector('[data-tlist]')) drawPane({ home: doc.home })
            const box = dialog.body.querySelector<HTMLTextAreaElement>('[data-composer="home"] textarea')!
            startSection(box, title)
          }
          heading.append(button)
        }
      }, (err: Error) => { body.textContent = err.message })
      else body.textContent = 'Open this file in a tab to view it.'
    }
    drawPane(place)
    if (dialog.open) dialog.querySelector<HTMLElement>('ui-dialog-content')!.focus()
    else dialog.open = true
  }
  return {
    show,
    update(next: Board) {
      board = next
      current?.update(next, ctx.subject)
    },
    close() {
      dialog.open = false
      clear()
      dialog.remove()
    },
  }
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
  const split = place.open !== undefined
  const saved = split && !inside ? await tower.store.get(splitKey) : undefined
  const owner = inside ? undefined : discussion(ctx)
  const show = inside?.show ?? owner!.show
  const size = typeof saved === 'number' ? ` size="${saved}px"` : ''
  const listPane = `<section class="pane"><div class="msgs" data-list></div>${feed || inside?.preview.t === 'image' ? '' : composerHtml('home', 'Message')}</section>`
  const detailPane = `<section class="pane detail"><header class="head" data-thead></header><div class="msgs" data-tlist></div>${composerHtml('thread', 'Reply in the thread')}</section>`
  host.innerHTML = `<style>${viewLayer(STYLE)}${componentsLayer(markdownCss + badgeCss)}</style>
  <div class="comms"><header class="head" data-head></header>${inside && split ? listPane + detailPane : split ? `<tower-split label="Resize message list" default-size="${feed ? '36%' : '60%'}" min="min(280px, 45%)" max="calc(100% - min(320px, 45%))"${size} data-owned="children">${listPane}${detailPane}</tower-split>` : listPane}</div>${popoverHtml(picker, 'Add reaction', { align: 'end' }, 'picker')}<tower-worker-card id="${who}" acts="open message" data-owned="children"></tower-worker-card>`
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
      if (target instanceof HTMLImageElement) {
        const pair = target.closest<HTMLElement>(imagePairs)
        if (pair) sizeImagePair(pair)
      }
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
  const head = (read: Read) => inside?.preview.t === 'document'
    ? homeHeadHtml(board, place, { ...read, title: 'Discussion' })
    : feed ? waitingHeadHtml(read) : homeHeadHtml(board, place, read)
  const draw = () => {
    const now = kit.now?.() ?? Date.now()
    const stick = [list, tlist].map((el) => !!el && (el === toEnd || !placed || atBottom(el)))
    toEnd = null
    $('.comms')!.classList.toggle('failed', shown.t === 'failed')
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
    morph(list, feed ? waitingHtml(board, who, read, link, refLinks) : listHtml(board, picker, who, read, sentOf(homeDraftKey, read, undefined), now, link, refLinks))
    const box = host.querySelector<HTMLTextAreaElement>('[data-composer="home"] textarea')
    if (box) box.placeholder = box.ariaLabel = inside?.preview.t === 'document' ? `Message about ${place.home.split('/').pop()}` : `Message ${read.title}`
    if (tlist && read.open) {
      morph($('[data-thead]')!, threadHeadHtml(board, read, place, to))
      morph(tlist, threadHtml(board, picker, who, read, sentOf(threadDraftKey, read, read.open.root.n), now, refLinks))
      if (inside?.preview.t === 'image') {
        const { message, src } = inside.preview
        for (const img of tlist.querySelectorAll<HTMLImageElement>(`[data-row="${message}"] [data-image] img`)) {
          if (img.src === src) img.parentElement!.remove()
        }
        $('[data-thead]')!.querySelector('[aria-label="Close the thread"]')?.remove()
      }
      const { ack } = replyOf(read.open, new Set(read.pending.keys()))
      const say = host.querySelector<HTMLElement>('[data-composer="thread"] .say')
      if (say && !say.classList.contains('refused')) say.textContent = ack.length ? `Replying clears ${ack.map((n) => `m${n}`).join(', ')} from Messages for you` : ''
    }
    for (const pane of [list, tlist]) pane?.querySelectorAll<HTMLElement>(imagePairs).forEach(sizeImagePair)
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
        draw()
        if (shown.t === 'read') void placeMessages(shown.read)
        const focusedMenu = host.querySelector<HTMLElementTagNameMap['tower-trigger-menu']>('tower-trigger-menu:focus-within')
        if (focusedMenu) offer(focusedMenu)
        markSeen()
        if (again) return ((again = false), reread())
      })
    return reading
  }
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
    const named = new Set(shownMessages(read).flatMap((m) => [...messageReferences(m.text)].map((r) => Number(r[1]))))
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

  let channelActivity: ReadonlyMap<string, number> = new Map()
  let ranking: Promise<void> | undefined
  let ranked = false
  const rankChannels = (channels: Channel[]) => {
    if (ranked || ranking) return
    ranked = true
    ranking = Promise.all(channels.map(async ({ home }) => {
      const { messages } = await tower.get(`messaging/history?home=${q(home)}&limit=1` as 'messaging/history')
      return [home, messages[0] ? atOf(messages[0]) : -Infinity] as const
    })).then((entries) => {
      channelActivity = new Map(entries)
      offerOpen()
    }).catch((err: Error) => { ranked = false; failed(err) }).finally(() => { ranking = undefined })
  }

  /** The workers and channels the composer can suggest. */
  const offer = (menu: HTMLElementTagNameMap['tower-trigger-menu']) => {
    const read = shown.t === 'read' ? shown.read : undefined
    const at = read?.mentions ?? { floor: undefined, followers: new Set<string>(), history: [] }
    const thread = menu.closest('[data-composer="thread"]') ? read?.open : undefined
    const context = (thread && read?.threadMentions) || at
    const workers = mentionablesOf(board, { ...context, floor: context.floor ?? ctx.subject.project }, thread)
      .map((item) => ({ ...item, trigger: '@' }))
    const channels = (read?.channels ?? []).toSorted((a, b) => {
      const recent = (channel: Channel) => channelActivity.get(channel.home) ?? -Infinity
      return recent(b) - recent(a) || a.name.localeCompare(b.name)
    }).map((channel) => ({ value: channel.home, label: channel.name, hint: channel.about, trigger: '#' }))
    const items = JSON.stringify([...workers, ...channels])
    if (menu.getAttribute('items') !== items) menu.setAttribute('items', items)
  }

  /**
   * Refresh an open menu when the choices it already displays change.
   */
  const offerOpen = () => {
    for (const menu of host.querySelectorAll('tower-trigger-menu')) if (menu.open) offer(menu)
  }
  for (const menu of host.querySelectorAll('tower-trigger-menu')) {
    if (menu.matches(':focus-within')) offer(menu)
    menu.querySelector('textarea')!.addEventListener('focus', () => offer(menu))
    menu.addEventListener('openchange', (e) => {
      if (e.target !== menu) return
      const { value, trigger } = (e as CustomEvent<{ value: boolean; trigger: string | null }>).detail
      if (!value) return
      offer(menu)
      if (trigger === '#' && shown.t === 'read') rankChannels(shown.read.channels)
    })
  }

  const composerListeners = new AbortController()
  /** The echoes of either composer drawn again as they come and go, wherever the send that made them started. */
  for (const key of [homeDraftKey, threadDraftKey]) draftOf(key).changes.addEventListener('echo', () => draw(), { signal: composerListeners.signal })
  for (const form of host.querySelectorAll<HTMLFormElement>('[data-composer]')) {
    const kind = form.dataset.composer!
    const box = form.querySelector('textarea')!
    const say = form.querySelector<HTMLElement>('.say')!
    const send = form.querySelector<HTMLButtonElement>('.send')!
    const pending = form.querySelector<HTMLElement>('[data-pending]')!
    const picker = form.querySelector<HTMLInputElement>('[data-attach-files]')!
    const draftKey = kind === 'home' ? homeDraftKey : threadDraftKey
    const draft = draftOf(draftKey)
    const attached = draft.files
    const drawPending = () => {
      morph(pending, pendingHtml(attached))
      send.disabled = draft.sending
    }
    const changed = () => draft.changes.dispatchEvent(new Event('change'))
    draft.changes.addEventListener('change', drawPending, { signal: composerListeners.signal })
    drawPending()
    const drawStatus = () => {
      say.textContent = draft.error
      say.classList.toggle('refused', Boolean(draft.error))
    }
    let restoreWords = true
    draft.changes.addEventListener('sent', () => {
      restoreWords = false
      box.value = ''
    }, { signal: composerListeners.signal })
    draft.changes.addEventListener('status', drawStatus, { signal: composerListeners.signal })
    drawStatus()
    const attach = (files: File[]) => {
      const refused = files.map(attachRefusal).filter(Boolean)
      draft.error = refused.join(' · ')
      draft.changes.dispatchEvent(new Event('status'))
      for (const file of files) if (!attachRefusal(file)) attached.push({ file, ...(DRAWN.test(file.type) && { url: URL.createObjectURL(file) }) })
      changed()
      box.focus()
    }
    const unattach = (i: number) => {
      if (send.disabled) return
      const [gone] = attached.splice(i, 1)
      if (gone?.url) URL.revokeObjectURL(gone.url)
      changed()
    }
    /** Each attachment kept in the attachments collection, once, and its line in the message. */
    const keep = async (a: Attached) => {
      if (!a.path) {
        const dir = attachmentsDir(board)
        if (!dir) throw new Error('the board has no attachments collection: Messages keeps attached files there')
        const { name, ext } = partsOf(a.file)
        const { id } = await tower.call('collection/create', { project: TOWER_WIDE, collection: ATTACHMENTS, name, ext, data: await base64Of(a.file) })
        a.path = `${dir}/${id}`
      }
      return attachmentLine(a.file.name, a.path, DRAWN.test(a.file.type))
    }
    const keepAll = async (going: readonly Attached[]) => {
      const lines = []
      for (const a of going) lines.push(await keep(a))
      return lines
    }
    box.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (!files.length || e.clipboardData!.types.includes('text/plain')) return
      e.preventDefault()
      attach(files)
    })
    const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    form.addEventListener('dragover', (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      form.classList.add('dropping')
    })
    form.addEventListener('dragleave', (e) => {
      if (!form.contains(e.relatedTarget as Node | null)) form.classList.remove('dropping')
    })
    form.addEventListener('drop', (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      form.classList.remove('dropping')
      attach([...e.dataTransfer!.files])
    })
    form.addEventListener('click', (e) => {
      const at = (e.target as Element).closest<HTMLElement>('[data-attach],[data-unattach]')
      if (!at) return
      if (at.dataset.unattach !== undefined) unattach(Number(at.dataset.unattach))
      else picker.click()
    })
    picker.addEventListener('change', () => {
      const files = [...(picker.files ?? [])]
      picker.value = ''
      if (files.length) attach(files)
    })
    void ctx.state.get(draftKey).then((kept) => restoreWords && typeof kept === 'string' && !box.value && (box.value = kept))
    draft.changes.addEventListener('words', (event) => {
      const words = (event as CustomEvent<string>).detail
      if (box.value !== words) box.value = words
    }, { signal: composerListeners.signal })
    box.addEventListener('input', () => {
      ctx.state.set(draftKey, box.value)
      draft.changes.dispatchEvent(new CustomEvent('words', { detail: box.value }))
    })
    form.addEventListener('keydown', (e) => {
      if (e.target === box && e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.defaultPrevented) {
        e.preventDefault()
        form.requestSubmit()
      }
    })
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const words = box.value.trim()
      if ((!words && !attached.length) || send.disabled || shown.t !== 'read') return
      draft.sending = true
      changed()
      draft.error = ''
      draft.changes.dispatchEvent(new Event('status'))
      const open = shown.read.open
      const waiting = new Set(shown.read.pending.keys())
      const going = [...attached]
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
        return (kind === 'thread' && open
          ? call('messaging/reply', { text, ...replyOf(open, waiting), ...(inside?.preview.t === 'image' && { re: inside.preview.message }) })
          : call('messaging/post', { home: place.home, text })) as Promise<{ n: number }>
      })
      await written.then(
        ({ n }) => {
          ctx.state.set(draftKey, '')
          draft.changes.dispatchEvent(new Event('sent'))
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

  host.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLButtonElement>('[data-discussion-home]')
    if (link) {
      link.focus({ preventScroll: true })
      const home = link.dataset.discussionHome!
      if (inside?.preview.t === 'document' && inside.preview.doc.home === home) return show(inside.preview, { home })
      return void tower.get(`messaging/documents?names=${q(home)}` as 'messaging/documents').then(({ documents }) => {
        if (link.isConnected) show({ t: 'document', doc: { ...documents[home], word: home } }, { home })
      }).catch(failed)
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
    const at = (e.target as Element).closest<HTMLElement>('[data-go],[data-clear],[data-react],[data-emoji-pick],[data-follow],[data-mute],[data-worker],[data-copy-id],[data-label-m],[data-label-subject]')
    if (!at) return
    const d = at.dataset
    if (d.labelSubject) {
      const subject = subjectAt(board, d.labelSubject)
      if (subject) return kit.display(subject)
      if (d.labelSubject.startsWith('card:')) return void openWorker(d.labelSubject.slice('card:'.length))
      return kit.toast(`${d.labelSubject} is not on the board now.`)
    }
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
    if (d.clear) return void call('messaging/ack', { ids: d.clear.split(',').map(Number) }).catch(failed)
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

  /** What a worker's card asks for: the worker itself, or the direct messages with it. */
  host.addEventListener('act', (e) => {
    const { act, worker, card } = (e as CustomEvent<WorkerActDetail>).detail
    if (act === 'open') return kit.display(cardSubject(card))
    const direct = { home: `@${worker}` }
    if (direct.home === place.home) return void host.querySelector<HTMLTextAreaElement>('[data-composer="home"] textarea')?.focus()
    goTo(direct)
  })

  const start = async () => {
    const last = (await tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts')).last
    if (!host.isConnected) return
    page = reactionsAt(tower, last, failed)
    await reread()
    if (!host.isConnected) return
    if (place.open !== undefined) host.querySelector<HTMLTextAreaElement>('[data-composer="thread"] textarea')?.focus()
    // Catch up across mounts as well as reconnects. The place itself only needs changes after its own cursor.
    return tower.messaging(Math.min(last, page.through), (msg) => {
      if (msg.t === 'fact') {
        const { fact } = msg
        if (fact.n > page.through) {
          page.through = fact.n
          if (fact.t === 'react' && fact.w === USER) page.recent = recentOf([...page.recent.toReversed(), fact.emoji], FIXED)
        }
        if (fact.n <= last) return
        if (fact.t === 'channel' || ((fact.t === 'post' || fact.t === 'reply') && fact.home?.startsWith('channel:'))) ranked = false
        soon()
      } else {
        shown = { t: 'failed', message: `Messages stopped following the log: ${msg.message}` }
        draw()
      }
    })
  }
  const unwatch = await start()

  return {
    update(next) {
      owner?.update(next)
      const read = shown.t === 'read' ? shown.read : undefined
      const before = read && { lamps: lampsOf(board, read), authors: authorsKeyOf(board, read), muted: inbox.isMuted(board, place.home), marks: !!inbox.homesSeenOn(board) }
      board = next
      offerOpen()
      if (read && before) {
        if (authorsKeyOf(board, read) !== before.authors || !!inbox.homesSeenOn(board) !== before.marks) draw()
        else if (lampsOf(board, read) !== before.lamps || inbox.isMuted(board, place.home) !== before.muted) relamp(read)
      }
      markSeen()
    },
    visible(on) {
      hidden = !on
      markSeen()
    },
    close() {
      closed = true
      owner?.close()
      composerListeners.abort()
      document.removeEventListener('visibilitychange', markSeen)
      clearTimeout(settle)
      unwatch?.()
    },
  }
}

/** Document toolbar contribution. Each open document follows posts and replies at its shared home. */
export const toolbar: Mount = async (host, ctx) => {
  const { tower, kit } = ctx
  const { source } = ctx.subject.value as { source: string }
  const { last } = await tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts')
  const { documents } = await tower.get(`messaging/documents?names=${q(source)}` as 'messaging/documents')
  const doc = documents[source]
  if (!doc) return { update() {}, close() {} }
  const state = {
    get: (key: string) => tower.store.get(`view.${ID}.${key}`),
    set: (key: string, value: unknown) => tower.store.set(`view.${ID}.${key}`, value),
  }
  const preview = discussion({ ...ctx, state })
  const control = `[data-view="comms/discussion"] > button.icon-btn[aria-haspopup] {
    display: flex; align-items: center; gap: var(--sp-xs); padding-inline: var(--sp-s); font-variant-numeric: tabular-nums;
  }`
  host.innerHTML = `<style>${viewLayer(STYLE + control)}</style><button type="button" class="icon-btn" aria-haspopup="dialog">${ICON.thread}<span></span></button>`
  const button = host.querySelector('button')!
  const draw = (count: number) => {
    button.querySelector('span')!.textContent = count ? String(count) : 'Discuss'
    button.ariaLabel = button.dataset.tip = count ? `Discussion: ${count} message${count === 1 ? '' : 's'}` : 'Discuss'
  }
  draw(doc.count)
  button.onclick = () => {
    button.focus({ preventScroll: true })
    preview.show({ t: 'document', doc: { ...doc, word: source } }, { home: doc.home })
  }
  let latest = last
  const unwatch = tower.messaging(last, (msg) => {
    if (msg.t !== 'fact') return kit.toast(msg.message)
    const { fact } = msg
    if ((fact.t === 'post' || fact.t === 'reply') && fact.home === doc.home) {
      latest = fact.n
      void tower.get(`messaging/documents?names=${q(source)}` as 'messaging/documents')
        .then(({ documents }) => { if (latest === fact.n) draw(documents[source].count) })
        .catch((err: Error) => kit.toast(err.message))
    }
  })
  return {
    update: preview.update,
    close() {
      unwatch()
      preview.close()
    },
  }
}
