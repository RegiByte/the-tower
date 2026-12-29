import { type Board, findCard, projectOfKey, workerKeyOf } from '/lib/board.js'
import { attentionKeys, type Attended, DISMISS_ASK_TITLE, DISMISS_OFFER_TITLE, DISMISS_TITLE, gistLine, headOf, isAsk, lampOf, needsCount, type Stranded, WAIT_SAID, waitsOnYouOf } from '/lib/cards.js'
import type { BoardMail } from '/lib/board.js'
import { domId } from '/lib/morph.js'
import { ICON, morphPanel, type Mount, type Tab, type TabWords, viewCss } from '/lib/view.js'
import { esc, span } from '/lib/words.js'

/**
 * `tower/waiting`, a section of the board: what needs you (`waitsOnYouOf`), counted in its tally, the count every
 * renderer shows: the workers' screens, questions and failures, the extensions' asks and offers, the workers stranded
 * on duty, the messages pending for you. Under them, quieter and uncounted, the workers that finished and wait for a
 * look. What the user dismissed on any device is left out. A row opens its worker, goes where its ask opens, or opens
 * the message's author. Its act, shown while the pointer is over the row or focus is in it and always on a touch screen,
 * dismisses it on every device, marks a finished answer seen, or acknowledges the message; focus then moves to the row
 * that took its place.
 */

const ID = 'tower/waiting'

/** How often the rows' ages are written again. */
const AGES_MS = 30_000

const STYLE = viewCss(
  ID,
  `& .waiting { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
  & .wait { display: flex; align-items: center; min-width: 0; border-radius: var(--radius-control); }
  & .wait:hover { background: var(--hover); }
  & .wait[aria-current] { background: var(--selected-fill); }
  & .go { flex: 1; min-width: 0; display: grid; gap: var(--sp-2xs); padding: var(--sp-xs) var(--sp-s); border: 0; background: none; color: var(--ink); text-align: left; cursor: pointer; }
  & .line { display: flex; align-items: center; gap: var(--sp-s); min-width: 0; font-size: var(--fs-s); white-space: nowrap; }
  & .call { font: var(--name-weight) var(--fs-s)/1 var(--display); letter-spacing: var(--name-tracking); overflow: hidden; text-overflow: ellipsis; }
  & .call.titled { min-width: 0; white-space: nowrap; letter-spacing: 0; font: 600 var(--fs-s)/1.2 var(--ui); }
  & .why { flex: none; }
  & .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  & .floor { flex: none; color: var(--muted); font-size: var(--fs-xs); }
  & .why { color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
  & .age { margin-left: auto; flex: none; color: var(--faint); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  & .gist { color: var(--faint); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .wait .icon-btn { flex: none; min-width: var(--control); opacity: 0; }
  & .wait:is(:hover, :focus-within) .icon-btn { opacity: 1; }
  @media (hover: none) { & .wait .icon-btn { opacity: 1; } }
  & .finished-head { margin: var(--sp-s) 0 var(--sp-2xs); padding: 0 var(--sp-s); color: var(--muted); font-size: var(--fs-xs); }
  & .finished .call { color: var(--muted); }`,
)

/** The section's tally: how many need you, or `undefined` when nothing does, which leaves the tally undrawn. */
const tallyOf = (n: number): TabWords | undefined => (n ? { text: String(n), tone: 'unseen', tip: `${n} waiting on you` } : undefined)

/** Its tally from the board. */
export const tab: Tab = (board) => tallyOf(needsCount(waitsOnYouOf(board)))

/** The floor's name and colour for a row, when its subject is on a floor. */
const floorHtml = (board: Board, project: string | undefined) => {
  const floor = project === undefined ? undefined : board.floors.find((f) => f.id === project)
  return floor ? `<span class="floor" style="${floor.color ? `--p:${esc(floor.color)}` : ''}">${esc(floor.name)}</span>` : ''
}

const ageHtml = (since: number, now: number) => `<span class="age" data-age-since="${since}">${esc(span(now - since))}</span>`

/** A row's act: `label` names it with the row's subject, `tip` says what it does. */
const actHtml = (key: string, label: string, tip: string, icon: string) => `<button class="icon-btn" data-dismiss="${esc(key)}" aria-label="${esc(label)}" data-tip="${esc(tip)}">${icon}</button>`

/** The tip of a finished answer's act, which marks it seen. */
const DONE_TITLE = 'done: mark this answer seen on every device'

/** The tip of a stranded worker's dismiss. */
const DISMISS_STRANDED_TITLE = 'dismiss this: out of your way while the worker stays stranded'

/** The tip of a message's ×, which acknowledges it. */
const ACK_TITLE = 'acknowledge this message: it leaves your pending'

/** One row of the section: what it goes to and its key, which its × takes. */
type Row = { t: 'attended'; a: Attended } | { t: 'stranded'; s: Stranded } | { t: 'mail'; mail: BoardMail }

