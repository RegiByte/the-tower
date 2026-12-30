import { composerTools } from '/lib-ui/composer.js'
import '/lib-ui/picker.js'
import { type Board, type Card, passageSubject, type Subject } from '/lib/board.js'
import type { PickOption, PickResults } from '/lib/elements.js'
import { pickable } from '/lib/elements.js'
import { mentionsIn } from '/lib/markdown.js'
import { offerMentions } from '/lib/mentions.js'
import { type Found, type Mount, type RegionHandle, viewCss } from '/lib/view.js'
import { esc, plural } from '/lib/words.js'
import { type Doc, editNote, joined, messageOf, type Note, notesOf, removeNotes, said, stateOf, touches, whereOf } from './notes.js'

/**
 * `quote/notes`, in a document's foot (`document.foot`): the notes waiting on the document, as a one-line bar while
 * the user reads, opened into a composer with the To on top, the notes, an optional message and who the send reaches.
 * One send posts one message in the document's discussion, mentioning every worker in the To, and a line linking to
 * it in each channel and thread there; an empty To keeps the notes in the discussion. Each note's passage is marked
 * in the document (`bus.mark`), its number in the margin, and the document says back where it finds it now.
 */

const ID = 'quote/notes'

/** Who or where a send goes, besides the discussion: a worker mentioned, a channel or a thread linked. */
type To =
  | { kind: 'worker'; w: string; name: string; onDuty: boolean; why?: string }
  | { kind: 'channel'; home: string; name: string }
  | { kind: 'thread'; root: number; name: string }

/** What happened to each place a send reached, until the user closes it. */
type Outcome = { sent: number; rows: Row[]; posted: number; text: string }
/**
 * One place a send reached: the discussion (no `to`), or a link in a channel or thread; one not linked says why once,
 * and is retried where the place is now, or linked elsewhere where it is gone.
 */
type Row = { to: To | undefined; ok: boolean; words: string; gone?: true }

type Reach = { reached: { w: string; name: string; reasons: string[]; onDuty: boolean; live: boolean }[]; mentions: { word: string }[]; unknown: { word: string; message: string; closest?: string }[] }
type Participant = { w: string; name: string; onDuty: boolean; reasons: string[]; goneAt?: number }

const STYLE = viewCss(
  ID,
  `display: block; padding: 0 var(--sp-l) var(--sp-l); font: var(--fs-s)/1.4 var(--ui);
  & .bar, & .outcome { border: 1px solid var(--line-strong); border-radius: var(--radius-card); background: var(--panel); }
  & tower-composer { background: var(--panel); }
  & .bar { display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-s) var(--sp-m); min-width: 0; }
  & .bar .what { flex: none; font-weight: 600; }
  & .bar .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  & .bar .grow { flex: 1; }
  & .bar button, & .outcome button { flex: none; }
  & .bar [data-notes-send] { font-weight: 600; }
  & .to { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-xs) var(--sp-s); padding: var(--sp-s) var(--sp-m); min-width: 0; }
  & .to .label { color: var(--muted); }
  & .token { display: inline-flex; align-items: center; gap: 4px; max-width: 220px; padding: 1px 2px 1px 8px; border: 1px solid var(--line-strong); border-radius: var(--radius-control); font-weight: 600; }
  & .token .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .token small { flex: none; font-weight: 400; color: var(--muted); }
  & .token button { flex: none; min-width: 20px; min-height: 20px; padding: 0; }
  & .to tower-picker { flex: 1 1 200px; min-width: 200px; }
  & .to .count { margin-left: auto; color: var(--muted); white-space: nowrap; }
  & .empty-to { color: var(--muted); }
  & tower-composer > ol.notes { display: block; list-style: none; margin: 0; padding: var(--sp-xs) var(--sp-m); max-height: 20vh; overflow-y: auto; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  & ol.notes:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & ol.notes li { display: flex; gap: var(--sp-s); align-items: flex-start; padding: var(--sp-xs); border-radius: var(--radius-control); }
  & ol.notes:focus-within li.active { background: var(--selected-fill); }
  & ol.notes .num { flex: none; min-width: 18px; height: 18px; margin-top: 1px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--accent); border-radius: 9px; font: 600 var(--fs-xs)/1 var(--ui); font-variant-numeric: tabular-nums; }
  & ol.notes .body { flex: 1; min-width: 0; }
  & ol.notes .comment { margin: 0; color: var(--ink); overflow-wrap: anywhere; white-space: pre-wrap; }
  & ol.notes .comment.clamped { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  & ol.notes .more { padding: 0; font-size: var(--fs-xs); color: var(--accent); }
  & ol.notes .state, & ol.notes .from { margin: 0; color: var(--muted); font-size: var(--fs-xs); }
  & ol.notes .state b { font-weight: 600; }
  & ol.notes .state.broken b { color: var(--broken-text); }
  & ol.notes .from { display: flex; min-width: 0; white-space: nowrap; }
  & ol.notes .from .place { flex: 0 1 auto; max-width: 40%; overflow: hidden; text-overflow: ellipsis; }
  & ol.notes .from .q { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  & ol.notes .from .q.code { font-family: var(--mono); }
  & ol.notes .x { flex: none; visibility: hidden; min-width: 24px; min-height: 24px; padding: 0; }
  & ol.notes li:hover .x, & ol.notes:focus-within li.active .x { visibility: visible; }
  @media (hover: none) { & ol.notes .x { visibility: visible; } }
  @media (hover: none) and (pointer: coarse) { & ol.notes textarea { font-size: max(16px, 1em); } }
  & ol.notes textarea { box-sizing: border-box; width: 100%; resize: vertical; font: inherit; color: var(--ink); background: var(--panel-2); border: 1px solid var(--line-strong); border-radius: var(--radius-control); padding: 2px var(--sp-s); }
  & tower-composer .composer-foot > .reach { min-width: 0; color: var(--muted); white-space: normal; overflow-wrap: anywhere; }
  & .reach b { color: var(--ink); font-weight: 600; }
  & .reach .held { color: var(--broken-text); }
  & .outcome { padding: var(--sp-s) var(--sp-m); }
  & .outcome ul { list-style: none; margin: var(--sp-xs) 0; padding: 0; }
  & .outcome li { display: flex; align-items: center; gap: var(--sp-s); min-width: 0; }
  & .outcome li .words { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--muted); }
  & .outcome li b { font-weight: 600; }
  & .outcome .foot { display: flex; align-items: center; gap: var(--sp-s); color: var(--muted); }
  & .outcome .foot span { flex: 1; }
  & .lamp { display: inline-block; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--quiet); }
  & .lamp.ready { background: var(--ready); }
  & .lamp.broken { background: var(--broken); }
  & .outcome li tower-picker { flex: 1 1 200px; min-width: 160px; }
  & tower-composer .composer-foot > .icon-btn:first-child { display: none; }
`,
)

