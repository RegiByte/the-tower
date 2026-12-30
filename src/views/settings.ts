import { SETTINGS_TABS, settingsSubject, type Board, type SettingsTab } from '/lib/board.js'
import { SOUNDS, type Sound } from '/lib/cards.js'
import { tabsHtml } from '/lib/elements.js'
import { layoutBelow, layoutKey, layoutWith, regionsOf, screenGroups, sectionChoices, sectionRegions, withFolded, withOnScreen, withShown, type Layout } from '/lib/layout.js'
import {
  alertsBody,
  changesBody,
  documentsBody,
  checkedSetting,
  faceInstalled,
  floorSets,
  keepingTyped,
  markdownBody,
  playScore,
  prefsBody,
  screenBody,
  section,
  sectionsBody,
  settingsCss,
  settingsFormCss,
  settingsFormHtml,
  settingUnset,
  settingWrite,
  soundBody,
  tipsBody,
  wirePrefs,
  workersBody,
} from '/lib/settings.js'
import { morphPanel, viewCss, type Mount, type RegionHandle, type ViewCtx } from '/lib/view.js'
import { readViewer, VIEWER_KEYS, type Viewer } from '/lib/viewer.js'
import { esc } from '/lib/words.js'

/**
 * `tower/settings`, the settings dialog: a tab for each region it declares (`settings.<tab>`), each a stack of the
 * views that ask for it by name, the core's sections and the extensions'. Its option `tab` names the tab it shows,
 * as it opens or while it is open. The sections below are the core's, each a view of its own on a tab's `settings`
 * subject, saying in its heading's aside where what it sets is kept.
 */

const ID = 'tower/settings'

const TAB_LABEL: Record<SettingsTab, string> = { appearance: 'Appearance', access: 'Accessibility', alerts: 'Alerts', layout: 'Layout', extensions: 'Extensions' }

/** Where what a core section sets is kept: in the viewer's browser, for every page of theirs on it. */
const BROWSER = 'this browser'

const STYLE = viewCss(
  ID,
  `& tower-tabs { flex: 1; min-height: 0; display: flex; }
  & tower-tabs > ui-tabs { flex: 1; min-height: 0; }
  & [data-tower-tabs="panels"] { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-gutter: stable; }
  & .settings-empty { margin: 0; padding: var(--sp-l) var(--sp-xl); color: var(--muted); font-size: var(--fs-s); }`,
)

/** Over `settingsCss`, which no layer holds: the sections stacked in a tab, their scope at the heading's end. */
const OVER_SETTINGS = `[data-view="${ID}"] .settings > .view-root:first-child section { border-top: 0; }
[data-view="${ID}"] .settings :is(tower-choice, .term-preview) { max-width: 26rem; }
[data-view="${ID}"] .settings .screen-row { grid-template-columns: minmax(0, 1fr) minmax(12rem, 26rem); }
[data-view="${ID}"] .settings h3 small { margin-left: auto; }`

const isTab = (tab: unknown): tab is SettingsTab => (SETTINGS_TABS as readonly unknown[]).includes(tab)

/** The tab `options` name, failing on one the dialog doesn't have. */
const tabOf = (options: Record<string, unknown>): SettingsTab | null => {
  if (options.tab === undefined) return null
  if (!isTab(options.tab)) throw new Error(`${ID} has no tab ${JSON.stringify(options.tab)}: its tabs are ${SETTINGS_TABS.join(', ')}`)
  return options.tab
}

export const mount: Mount = (host, { kit, options }) => {
  host.innerHTML = `<style>${STYLE}${settingsCss}${settingsFormCss}${OVER_SETTINGS}</style>${tabsHtml(`${ID}/tabs`, 'Settings', SETTINGS_TABS.map((t) => ({ value: t, label: TAB_LABEL[t] })), tabOf(options), 'vertical')}`
  const tabs = host.querySelector('tower-tabs') as HTMLElement & { panel(value: string): HTMLElement; value: string | null }
  tabs.addEventListener('valuechange', (e) => e.target === tabs && tabs.setAttribute('value', (e as CustomEvent<{ value: string }>).detail.value))
  const regions: RegionHandle[] = SETTINGS_TABS.map((tab) => {
    const panel = tabs.panel(tab)
    panel.classList.add('settings')
    return kit.region(panel, `settings.${tab}`, settingsSubject(tab))
  })
  return {
    update: () => regions.forEach((r, i) => r.update(settingsSubject(SETTINGS_TABS[i]))),
    options(next) {
      const tab = tabOf(next)
      if (tab) tabs.setAttribute('value', tab)
    },
    close: () => regions.forEach((r) => r.close()),
  }
}

