import { answerCss, answerIn, answerKind } from '/lib/answer.js'
import { can, type Card, conversationSubject, saidSubject, shownSubject, type Subject, workerKeyOf } from '/lib/board.js'
import { type Brief, type BriefView, briefCss, type Follow, briefKey, type BriefMarkdown, briefMarkdownHtml, type BriefMessages, briefNewCss, briefNewHtml, type BriefShow, briefShowHtml, briefTalk, briefUnansweredHtml, briefWithHtml, boardFaces, expandedSaid, foldedBriefHtml, followExecutors, FOLLOWING, followHandlers, measureFolds, measureNewFolds, openFolds, openTools, saidKeys, saidText, saidWhat, tickSince, toolCallHtml, toolCallSettled, watchFollow, withWhole, withWholesRead } from '/lib/brief.js'
import { loop } from '/lib/machine.js'
import { addedActions } from '/lib/layout.js'
import { fenceText, markdownCss } from '/lib/markdown.js'
import { referenceCss, copyTelling, ICON, morphPanel, type Mount, type RegionHandle, sayAnswering, type Tab, componentsLayer, viewLayer } from '/lib/view.js'
import { popoverButtonHtml, popoverHtml } from '/lib/elements.js'
import { domId } from '/lib/morph.js'
import { esc } from '/lib/words.js'
import type { Enriched } from '../messaging/fold.ts'
import { VIEWER_KEYS } from '/lib/viewer.js'
import { briefReferences, posted } from './brief-references.ts'
import { saidOf } from '../shared/brief.ts'
import { viewsOf } from '../shared/views.ts'

/**
 * A worker's brief: its earlier sessions folded, then its session's conversations, each turn's prompt, Claude's steps
 * and its answer, the latest at the bottom, in the viewer's markdown. Read again as its conversations change and, while
 * it works, as each event of its turn arrives; morphed on each draw, so what the viewer holds there (a selection, an
 * answer shown in full, a call opened, where it scrolled, focus in what extensions draw) stays. It follows its end
 * while the viewer reads there, through every draw and anything growing in it; scrolled up, a button says how many
 * messages arrived since, and a press follows again (`followHandlers`). A tool call opened is read once it
 * ended, and again on each draw while it runs, drawn as last read meanwhile; a conversation's earlier turns are read
 * whole when asked for, and joined to each read's last turns of it. Each conversation's heading holds what extensions add to it (`conversation.head`). Each prompt
 * and answer drawn is a viewer subject on the page's bus (`said`), and holds the commands offered on it beside its copy
 * (`said.acts`). What the worker showed is drawn where it showed it, and a tap displays it where the renderer displays a
 * showing (`kit.displays`). Its foot, under the scroll, holds the view that writes to the worker (`card.composer`), at its natural
 * height up to a cap, then scrolling; with no view there it takes no room. While the worker waits on an answer, the form
 * that answers it (`/lib/answer.js`) stands there instead, or why only its terminal answers, and the call it asks about
 * is left out of the turn above, the form saying it whole. Left and mounted again (Back to it), it is
 * drawn as the viewer left it (`BriefKept`): where it was read, whether it followed its end, the folds, answers and
 * tool calls open.
 */

const ID = 'tower/brief'

/**
 * What a brief keeps of itself to be drawn as the viewer left it (`Mounted.kept`): where it was read is the entry at the
 * top of the scroller (`at`, by its id under the mount's scope, and how far below that top it began), since the entries
 * out of view are drawn again at a size the browser guesses until they come into view.
 */
type BriefKept = { at?: { id: string; top: number }; follow: Follow; folds: string[]; expanded: string[]; tools: string[]; show: BriefShow; with?: string }

/** How many of the worker's messages the brief reads a page, and at most how many pages back from the latest. */
const MESSAGES_READ = 500
const MESSAGES_PAGES = 10

/** How long the brief waits after a message fact before reading the worker's messages again, so a burst reads once. */
const MESSAGES_SETTLE_MS = 400

/** How long a brief drawn again where the viewer left it holds that place while what comes into view is laid out. */
const HOLD_MS = 600