/** How many To tokens are drawn before the rest fold into "+N". */
const SHOWN_TO = 2

const keyOf = (t: To) => (t.kind === 'worker' ? `worker:${t.w}` : t.kind === 'channel' ? t.home : `m${t.root}`)
const nameOfTo = (t: To) => (t.kind === 'thread' ? `m${t.root}` : t.name)
const REASONS: Record<string, string> = { holder: 'its worktree holds the file', first: 'showed it first', showed: 'showed it', wrote: 'wrote in its discussion' }

/** A worker's runtime, as the board's card for it says, else Claude's. */
const runtimeOf = (board: Board, w: string) => board.floors.flatMap((f) => f.cards).find((c: Card) => `${c.project}/${c.callsign}` === w || c.callsign === w)?.runtime ?? 'claude'

/**
 * What the user set in a document's foot, by its source, kept while the page is open: the document is drawn again as
 * its file changes, and the foot with it, and what was open, addressed or typed stays.
 */
const held = new Map<string, { open: boolean; to: To[]; toTouched: boolean; message: string }>()

export const mount: Mount = (host, { tower, board: first, subject, kit }) => {
  let board = first
  let docSubject = subject
  const value = () => docSubject.value as { of: Subject; source: string; found?: Record<string, Found>; gone?: true }
  const of = value().of
  const source = value().source
  const path = source.startsWith('doc:') ? `./${source.split('/').slice(2).join('/')}` : source

  let home: string | undefined
  let notes: Note[] = []
  const kept = held.get(source)
  let to: To[] = kept?.to ?? []
  let toTouched = kept?.toTouched ?? false
  /** The optional message, as typed, kept across the composer being folded and opened again and the foot redrawn. */
  let message = kept?.message ?? ''
  let participants: Participant[] = []
  let open = kept?.open ?? false
  let allTo = false
  let active = 0
  let editing: string | undefined
  let unclamped = new Set<string>()
  let hot: string | undefined
  let outcome: Outcome | undefined
  let reach: Reach | undefined
  let sending = false
  let closed = false
  /** The passages marked on the bus, by note id, to lift as notes leave. */
  const published = new Map<string, string>()

  host.innerHTML = `<style>${STYLE}</style><div class="root"></div>`
  const root = host.querySelector<HTMLElement>('.root')!

  const get = <T,>(path: string) => (tower.get as (p: string) => Promise<unknown>)(path) as Promise<T>
  const call = <T,>(verb: string, body: unknown) => (tower.call as (v: string, b: unknown) => Promise<unknown>)(verb, body) as Promise<T>
  const q = encodeURIComponent

  /** Each note's mark as last put on the bus, by note id: a mark that would say the same again is not put. */
  const markedAs = new Map<string, string>()
  /** Each note's passage marked on the document, numbered as listed, the one pointed at hot; a note that left lifted. */
  const mark = () => {
    const keep = new Set<string>()
    notes.forEach((n, i) => {
      const s = passageSubject({ of: n.of, quote: n.quote, ...(n.from !== undefined && { from: n.from }), ...(n.to !== undefined && { to: n.to }), ...(n.file !== undefined && { file: n.file }) })
      keep.add(n.id)
      if (!published.has(n.id)) (kit.bus.publish(s, n.of), published.set(n.id, s.key))
      const m = { label: String(i + 1), ...(hot === n.id && { hot: true }) }
      if (markedAs.get(n.id) === JSON.stringify(m)) return
      markedAs.set(n.id, JSON.stringify(m))
      kit.bus.mark(s.key, 'quote', m)
    })
    for (const [id, key] of published) if (!keep.has(id)) (kit.bus.mark(key, 'quote', undefined), kit.bus.clear(key), published.delete(id), markedAs.delete(id))
  }
  const keyOfNote = (n: Note) => published.get(n.id)

  const workers = () => to.filter((t): t is Extract<To, { kind: 'worker' }> => t.kind === 'worker')

  /**
   * The To a document starts with: the participant ranked first among those on duty. A worker gone home is added only
   * by hand: the notes wait for it in the discussion, and it sees them when a worker on duty mentions it.
   */
  const defaultTo = (): To[] => {
    const p = participants.find((p) => p.w !== 'user' && p.onDuty)
    return p ? [workerTo(p)] : []
  }
  const workerTo = (p: { w: string; name: string; onDuty: boolean; reasons?: string[] }): To => ({
    kind: 'worker', w: p.w, name: p.name, onDuty: p.onDuty, ...(p.reasons && { why: p.reasons.map((r) => REASONS[r]).filter(Boolean).join(', ') }),
  })

  async function load() {
    const info = source.startsWith('doc:') ? { home: source } : (await get<{ documents: Record<string, { home: string }> }>(`messaging/documents?names=${q(source)}`)).documents[source]
    if (closed) return
    if (!info) return void (root.innerHTML = '')
    home = info.home
    const read = await get<{ participants: Participant[] }>(`messaging/participants?name=${q(home)}`).catch(() => ({ participants: [] }))
    if (closed) return
    participants = read.participants
    if (!toTouched) to = defaultTo()
    await reload()
  }

  async function reload() {
    if (!home) return
    notes = await notesOf(tower.store, home)
    if (closed) return
    active = Math.min(active, Math.max(0, notes.length - 1))
    mark()
    draw()
    void reachNow()
  }

  /** Who the send reaches, read again: the To's workers and those the message mentions. */
  let reachAsked = 0
  async function reachNow() {
    if (!home || !notes.length) return
    const ask = ++reachAsked
    const message = root.querySelector<HTMLElement & { box: HTMLTextAreaElement }>('tower-composer')?.box.value ?? ''
    const words = [...new Set([...workers().map((w) => w.name), ...mentionsIn(message)])]
    const read = await get<Reach>(`messaging/reach?home=${q(home)}${words.length ? `&mentions=${q(words.join(','))}` : ''}`).catch(() => undefined)
    if (closed || ask !== reachAsked) return
    reach = read
    drawReach()
  }

  /** The reach line: where the notes go, who is mentioned, who follows and is woken, where a link goes; what holds Send. */
  const reachHtml = () => {
    const parts = ['In this document’s discussion']
    const mentioned = workers()
    const fromText = (reach?.mentions ?? []).map((m) => m.word).filter((w) => !mentioned.some((t) => t.name === w))
    const names = [...mentioned.map((w) => w.name), ...fromText]
    const gone = mentioned.filter((w) => !w.onDuty)
    if (names.length > 2) parts.push(`mentions <b>${plural(names.length, 'worker')}</b>${gone.length ? `, ${gone.length} of them gone home` : ''}`)
    else if (names.length) parts.push(`mentions ${joined(names.map((n) => `<b>${esc(n)}</b>`))}`)
    const followers = (reach?.reached ?? []).filter((r) => r.reasons.some((x) => x.startsWith('follow')) && !names.includes(r.name))
    if (followers.length) parts.push(`${joined(followers.map((f) => `<b>${esc(f.name)}</b>`))} ${followers.length === 1 ? 'follows it and is' : 'follow it and are'} woken`)
    const links = to.filter((t) => t.kind !== 'worker')
    if (links.length === 1) parts.push(`a link in <b>${esc(nameOfTo(links[0]))}</b>`)
    else if (links.length) parts.push(`a link in ${plural(links.length, 'place')}`)
    if (!names.length && !followers.length && !links.length) parts.push('reaches nobody: mention someone there when you’re done')
    if (gone.length && names.length <= 2) parts.push(`${joined(gone.map((w) => esc(w.name)))} went home: the notes stay in this document’s discussion`)
    return parts.join(' · ')
  }
  /** Why Send is held: a mention that names no worker, with the closest callsign. */
  const heldWhy = () => {
    const unknown = reach?.unknown ?? []
    return unknown.length ? `${unknown.map((u) => `@${u.word} is no one${u.closest ? ` (${u.closest}?)` : ''}`).join(' · ')}: fix it or put it in backticks` : undefined
  }
  const drawReach = () => {
    const line = root.querySelector('.reach')
    if (line) line.innerHTML = reachHtml()
    const composer = root.querySelector('tower-composer')
    if (!composer) return
    composer.toggleAttribute('disabled', sending)
    const why = heldWhy()
    if (why) composer.setAttribute('held', why)
    else composer.removeAttribute('held')
  }

  const sendLabel = () => (workers().length || to.length ? `Send ${plural(notes.length, 'note')}` : 'Keep in discussion')

  const tokenHtml = (t: To, i: number) =>
    `<span class="token" title="${esc(t.kind === 'worker' && t.why ? `${t.name}, ${t.why}` : nameOfTo(t))}"><span class="name">${esc(nameOfTo(t))}</span>${
      t.kind === 'worker' && !t.onDuty ? '<small>gone home</small>' : ''
    }<button type="button" class="icon-btn" data-to-remove="${i}" aria-label="Remove ${esc(nameOfTo(t))} from To">✕</button></span>`

  const toHtml = () => {
    const shown = allTo ? to : to.slice(0, SHOWN_TO)
    const more = to.length - shown.length
    return `<div class="to" slot="head"><span class="label">To</span>${to.length ? shown.map(tokenHtml).join('') : '<span class="empty-to">Nobody yet: keep them here</span>'}${
      more ? `<button type="button" data-to-more aria-label="${esc(to.slice(SHOWN_TO).map(nameOfTo).join(', '))}" title="${esc(to.slice(SHOWN_TO).map(nameOfTo).join(', '))}">+${more}</button>` : ''
    }<tower-picker data-owned="children" label="Add to To" placeholder="Add a worker, channel or thread"></tower-picker><span class="count">${plural(notes.length, 'note')} on this document</span><button type="button" class="icon-btn" data-notes-fold aria-label="Fold the notes" data-tip="Fold the notes">⌄</button></div>`
  }

  const noteHtml = (n: Note, i: number) => {
    const state = value().gone ? { lamp: 'broken', word: 'the file is gone', more: 'it is sent as you quoted it' } : stateOf(value().found?.[keyOfNote(n) ?? ''], n)
    const code = n.file !== undefined && !/\.(md|markdown|txt|html?)$/i.test(n.file)
    const clamped = !unclamped.has(n.id) && (n.comment.length > 220 || n.comment.split('\n').length > 3)
    const name = `Note ${i + 1}, on ${whereOf(n) || 'the passage'}: ${n.comment}${state ? `. ${state.word}` : ''}`
    return `<li role="option" id="note-${esc(n.id)}" data-note="${esc(n.id)}" aria-label="${esc(name)}" class="${i === active ? 'active' : ''}" aria-selected="${i === active}">
      <span class="num" aria-hidden="true">${i + 1}</span>
      <div class="body">${
        editing === n.id
          ? `<textarea data-note-edit="${esc(n.id)}" rows="2" aria-label="Note ${i + 1}">${esc(n.comment)}</textarea>`
          : `<p class="comment${clamped ? ' clamped' : ''}">${esc(n.comment)}</p>${clamped ? `<button type="button" class="more" data-note-more="${esc(n.id)}" tabindex="-1">Show all</button>` : ''}`
      }
        ${state ? `<p class="state ${state.lamp}"><span class="lamp ${state.lamp}"></span> <b>${esc(state.word)}</b> · ${esc(state.more)}</p>` : ''}
        <p class="from" title="${esc([whereOf(n), said(n.quote)].filter(Boolean).join(' · '))}">${n.place ? `<span class="place">${esc(n.place)}</span>&nbsp;·&nbsp;` : ''}<span class="q${code ? ' code' : ''}">“${esc(said(n.quote))}”</span></p>
      </div>
      <button type="button" class="icon-btn x" tabindex="-1" data-note-remove="${esc(n.id)}" aria-label="Remove note ${i + 1}">✕</button></li>`
  }

  /**
   * What extensions put beside the composer's Attach (`composer.tools`), while it is drawn. Its message is kept only in
   * the page while the composer is open, so a tool's words arriving after it folds have nowhere to go.
   */
  let tools: RegionHandle | undefined

  function draw() {
    if (closed) return
    if (outcome || !notes.length || !open || !root.querySelector('tower-composer')) (tools?.close(), (tools = undefined))
    host.hidden = !notes.length && !outcome
    if (outcome) return drawOutcome()
    if (!notes.length) return void (root.innerHTML = '')
    if (!open) {
      root.innerHTML = `<div class="bar" role="group" aria-label="Notes on this document"><span aria-hidden="true">❝</span><span class="what">${plural(notes.length, 'note')}</span><span class="who">· ${
        to.length ? `to ${esc(to.slice(0, SHOWN_TO).map(nameOfTo).join(', '))}${to.length > SHOWN_TO ? ` +${to.length - SHOWN_TO}` : ''}` : 'for its discussion'
      }${value().gone ? ` · its file is gone: ${notes.length === 1 ? 'it can' : 'they can'} still be sent as you quoted ${notes.length === 1 ? 'it' : 'them'}` : ''}</span><button type="button" data-notes-open aria-expanded="false">⌃ Review</button><span class="grow"></span><button type="button" data-notes-send>${to.length ? `Send ${notes.length}` : 'Keep'}</button></div>`
      return
    }
    const composer = root.querySelector<HTMLElement & { items: readonly unknown[]; box: HTMLTextAreaElement }>('tower-composer')
    if (composer) {
      const list = root.querySelector<HTMLElement>('ol.notes')!
      keepEdit(list, () => (list.innerHTML = notes.map(noteHtml).join('')))
      list.setAttribute('aria-activedescendant', `note-${notes[active]?.id ?? ''}`)
      root.querySelector('.to .count')!.textContent = `${plural(notes.length, 'note')} on this document`
      composer.setAttribute('label', sendLabel())
      composer.items = notes
      return
    }
    const focusedList = root.querySelector('ol.notes') === document.activeElement || root.querySelector('ol.notes')?.contains(document.activeElement)
    root.innerHTML = `<tower-composer data-owned="children" chars="@ #" label="${esc(sendLabel())}" placeholder="Add a message (optional)" aria-label="Notes on this document">${toHtml()}<ol class="notes" slot="items" role="listbox" tabindex="0" aria-label="Notes" aria-activedescendant="note-${esc(notes[active]?.id ?? '')}">${notes.map(noteHtml).join('')}</ol><div class="reach" slot="hint">${reachHtml()}</div></tower-composer>`
    const next = root.querySelector('tower-composer')!
    next.items = notes
    next.box.value = message
    next.box.addEventListener('input', () => ((message = next.box.value), void reachNow()))
    tools = composerTools(next, kit, { t: 'open', key: `quote:${source}` }, of.key)
    offerMentions(next.querySelector('tower-trigger-menu')!, {
      tower,
      board: () => board,
      place: () => ({ floor: home?.startsWith('doc:') ? home.slice(4).split('/')[0] : undefined, followers: new Set(), history: [], thread: [] }),
      failed: (err) => kit.toast(err.message),
    })
    wirePicker(root.querySelector('tower-picker')!)
    drawReach()
    const list = root.querySelector<HTMLElement>('ol.notes')!
    if (focusedList) list.focus()
    root.querySelector<HTMLTextAreaElement>('[data-note-edit]')?.focus()
  }

  /**
   * The list redrawn around a note being edited in place: its box is kept as it stands, what was typed and where the
   * caret is, so a redraw while typing (a board, a stored change) loses nothing; a box new to the list takes the focus.
   */
  function keepEdit(list: HTMLElement, redraw: () => void) {
    const box = list.querySelector<HTMLTextAreaElement>('[data-note-edit]')
    const typing = box === document.activeElement
    const caret = [box?.selectionStart ?? 0, box?.selectionEnd ?? 0] as const
    redraw()
    const fresh = list.querySelector<HTMLTextAreaElement>('[data-note-edit]')
    if (!fresh) return
    if (!box || box.dataset.noteEdit !== fresh.dataset.noteEdit) return fresh.focus()
    fresh.replaceWith(box)
    if (typing) (box.focus(), box.setSelectionRange(...caret))
  }

  function drawOutcome() {
    const o = outcome!
    root.innerHTML = `<div class="outcome" role="status"><div>Sent ${plural(o.sent, 'note')}</div><ul>${o.rows
      .map(
        (r, i) =>
          `<li><span class="lamp ${r.ok ? 'ready' : 'broken'}"></span><b>${r.to ? (r.ok ? 'Linked' : 'Not linked') : 'Posted'}</b><span class="words">${esc(r.words)}</span>${
            r.ok ? '' : r.gone ? `<button type="button" data-outcome-elsewhere="${i}">Link elsewhere…</button>` : `<button type="button" data-outcome-retry="${i}">Link in ${esc(nameOfTo(r.to!))}</button>`
          }</li>`,
      )
      .join('')}</ul><div class="foot"><span></span><button type="button" data-outcome-done>Done</button></div></div>`
  }

  /** A row not linked, its link elsewhere: a picker of channels and threads in its place, linking where it picks. */
  const linkElsewhere = (i: number) => {
    const li = root.querySelectorAll('.outcome li')[i]
    li.querySelector('[data-outcome-elsewhere]')!.outerHTML = `<tower-picker data-owned="children" label="Link elsewhere" placeholder="A channel or thread"></tower-picker>`
    const picker = li.querySelector<HTMLElement & { search?: (q: string) => Promise<PickResults>; box?: HTMLElement }>('tower-picker')!
    picker.search = (query) => places(query, ['channel', 'thread'])
    picker.addEventListener('pick', async (e) => {
      const [o] = (e as CustomEvent<{ add: PickOption[] }>).detail.add
      const t = o && toOf(o)
      if (!t || !outcome) return
      outcome.rows[i] = await link(t, outcome.text)
      draw()
    })
    picker.box?.focus()
  }

  type Channel = { n: number; name: string; about: string; home: string }
  let channels: Channel[] | undefined
  const channelsNow = async () => (await get<{ channels: Channel[] }>('messaging/channels')).channels
  /** Workers, channels and threads matching `query`, of `kinds`, with `context` first where it is given. */
  const places = async (query: string, kinds: Parameters<typeof pickable>[1]['kinds'], context?: Parameters<typeof pickable>[1]['context']) => {
    channels ??= await channelsNow().catch(() => [])
    const threads = query.trim() ? await get<Parameters<typeof pickable>[1]['threads']>(`messaging/threads?q=${q(query.trim().replace(/^m(?=\d)/, ''))}&limit=8`).catch(() => undefined) : undefined
    return pickable(query, { board, now: Date.now(), kinds, channels, ...(threads && { threads }), ...(context && { context }) })
  }
  /** What a picked option adds to the To: a participant as the document knows it, else the worker, channel or thread picked. */
  const toOf = (o: PickOption): To | undefined => {
    const p = participants.find((p) => `worker:${p.w}` === o.key)
    if (o.kind === 'worker') return p ? workerTo(p) : { kind: 'worker', w: o.id, name: o.label, onDuty: !o.state.word.startsWith('gone home') }
    if (o.kind === 'channel') return { kind: 'channel', home: o.id, name: o.label }
    if (o.kind === 'thread') return { kind: 'thread', root: Number(o.id), name: o.label }
    return undefined
  }

  /** The picker's search: this document's participants first, then workers, channels and threads matching. */
  function wirePicker(picker: HTMLElement & { search?: (q: string) => Promise<PickResults> }) {
    picker.setAttribute('chosen', JSON.stringify(to.map(keyOf)))
    picker.search = async (query: string) => {
      const context = {
        label: 'This document',
        items: participants.filter((p) => p.w !== 'user').map((p): PickOption => ({
          kind: 'worker', key: `worker:${p.w}`, id: p.w, label: p.name, session: '', runtime: runtimeOf(board, p.w),
          hint: p.reasons.map((r) => REASONS[r]).filter(Boolean).join(', '),
          state: p.onDuty ? { lamp: 'quiet', word: 'on duty' } : { lamp: 'quiet', word: 'gone home' },
        })),
        hint: participants.length ? undefined : 'No worker has shown this file. Notes sent go to its discussion and wait there for whoever you mention.',
      }
      return places(query, ['worker', 'channel', 'thread'], context)
    }
    picker.addEventListener('pick', (e) => {
      const { add, remove } = (e as CustomEvent<{ add: PickOption[]; remove: PickOption[] }>).detail
      toTouched = true
      const gone = new Set(remove.map((o) => o.key))
      to = to.filter((t) => !gone.has(keyOf(t)))
      for (const o of add) {
        const t = toOf(o)
        if (t && !to.some((x) => keyOf(x) === o.key)) to.push(t)
      }
      redrawHead()
    })
    picker.addEventListener('boundary', (e) => {
      const { key } = (e as CustomEvent<{ key: string }>).detail
      const tokens = root.querySelectorAll<HTMLElement>('[data-to-remove]')
      if (key === 'Backspace' && to.length) ((toTouched = true), to.pop(), redrawHead(), root.querySelector<HTMLElement & { box: HTMLInputElement }>('tower-picker')?.box.focus())
      else tokens[tokens.length - 1]?.focus()
    })
  }

  /** The To and what it changes redrawn, the focus kept where it was. */
  const redrawHead = () => {
    const picker = root.querySelector<HTMLElement & { box?: HTMLElement }>('tower-picker')
    const inPicker = !!picker?.contains(document.activeElement)
    const head = root.querySelector('.to')
    if (!head) return draw()
    const fresh = document.createElement('div')
    fresh.innerHTML = toHtml()
    const nextHead = fresh.firstElementChild!
    if (picker) nextHead.querySelector('tower-picker')!.replaceWith(picker)
    picker?.setAttribute('chosen', JSON.stringify(to.map(keyOf)))
    head.replaceWith(nextHead)
    root.querySelector('tower-composer')?.setAttribute('label', sendLabel())
    if (inPicker) picker?.box?.focus()
    void reachNow()
  }

  /** Sends the notes: one message in the discussion, then a link in each channel and thread of the To. */
  async function send() {
    if (!home || !notes.length || sending) return
    if (heldWhy()) {
      if (!open) ((open = true), draw())
      return root.querySelector<HTMLElement>('tower-composer button.primary')?.focus()
    }
    sending = true
    drawReach()
    const composer = root.querySelector<HTMLElement & { box: HTMLTextAreaElement }>('tower-composer')
    const sent = notes
    const text = messageOf(sent, workers().map((w) => w.name), path, message)
    const posted = await call<{ n: number }>('messaging/post', { home, text }).catch((err: Error) => void kit.toast(`Nothing was sent: ${err.message}`))
    if (!posted) return ((sending = false), drawReach())
    const mentions = workers().map((w) => w.name)
    const rows: Row[] = [{ to: undefined, ok: true, words: `in this document’s discussion${mentions.length ? ` · mentions ${mentions.join(', ')}` : ''}` }]
    const linkText = `${plural(sent.length, 'note')} on ${path}: m${posted.n}`
    for (const t of to.filter((t) => t.kind !== 'worker')) rows.push(await link(t, linkText))
    outcome = { sent: sent.length, rows, posted: posted.n, text: linkText }
    if (composer) composer.box.value = ''
    message = ''
    hot = undefined
    await removeNotes(tower.store, home, sent.map((n) => n.id))
    sending = false
  }
  /**
   * A link to the message posted, in a channel or thread of the To. A channel is posted to by its number, so a rename
   * since it was picked changes only its name: one not linked is looked up again, and said as it is called now, or gone.
   */
  const link = async (t: To, text: string): Promise<Row> => {
    const done = t.kind === 'channel' ? call('messaging/post', { home: t.home, text }) : call('messaging/reply', { re: (t as Extract<To, { kind: 'thread' }>).root, text })
    const now = await done.then(
      () => undefined,
      (err: Error) => err,
    )
    if (!now) return { to: t, ok: true, words: `in ${nameOfTo(t)}` }
    if (t.kind !== 'channel') return { to: t, ok: false, words: `${nameOfTo(t)}: ${now.message}` }
    channels = await channelsNow().catch(() => channels)
    const found = channels?.find((c) => c.home === t.home)
    if (!found) return { to: t, ok: false, words: `${t.name} is gone`, gone: true }
    const named = `#${found.name}`
    if (named === t.name) return { to: t, ok: false, words: `${t.name}: ${now.message}` }
    return { to: { ...t, name: named }, ok: false, words: `${t.name} is now ${named}` }
  }

  const removeAt = async (id: string) => {
    const i = notes.findIndex((n) => n.id === id)
    await removeNotes(tower.store, home!, [id])
    kit.toast(`Removed note ${i + 1} · ${plural(notes.length - 1, 'note')} left`)
  }

  const pointAt = (id: string | undefined) => {
    if (hot === id) return
    hot = id
    mark()
  }
  const reveal = (n: Note | undefined) => {
    const key = n && keyOfNote(n)
    if (key) kit.display(key)
  }

  root.addEventListener('click', async (e) => {
    const target = e.target as Element
    if (target.closest('[data-notes-open]')) return ((open = true), draw(), root.querySelector<HTMLElement>('ol.notes')?.focus())
    if (target.closest('[data-notes-fold]')) return ((open = false), (root.innerHTML = ''), draw(), root.querySelector<HTMLElement>('[data-notes-open]')?.focus())
    if (target.closest('[data-notes-send]')) return void send()
    if (target.closest('[data-to-more]')) return ((allTo = true), redrawHead())
    const removeTo = target.closest<HTMLElement>('[data-to-remove]')?.dataset.toRemove
    if (removeTo !== undefined) return ((toTouched = true), to.splice(Number(removeTo), 1), redrawHead())
    const removeNote = target.closest<HTMLElement>('[data-note-remove]')?.dataset.noteRemove
    if (removeNote) return void removeAt(removeNote)
    const more = target.closest<HTMLElement>('[data-note-more]')?.dataset.noteMore
    if (more) return (unclamped.add(more), draw())
    if (target.closest('[data-outcome-done]')) return ((outcome = undefined), (root.innerHTML = ''), draw())
    const elsewhere = target.closest<HTMLElement>('[data-outcome-elsewhere]')?.dataset.outcomeElsewhere
    if (elsewhere !== undefined) return linkElsewhere(Number(elsewhere))
    const retry = target.closest<HTMLElement>('[data-outcome-retry]')?.dataset.outcomeRetry
    if (retry !== undefined && outcome) {
      const row = outcome.rows[Number(retry)]
      outcome.rows[Number(retry)] = await link(row.to!, outcome.text)
      return draw()
    }
    const li = target.closest<HTMLElement>('li[data-note]')
    if (li && target.closest('.comment')) return ((editing = li.dataset.note), (active = notes.findIndex((n) => n.id === editing)), draw())
    if (li) ((active = notes.findIndex((n) => n.id === li.dataset.note)), draw(), reveal(notes[active]))
  })
  root.addEventListener('send', (e) => (e.stopPropagation(), void send()))
  root.addEventListener('attach', (e) => (e.stopPropagation(), kit.toast('Notes carry no files: attach them to a message in the discussion')))
  root.addEventListener('pointerover', (e) => pointAt((e.target as Element).closest<HTMLElement>('li[data-note]')?.dataset.note ?? hot))
  root.addEventListener('pointerleave', () => pointAt(undefined))
  root.addEventListener('focusin', (e) => {
    if ((e.target as Element).matches('ol.notes')) pointAt(notes[active]?.id)
  })
  root.addEventListener('focusout', (e) => {
    if ((e.target as Element).matches('ol.notes')) pointAt(undefined)
  })

  /** The notes list is one tab stop: arrows move, Delete removes, Enter edits the note, Escape leaves an edit. */
  root.addEventListener('keydown', async (e) => {
    const target = e.target as HTMLElement
    if (target.matches('[data-note-edit]')) {
      const n = notes.find((n) => n.id === editing)!
      if (e.key === 'Escape') return (e.preventDefault(), e.stopPropagation(), (editing = undefined), draw(), root.querySelector<HTMLElement>('ol.notes')?.focus())
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        const comment = (target as HTMLTextAreaElement).value.trim()
        editing = undefined
        if (comment) editNote(tower.store, { ...n, comment })
        else draw()
        root.querySelector<HTMLElement>('ol.notes')?.focus()
      }
      return
    }
    if (!target.matches('ol.notes')) return
    const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0
    if (move) {
      e.preventDefault()
      active = Math.max(0, Math.min(notes.length - 1, active + move))
      pointAt(notes[active].id)
      draw()
      return reveal(notes[active])
    }
    if (e.key === 'Delete' || e.key === 'Backspace') return (e.preventDefault(), void removeAt(notes[active].id))
    if (e.key === 'Enter') return (e.preventDefault(), (editing = notes[active].id), draw())
  })

  const answer = (e: Event) => {
    const ask = (e as CustomEvent<{ of: string; doc?: Doc }>).detail
    if (ask.of === of.key && home) ask.doc = { home, count: notes.length }
  }
  const sendAsked = (e: Event) => void ((e as CustomEvent<{ home: string }>).detail.home === home && reload().then(send))
  document.addEventListener('quote:doc', answer)
  document.addEventListener('quote:send', sendAsked)
  const unstored = tower.store.on((key) => void (home && (touches(key, home) || key === 'view.quote/composer.unsent') && reload()))
  void load()

  return {
    update(next, now) {
      board = next
      docSubject = now
      draw()
    },
    close() {
      closed = true
      tools?.close()
      held.set(source, { open, to, toTouched, message })
      unstored()
      for (const key of published.values()) (kit.bus.mark(key, 'quote', undefined), kit.bus.clear(key))
      document.removeEventListener('quote:doc', answer)
      document.removeEventListener('quote:send', sendAsked)
    },
  }
}
