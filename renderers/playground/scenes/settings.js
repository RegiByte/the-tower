import { fail } from '../checks.js'

/**
 * The settings dialog, `tower/settings`, mounted by a view host on a fixture board with an in-memory tower: its tabs,
 * the core's sections, and a fixture extension whose settings schema marks a boolean and a string for Extensions and an
 * enum for Alerts, and leaves one key unmarked, which must never be drawn. Shown at a tab by its options, as a second
 * display moves it there; the sidebar's sections, a region of arity `all` on the board, offer none of its sections.
 */

/** The fixture extension's settings schema: three keys marked, one not. */
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    tidy: { type: 'boolean', default: false, 'x-settings': 'extensions', title: 'Tidy as it goes', description: 'Clean up after each worker.' },
    every: { type: 'string', pattern: '^[1-9]\\d*m$', default: '10m', 'x-settings': 'extensions', title: 'Look every', description: 'How often it looks, in minutes.' },
    chime: { type: 'string', enum: ['soft', 'bright', 'none'], default: 'soft', 'x-settings': 'alerts', title: 'Chime', description: 'The sound it rings with.' },
    token_cmd: { type: 'string', description: 'The command that prints its token: never drawn in the dialog.' },
  },
}

/** The regions a renderer hosting the dialog declares: the five tabs, and a labelled stack of sections on the board. */
const REGIONS = [
  ...['appearance', 'access', 'alerts', 'layout', 'extensions'].map((tab) => ({ id: `settings.${tab}`, subject: 'settings', holds: ['views'], scale: 'list', arity: 'all', optIn: true })),
  { id: 'board.sections', subject: 'board', holds: ['views'], scale: 'list', arity: 'all', label: "The sidebar's sections" },
  { id: 'card.row', subject: 'card', holds: ['badges'], label: "Extensions on a worker's row" },
]