/** A set of folds as one string, to tell whether it changed. */
const foldsKey = (open: ReadonlySet<string>) => [...open].sort().join(' ')

const CSS = `:where([data-view="${ID}"]) {
  position: absolute; inset: 0;
  & > .brief-frame { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--panel); }
  ${posted.attachmentCss}
  & .brief-pane { container-type: size; --shot-limit: 50cqh; position: relative; flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  & .brief-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-m); padding: var(--sp-2xs) var(--sp-xl); border-bottom: 1px solid var(--line); }
  & .brief-talk { display: contents; }
  & .brief-waits { margin-left: auto; }
  & .brief-with { order: 1; flex: 1 0 100%; }
  & .brief-more-pop [data-tower-popover="body"] { display: grid; gap: var(--sp-s); padding: var(--sp-m); }
  & .brief-more-pop .what { color: var(--muted); font-size: var(--fs-s); }
  & .brief { flex: 1 1 0; min-height: 0; overflow: auto; padding: 0 var(--sp-xl) 40px; background: var(--panel); color: var(--ink);
    scrollbar-width: thin; scrollbar-color: var(--line) transparent; scrollbar-gutter: stable; }
  & .brief-view { max-width: 980px; margin: 0 auto; ${referenceCss} }
  & :is([data-said-acts], [data-conversation-head]) { display: contents; }
  & .brief-foot { flex: 0 0 auto; max-height: min(40%, 320px); overflow: auto; border-top: 1px solid var(--line); padding: var(--sp-m) var(--sp-xl);
    scrollbar-width: thin; scrollbar-color: var(--line) transparent; scrollbar-gutter: stable; }
  & .brief-foot > .view-root { max-width: 980px; margin: 0 auto; }
  & .brief-ask { flex: 0 1 auto; display: flex; flex-direction: column; max-height: 80%; overflow: auto; overscroll-behavior: contain; padding: var(--sp-l) var(--sp-xl) 0; scroll-padding-bottom: 80px; border-top: 2px solid var(--needs); background: var(--panel-2); scrollbar-width: thin; scrollbar-gutter: stable; }
  & .brief-ask > div { box-sizing: border-box; width: 100%; max-width: 980px; margin: 0 auto; }
  & .brief-ask > div:has(.plan) { display: flex; min-height: 24rem; }
  & .answer-form:has(.plan) { flex: 1; display: flex; flex-direction: column; min-height: 0; & > * { flex: none; } & > .plan { flex: 0 1 auto; min-height: 8rem; max-height: none; } }
  & .only-there { padding-bottom: var(--sp-l); display: grid; justify-items: start; gap: var(--sp-m); }
  & .only-there p { margin: 0; }
  & .waits :is(.brief-foot, .brief-ask > :empty), & .brief-frame:not(.waits) .brief-ask { display: none; }
}`

/** The conversations without the step of the call `id`, which the form under them says. */
const withoutCall = (briefs: Brief[], id: string | undefined): Brief[] =>
  id === undefined ? briefs : briefs.map((b) => ({ ...b, turns: b.turns.map((t) => ({ ...t, steps: t.steps.filter((s) => !(s.t === 'tool' && s.id === id)) })) }))

/** A wait the form can't answer (`answerKind` answers none): why, and the way to the terminal where the renderer shows one. */
const onlyThereHtml = (c: Card, hasTerminal: boolean) =>
  `<section class="only-there"><p><b>${c.blocked === 'login' ? "Claude needs a sign-in. It opens a browser on the computer the tower runs on." : 'It asks in a way only its terminal answers.'}</b></p>${
    hasTerminal ? '<button type="button" class="primary" data-open-terminal>Open terminal</button>' : '<p>Answer it in its terminal on the computer.</p>'
  }</section>`

/** Gives `el` focus for as long as it holds it: left focusable, it would take the focus of every tap on a button in it. */
const focusOnce = (el: HTMLElement) => {
  el.tabIndex = -1
  el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true })
  el.focus({ preventScroll: true })
}