/** What a section is drawn from as it draws: the view's context, the board as it stands, the viewer's record. */
type Drawing = { ctx: ViewCtx; board: Board; viewer: Viewer }

/**
 * A section of the dialog: `draw` gives its html, drawn again whenever what it may show changed (the board, the
 * viewer's record or appearance); `wire` listens on its host once, handed what draws it again.
 */
const sectionView =
  (draw: (d: Drawing) => string | Promise<string>, wire: (host: HTMLElement, d: () => Drawing, redraw: () => void) => void = () => {}): Mount =>
  async (host, ctx) => {
    let drawing: Drawing = { ctx, board: ctx.board, viewer: await readViewer(ctx.tower.store.get) }
    let closed = false
    const paint = async () => {
      const html = await draw(drawing)
      if (!closed) keepingTyped(host, () => morphPanel(host, html))
    }
    const reread = async () => {
      drawing = { ...drawing, viewer: await readViewer(ctx.tower.store.get) }
      await paint()
    }
    wire(host, () => drawing, () => void paint())
    await paint()
    const offs = [ctx.tower.store.on(() => void reread()), ctx.tower.prefs.on(() => void paint())]
    return {
      update(board) {
        drawing = { ...drawing, board }
        void paint()
      },
      close: () => ((closed = true), offs.forEach((off) => off())),
    }
  }

/** The `<tower-choice>` a `valuechange` came from, when it carries `attr`, and the value chosen. */
const chosen = (e: Event, attr: string): { el: HTMLElement; value: string } | undefined => {
  const el = e.target as HTMLElement
  const { value } = (e as CustomEvent<{ value: string | null }>).detail
  return el.matches(`tower-choice[${attr}]`) && value !== null ? { el, value } : undefined
}

/** A section of the viewer's appearance (`tower.prefs`), its settings named by `keys`. */
const prefsView = (title: string, keys: Parameters<typeof prefsBody>[0]): Mount =>
  sectionView(
    ({ ctx }) => section(title, BROWSER, prefsBody(keys, ctx.tower.prefs.get(), faceInstalled)),
    (host, d) => wirePrefs(host, d().ctx.tower.prefs.set),
  )

export const scheme = prefsView('Scheme', ['scheme'])
export const type = prefsView('Type', ['ui', 'display', 'mono', 'termSize'])
export const size = prefsView('Text size', ['scale'])
export const access = prefsView('Motion, contrast and waits', ['motion', 'contrast', 'waits'])
export const menus = prefsView('Menus', ['hints'])

export const context: Mount = (host, { board, tower, kit }) => {
  host.innerHTML = section('Context budget', TOWER, `<label class="pref"><span class="size"><input type="number" min="0" max="100" aria-label="Context budget in percent"> %</span>
    <span>The share of its context window a worker is meant to use. Past it, the ring around its avatar turns red.</span></label>`)
  const input = host.querySelector('input')!
  let budget = board.context?.budget
  let requested = budget
  let writing = false
  const paint = () => { input.value = budget === undefined ? '' : String(budget) }
  paint()
  input.addEventListener('change', async () => {
    if (!input.reportValidity()) return
    requested = input.value === '' ? undefined : input.valueAsNumber
    if (writing) return
    writing = true
    const key = ['context', 'budget']
    try {
      // Stepping can outrun both the write and its board update.
      while (budget !== requested) {
        const was = budget
        const value = requested
        if (value === undefined) await tower.call('config/remove', { key, was })
        else if (was === undefined) await tower.call('config/add', { key, value })
        else await tower.call('config/set', { key, was, value })
        budget = value
      }
    } catch (err) {
      kit.toast(`Context budget kept its value: ${(err as Error).message}`)
      budget = (await tower.get('config')).context?.budget
      paint()
    } finally {
      writing = false
    }
  })
  return {
    update(next) {
      if (board.context?.budget === next.context?.budget) return
      board = next
      if (writing || budget === next.context?.budget) return
      budget = next.context?.budget
      paint()
    },
    close() {},
  }
}