const keyOf = (r: Row) => (r.t === 'attended' ? r.a.key : r.t === 'stranded' ? r.s.key : `mail:${r.mail.m}`)

export const mount: Mount = (host, { tower, board: first, kit }) => {
  let board = first
  let open: string | undefined
  let tally: string | undefined | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  const now = () => kit.now?.() ?? Date.now()
  /** The messages acknowledged and the keys dismissed here that the board doesn't leave out yet. */
  let acked = new Set<number>()
  let hidden = new Set<string>()
  const onYou = () => {
    const w = waitsOnYouOf(board)
    const shown = <T extends { key: string }>(xs: T[]) => xs.filter((x) => !hidden.has(x.key))
    return { ...w, waits: shown(w.waits), asks: shown(w.asks), stranded: shown(w.stranded), finished: shown(w.finished) }
  }
  const needs = (): Row[] => {
    const w = onYou()
    return [
      ...[...w.waits, ...w.asks].map((a): Row => ({ t: 'attended', a })),
      ...w.stranded.map((s): Row => ({ t: 'stranded', s })),
      ...w.mail.filter((m) => !acked.has(m.m)).map((mail): Row => ({ t: 'mail', mail })),
    ]
  }
  const finished = (): Row[] => onYou().finished.map((a): Row => ({ t: 'attended', a }))

  host.innerHTML = `<style>${STYLE}</style><ul class="waiting" role="list"></ul><div class="finished-part"></div>`
  const list = host.querySelector<HTMLElement>('.waiting')!
  const finishedPart = host.querySelector<HTMLElement>('.finished-part')!

  const cardRowHtml = (id: string, key: string, why: string, since: number, act: 'dismiss' | 'done', dismissTip: string, at: number, here: string | undefined) => {
    const card = findCard(board, id)
    if (!card) return ''
    const current = here === `card:${id}` ? ' aria-current="true"' : ''
    const gist = gistLine(card)
    const head = headOf(board, card)
    const tip = [head && `${card.callsign}: ${head.title}`, gist].filter(Boolean).join('\n')
    return `<li class="wait ${lampOf(card)}" id="${esc(domId('waiting', key))}" data-key="${esc(key)}"${current}><button class="go" data-card="${esc(id)}"${tip ? ` data-tip="${esc(tip)}"` : ''}>
      <span class="line"><span class="lamp"></span><span class="call${head ? ' titled' : ''}">${head ? `${esc(head.title)}<span class="sr-only">, ${esc(card.callsign)}</span>` : esc(card.callsign)}</span>${floorHtml(board, card.project)}<span class="why">${esc(why)}</span>${ageHtml(since, at)}</span>
      ${gist ? `<span class="gist">${esc(gist)}</span>` : ''}</button>${act === 'done' ? actHtml(key, `Done: ${card.callsign}'s answer`, DONE_TITLE, ICON.check) : actHtml(key, `Dismiss ${card.callsign}: ${dismissTip}`, dismissTip, ICON.close)}</li>`
  }

  /** The author's latest card, when the message's author is a worker the board holds. */
  const authorCard = (mail: BoardMail) => board.floors.flatMap((f) => f.cards).find((c) => !c.continuedBy && workerKeyOf(c) === mail.author.w)

  const rowHtml = (r: Row, at: number, here: string | undefined) => {
    if (r.t === 'stranded') return cardRowHtml(r.s.id, r.s.key, 'stranded', r.s.since, 'dismiss', DISMISS_STRANDED_TITLE, at, here)
    if (r.t === 'mail') {
      const { mail } = r
      const card = authorCard(mail)
      const current = card && here === `card:${card.id}` ? ' aria-current="true"' : ''
      const key = keyOf(r)
      return `<li class="wait needs" id="${esc(domId('waiting', key))}" data-key="${esc(key)}"${current}><button class="go"${card ? ` data-card="${esc(card.id)}"` : ''} data-tip="${esc(`m${mail.m}: ${mail.text}`)}">
        <span class="line"><span class="lamp"></span><span class="call">${esc(mail.author.name)}</span>${card ? floorHtml(board, card.project) : ''}<span class="why">wrote you</span>${ageHtml(mail.at, at)}</span>
        <span class="gist">${esc(mail.text)}</span></button>${actHtml(key, `Acknowledge ${mail.author.name}'s message m${mail.m}`, ACK_TITLE, ICON.close)}</li>`
    }
    const { a } = r
    if (isAsk(a)) {
      const current = here === a.subject ? ' aria-current="true"' : ''
      const tone = a.sound === 'wait' ? 'needs' : 'offered'
      return `<li class="wait ${tone}" id="${esc(domId('waiting', a.key))}" data-key="${esc(a.key)}"${current}><button class="go" data-ask="${esc(a.key)}"${a.hint ? ` data-tip="${esc(a.hint)}"` : ''}>
        <span class="line"><span class="lamp"></span><span class="call">${esc(a.title)}</span>${floorHtml(board, projectOfKey(board, a.subject))}${ageHtml(a.since, at)}</span>
        <span class="gist">${esc(a.cap)} asks</span></button>${actHtml(a.key, `Dismiss ${a.title}`, a.sound === 'offer' ? DISMISS_OFFER_TITLE : DISMISS_ASK_TITLE, ICON.close)}</li>`
    }
    return cardRowHtml(a.id, a.key, WAIT_SAID[a.reason], a.since, a.reason === 'done' ? 'done' : 'dismiss', DISMISS_TITLE, at, here)
  }

  /** The subject open in the main pane, when it is one a row goes to. */
  const openSubject = () => kit.location?.()?.subject

  const draw = () => {
    const rows = needs()
    const done = finished()
    const here = openSubject()
    const at = now()
    morphPanel(list, rows.map((r) => rowHtml(r, at, here)).join(''))
    morphPanel(finishedPart, done.length ? `<div class="finished-head" id="waiting-finished">Finished</div><ul class="waiting finished" role="list" aria-labelledby="waiting-finished">${done.map((r) => rowHtml(r, at, here)).join('')}</ul>` : '')
    if (here !== open) {
      open = here
      host.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
    }
    const words = tallyOf(rows.length)
    if (words?.text !== tally) {
      tally = words?.text
      host.dispatchEvent(new Event('tab', { bubbles: true }))
    }
  }

  const ages = () => {
    const at = now()
    for (const el of host.querySelectorAll<HTMLElement>('[data-age-since]')) el.textContent = span(at - Number(el.dataset.ageSince))
  }

  const goTo = (r: Row) => {
    if (r.t === 'stranded') return kit.display(`card:${r.s.id}`)
    if (r.t === 'mail') {
      const card = authorCard(r.mail)
      return card && kit.display(`card:${card.id}`)
    }
    const { a } = r
    if (!isAsk(a)) return kit.display(`card:${a.id}`)
    if (a.opens) return kit.go(a.opens)
    kit.display(a.subject)
  }

  /** The key of the row after `key`'s, else the one before it, in the order drawn: where focus goes once `key`'s row leaves. */
  const keyAfter = (key: string) => {
    const keys = [...host.querySelectorAll<HTMLElement>('.wait[data-key]')].map((el) => el.dataset.key!)
    const at = keys.indexOf(key)
    return keys[at + 1] ?? keys[at - 1]
  }

  /** Moves focus to the row keyed `key`, when it is still drawn. */
  const focusRow = (key: string | undefined) => {
    const row = key === undefined ? undefined : [...host.querySelectorAll<HTMLElement>('.wait[data-key]')].find((el) => el.dataset.key === key)
    row?.querySelector<HTMLElement>('.go')?.focus()
  }

  /**
   * Dismisses `key` on every device, or acknowledges the message it names: what fails is said. When focus was in its
   * row, it moves to the row that takes its place, so a list is cleared from the keyboard.
   */
  const dismiss = (key: string) => {
    const focused = host.querySelector('.wait[data-key]:focus-within') as HTMLElement | null
    const next = focused?.dataset.key === key ? keyAfter(key) : undefined
    const m = /^mail:(\d+)$/.exec(key)
    if (m) acked = new Set([...acked, Number(m[1])])
    else hidden = new Set([...hidden, key])
    draw()
    if (focused) focusRow(next)
    if (m) return void tower.call('messaging/ack', { ids: [Number(m[1])] }).catch((err: Error) => kit.toast(err.message))
    void tower.call('marks/dismiss', { keys: [key] }).catch((err: Error & { code?: string }) => err.code === 'not_found' || kit.toast(err.message))
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const key = target.closest<HTMLElement>('[data-dismiss]')?.dataset.dismiss
    if (key) return dismiss(key)
    const row = target.closest<HTMLElement>('[data-key]')?.dataset.key
    const r = row === undefined ? undefined : [...needs(), ...finished()].find((x) => keyOf(x) === row)
    if (r) goTo(r)
  })

  const visible = (on: boolean) => {
    clearInterval(timer)
    timer = on ? setInterval(ages, AGES_MS) : undefined
    if (on) ages()
  }

  visible(true)
  draw()

  return {
    update(next: Board) {
      board = next
      acked = new Set([...acked].filter((m) => board.mail.some((x) => x.m === m)))
      hidden = new Set([...hidden].filter((k) => !board.dismissed.includes(k) && attentionKeys(board).includes(k)))
      draw()
    },
    visible,
    tab: () => tallyOf(needs().length),
    close() {
      clearInterval(timer)
    },
  }
}
