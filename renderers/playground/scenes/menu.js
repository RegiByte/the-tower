import { fail } from '../checks.js'

/**
 * `<tower-menu>` over four subjects' rows redrawn through the morph every 100 ms once started: opened by a right-click on
 * a `<tower-menu-area>` and by Enter on a `<tower-menu-button>`, its submenu, its action, a checkbox item, its focus
 * coming back and its subject said again on an opening for the same one. The rows sit where `ROWS` says, so a driver's
 * right-click lands on one without reading the frame first. Its verbs show their icons, a verb without one lined up
 * with those that have one, and an icon is no part of its item's name. Below them, a `<tower-menu-button>` around a button of the
 * page's own, "More…", opens a menu of its own: ↓ and ↑ open it on its first and last item, typing finds an item, a
 * checkbox item stays open, a radio item shows the check of the one chosen and says a choice as the menu's
 * `valuechange`, Escape gives focus back to the page's button. An item's hint describes it however the viewer reads
 * hints (`data-hints` on the root, as `tower.prefs` writes it): by default in a tip beside the menu, level with the item
 * a key highlights, with `lines` as a line under its label, with `hide` nowhere. A worker's Message and Export carry a
 * pin (Export pinned): ⌥↩ toggles it with the menu staying open, says so in a status, and the item says whether it is
 * pinned; Open and Send home carry none.
 */

export const SUBJECTS = [
  { id: 'floor:atlas', name: 'atlas', kind: 'floor' },
  { id: 'worker:AHAB-47', name: 'AHAB-47', kind: 'worker' },
  { id: 'worker:HOLMES-26', name: 'HOLMES-26', kind: 'worker' },
  { id: 'shown:AHAB-47/1', name: 'report.html', kind: 'tab' },
]

/** Where the rows sit in the frame, in CSS pixels. */
export const ROWS = { left: 24, top: 48, width: 360, height: 32 }

/** The point in the frame at the middle of row `i`'s name. @returns {[number, number]} */
export const rowPoint = (/** @type {number} */ i) => [ROWS.left + 120, ROWS.top + i * ROWS.height + ROWS.height / 2]

/** Where "More…" sits in the frame. */
const MORE_TOP = ROWS.top + SUBJECTS.length * ROWS.height + 24

/** What "More…" offers: two views to open, one of two densities, the one chosen `density`, and a choice that keeps it open. */
const moreItems = (/** @type {string} */ density) => [
  { value: 'open/stats', label: 'Stats', hint: '3 this week' },
  { value: 'open/learning', label: 'Learning center' },
  { type: 'separator' },
  { type: 'group', label: 'Density', items: [{ type: 'radio-group', name: 'density', value: density, items: [{ value: 'roomy', label: 'Roomy' }, { value: 'tight', label: 'Tight', hint: 'more rows' }] }] },
  { type: 'group', label: 'Pin to the row', items: [{ type: 'checkbox', value: 'pin/stats', label: 'Stats', checked: false }] },
]

/**
 * Each kind's verbs, by label, each with the name of its icon where it has one, a hint where it has one, and whether it
 * is pinned to the head where it can be.
 * @type {Record<string, { label: string, icon?: string, hint?: string, pinned?: boolean }[]>}
 */
const VERBS = {
  floor: [{ label: 'New worker', icon: 'plus' }, { label: 'Tidy' }],
  worker: [{ label: 'Open', icon: 'shell' }, { label: 'Message', icon: 'thread', hint: 'Write to it in its thread.', pinned: false }, { label: 'Export', icon: 'export', pinned: true }, { label: 'Send home', icon: 'sendHome' }],
  tab: [{ label: 'Open' }, { label: 'Close' }],
}

/** Each pin toggled since the scene started, by its item's value. @type {Map<string, boolean>} */
const pins = new Map()