export const notifications = sectionView(
  () => section('Notifications', BROWSER, alertsBody(Notification.permission)),
  (host, _, redraw) =>
    host.addEventListener('click', async (e) => {
      if ((e.target as Element).closest('[data-alerts-ask]')) await Notification.requestPermission().then(redraw)
    }),
)

export const sound = sectionView(
  ({ viewer }) => section('Sound', BROWSER, soundBody(viewer.ring)),
  (host, d) => {
    let audio: AudioContext | undefined
    host.addEventListener('click', (e) => {
      const play = (e.target as Element).closest<HTMLElement>('[data-sound-play]')
      if (play) playScore((audio ??= new AudioContext()), SOUNDS[play.dataset.soundPlay as Sound])
    })
    host.addEventListener('valuechange', (e) => {
      const ring = chosen(e, 'data-ring-choice')
      if (ring) d().ctx.tower.store.set(VIEWER_KEYS.ring, ring.value)
    })
  },
)

export const tips = sectionView(
  ({ viewer }) => section('Tips', BROWSER, tipsBody(viewer.tips, viewer.tipsDismissed.length)),
  (host, d) => {
    host.addEventListener('click', (e) => {
      if ((e.target as Element).closest('[data-tips-again]')) d().ctx.tower.store.set(VIEWER_KEYS.tipsDismissed, [])
    })
    host.addEventListener('valuechange', (e) => {
      const on = chosen(e, 'data-tips')
      if (on) d().ctx.tower.store.set(VIEWER_KEYS.tips, on.value === 'on')
    })
  },
)

export const brief = sectionView(
  ({ viewer }) => section('Brief', BROWSER, markdownBody(viewer.briefMarkdown)),
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const markdown = chosen(e, 'data-brief-markdown')
      if (markdown) d().ctx.tower.store.set(VIEWER_KEYS.briefMarkdown, markdown.value)
    }),
)

export const workers = sectionView(
  ({ viewer }) => section('Workers open on', BROWSER, workersBody(viewer.workerOpens)),
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const opens = chosen(e, 'data-worker-opens')
      if (opens) d().ctx.tower.store.set(VIEWER_KEYS.workerOpens, opens.value)
    }),
)

export const documents = sectionView(
  ({ viewer }) => section('Documents', BROWSER, documentsBody(viewer.docContentsSide, viewer.docGutterSide)),
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const contents = chosen(e, 'data-doc-contents-side')
      if (contents) d().ctx.tower.store.set(VIEWER_KEYS.docContentsSide, contents.value)
      const gutter = chosen(e, 'data-doc-gutter-side')
      if (gutter) d().ctx.tower.store.set(VIEWER_KEYS.docGutterSide, gutter.value)
    }),
)

export const changes = sectionView(
  ({ viewer }) => section('Changes', BROWSER, changesBody(viewer.changesTree)),
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const tree = chosen(e, 'data-changes-files')
      if (tree) d().ctx.tower.store.set(VIEWER_KEYS.changesTree, tree.value === 'shown')
    }),
)

/** The renderer hosting the dialog, as `GET /renderers` serves it: its regions and the layers of its layout. */
const rendererOf = async (ctx: ViewCtx) => {
  const renderer = await ctx.tower.renderer()
  if (!renderer) throw new Error('the layout sections lay out a renderer: open them from a page the tower serves at /r/<name>/')
  return renderer
}

/** The viewer's layer of the renderer's layout, written anew by `next` from it and the layers below region `id`. */
const relaid = async (ctx: ViewCtx, board: Board, id: string, next: (stored: Layout, below: Layout[string] | undefined) => Layout) => {
  const renderer = await rendererOf(ctx)
  const key = layoutKey(renderer.name)
  const stored = ((await ctx.tower.store.get(key)) ?? {}) as Layout
  ctx.tower.store.set(key, next(stored, layoutBelow(board, renderer)[id]))
}

/** The renderer's layout as the viewer has it now. */
const laidOut = async (ctx: ViewCtx, board: Board) => {
  const renderer = await rendererOf(ctx)
  return { renderer, layout: layoutWith(board, renderer, ((await ctx.tower.store.get(layoutKey(renderer.name))) ?? undefined) as Layout | undefined) }
}