/** A tower kept in memory: the store and the appearance a section writes, the config it reads and the verbs it calls. */
const memoryTower = (/** @type {Record<string, unknown>} */ config, /** @type {unknown[]} */ calls) => {
  const kept = new Map()
  const heard = new Set()
  let prefs = { scheme: '', ui: '', display: '', mono: '', termSize: 13, motion: '', contrast: '', waits: '', scale: 100 }
  const prefsHeard = new Set()
  return {
    store: {
      get: async (/** @type {string} */ key) => kept.get(key),
      set: (/** @type {string} */ key, /** @type {unknown} */ value) => (kept.set(key, value), heard.forEach((fn) => fn(key))),
      on: (/** @type {(key: string) => void} */ fn) => (heard.add(fn), () => heard.delete(fn)),
    },
    prefs: {
      get: () => prefs,
      set: (/** @type {object} */ patch) => ((prefs = { ...prefs, ...patch }), prefsHeard.forEach((fn) => fn(prefs))),
      on: (/** @type {(p: object) => void} */ fn) => (prefsHeard.add(fn), () => prefsHeard.delete(fn)),
    },
    renderer: async () => ({ name: 'scene', regions: REGIONS, layout: {}, configLayout: {}, kit: ['region', 'toast'] }),
    get: async (/** @type {string} */ path) => {
      if (path !== 'config') throw new Error(`the scene's tower reads only the config, not ${path}`)
      return config
    },
    call: async (/** @type {string} */ verb, /** @type {unknown} */ body) => (calls.push([verb, body]), { t: 'ok' }),
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'settings',
  title: 'The settings dialog',
  about: 'tower/settings on a fixture board: its tabs, the core sections, and an extension offering a boolean, a string and an enum by x-settings, its unmarked key never drawn.',
  size: [760, 520],
  css: `body { padding: 0; } #host { height: 520px; display: flex; flex-direction: column; }`,
  html: () => '<div id="host"></div>',
  async wire(doc, win) {
    const { viewHost, sectionViews, viewsOf } = { ...(await import('/lib/view.js')), ...(await import('/lib/layout.js')) }
    const { offeredSettings } = await import('/lib/settings.js')
    const { boardSubject } = await import('/lib/board.js')
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    win.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))

    const config = { projects: { lab: { extensions: { fixture: { settings: { every: '30m' } } } } }, extensions: { fixture: { settings: { tidy: true, every: '20m' } } } }
    const calls = /** @type {unknown[]} */ ([])
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [],
      extensions: [
        {
          id: 'fixture', provides: 'fixture', version: '1.0.0', title: 'Fixture', bundled: false, state: 'started', problems: [],
          settings: { tidy: true, every: '20m', chime: 'soft' }, floorSettings: { lab: { tidy: true, every: '30m', chime: 'soft' } },
          offeredSettings: offeredSettings(SCHEMA).offered,
          verbs: [], reads: [], facts: [], commands: [], slots: [], subjects: [], views: [], regions: [],
        },
      ],
    }))
    const tower = memoryTower(config, calls)
    const toasts = /** @type {string[]} */ ([])
    const host = viewHost({
      tower: /** @type {any} */ (tower),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => /** @type {any} */ (REGIONS),
      kit: ['region', 'toast'],
      lent: { toast: (text) => void toasts.push(text) },
      fills: { contributions: () => ({ update() {}, close() {} }) },
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/settings'))
    const root = /** @type {HTMLElement} */ (doc.getElementById('host'))
    const hosted = host.mountView(view, root, boardSubject(board), { scale: 'dialog', options: { tab: 'extensions' } })

    const tabs = () => /** @type {HTMLElement & { value: string | null, panel(v: string): HTMLElement }} */ (root.querySelector('tower-tabs'))
    /** Resolves once `look` answers, failing after two seconds with what `what` says. */
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const rowsIn = (/** @type {string} */ tab) => [...tabs().panel(tab).querySelectorAll('[data-setting-row]')].map((r) => /** @type {HTMLElement} */ (r).dataset.settingRow)

    return {
      /** The dialog drawn, on the tab its options name, its sections mounted. */
      ready: async () => {
        await until(() => tabs()?.panel('extensions').querySelector('[data-setting-row]'), "the Extensions tab's fixture section")
        return { tab: tabs().value, sections: root.querySelectorAll('[data-view^="tower/settings-"]').length }
      },
      /**
       * The fixture's rows in `tab`, the marked ones there and never the unmarked key: fails unless the fixture's
       * section is drawn there, so an empty tab can't pass.
       */
      rows: async (/** @type {string} */ tab, /** @type {string[]} */ want) => {
        const heading = await until(() => [...tabs().panel(tab).querySelectorAll('h3')].find((h) => h.textContent?.startsWith('Fixture')), `the Fixture section in ${tab}`)
        const rows = rowsIn(tab)
        if (!heading || JSON.stringify(rows) !== JSON.stringify(want)) fail(`${tab} should draw the Fixture rows ${want.join(', ')}`, rows)
        if (rows.includes('token_cmd') || ['appearance', 'access', 'alerts', 'layout', 'extensions'].some((t) => rowsIn(t).includes('token_cmd'))) fail('the unmarked key should never be drawn', rows)
        return rows
      },
      /** The floor that sets a key of its own, said under that key. */
      floorSet: () => {
        const said = tabs().panel('extensions').querySelector('[data-setting-row="every"] .floor-set')?.textContent ?? null
        if (!said?.includes('set on lab')) fail('every should say lab sets it', said)
        return said
      },
      /** A field's text its pattern refuses: said under it, nothing written. */
      refuse: async () => {
        const field = /** @type {HTMLInputElement} */ (tabs().panel('extensions').querySelector('input[data-setting="every"]'))
        if (!field) fail('the every field should be drawn', null)
        field.value = 'often'
        field.dispatchEvent(new Event('change', { bubbles: true }))
        const why = await until(() => tabs().panel('extensions').querySelector('[data-setting-row="every"] .why')?.textContent, 'the refusal')
        return { why, calls: calls.length }
      },
      /** A field emptied: the key its schema doesn't require taken out of the config, from the value it held. */
      clear: async () => {
        const field = /** @type {HTMLInputElement} */ (tabs().panel('extensions').querySelector('input[data-setting="every"]'))
        if (!field) fail('the every field should be drawn', null)
        const before = calls.length
        field.value = ''
        field.dispatchEvent(new Event('change', { bubbles: true }))
        await until(() => calls.length > before, 'the config call')
        const call = calls.at(-1)
        if (JSON.stringify(call) !== JSON.stringify(['config/remove', { key: ['extensions', 'fixture', 'settings', 'every'], was: '20m' }])) fail('clearing every should remove it from the config', call)
        return call
      },
      /** A choice made: the config verb it called. */
      choose: async () => {
        const off = /** @type {HTMLElement} */ (tabs().panel('extensions').querySelector('[data-setting-row="tidy"] [data-setting-value="false"]'))
        if (!off) fail('the tidy choice should be drawn', null)
        off.click()
        await until(() => calls.length, 'the config call')
        return calls.at(-1)
      },
      /** The dialog's options handed again, as a second display does: the tab it shows. */
      displayAt: async (/** @type {string} */ tab) => {
        const was = tabs().value
        hosted.options({ tab })
        await until(() => tabs().value === tab, `the ${tab} tab`)
        if (was === tab) fail('displayAt should move the dialog from another tab', was)
        return { was, now: tabs().value }
      },
      /** Focus on the tab shown, for the keyboard. */
      focusTab: () => {
        const tab = /** @type {HTMLElement} */ (root.querySelector('[data-slot="tabs-tab"][aria-selected="true"]'))
        win.focus()
        tab?.focus()
        if (!tab || doc.activeElement !== tab) fail('focus should be on the tab shown', doc.activeElement?.localName ?? null)
        return tab.textContent
      },
      /** The tab shown now. */
      shown: (/** @type {string} */ want) => {
        if (tabs().value !== want) fail(`the ${want} tab should be shown`, tabs().value)
        return want
      },
      /** What the sidebar's sections offer on the board: none of the dialog's sections. */
      sidebar: () => {
        const region = /** @type {any} */ (REGIONS.find((r) => r.id === 'board.sections'))
        const offered = sectionViews({ board, views: viewsOf(board), regions: /** @type {any} */ (REGIONS), layout: {}, kit: ['region', 'toast'], main: region }, region).map((v) => v.id)
        const settings = viewsOf(board).filter((v) => v.id.startsWith('tower/settings-'))
        if (!settings.length) fail('the dialog should have sections to keep out of the sidebar', settings)
        if (offered.some((id) => id.startsWith('tower/settings'))) fail('the sidebar should offer none of the dialog\'s sections', offered)
        return offered
      },
      errors: () => errors.concat(toasts),
    }
  },
}
