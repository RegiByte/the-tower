import { fail } from '../checks.js'

/**
 * `<tower-tabs>` in a column beside its panels, as a settings dialog draws them, one panel holding a frame: the arrow
 * keys, Home and End move focus along the tabs and Enter or Space shows the focused one (manual activation), Tab goes
 * on into the panel, a tab set from outside shows with no event, and the frame keeps its page across every switch and
 * a change of the tabs. A second, in a row, stays as drawn.
 */

const TABS = [
  { value: 'look', label: 'Appearance' },
  { value: 'frame', label: 'Framed' },
  { value: 'alerts', label: 'Alerts' },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'tabs',
  title: '<tower-tabs>',
  about: 'A column of tabs: the arrows move focus, Enter or Space shows the tab, Tab goes into its panel. The framed panel keeps its page across switches.',
  size: [520, 360],
  css: `body { padding: 0; }
  #view { padding: var(--sp-l); display: grid; gap: var(--sp-l); }
  #side { height: 200px; border: 1px solid var(--line); border-radius: var(--radius); }
  #row { height: 90px; border: 1px solid var(--line); border-radius: var(--radius); }
  #side iframe { width: 100%; height: 100px; border: 1px solid var(--line); }`,
  html: () => '<div id="view"><input class="before" aria-label="before" value="before"><div id="host-side"></div><div id="host-row"></div></div>',
  async wire(doc, win) {
    const { choiceHtml, tabsHtml } = await import('/lib/elements.js')
    await import('/lib-ui/tabs.js')
    await import('/lib-ui/choice.js')
    await customElements.whenDefined('tower-tabs')
    /** @typedef {HTMLElement & { value: string | null, panel(value: string): HTMLElement }} Tabs */
    /** @type {unknown[][]} */
    const log = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))

    const hostOf = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id))
    hostOf('host-side').outerHTML = tabsHtml('side', 'Settings', TABS, null, 'vertical')
    hostOf('host-row').outerHTML = tabsHtml('row', 'Range', [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }], 'week')
    const side = /** @type {Tabs} */ (doc.getElementById('side'))
    const row = /** @type {Tabs} */ (doc.getElementById('row'))
    side.panel('look').innerHTML = '<p>The look of every panel.</p><input class="inside" aria-label="a field inside" value="inside">'
    side.panel('frame').innerHTML = '<iframe title="a framed page" srcdoc="<p style=\'font: 13px system-ui\'>A framed page, loaded once.</p>"></iframe>'
    side.panel('alerts').innerHTML = `<p>Notifications and sounds.</p>${choiceHtml({ label: 'ring', value: 'once', attrs: 'id="ring"', options: [{ value: 'once', label: 'Once', data: { ring: 'once' } }, { value: 'off', label: 'Off', data: { ring: 'off' } }] })}`
    row.panel('day').textContent = 'Today.'
    row.panel('week').textContent = 'This week.'
    side.addEventListener('valuechange', (e) => {
      if (e.target !== side) return
      const { detail } = /** @type {CustomEvent<{ value: string, reason: string }>} */ (e)
      log.push([detail.value, detail.reason])
    })
    const frame = () => /** @type {HTMLIFrameElement} */ (side.panel('frame').querySelector('iframe'))
    const firstFrame = frame()
    const pageIn = () => firstFrame.contentDocument?.body?.textContent?.includes('loaded once')
    await new Promise((loaded) => { const look = () => (pageIn() ? loaded(undefined) : setTimeout(look, 20)); look() })
    const marked = /** @type {Window & { loadedOnce?: boolean }} */ (firstFrame.contentWindow)
    marked.loadedOnce = true

    const tabs = () => [...side.querySelectorAll('[data-slot="tabs-tab"]')]
    const panelOf = (/** @type {string} */ value) => /** @type {HTMLElement} */ (side.panel(value).parentElement)

    return {
      /**
       * A <tower-choice> in the shown panel changing value: the tabs stay on that panel and say no change of their
       * own, though the choice's `valuechange` bubbles through them.
       */
      choiceInPanel: async () => {
        if (side.value !== 'alerts') fail('the alerts tab should be shown first', side.value)
        const said = log.length
        const ring = /** @type {HTMLElement & { value: string | null }} */ (doc.getElementById('ring'))
        const off = /** @type {HTMLElement} */ (ring.querySelector('[data-ring="off"]'))
        off.click()
        await new Promise((r) => setTimeout(r, 100))
        if (ring.value !== 'off') fail('the choice should have changed', ring.value)
        if (side.value !== 'alerts' || log.length !== said) fail('the tabs should stay on alerts and say nothing', { value: side.value, said: log.slice(said) })
        return side.value
      },
      focusBefore: () => {
        win.focus()
        const before = /** @type {HTMLInputElement} */ (doc.querySelector('.before'))
        before.focus()
        return doc.activeElement === before
      },
      /** Where focus is: a tab's value, or the class or tag of what holds it. */
      focused: (/** @type {string} */ want) => {
        const active = doc.activeElement
        const tab = active?.closest('[value]')
        const seen = tab && side.contains(tab) && tabs().includes(/** @type {Element} */ (active)) ? tab.getAttribute('value') : active?.className || active?.localName
        if (seen !== want) fail(`focus should be on ${want}`, seen)
        return seen
      },
      /** The tab `want` shown, its panel alone visible, the others kept in the page hidden; the last change said `last`, `null` for none yet. */
      shown: (/** @type {string} */ want, /** @type {[string, string] | null} */ last) => {
        const visible = TABS.filter((t) => panelOf(t.value).getClientRects().length > 0).map((t) => t.value)
        const kept = TABS.filter((t) => side.panel(t.value).isConnected).length
        const seen = { value: side.value, visible, kept, last: log.at(-1) ?? null, changes: log.length }
        if (seen.value !== want || visible.length !== 1 || visible[0] !== want || kept !== TABS.length) fail(`the tab ${want} alone should show, every panel kept`, seen)
        if (JSON.stringify(seen.last) !== JSON.stringify(last)) fail(`the last change said should be ${JSON.stringify(last)}`, seen)
        return seen
      },
      /** Opens at a tab from outside, as a dialog opened at a tab does: no event. */
      openAt: (/** @type {string} */ value) => (side.setAttribute('value', value), side.value),
      /** The frame is the one first loaded, its page never loaded again. */
      sameFrame: () => {
        const seen = { same: frame() === firstFrame, loadedOnce: /** @type {any} */ (frame().contentWindow)?.loadedOnce === true }
        if (!seen.same || !seen.loadedOnce) fail('the framed panel should keep its page', seen)
        return seen
      },
      /** A tab added after the others: the panels kept are the same elements, the new one empty. */
      addTab: () => {
        side.setAttribute('tabs', JSON.stringify([...TABS, { value: 'more', label: 'More' }]))
        return { tabs: side.querySelectorAll('ui-tabs-tab').length, more: side.panel('more').childElementCount }
      },
      /** The row's tabs show the tab its `value` named. */
      row: () => {
        if (row.value !== 'week') fail('the row should show the week', row.value)
        return row.value
      },
      ownAttributes: () => {
        const written = ['id', 'label', 'orientation', 'value', 'tabs', 'data-owned']
        const extra = [...doc.querySelectorAll('tower-tabs')].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => !written.includes(n)))
        if (extra.length) fail('an element wrote an attribute on itself', extra)
        return true
      },
      errors: () => errors,
    }
  },
}
