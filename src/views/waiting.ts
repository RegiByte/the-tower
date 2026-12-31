import { type Board, findCard, heldSubjectHome, projectOfKey, workerKeyOf } from '/lib/board.js'
import { attentionKeys, type Attended, DISMISS_ASK_TITLE, DISMISS_OFFER_TITLE, DISMISS_TITLE, dismissedOn, drawnTitle, gistLine, headOf, isAsk, lampOf, needsCount, snoozeCall, type SnoozeChoice, snoozeSaid, type Stranded, WAKE, WAIT_SAID, wakeCall, waitsOnYouOf } from '/lib/cards.js'
import { menuHtml } from '/lib/elements.js'
import type { BoardMail } from '/lib/board.js'
import { domId } from '/lib/morph.js'
import { chooseSnooze, ICON, morphPanel, type Mount, type SnoozeMenu, type Tab, type TabWords, viewCss } from '/lib/view.js'
import { esc, span } from '/lib/words.js'

/**
 * `tower/waiting`, a section of the board: what needs you (`waitsOnYouOf`), counted in its tally, the count every
 * renderer shows: the workers' screens, questions and failures, the extensions' asks and offers, the workers stranded
 * on duty, the messages pending for you. Under them, quieter and uncounted, the workers that finished and wait for a
 * look. What the user dismissed on any device is left out. A row opens its worker, goes where its ask opens, or opens
 * the subject a message was written at the home of (a checkout's review), named as messaging names it, else the
 * message's author. Its act, shown while the pointer is over the row or focus is in it and always on a touch screen,
 * dismisses it on every device, marks a finished answer seen, or acknowledges the message; focus then moves to the row
 * that took its place. A worker's row also snoozes it, from a menu of how long (`snoozeItems`); the workers snoozed are
 * listed last, folded, each with when it wakes and a Wake.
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
  & .why.in { flex: 0 1 auto; min-width: 0; }
  & .mail .call { flex: none; }
  & .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  & .floor { flex: none; color: var(--muted); font-size: var(--fs-xs); }
  & .why { color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
  & .age { margin-left: auto; flex: none; color: var(--faint); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  & .gist { color: var(--faint); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .wait .icon-btn { flex: none; min-width: var(--control); opacity: 0; }
  & .wait:is(:hover, :focus-within) .icon-btn { opacity: 1; }
  @media (hover: none) { & .wait .icon-btn { opacity: 1; } }
  & .finished-head { margin: var(--sp-s) 0 var(--sp-2xs); padding: 0 var(--sp-s); color: var(--muted); font-size: var(--fs-xs); }
  & .finished .call { color: var(--muted); }
  & .snoozed-part summary { display: flex; align-items: center; gap: var(--sp-xs); margin-top: var(--sp-s); padding: var(--sp-2xs) var(--sp-s); color: var(--muted); font-size: var(--fs-xs); cursor: pointer; border-radius: var(--radius-control); }
  & .snoozed-part summary:hover { color: var(--ink); }
  & .snoozed-part summary::-webkit-details-marker { display: none; }
  & .snoozed-part summary .icon { width: 12px; height: 12px; transform: rotate(-90deg); }
  & .snoozed-part details[open] summary .icon { transform: none; }
  & .snoozed-part .count { color: var(--faint); font-variant-numeric: tabular-nums; }
  & .snoozed .call { color: var(--muted); }
  & .snoozed .lamp { background: var(--faint); }
  & .snoozed .who { flex: none; color: var(--faint); font-size: var(--fs-xs); }
  & .until { margin-left: auto; flex: none; color: var(--faint); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }`,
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

/** A worker row's snooze, which opens the menu of how long. */
const snoozeHtml = (id: string, callsign: string) =>
  `<button class="icon-btn" data-snooze="${esc(id)}" aria-haspopup="menu" aria-label="Snooze ${esc(callsign)}" data-tip="snooze: its answers wait until later, its questions still reach you">${ICON.snooze}</button>`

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
  /** Whether the viewer opened the fold of snoozed workers. */
  let snoozedOpen = false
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

  host.innerHTML = `<style>${STYLE}</style><ul class="waiting" role="list"></ul><div class="finished-part"></div><div class="snoozed-part"></div>${menuHtml('waiting-snooze', 'snooze-menu')}`
  const list = host.querySelector<HTMLElement>('.waiting')!
  const finishedPart = host.querySelector<HTMLElement>('.finished-part')!
  const snoozedPart = host.querySelector<HTMLElement>('.snoozed-part')!
  const snoozeMenu = host.querySelector<SnoozeMenu>('.snooze-menu')!

  const cardRowHtml = (id: string, key: string, why: string, since: number, act: 'dismiss' | 'done', dismissTip: string, at: number, here: string | undefined) => {
    const card = findCard(board, id)
    if (!card) return ''
    const current = here === `card:${id}` ? ' aria-current="true"' : ''
    const gist = gistLine(card)
    const head = headOf(board, card)
    const tip = [head && `${card.callsign}: ${head.title}`, gist].filter(Boolean).join('\n')
    return `<li class="wait ${lampOf(card)}" id="${esc(domId('waiting', key))}" data-key="${esc(key)}"${current}><button class="go" data-card="${esc(id)}"${tip ? ` data-tip="${esc(tip)}"` : ''}>
      <span class="line"><span class="lamp"></span><span class="call${head ? ' titled' : ''}">${head ? `${esc(drawnTitle(board, card, head))}<span class="sr-only">, ${esc(card.callsign)}</span>` : esc(card.callsign)}</span>${floorHtml(board, card.project)}<span class="why">${esc(why)}</span>${ageHtml(since, at)}</span>
      ${gist ? `<span class="gist">${esc(gist)}</span>` : ''}</button>${snoozeHtml(id, card.callsign)}${act === 'done' ? actHtml(key, `Done: ${card.callsign}'s answer`, DONE_TITLE, ICON.check) : actHtml(key, `Dismiss ${card.callsign}: ${dismissTip}`, dismissTip, ICON.close)}</li>`
  }

  /** The author's latest card, when the message's author is a worker the board holds. */
  const authorCard = (mail: BoardMail) => board.floors.flatMap((f) => f.cards).find((c) => !c.continuedBy && workerKeyOf(c) === mail.author.w)

  /** The subject whose home the message was written at, when the board holds it: a checkout's review. */
  const homeOf = (mail: BoardMail) => heldSubjectHome(board, mail.home)

  /** The subject homes' names as messaging gives them (`messaging/subjects`), each asked once while this view is mounted, again after a read that failed. */
  const homeNames = new Map<string, string>()
  const asked = new Set<string>()
  const nameHomes = (rows: Row[]) => {
    const keys = [...new Set(rows.flatMap((r) => (r.t === 'mail' ? (homeOf(r.mail) ?? []) : [])))].filter((k) => !asked.has(k))
    if (!keys.length) return
    for (const k of keys) asked.add(k)
    tower.get(`messaging/subjects?keys=${encodeURIComponent(keys.join('\n'))}` as 'messaging/subjects').then(
      ({ subjects }) => {
        for (const v of subjects) homeNames.set(v.key, v.name)
        draw()
      },
      (err: Error) => {
        for (const k of keys) asked.delete(k)
        kit.toast(err.message)
      },
    )
  }

  const rowHtml = (r: Row, at: number, here: string | undefined) => {
    if (r.t === 'stranded') return cardRowHtml(r.s.id, r.s.key, 'stranded', r.s.since, 'dismiss', DISMISS_STRANDED_TITLE, at, here)
    if (r.t === 'mail') {
      const { mail } = r
      const card = authorCard(mail)
      const home = homeOf(mail)
      const opens = home ?? (card && `card:${card.id}`)
      const current = opens && here === opens ? ' aria-current="true"' : ''
      const key = keyOf(r)
      const name = home && homeNames.get(home)
      return `<li class="wait needs mail" id="${esc(domId('waiting', key))}" data-key="${esc(key)}"${current}><button class="go"${card ? ` data-card="${esc(card.id)}"` : ''} data-tip="${esc(`m${mail.m}: ${mail.text}`)}">
        <span class="line"><span class="lamp"></span><span class="call">${esc(mail.author.name)}</span>${card ? floorHtml(board, card.project) : ''}${name ? `<span class="why in">wrote you in ${esc(name)}</span>` : '<span class="why">wrote you</span>'}${ageHtml(mail.at, at)}</span>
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

  /** A snoozed worker's row: what it is, when it wakes, and its Wake. */
  const snoozedRowHtml = (id: string, until: string, here: string | undefined) => {
    const card = findCard(board, id)
    if (!card) return ''
    const head = headOf(board, card)
    const current = here === `card:${id}` ? ' aria-current="true"' : ''
    const key = `snoozed:${id}`
    return `<li class="wait snoozed" id="${esc(domId('waiting', key))}" data-key="${esc(key)}"${current}><button class="go" data-card="${esc(id)}"${head ? ` data-tip="${esc(head.title)}"` : ''}>
      <span class="line"><span class="lamp"></span><span class="call${head ? ' titled' : ''}">${head ? esc(drawnTitle(board, card, head)) : esc(card.callsign)}</span>${head ? `<span class="who">${esc(card.callsign)}</span>` : ''}${floorHtml(board, card.project)}<span class="until">${esc(until)}</span></span></button><button class="icon-btn" data-wake="${esc(id)}" aria-label="Wake ${esc(card.callsign)}" data-tip="wake: its answers wait on you again">${ICON.light}</button></li>`
  }

  /** The fold of snoozed workers, open as the viewer left it; none while nobody is snoozed. */
  const snoozedHtml = (at: number, here: string | undefined) => {
    const rows = board.snoozed.filter((s) => !hidden.has(`snoozed:${s.id}`))
    if (!rows.length) return ''
    return `<details${snoozedOpen ? ' open' : ''}><summary>${ICON.caret}Snoozed <span class="count">${rows.length}</span></summary><ul class="waiting snoozed" role="list">${rows.map((s) => snoozedRowHtml(s.id, snoozeSaid(s, at), here)).join('')}</ul></details>`
  }

  /** The subject open in the main pane, when it is one a row goes to. */
  const openSubject = () => kit.location?.()?.subject

  const draw = () => {
    const rows = needs()
    nameHomes(rows)
    const done = finished()
    const here = openSubject()
    const at = now()
    morphPanel(list, rows.map((r) => rowHtml(r, at, here)).join(''))
    morphPanel(finishedPart, done.length ? `<div class="finished-head" id="waiting-finished">Finished</div><ul class="waiting finished" role="list" aria-labelledby="waiting-finished">${done.map((r) => rowHtml(r, at, here)).join('')}</ul>` : '')
    morphPanel(snoozedPart, snoozedHtml(at, here))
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
      const home = homeOf(r.mail)
      if (home) return kit.display(home)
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

  /**
   * Opens the menu of how long to snooze the worker `id` under its row's `button`; a choice snoozes it on every device
   * (or wakes it), its row out of the way at once and focus on the row that took its place.
   */
  const openSnooze = async (id: string, button: HTMLElement) => {
    const row = button.closest<HTMLElement>('.wait[data-key]')
    const chosen = await chooseSnooze(snoozeMenu, board, id, button, now())
    const card = findCard(board, id)
    if (chosen === undefined || !card || !row) return
    const next = keyAfter(row.dataset.key!)
    if (chosen === WAKE) return void wake(id).then(() => focusRow(next))
    hidden = new Set([...hidden, row.dataset.key!])
    draw()
    focusRow(next)
    const [route, body] = snoozeCall(card, chosen as SnoozeChoice, now())
    tower.call(route, body).then(
      () => kit.toast(`${card.callsign} snoozed ${snoozeSaid(body, now())}`, { label: 'Wake', run: () => void wake(id) }),
      (err: Error) => kit.toast(err.message),
    )
  }

  /** Wakes the worker `id` on every device: what its snooze held back waits on the user again. */
  const wake = (id: string) => {
    const its = new Set([...board.waiting, ...board.finished].filter((w) => w.id === id).map((w) => w.key).concat(`stranded:${id}`))
    hidden = new Set([...[...hidden].filter((k) => !its.has(k)), `snoozed:${id}`])
    draw()
    return tower.call(...wakeCall({ id })).catch((err: Error & { code?: string }) => err.code === 'not_found' || kit.toast(err.message))
  }

  host.addEventListener('toggle', (e) => {
    if ((e.target as Element).closest('.snoozed-part')) snoozedOpen = (e.target as HTMLDetailsElement).open
  }, true)

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const key = target.closest<HTMLElement>('[data-dismiss]')?.dataset.dismiss
    if (key) return dismiss(key)
    const snoozing = target.closest<HTMLElement>('[data-snooze]')
    if (snoozing) return void openSnooze(snoozing.dataset.snooze!, snoozing)
    const waking = target.closest<HTMLElement>('[data-wake]')?.dataset.wake
    if (waking) return void wake(waking)
    const snoozedCard = target.closest<HTMLElement>('.snoozed [data-card]')?.dataset.card
    if (snoozedCard) return kit.display(`card:${snoozedCard}`)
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
      const out = dismissedOn(board)
      const snoozed = new Set(board.snoozed.map((s) => `snoozed:${s.id}`))
      hidden = new Set([...hidden].filter((k) => (k.startsWith('snoozed:') ? snoozed.has(k) : !out.has(k) && attentionKeys(board).includes(k))))
      draw()
    },
    visible,
    tab: () => tallyOf(needs().length),
    close() {
      clearInterval(timer)
    },
  }
}
