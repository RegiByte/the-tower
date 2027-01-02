import { fail } from '../checks.js'

/**
 * `<tower-menu presentation="sheet">`, as the phone hosts the shared subject menu: opened by Enter on a ⋯ of the page's
 * own, it rises from the frame's foot as a bottom `<tower-drawer>` does, the frame's width up to 40rem and centred, its
 * grip over its rows, each row a finger's height (44 px), the icon column and the hints as lines under their labels.
 * Escape closes it, focus back on the ⋯.
 */

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'menu-sheet',
  title: '<tower-menu presentation="sheet">',
  about: 'A worker\'s menu as a bottom sheet, as the phone shows every ⋯: Enter on the ⋯ opens it from the foot at the frame\'s width with its grip and finger-height rows; Escape closes it, focus back on the ⋯.',
  size: [390, 640],
  html: () => `<tower-menu-button for="sheet-menu" payload="card:AHAB-47" data-owned="children"><button type="button" id="more" aria-label="More on AHAB-47">⋯</button></tower-menu-button>
<tower-menu id="sheet-menu" presentation="sheet" data-owned="children"></tower-menu>`,
  async wire(doc, win) {
    const { ICON } = await import('/lib/view.js')
    await import('/lib-ui/menu.js')
    await customElements.whenDefined('tower-menu')
    const menu = /** @type {HTMLElement & { open: boolean, items: unknown[] }} */ (doc.getElementById('sheet-menu'))
    const more = /** @type {HTMLButtonElement} */ (doc.getElementById('more'))
    menu.items = [
      { type: 'group', label: 'Waiting on you', items: [{ value: 'snooze', label: 'Snooze: for an hour', hint: 'until 14:38', icon: ICON.snooze }] },
      { type: 'separator' },
      {
        type: 'group',
        label: 'AHAB-47',
        items: [
          { value: 'terminal', label: 'Open terminal', hint: 'Answer in its terminal, as you would in Claude.', icon: ICON.shell },
          { type: 'checkbox', value: 'brief', label: 'Brief', checked: true, closeOnSelect: true, icon: ICON.thread },
          { value: 'copy-id', label: 'Copy its id', hint: '20270102-160314-282a', icon: ICON.copy },
          { value: 'send-home', label: 'Send home', destructive: true, icon: ICON.sendHome },
        ],
      },
    ]
    const content = () => menu.querySelector('[data-slot="menu-content"]')
    const frame = () => ({ width: win.innerWidth, height: win.innerHeight })
    const seen = () => {
      const c = content()
      const rect = c?.getBoundingClientRect()
      const rows = [...(c?.querySelectorAll('[role^="menuitem"]') ?? [])].map((r) => Math.round(r.getBoundingClientRect().height))
      const grip = c ? win.getComputedStyle(c, '::before').height : null
      return { open: menu.open, presentation: c?.getAttribute('data-presentation') ?? null, rect: rect && { left: Math.round(rect.left), width: Math.round(rect.width), bottom: Math.round(rect.bottom) }, rows, grip, frame: frame(), focused: doc.activeElement?.id || doc.activeElement?.localName || null }
    }
    return {
      focusMore: () => (more.focus(), seen()),
      state: seen,
      /** Open as a sheet: from the frame's foot, its width up to 40rem and centred, its grip drawn, every row a finger's height. */
      sheet: () => {
        const s = seen()
        const f = s.frame
        if (!s.open || s.presentation !== 'sheet') fail('Enter on the ⋯ should open the menu as a sheet', s)
        const width = Math.min(640, f.width)
        if (!s.rect || s.rect.width !== width || Math.abs(s.rect.left - (f.width - width) / 2) > 1 || Math.abs(s.rect.bottom - f.height) > 2) fail('the sheet should rise from the frame\'s foot, its width up to 40rem, centred', s)
        if (s.grip !== '4px') fail('the sheet should draw its grip over its rows', s)
        if (!s.rows.length || s.rows.some((h) => h < 44)) fail('every row of the sheet should be at least 44 px tall', s)
        return s
      },
      /** Closed by Escape, focus back on the ⋯. */
      closed: () => {
        const s = seen()
        if (s.open || s.focused !== 'more') fail('Escape should close the sheet and give focus back to the ⋯', s)
        return s
      },
    }
  },
}