const itemsOf = (/** @type {string} */ id, /** @type {Record<string, string>} */ icons) => {
  const s = /** @type {(typeof SUBJECTS)[number]} */ (SUBJECTS.find((x) => x.id === id))
  return [
    { type: 'group', label: s.name, items: VERBS[s.kind].map((v) => ({ value: `${id}/${v.label.toLowerCase()}`, label: v.label, ...(v.icon && { icon: icons[v.icon] }), ...(v.hint && { hint: v.hint }), ...(v.pinned !== undefined && { pin: { pinned: pins.get(`${id}/${v.label.toLowerCase()}`) ?? v.pinned, to: 'the head' } }) })) },
    { type: 'separator' },
    { type: 'submenu', label: 'Kept', items: [{ value: `${id}/drafts`, label: 'Drafts' }, { value: `${id}/reviews`, label: 'Reviews' }] },
    { type: 'checkbox', value: `${id}/open-here`, label: 'Open here', checked: true, closeOnSelect: true },
  ]
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'menu',
  title: '<tower-menu>',
  about: 'A right-click on a row or Enter on its ⋯ opens the subject menu there: a group, a submenu, a checkbox item; Escape gives focus back; the row marks :state(open). "More…" is a button of the page\'s own opening a menu of its own.',
  size: [420, 380],
  css: `body { padding: 0; }
  #view { position: absolute; left: ${ROWS.left}px; top: ${ROWS.top - 24}px; width: ${ROWS.width}px; }
  #view .head { height: 24px; color: var(--muted); }
  tower-menu-area { display: flex; align-items: center; gap: var(--sp-m); box-sizing: border-box; height: ${ROWS.height}px; padding: 0 var(--sp-m); border-radius: var(--radius); }
  tower-menu-area:state(open) { background: var(--selected-fill); }
  tower-menu-area .name { flex: 1; }
  tower-menu-area .age { color: var(--muted); font-variant-numeric: tabular-nums; }
  .more { position: absolute; left: ${ROWS.left}px; top: ${MORE_TOP}px; }`,
  html: () => `<div id="view"></div><div class="more"><tower-menu-button for="more-menu" payload="more" data-owned="children"><button type="button" class="eyebrow">More…</button></tower-menu-button><tower-menu id="more-menu" data-owned="children"></tower-menu></div>`,
  async wire(doc, win) {
    const { subjectHtml, subjectMenuHtml } = await import('/lib/elements.js')
    const { morph } = await import('/lib/morph.js')
    const { ICON } = await import('/lib/view.js')
    await import('/lib-ui/menu.js')
    await Promise.all(['tower-menu', 'ui-menu'].map((t) => customElements.whenDefined(t)))
    let tick = 0
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    /** @type {unknown[][]} */
    const log = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    let payloads = 0

    const row = (/** @type {(typeof SUBJECTS)[number]} */ s) => subjectHtml('row', s.id, `${s.name}: menu`, `<span class="name">${s.name}</span><span class="age">${tick % 60}s</span>`)
    const view = () => `<div class="head">render ${tick}</div><div id="rows">${SUBJECTS.map(row).join('')}</div>${subjectMenuHtml()}`
    const root = /** @type {HTMLElement} */ (doc.getElementById('view'))
    const render = () => (tick++, morph(root, view()))
    render()

    const menu = /** @type {HTMLElement & { open: boolean, items: unknown[], api: { getPayload(): string }, openAt(payload: string, at: Element): void }} */ (doc.getElementById('subject-menu'))
    const more = /** @type {HTMLElement & { open: boolean, items: unknown[] }} */ (doc.getElementById('more-menu'))
    more.items = moreItems('roomy')
    const moreButton = /** @type {HTMLButtonElement} */ (doc.querySelector('.more button'))
    /** @type {unknown[][]} */
    const moreLog = []
    more.addEventListener('action', (e) => moreLog.push(['action', detailOf(e).value]))
    more.addEventListener('checkedchange', (e) => moreLog.push(['checked', detailOf(e).value, detailOf(e).checked]))
    more.addEventListener('valuechange', (e) => (moreLog.push(['value', detailOf(e).value]), (more.items = moreItems(detailOf(e).value))))
    const moreContent = () => more.querySelector('[data-slot="menu-content"]')
    const detailOf = (/** @type {Event} */ e) => /** @type {CustomEvent<{ value: any, reason?: string, checked?: boolean }>} */ (e).detail
    root.addEventListener('payloadchange', (e) => (log.push(['payload', detailOf(e).value]), (menu.items = itemsOf(detailOf(e).value, ICON))))
    root.addEventListener('openchange', (e) => log.push([/** @type {Element} */ (e.target).localName, 'open', detailOf(e).value, detailOf(e).reason]))
    root.addEventListener('action', (e) => log.push(['action', detailOf(e).value]))
    root.addEventListener('checkedchange', (e) => log.push(['checked', detailOf(e).value, detailOf(e).checked]))
    root.addEventListener('pinchange', (e) => {
      const { value, pinned } = /** @type {CustomEvent<{ value: string, pinned: boolean }>} */ (e).detail
      log.push(['pin', value, pinned])
      pins.set(value, pinned)
    })

    const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 12
    const content = () => menu.querySelector('[data-slot="menu-content"]:not([data-nested])')
    const shown = (/** @type {Element | null} */ el) => !!el && el.getClientRects().length > 0
    const labels = (/** @type {Element | null | undefined} */ el) =>
      [...(el?.querySelectorAll('[role^="menuitem"]') ?? [])].filter((i) => i.closest('[data-slot="menu-content"]') === el).map((i) => i.textContent?.trim())
    const marked = () => [...doc.querySelectorAll('tower-menu-area')].filter((a) => a.matches(':state(open)')).map((a) => a.getAttribute('payload'))
    const area = (/** @type {number} */ i) => doc.querySelectorAll('tower-menu-area')[i]
    const button = (/** @type {number} */ i) => /** @type {HTMLButtonElement} */ (area(i).querySelector('tower-menu-button button'))

    return {
      start: () => ((timer = setInterval(render, 100)), true),
      stop: () => (clearInterval(timer), tick),
      rowPoint,
      /** Opens the menu as a right-click does, for a frame no driver's pointer reaches. */
      openAt: (/** @type {number} */ i) => (menu.openAt(SUBJECTS[i].id, area(i)), true),
      /** The menu is open for `payload`, at `point` when given, its first item `first`, its row the only one marked. */
      menuAt: (/** @type {string} */ payload, /** @type {[number, number] | null} */ point, /** @type {string} */ first) => {
        const r = content()?.getBoundingClientRect()
        const seen = { open: menu.open, at: r && [Math.round(r.x), Math.round(r.y)], items: labels(content()), marked: marked(), payload: menu.api.getPayload() }
        if (!seen.open || seen.payload !== payload || seen.items[0] !== first) fail(`the menu isn't open for ${payload}`, seen)
        if (point && r && !(near(r.x, point[0]) && near(r.y, point[1]))) fail(`the menu isn't at the pointer ${point}`, seen)
        if (JSON.stringify(seen.marked) !== JSON.stringify([payload])) fail(`only ${payload}'s area should show :state(open)`, seen)
        return seen
      },
      submenu: (/** @type {string[]} */ items) => {
        const sub = [...menu.querySelectorAll('[data-slot="menu-content"][data-nested]')].find(shown)
        const seen = { items: sub ? labels(sub) : null, active: doc.activeElement?.textContent?.trim() }
        if (JSON.stringify(seen.items) !== JSON.stringify(items)) fail('the submenu is not open', seen)
        return seen
      },
      acted: (/** @type {string} */ value) => {
        const seen = { open: menu.open, last: log.filter((l) => l[0] === 'action').at(-1), marked: marked() }
        if (seen.open || seen.last?.[1] !== value || seen.marked.length) fail(`the menu didn't run ${value} and close`, seen)
        return seen
      },
      checked: (/** @type {string} */ value) => {
        const seen = { open: menu.open, last: log.filter((l) => l[0] === 'checked').at(-1) }
        if (seen.open || seen.last?.[1] !== value || seen.last?.[2] !== false) fail(`the menu didn't fire checkedchange for ${value} and close`, seen)
        return seen
      },
      /**
       * The open menu's items each show `icons`' icons first, `data-has-icons` on its content, every label starting at
       * one x whether its item has an icon or not, the hint under the label, not the icon, and each item named by its
       * words alone.
       */
      iconsLined: (/** @type {string[]} */ icons) => {
        const list = content()
        const items = [...(list?.querySelectorAll('[role^="menuitem"]') ?? [])].filter((i) => i.closest('[data-slot="menu-content"]') === list)
        const words = (/** @type {Element} */ i) => [...i.childNodes].find((n) => n.nodeType === 3 && n.textContent?.trim())
        const textX = (/** @type {Node | undefined} */ node) => {
          if (!node) return null
          const range = doc.createRange()
          range.selectNodeContents(node)
          return Math.round(range.getBoundingClientRect().x)
        }
        const seen = {
          lined: list?.hasAttribute('data-has-icons'),
          icons: items.filter((i) => i.querySelector(':scope > [data-slot="menu-item-icon"] svg')).map((i) => words(i)?.textContent?.trim()),
          xs: [...new Set(items.map((i) => textX(words(i))).filter((x) => x !== null))],
          hints: items.flatMap((i) => [...i.querySelectorAll(':scope > small')].map((h) => (textX(h.firstChild ?? undefined) ?? 0) - (textX(words(i)) ?? 0))),
          hidden: items.every((i) => [...i.querySelectorAll('[data-slot="menu-item-icon"]')].every((p) => p.querySelector('svg')?.getAttribute('aria-hidden') === 'true')),
        }
        if (!seen.lined || JSON.stringify(seen.icons) !== JSON.stringify(icons)) fail(`only ${icons.join(', ')} should show icons`, seen)
        if (seen.xs.length !== 1) fail('every label should start at one x', seen)
        if (seen.hints.some((d) => d !== 0)) fail('a hint should start under its label', seen)
        if (!seen.hidden) fail('an icon should be hidden from assistive tech', seen)
        return seen
      },
      focusButton: (/** @type {number} */ i) => (win.focus(), button(i).focus(), doc.activeElement?.getAttribute('aria-label')),
      anchored: (/** @type {number} */ i) => {
        const b = button(i).getBoundingClientRect()
        const r = content()?.getBoundingClientRect()
        const seen = { button: [Math.round(b.x), Math.round(b.bottom)], at: r && [Math.round(r.x), Math.round(r.y)], expanded: button(i).getAttribute('aria-expanded') }
        if (!r || r.y < b.bottom - 1 || r.y > b.bottom + 16 || seen.expanded !== 'true') fail('the menu is not anchored below its button', seen)
        return seen
      },
      closedTo: (/** @type {number} */ i) => {
        const seen = { open: menu.open, focused: doc.activeElement === button(i), marked: marked() }
        if (seen.open || !seen.focused || seen.marked.length) fail('Escape should close the menu and give focus back to its button', seen)
        return seen
      },
      said: () => ((payloads = log.filter((l) => l[0] === 'payload').length), payloads),
      saidAgain: (/** @type {string} */ payload) => {
        const seen = log.filter((l) => l[0] === 'payload').slice(payloads)
        if (JSON.stringify(seen) !== JSON.stringify([['payload', payload]])) fail(`an opening for ${payload} again should say it once more`, seen)
        return seen
      },
      focusMore: () => (win.focus(), moreButton.focus(), doc.activeElement === moreButton),
      /** "More…" open below the page's button, its marks on it, `active` the item focus is on. */
      moreOpen: (/** @type {string} */ active) => {
        const b = moreButton.getBoundingClientRect()
        const r = moreContent()?.getBoundingClientRect()
        const seen = { open: more.open, text: moreButton.textContent, at: r && [Math.round(r.x), Math.round(r.y)], button: [Math.round(b.x), Math.round(b.bottom)], active: doc.activeElement?.textContent?.trim(), expanded: moreButton.getAttribute('aria-expanded'), haspopup: moreButton.getAttribute('aria-haspopup') }
        if (!seen.open || seen.text !== 'More…' || seen.expanded !== 'true' || seen.haspopup !== 'menu') fail('"More…" should be open from the page\'s own button', seen)
        if (!r || r.y < b.bottom - 1 || r.y > b.bottom + 16) fail('"More…" is not anchored below its button', seen)
        if (!seen.active?.startsWith(active)) fail(`focus should be on ${active}`, seen)
        return seen
      },
      /** Where hints show, written on the root as `tower.prefs` writes it: `''` beside the menu, `lines` or `hide`. */
      hints: (/** @type {string} */ mode) => (mode ? (doc.documentElement.dataset.hints = mode) : delete doc.documentElement.dataset.hints, true),
      /**
       * The tip beside "More…" shows `text`, after the menu's right edge, its top level with the highlighted item's,
       * hidden from assistive tech; or, `text` null, no tip shows.
       */
      moreTip: (/** @type {string | null} */ text) => {
        const tip = /** @type {HTMLElement | null} */ (more.querySelector('.menu-tip'))
        const open = !!tip?.matches(':popover-open')
        const item = moreContent()?.querySelector('[data-highlighted]')
        const t = tip?.getBoundingClientRect()
        const r = item?.getBoundingClientRect()
        const c = moreContent()?.getBoundingClientRect()
        const seen = { open, text: open ? tip?.textContent : null, left: t && c && Math.round(t.left - c.right), top: t && r && Math.round(t.top - r.top), hidden: tip?.getAttribute('aria-hidden') }
        if (seen.text !== text) fail(text ? `the tip beside the menu should say "${text}"` : 'no tip should show', seen)
        if (text && (seen.left === undefined || seen.left < 0 || seen.left > 12 || seen.top !== 0 || seen.hidden !== 'true')) fail('the tip should stand after the menu, level with the item, hidden from assistive tech', seen)
        return seen
      },
      /** "More…"'s Stats draws its hint under its label where `shown`, and is described by it either way. */
      moreHint: (/** @type {boolean} */ shown) => {
        const item = moreContent()?.querySelector('[value="open/stats"]')
        const line = item?.querySelector(':scope > small')
        const seen = { drawn: !!line && line.getClientRects().length > 0, described: doc.getElementById(item?.getAttribute('aria-describedby') ?? '')?.textContent }
        if (seen.drawn !== shown) fail(shown ? 'the hint should show under its label' : 'a hidden hint should draw no line', seen)
        if (seen.described !== '3 this week') fail('the item should be described by its hint', seen)
        return seen
      },
      moreChecked: () => {
        const seen = { open: more.open, last: moreLog.at(-1) }
        if (!seen.open || seen.last?.[0] !== 'checked' || seen.last?.[1] !== 'pin/stats' || seen.last?.[2] !== true) fail('a checkbox item should fire checkedchange and stay open', seen)
        return seen
      },
      /** The radio items of "More…" drawn, only `value`'s showing its check. */
      moreRadio: (/** @type {string} */ value) => {
        const items = [...(moreContent()?.querySelectorAll('[data-slot="menu-radio-item"]') ?? [])]
        const seen = items.map((i) => [i.getAttribute('value'), i.querySelector('[data-slot="menu-item-indicator"]')?.getClientRects().length && i.querySelector('[data-slot="menu-item-indicator"]')?.matches(':not([data-unchecked])') ? 'checked' : ''])
        if (items.length !== 2 || JSON.stringify(seen.filter((r) => r[1]).map((r) => r[0])) !== JSON.stringify([value])) fail(`only ${value} should show its check`, seen)
        return seen
      },
      /** A radio item chosen: the menu said it as its own `valuechange`. */
      moreChose: (/** @type {string} */ value) => {
        const seen = { last: moreLog.at(-1) }
        if (seen.last?.[0] !== 'value' || seen.last?.[1] !== value) fail(`choosing ${value} should fire the menu's valuechange`, seen)
        return seen
      },
      moreClosed: () => {
        const seen = { open: more.open, focused: doc.activeElement === moreButton, label: moreButton.getAttribute('aria-label') }
        if (seen.open || !seen.focused || seen.label !== null) fail('Escape should close "More…" and give focus back to the page\'s button, its name its own', seen)
        return seen
      },
      ownAttributes: () => {
        /** @type {Record<string, string[]>} */
        const written = { 'tower-menu': ['id', 'data-owned'], 'tower-menu-area': ['id', 'for', 'payload'], 'tower-menu-button': ['id', 'for', 'payload', 'label', 'data-owned'] }
        const extra = Object.entries(written).flatMap(([tag, names]) => [...doc.querySelectorAll(tag)].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => !names.includes(n)).map((n) => `${tag} ${n}`)))
        if (extra.length) fail('an element wrote an attribute on itself', extra)
        return tick
      },
      /**
       * `value`'s pin just turned `pinned`, the menu open still, the item drawn and described so, and the status saying it;
       * Open shows no pin.
       */
      pinned: (/** @type {string} */ value, /** @type {boolean} */ pinned) => {
        const item = content()?.querySelector(`[value="${value}"]`)
        const said = doc.getElementById(item?.getAttribute('aria-describedby')?.split(' ').at(-1) ?? '')?.textContent
        const seen = {
          open: menu.open,
          last: log.filter((l) => l[0] === 'pin').at(-1),
          drawn: item?.hasAttribute('data-pinned'),
          keys: item?.getAttribute('aria-keyshortcuts'),
          said,
          status: menu.querySelector('.pin-status')?.textContent,
          bare: !content()?.querySelector('[value$="/open"] [data-pin]'),
          focused: doc.activeElement === item,
        }
        if (!seen.open || !seen.focused) fail('a pin should toggle with the menu open and focus on its item', seen)
        if (seen.last?.[1] !== value || seen.last?.[2] !== pinned || seen.drawn !== pinned) fail(`${value} should now be ${pinned ? 'pinned' : 'unpinned'}`, seen)
        if (seen.keys !== 'Alt+Enter' || !said?.startsWith(pinned ? 'Pinned to the head' : 'Not pinned to the head')) fail('the item should say ⌥↩ and whether it is pinned', seen)
        if (seen.status !== `${pinned ? 'Pinned to' : 'Unpinned from'} the head`) fail('the toggle should be said in a status', seen)
        if (!seen.bare) fail('an item that cannot be pinned should show no pin', seen)
        return seen
      },
      /** ⌥↩ on an item that carries no pin neither runs it nor closes the menu. */
      altEnterOnUnpinnable: (/** @type {string} */ value) => {
        const seen = { open: menu.open, ran: log.some((l) => l[0] === 'action' && l[1] === value) }
        if (!seen.open || seen.ran) fail('Option Enter on an item without a pin should do nothing', seen)
        return seen
      },
      errors: () => errors,
    }
  },
}