export const sections = sectionView(
  async ({ ctx, board }) => {
    const { renderer, layout } = await laidOut(ctx, board)
    return sectionRegions(regionsOf(board, renderer))
      .map((region) => `<div data-sections-region="${region.id}">${section(region.label as string, BROWSER, sectionsBody(sectionChoices(board, renderer, layout, region)))}</div>`)
      .join('')
  },
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const state = chosen(e, 'data-section-state')
      if (!state) return
      const { ctx, board } = d()
      const region = (state.el.closest('[data-sections-region]') as HTMLElement).dataset.sectionsRegion as string
      const view = (state.el.closest('[data-section-view]') as HTMLElement).dataset.sectionView as string
      void relaid(ctx, board, region, (stored, below) => {
        const shown = withShown(stored, below, region, view, state.value !== 'off')
        return state.value === 'off' ? shown : withFolded(shown, below, region, view, state.value === 'folded')
      })
    }),
)

export const screen = sectionView(
  async ({ ctx, board }) => {
    const { renderer, layout } = await laidOut(ctx, board)
    const groups = screenGroups(regionsOf(board, renderer), layout)
    return groups.length ? section('Buttons on screen', BROWSER, screenBody(groups)) : ''
  },
  (host, d) =>
    host.addEventListener('valuechange', (e) => {
      const on = chosen(e, 'data-on-screen')
      if (!on) return
      const region = (on.el.closest('[data-screen-region]') as HTMLElement).dataset.screenRegion as string
      void relaid(d().ctx, d().board, region, (stored, below) => withOnScreen(stored, below, region, on.value === 'on'))
    }),
)

/** Where an extension's setting is kept: the config, read by every screen of the tower. */
const TOWER = 'the tower, every screen'

/**
 * The extensions' settings marked for the tab this view is on (`x-settings`): a section per extension offering any,
 * headed by its title, each control holding the system's value and writing it to the config; a floor that sets the key
 * of its own says so under it, changed in the config, not here. A field's text is checked against its property before
 * it is written, and a refusal said under it.
 */
export const extensions: Mount = async (host, { tower, board: first, subject, kit }) => {
  const tab = (subject.value as { tab: SettingsTab }).tab
  let board = first
  let config = await tower.get('config')
  let held = ''
  const why: Record<string, Record<string, string>> = {}
  const offering = () => board.extensions.filter((e) => e.state === 'started' && e.offeredSettings?.some((s) => s.tab === tab))
  const paint = () => {
    const html = offering()
      .map((e) => {
        const offered = (e.offeredSettings ?? []).filter((s) => s.tab === tab)
        return section(esc(e.title), TOWER, settingsFormHtml(e.id, offered, (e.settings ?? {}) as Record<string, unknown>, floorSets(config, e.id), why[e.id]))
      })
      .join('')
    keepingTyped(host, () => morphPanel(host, html))
  }
  const settingOf = (el: Element) => {
    const row = el.closest<HTMLElement>('[data-setting-row]')!
    const id = row.dataset.extension!
    const setting = board.extensions.find((e) => e.id === id)!.offeredSettings!.find((s) => s.key === row.dataset.settingRow)!
    return { id, setting }
  }
  const write = async (id: string, key: string, edit: ReturnType<typeof settingWrite> | ReturnType<typeof settingUnset>) => {
    if (!edit) return paint()
    try {
      await tower.call(edit.verb, edit.body)
    } catch (err) {
      kit.toast(`${id}'s ${key} kept its value: ${(err as Error).message}`)
    }
    config = await tower.get('config')
    paint()
  }
  host.addEventListener('valuechange', (e) => {
    const choice = chosen(e, 'data-setting')
    if (!choice) return
    const { id, setting } = settingOf(choice.el)
    void write(id, setting.key, settingWrite(config, id, setting.key, JSON.parse(choice.value)))
  })
  host.addEventListener('change', async (e) => {
    const field = (e.target as Element).closest<HTMLInputElement>('input[data-setting]')
    if (!field) return
    const { id, setting } = settingOf(field)
    const checked = await checkedSetting(setting, field.value)
    why[id] = { ...why[id] }
    if (checked.t === 'refused') return ((why[id][setting.key] = checked.why), paint())
    delete why[id][setting.key]
    void write(id, setting.key, checked.t === 'set' ? settingWrite(config, id, setting.key, checked.value) : settingUnset(config, id, setting.key))
  })
  paint()
  return {
    async update(next) {
      board = next
      const now = JSON.stringify(offering().map((e) => [e.settings, e.floorSettings]))
      if (now !== held) ((held = now), (config = await tower.get('config')))
      paint()
    },
    close() {},
  }
}