/** A worker has a Brief tab wherever the board offers its brief: every worker, whatever its state. */
export const tab: Tab = (_board, subject) => (can(subject.value as Card, 'brief') ? {} : undefined)

export const mount: Mount = (host, ctx) => {
  const { tower, board: first, subject: at, kit, scope, kept } = ctx
  let board = first
  let subject = at
  let card = at.value as Card
  const references = briefReferences(ctx, card.cwd, () => draw(true))
  const more = `${scope}-brief-more`
  host.innerHTML = `<style>${viewLayer(CSS)}${componentsLayer(briefCss + briefNewCss + markdownCss + answerCss)}</style><div class="brief-frame"><div class="brief-bar"><div class="brief-talk"></div><span class="brief-waits"></span>${popoverButtonHtml(more, `<button type="button" class="icon-btn" data-owned="attributes" aria-label="Brief options" data-tip="Brief options">${ICON.more}</button>`)}${popoverHtml(more, 'Brief options', { align: 'end' }, 'brief-more-pop')}</div><div class="brief-pane"><div class="brief"></div>${briefNewHtml(0)}</div><div class="brief-ask"><div></div><div></div></div><div class="brief-foot" hidden></div></div>`
  const el = host.querySelector<HTMLElement>('.brief')!
  const foot = host.querySelector<HTMLElement>('.brief-foot')!
  const body = el
  body.addEventListener('load', ({ target }) => {
    if (!(target instanceof HTMLImageElement)) return
    posted.sizeLoadedPair(target)
    const run = target.closest('.said[data-fold]')?.parentElement
    if (run) measureFolds(run)
  }, true)
  /** The conversations as last read, and the key of the card's state they were read at: read again when it moves. */
  let threads: Brief[] | undefined
  let readAt: string | undefined
  let markdown: BriefMarkdown = 'rendered'
  /** What extensions draw in the brief's slots (`said.acts`, `conversation.head`), by the slot's id, and the slot each is mounted in. */
  const regions = new Map<string, { region: RegionHandle; at: HTMLElement }>()
  /** The prompts and answers drawn, by key: published on the bus while drawn. */
  let said = new Map<string, Subject>()
  /** Whether anything is offered on a prompt or an answer: commands on `said` are offered by kind and type alone. */
  let saidActs = false
  let seen = true
  const pill = host.querySelector<HTMLElement>('[data-brief-new]')!
  /** Whether the viewer follows the brief's end, or reads above it counting the messages since. */
  /** What it kept when the viewer last left it, drawn by its first draw. */
  let restoring = kept as BriefKept | undefined
  const follow = loop({ state: restoring?.follow ?? FOLLOWING, handlers: followHandlers, execute: followExecutors(el, () => pill) })
  const unwatch = watchFollow(el, follow.dispatch)

  /** The view writing to the worker (`card.composer`): the region picks it, and hides the foot while it has none. */
  const composer = kit.region(foot, 'card.composer', subject)

  const frame = host.querySelector<HTMLElement>('.brief-frame')!
  const [answers, onlyThere] = host.querySelectorAll<HTMLElement>('.brief-ask > div')
  /** Whether this renderer shows the worker's terminal: one that says nothing of where it displays does. */
  const hasTerminal = () => kit.displays?.(subject, { view: 'tower/terminal' }) ?? true
  const form = answerIn(answers!, { tower, terminal: hasTerminal() ? 'its terminal' : 'its terminal on the computer' })
  const waitNow = () => (card.status === 'needs_input' || card.status === 'blocked' ? board.waiting.find((w) => w.id === card.id) : undefined)

  /** Draws what the worker waits on: the form, or why only its terminal answers it; focus left inside goes to the brief. */
  function drawAsk() {
    const wait = waitNow()
    const held = frame.contains(document.activeElement) && document.activeElement!.closest('.brief-ask')
    frame.classList.toggle('waits', wait !== undefined)
    form.follow(card, wait)
    morphPanel(onlyThere!, wait && !answerKind(card, wait) ? onlyThereHtml(card, hasTerminal()) : '')
    if (held && !wait) focusOnce(el)
  }

  /** The card's showing of `target`: the latest, which the board keeps of each target. */
  const shownOf = (target: string) => card.shown.find((s) => s.target === target)
  /** Whether a tap on a showing displays it here: a renderer that says nothing of where it displays displays it. */
  const opens = (target: string) => {
    const s = shownOf(target)
    return s !== undefined && (kit.displays?.(shownSubject(card, s)) ?? true)
  }

  const actsOn = (b: typeof board) => addedActions(b, saidSubject({ session: '', conversation: '', startedAt: 0, side: 'prompt', card: card.id, project: card.project, body: '' })).length > 0

  /** The tool calls read, by key, as last drawn; those that had ended are read no more, those being read not twice at once. */
  const tools = new Map<string, string>()
  const settled = new Set<string>()
  const reading = new Set<string>()
  /** The conversations read whole: drawn in place of their last turns, joined to each read's last turns of them. */
  let wholes: Brief[] = []

  /** The words whose actions a touch opened (`data-said-more`). */
  let moreOpen: string | undefined
  /** What the brief draws, as the viewer chose: everything or only messages, and the participant whose messages alone. */
  let show: BriefShow = restoring?.show ?? 'everything'
  let withParty = restoring?.with
  /** Whether the bar names every participant, or the first few. */
  let withAll = false
  /** The worker's messages as last read: none drawn until read. */
  let mail: BriefMessages | undefined
  const talk = host.querySelector<HTMLElement>('.brief-talk')!
  const waits = host.querySelector<HTMLElement>('.brief-waits')!
  const promptBy = (id: string) => card.conversations.find((v) => v.id === id)?.promptBy
  /** Where a message opens in Messages, while the board offers Messages and the renderer links views. */
  const messagesHref = () => (kit.href && viewsOf(board).some((v) => v.id === 'comms/home') ? (args: string[]) => kit.href!({ view: 'comms/home', subject: 'board', args }) : undefined)

  /** The bar: what the brief draws and, under Messages, its participants; how many messages wait on the worker. */
  function drawBar(view: BriefView) {
    const said = briefTalk(view)
    const d = { agent: board.runtimes[card.runtime].label, callsign: card.callsign }
    morphPanel(talk, `${briefShowHtml(show)}${show === 'messages' ? briefWithHtml(said.participants, withParty, withAll, boardFaces(board, card), d) : ''}`)
    morphPanel(waits, briefUnansweredHtml(said.unanswered))
  }

  /** When the oldest turn read started: the brief reads the messages since, again when it moves. */
  let mailSince: number | undefined
  const oldestTurn = () => Math.min(...(threads ?? []).flatMap((b) => b.turns.map((t) => t.startedAt)))

  /** Reads the worker's latest messages, then draws them; one read at a time, a read asked meanwhile made after it. */
  let mailReading: Promise<void> | undefined
  let mailAgain = false
  function readMail() {
    if (!seen || !threads) return
    if (mailReading) return void (mailAgain = true)
    const worker = workerKeyOf(card)
    const since = (mailSince = oldestTurn())
    const page = (before?: number) => tower.get(`messaging/activity?worker=${encodeURIComponent(worker)}&limit=${MESSAGES_READ}${Number.isFinite(since) ? `&since=${since}` : ''}${before ? `&before=${before}` : ''}` as 'messaging/activity')
    /** The messages since the oldest turn read, paged back from the latest. */
    const back = async () => {
      let read = await page()
      for (let n = 1; n < MESSAGES_PAGES && read.messages.length === MESSAGES_READ * n; n++) {
        const older = await page(read.messages[0].n)
        read = { messages: [...older.messages, ...read.messages], names: { ...older.names, ...read.names } }
      }
      return read
    }
    mailReading = back()
      .then(({ messages, names }) => {
        mail = { worker, messages, names }
        draw(true)
      }, (err: Error) => kit.toast(err.message))
      .finally(() => {
        mailReading = undefined
        if (mailAgain) (mailAgain = false), readMail()
      })
  }
  /**
   * Whether a messaging fact can change what the brief draws: the worker's own, one at its inbox or addressed to it, or
   * one on a message, thread or place its messages are in.
   */
  const touches = (fact: Enriched) => {
    const worker = workerKeyOf(card)
    if (fact.w === worker || fact.home === `inbox:${worker}` || ('to' in fact && fact.to?.includes(worker))) return true
    const held = mail?.messages ?? []
    if ('m' in fact && held.some((m) => m.n === fact.m)) return true
    if ('ids' in fact && fact.ids.some((n) => held.some((m) => m.n === n))) return true
    return held.some((m) => m.root === fact.root || m.home === fact.home)
  }
  let mailSoon: ReturnType<typeof setTimeout> | undefined
  const mailChanged = () => {
    if (mailSoon !== undefined) clearTimeout(mailSoon)
    mailSoon = setTimeout(() => ((mailSoon = undefined), readMail()), MESSAGES_SETTLE_MS)
  }
  let unwatchMail = () => {}
  let closed = false
  void tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts').then(({ last }) => {
    if (closed) return
    readMail()
    unwatchMail = tower.messaging(last, (msg) => (msg.t === 'fact' ? void (touches(msg.fact) && mailChanged()) : kit.toast(`The Brief stopped following messages: ${msg.message}`)))
  }, (err: Error) => kit.toast(err.message))
  /** The live timers' tick, running while the worker works. */
  let tick: ReturnType<typeof setInterval> | undefined
  function ticking() {
    const on = seen && card.status === 'working'
    if (on && tick === undefined) tick = setInterval(() => tickSince(body, Date.now()), 1000)
    if (!on && tick !== undefined) (clearInterval(tick), (tick = undefined))
  }
  /** Lines are counted as drawn: a width change counts them again, a brief growing taller none. */
  let width: number | undefined
  const widths = new ResizeObserver(([seen]) => {
    const now = seen!.contentBoxSize[0]!.inlineSize
    if (width !== undefined && now !== width) measureFolds(body)
    width = now
  })
  widths.observe(body)

  /** The ⋯ menu's body: how words are drawn. */
  const morePop = host.querySelector<HTMLElementTagNameMap['tower-popover']>('tower-popover')!
  const fillMore = () => morphPanel(morePop.body, `<span class="what">Words</span>${briefMarkdownHtml(markdown)}`)
  const drawMore = () => void (morePop.open && fillMore())
  morePop.addEventListener('openchange', (e) => {
    if (e.target === morePop && (e as CustomEvent<{ value: boolean }>).detail.value) fillMore()
  })

  /** The earlier sessions' folds the last draw drew open, as `foldsKey` says them: a fold's toggle draws again only when they changed. */
  let foldsDrawn = ''
  /** The call the worker asked about as of the last draw, left out of it. */
  let askedDrawn: string | undefined

  /** Draws the brief read; `same`, a redraw of what is drawn, keeps its folds and opened answers. */
  function draw(same: boolean) {
    if (!threads) return
    const back = restoring
    askedDrawn = waitNow()?.call
    restoring = undefined
    const open = same ? openFolds(body) : new Set<string>(back?.folds)
    foldsDrawn = foldsKey(open)
    const expanded = same ? expandedSaid(body) : new Set<string>(back?.expanded)
    const opened = same ? openTools(body) : new Set<string>(back?.tools)
    for (const s of said.values()) kit.bus.clear(s.key)
    said = new Map(saidOf(threads, board.runtimes[card.runtime].label).map(({ key, text, what: _, ...s }) => [key, saidSubject({ ...s, card: card.id, project: card.project, body: text })]))
    for (const s of said.values()) kit.bus.publish(s, at.key)
    saidActs = actsOn(board)
    const acts = (key: string) => (saidActs ? `<span id="${esc(domId(`${scope}/said-acts`, key))}" data-said-acts="${esc(key)}" data-owned></span>` : '')
    const adds = (id: string, session: string) => {
      const added = board.adds[`conversation:${id}`]
      return added?.badges?.length || added?.actions?.length ? `<span id="${esc(domId(`${scope}/conv-head`, `${session}:conversation:${id}`))}" data-conversation-head="${esc(id)}" data-owned></span>` : ''
    }
    const refs = references.drawing(board)
    const empty = `Nothing here yet. Prompt ${esc(card.callsign)} below to start${hasTerminal() ? ', or <button type="button" class="link" data-open-terminal>open its terminal</button>' : ''}.`
    const view: BriefView = { briefs: withoutCall(threads, waitNow()?.call), agent: board.runtimes[card.runtime].label, callsign: card.callsign, said: refs.said, promptBy, open, expanded, markdown, working: card.status === 'working', adds, acts, openTools: opened, tools: (key) => tools.get(key), opens, scope,
      face: boardFaces(board, card), more: moreOpen, continues: can(card, 'submit'), empty, messages: mail, show, with: withParty, messagesHref: messagesHref() }
    morphPanel(body, foldedBriefHtml(view))
    posted.sizeImagePairs(body)
    measureNewFolds(body)
    drawBar(view)
    void refs.resolve().catch((err: Error) => kit.toast(err.message))
    ticking()
    placeRegions()
    follow.dispatch({ type: 'drawn', said: saidKeys(threads) })
    if (back?.follow.t === 'reading' && back.at) readFrom(back.at)
    else if (!same) follow.dispatch({ type: 'jump' })
    for (const details of body.querySelectorAll<HTMLDetailsElement>('details[data-tool][open]')) readTool(details.dataset.tool!)
  }

  /** The entry at the top of the scroller, and how far below that top it begins: the first whose bottom is in view. */
  function readingAt(): BriefKept['at'] {
    const top = el.getBoundingClientRect().top
    for (const entry of body.querySelectorAll<HTMLElement>('.brief-conv > [id]')) {
      const box = entry.getBoundingClientRect()
      if (box.bottom > top) return { id: entry.id.slice(`${scope}/`.length), top: box.top - top }
    }
    return undefined
  }

  /**
   * Scrolls so the entry `at` names begins where it began when the viewer left, and keeps it there for a moment while
   * the entries coming into view around it are laid out at their real size, until the viewer scrolls.
   */
  function readFrom(at: NonNullable<BriefKept['at']>) {
    const entry = document.getElementById(`${scope}/${at.id}`)
    if (!entry || !body.contains(entry)) return
    let put = el.scrollTop
    const place = () => {
      el.scrollTop += entry.getBoundingClientRect().top - el.getBoundingClientRect().top - at.top
      put = el.scrollTop
    }
    const held = new ResizeObserver(place)
    let tick = 0
    const stop = () => {
      held.disconnect()
      cancelAnimationFrame(tick)
      clearTimeout(timer)
    }
    const watch = () => (el.scrollTop === put ? (tick = requestAnimationFrame(watch)) : stop())
    const timer = setTimeout(stop, HOLD_MS)
    place()
    held.observe(body.firstElementChild!)
    tick = requestAnimationFrame(watch)
  }

  /** A slot's region and its subject: what extensions add to a conversation's heading, or offer on a prompt or answer. */
  const slotRegion = (slot: HTMLElement): { region: string; subject: Subject } | undefined => {
    if (slot.dataset.saidActs !== undefined) return { region: 'said.acts', subject: said.get(slot.dataset.saidActs)! }
    const conv = card.conversations.find((v) => v.id === slot.dataset.conversationHead)
    return conv && { region: 'conversation.head', subject: conversationSubject(card, conv) }
  }

  /** Mounts a region in each slot the draw made, updates the region of each slot it kept, and closes those of slots gone. */
  function placeRegions() {
    const slots = new Map([...body.querySelectorAll<HTMLElement>('[data-said-acts], [data-conversation-head]')].flatMap((slot) => {
      const wanted = slotRegion(slot)
      return wanted ? [[slot.id, { slot, ...wanted }] as const] : []
    }))
    for (const [id, { region, at }] of regions)
      if (slots.get(id)?.slot !== at) (region.close(), regions.delete(id))
    for (const [id, { slot, region, subject }] of slots) {
      const kept = regions.get(id)
      if (kept) kept.region.update(subject)
      else regions.set(id, { region: kit.region(slot, region, subject), at: slot })
    }
  }

  /** Reads the conversations again when the card's moved since the last read, while the brief is seen. */
  function read() {
    const key = briefKey(board, card)
    if (!seen || key === readAt) return
    const first = readAt === undefined
    readAt = key
    void tower.conversations(card.id)
      .then((read) => withWholesRead(read, () => wholes, (session, id) => tower.conversation(session, id)))
      .then((read) => {
        if (readAt !== key) return
        threads = read.briefs
        wholes = read.wholes
        for (const err of read.failed) kit.toast(err.message)
        draw(!first)
        if (oldestTurn() !== mailSince) readMail()
      }, (err: Error) => kit.toast(err.message))
  }

  /** The viewer's markdown, as `tower.store` keeps it for every renderer of theirs; the brief drawn again when it changed. */
  async function chooseMarkdown() {
    const chosen = ((await tower.store.get(VIEWER_KEYS.briefMarkdown)) as BriefMarkdown | undefined) ?? 'rendered'
    if (chosen === markdown) return
    markdown = chosen
    drawMore()
    draw(true)
  }

  const copy = (text: string, what: string) => void copyTelling(text, what, kit.toast)

  let closeImage: (() => void) | undefined
  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (target.closest('[data-region]') && host.contains(target.closest('[data-region]'))) return
    const shot = target.closest<HTMLElement>('.brief-view [data-image]')
    if (shot) {
      closeImage = posted.openImage(shot, () => { closeImage = undefined })
      return
    }
    const ref = target.closest<HTMLElement>('.brief-view :is(.docref, .mention[data-card])')
    if (ref && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault()
      return references.open(ref.dataset)
    }
    if (target.closest('[data-brief-new]')) return follow.dispatch({ type: 'jump' })
    const said = target.closest<HTMLElement>('[data-copy-said]')?.dataset.copySaid
    if (said && threads) return copy(saidText(threads, said)!, saidWhat(threads, said, board.runtimes[card.runtime].label)!)
    const expand = target.closest<HTMLElement>('[data-expand]')
    if (expand) return expand.setAttribute('aria-expanded', String(expand.getAttribute('aria-expanded') !== 'true'))
    const party = target.closest<HTMLElement>('[data-brief-with]')?.dataset.briefWith
    if (party !== undefined) return void ((withParty = withParty === party ? undefined : party), draw(true))
    if (target.closest('[data-brief-with-more]')) return void ((withAll = !withAll), draw(true))
    if (target.closest('[data-brief-unanswered]')) return nextUnanswered()
    const touched = target.closest<HTMLElement>('[data-said-more]')?.dataset.saidMore
    if (touched !== undefined) return void ((moreOpen = moreOpen === touched ? undefined : touched), draw(true))
    if (target.closest('[data-brief-continue]')) return void tower.call('submit/at-prompt', { id: card.id, text: 'Continue.' }).catch((err: Error) => kit.toast(err.message))
    const shown = target.closest<HTMLElement>('[data-brief-shown]')?.dataset.briefShown
    if (target.closest('[data-open-terminal]')) return kit.display(subject, { view: 'tower/terminal' })
    if (shown) return kit.display(shownSubject(card, shownOf(shown)!))
    const earlier = target.closest<HTMLElement>('[data-brief-earlier]')?.dataset.briefEarlier
    if (earlier) return void readWhole(earlier)
    const code = target.closest<HTMLElement>('[data-copy-code]')
    if (code) return copy(fenceText(code), 'the code')
  })

  host.addEventListener('valuechange', (e) => {
    const choice = (e as CustomEvent<{ value: string | null }>).detail.value
    if (choice && (e.target as Element).matches('tower-choice[data-brief-show]')) return void ((show = choice as BriefShow), (withParty = undefined), draw(false))
    if (choice && (e.target as Element).matches('tower-choice[data-brief-markdown]')) void (tower.store.set(VIEWER_KEYS.briefMarkdown, choice), (markdown = choice as BriefMarkdown), drawMore(), draw(true))
  })

  /** Scrolls to the next message the worker hasn't answered below the top of the scroller, else the first. */
  function nextUnanswered() {
    const waiting = [...body.querySelectorAll<HTMLElement>('[data-waiting]')].map((line) => line.closest<HTMLElement>('.said')!)
    const top = el.getBoundingClientRect().top + 8
    const next = waiting.find((w) => w.getBoundingClientRect().top > top) ?? waiting[0]
    if (!next) return
    next.closest('details:not([open])')?.setAttribute('open', '')
    next.scrollIntoView({ block: 'start' })
    focusOnce(next)
  }

  /** A conversation's turns read whole, drawn in place of its last ones. */
  function readWhole(key: string) {
    void tower.conversation(...(key.split(':') as [string, string])).then((whole) => {
      wholes = [...wholes, whole]
      if (threads) (threads = withWhole(threads, whole)), draw(true)
    }, (err: Error) => kit.toast(err.message))
  }

  /**
   * A tool call open: read, drawn in its body, and kept for every draw after, which draws it from `tools`. Read when
   * opened and again after each draw while it runs, drawn as last read meanwhile; read no more once it ended.
   */
  function readTool(key: string) {
    if (settled.has(key) || reading.has(key)) return
    reading.add(key)
    void tower.toolCall(...(key.split(':') as [string, string])).then((call) => {
      const html = toolCallHtml(call)
      tools.set(key, html)
      if (toolCallSettled(call)) settled.add(key)
      for (const drawn of body.querySelectorAll<HTMLElement>('details[data-tool]'))
        if (drawn.dataset.tool === key) drawn.querySelector('[data-tool-body]')!.innerHTML = html
    }, (err: Error) => kit.toast(err.message)).finally(() => reading.delete(key))
  }

  host.addEventListener('toggle', (e) => {
    const details = e.target as HTMLElement
    if (!(details instanceof HTMLDetailsElement)) return
    if (details.dataset.tool && details.open) readTool(details.dataset.tool)
    // An earlier session's fold holds its conversations only while open: drawn as it opens, let go as it closes.
    if (details.dataset.briefSession !== undefined && body.contains(details) && foldsKey(openFolds(body)) !== foldsDrawn) draw(true)
  }, true)

  const offStore = tower.store.on(() => void chooseMarkdown())
  void chooseMarkdown()
  drawAsk()
  sayAnswering(host, true)
  read()

  return {
    update(next, now) {
      const linksChanged = references.changed(board, next)
      board = next
      subject = now
      card = now.value as Card
      const asked = waitNow()?.call
      if (linksChanged || actsOn(next) !== saidActs || asked !== askedDrawn) draw(true)
      drawAsk()
      ticking()
      read()
      composer.update(subject)
    },
    show(s) {
      if (s.kind === 'conversation') return true
      const bubble = s.kind === 'said' && [...body.querySelectorAll<HTMLElement>('[data-copy-said]')].find((b) => `said:${b.dataset.copySaid}` === s.key)?.closest('.said')
      if (!bubble) return false
      bubble.scrollIntoView({ block: 'center' })
      return true
    },
    visible(on) {
      if (!on) closeImage?.()
      seen = on
      ticking()
      sayAnswering(host, on)
      read()
      if (on) readMail()
      composer.visible?.(on)
    },
    kept: (): BriefKept => restoring ?? { at: readingAt(), follow: follow.state(), folds: [...openFolds(body)], expanded: [...expandedSaid(body)], tools: [...openTools(body)], show, ...(withParty !== undefined && { with: withParty }) },
    close() {
      closed = true
      closeImage?.()
      unwatchMail()
      if (mailSoon !== undefined) clearTimeout(mailSoon)
      sayAnswering(host, false)
      offStore()
      unwatch()
      widths.disconnect()
      if (tick !== undefined) clearInterval(tick)
      composer.close()
      references.close()
      for (const { region } of regions.values()) region.close()
      for (const s of said.values()) kit.bus.clear(s.key)
    },
  }
}
