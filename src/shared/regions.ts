import type { Add, ExtensionView, Manifest } from './extensions.ts'

/**
 * Where a renderer draws what extensions contribute (decision `renderers-in-config`): its regions, each named by a
 * subject kind and a place (`card.head`), declared in `renderer.json` at its root and served in `GET /renderers`.
 * `landing` says, for an extension, which renderers' regions draw each of its commands and contributions.
 */

/** A region's id: a subject kind and a place, `card.head`, `item.*.row`, `reviews.thread.head`. */
export const REGION_ID = /^[a-z][a-z0-9-]*(\.([a-z][a-z0-9-]*|\*))*\.[a-z][a-z0-9-]*$/

/** What a region draws: actions split into those calling a verb and those running a client command, and the other contributions. */
export const HOLDS = ['verbs', 'commands', 'badges', 'lines', 'marks', 'tidy', 'asks', 'views', 'title', 'hue'] as const
/** What a region can hold. */
export type Hold = (typeof HOLDS)[number]

/**
 * The room a view gets in a region that holds views. `list` (@since 2.32): a block in a stack of blocks, the width of
 * the region, a few rows high and scrolling past that, where `row` is one line. `side` (@since 2.114): a sidebar
 * column, the window's height beside the main pane and a sidebar's width, scrolling inside itself: what a rail entry
 * draws while it is open, listing the places it opens in the main pane. `glance` (@since 2.%NEXT:tower%): a block of a
 * height the region sets, where the view shows the top of its subject, cut at the block's foot, as a picture with
 * nothing in it to press, pick or read about: what is being discussed, at the top of its discussion.
 */
export const SCALES = ['chip', 'row', 'cell', 'pane', 'dialog', 'list', 'side', 'glance'] as const
/** The room a view is drawn in, from a `chip` to a `pane`. */
export type Scale = (typeof SCALES)[number]

/** What a renderer lends the views it hosts. */
export const KIT_MEMBERS = ['terminal', 'region', 'run', 'display', 'displays', 'go', 'bus', 'toast', 'notice', 'confirm', 'href', 'showing', 'location', 'spawn', 'now', 'menuArea', 'menuButton', 'close'] as const
/** A member of the kit a renderer lends the views it hosts. */
export type KitMember = (typeof KIT_MEMBERS)[number]

/**
 * How a region reaches what doesn't fit in it (decision `region-overflow`): `menu`, what doesn't fit in the room behind
 * a menu; `count`, a fixed number in place and the rest counted, reached where the subject opens; `wrap`, everything,
 * the region growing; `scroll`, a strip with a visible edge that keeps the open item in view. @since 1.138
 */
export const OVERFLOWS = ['menu', 'count', 'wrap', 'scroll'] as const
/** A form a full region is drawn in: the rest behind a menu, a count, wrapped, or scrolled. */
export type Overflow = (typeof OVERFLOWS)[number]

/**
 * A place a renderer draws for subjects of one kind. `id`: `<subject kind>.<place>`; `subject`: the kind, `item.*`
 * for every collection's items; `scale` and `arity` matter to one that holds views, `one` at a time, several as
 * `tabs`, `all` (@since 2.32): every view offered, each drawn, in the layout's `order`, less its `hidden`
 * (`sectionViews`), or `toolbar` (@since 2.49): every view offered and every command it holds as a button in a
 * toolbar, a view mounted in the toolbar's place once its button is pressed; `description`: where it is on screen, in
 * words.
 */
export type Region = {
  id: string
  subject: string
  holds: Hold[]
  scale?: Scale
  arity?: 'one' | 'tabs' | 'all' | 'toolbar'
  /** A heading for this place. @since 2.156 */
  short?: string
  /** The region opens views on any subject by display. @since 2.156 */
  anySubject?: boolean
  /** Other surfaces the renderer draws here. @since 2.156 */
  presents?: ('spawn' | 'palette' | 'themes' | 'renderers' | 'screen')[]
  description?: string
  /**
   * The overflow forms the renderer draws this region in, its default first. Absent: it offers no choice, and a
   * layout's `overflow`, budgets and pins for it are refused. @since 1.138
   */
  overflows?: Overflow[]
  /**
   * What the viewer calls the buttons drawn here when they choose to keep them on screen or in the menu only
   * (`LayoutEntry.onScreen`): "Extensions on a worker's head". A region with no label offers no such choice. A region
   * that holds nothing draws the renderer's own buttons alone, and is declared so its label can offer the choice.
   * @since 2.25
   */
  label?: string
  /**
   * The region this one's views open in: it draws each view it offers as an entry, and pressing one mounts the view
   * there (`board.nav` opens in `board.main`). Only on a region of arity `all` that holds views. @since 2.35
   */
  opens?: string
  /**
   * Offers only the views that ask for it by name in their `optsInto`: a place too narrow for every view that could
   * draw there, such as the sidebar's entries, which a view joins by asking. @since 2.35
   */
  optIn?: boolean
}

/**
 * How one region is arranged: `order` the views first, in this order; `hidden` those not offered there; `open` the tab
 * a tabs region opens on; `options` each view's own settings there.
 */
export type LayoutEntry = {
  order?: string[]
  /** What is not offered there: views, and since 1.138 actions (`actionId`) and an extension's lines (`lineId`). */
  hidden?: string[]
  open?: { view: string; subject?: string }
  options?: Record<string, Record<string, unknown>>
  /**
   * Drawn first, in this order, and drawn while there is room whatever the budgets: actions and lines by id, and since
   * 2.35 views, in a region that opens its views elsewhere. @since 1.138
   */
  pinned?: string[]
  /** The ids a lower layer pins that this layer drops: the viewer unpinning a pin the config made. @since 1.138 */
  unpinned?: string[]
  /** The form the region is drawn in, one of its `overflows`. @since 1.138 */
  overflow?: Overflow
  /**
   * How many lines are drawn in place: at most this many under `menu`, exactly this many under `count`, pins aside.
   * A worker's head draws its lines in a row of their own, so there `lines` is that row's, not the fill's. @since 1.138
   */
  lines?: number
  /** How many badges are drawn in place, as `lines`; 0 under `menu` draws only the pinned. @since 1.138 */
  badges?: number
  /** How many actions are drawn in place, as `badges`. @since 1.138 */
  actions?: number
  /** In a region that opens its views elsewhere (`Region.opens`), how many of its entries are drawn in place, as `badges`. @since 2.35 */
  views?: number
  /**
   * `false`: the region's buttons are in the menu only. It draws what is pinned of the actions and lines extensions
   * add, and their badges, which are information, whatever its form, and a region of the renderer's own buttons draws none; the subject's menu and the palette still
   * reach every one. Unset or `true`, on screen. Offered only where the region has a `label`. @since 2.25
   */
  onScreen?: boolean
  /**
   * In a region of arity `all`: the views drawn folded, to their heading and tally. The highest layer's that sets it,
   * whole, as `order`. @since 2.32
   */
  folded?: string[]
}

/**
 * An arrangement of a renderer's regions, by region id. A renderer's own (its `renderer.json`), the config's and the
 * viewer's are laid one over the other by `layoutOf`.
 */
export type Layout = Record<string, LayoutEntry>

/** What an extension's manifest lays out in the regions it declares: the user's keys (pins, form, budgets) are not among them. */
export type ExtensionLayoutEntry = Pick<LayoutEntry, 'order' | 'hidden' | 'options'>

/** The keys of a layout entry that are the user's alone: a manifest's layout never gives them. */
export const USER_LAYOUT_KEYS = ['pinned', 'unpinned', 'overflow', 'lines', 'badges', 'actions', 'views', 'onScreen', 'folded'] as const satisfies readonly (keyof LayoutEntry)[]

/** The budget keys, each counting one hold. */
export const BUDGETS = { lines: ['lines'], badges: ['badges'], actions: ['verbs', 'commands'], views: ['views'] } as const satisfies Record<string, readonly Hold[]>

/**
 * The form `region` is drawn in under `entry`: the layout's when the region offers it, else its default. The default
 * stands in for a viewer's choice the renderer no longer offers; a config's that it doesn't is a problem the checks say.
 */
export const overflowOf = (region: Region & { overflows: Overflow[] }, entry: LayoutEntry | undefined): Overflow =>
  entry?.overflow && region.overflows.includes(entry.overflow) ? entry.overflow : region.overflows[0]

/** Whether a region's buttons are on screen under `entry` (`LayoutEntry.onScreen`). @since 2.25 */
export const isOnScreen = (entry: LayoutEntry | undefined): boolean => entry?.onScreen !== false

/**
 * The entry a region is drawn by: in the menu only, its `lines` and `actions` budgets are 0, so of those only what is
 * pinned is drawn, in any form. Its badges are information, not buttons, and stay. @since 2.25
 */
export const drawnEntry = (entry: LayoutEntry | undefined): LayoutEntry | undefined => (isOnScreen(entry) ? entry : { ...entry, lines: 0, actions: 0 })

/** A problem of a renderer's layout in the config, at its key, as `tower config check` says it and `GET /renderers` serves it. @since 1.138 */
export type LayoutProblem = { level: 'fail' | 'warn'; key: string; problem: string }

/** The regions each renderer declares, by id: what no extension lays out. */
export type RendererRegions = { name: string; regions: string[] }[]

/**
 * What a renderer's `renderer.json` declares: its regions, its kit, the chords it keeps for itself, its default layout,
 * and `themeSample`, a module in its root exporting `sample()`: the html of its own parts a theme's preview draws, and
 * the class its body takes for them to draw (`{ html, bodyClass }`, @since 2.39); `themesOf`, the renderer whose themes it
 * draws in, picked as that renderer's are, in place of its own (@since 2.54); `listed: false`, left out of the lists of
 * renderers drawn to the user, for one that is only opened on a subject (@since 2.55), which an extension's manifest can
 * also say of the renderer it contributes (@since 2.87); `madeFor`, the kind of screen it is sized for, where the tower
 * page offers it (@since 2.86); `title`, what that offer and the rail call it, its name when left out (@since 2.86);
 * `icon`, its glyph on the rail: one of the core's icons by name, or an SVG below its root, drawn as a mask in the ink
 * around it (@since 2.115).
 */
export type Declared = { regions: Region[]; kit: KitMember[]; keeps: string[]; layout: Layout; themeSample?: string; themesOf?: string; listed?: boolean; madeFor?: MadeFor; title?: string; icon?: string }

/** The kinds of screen a renderer can say it is made for: `phone`, narrow and touched. @since 2.86 */
export const MADE_FOR = ['phone'] as const
export type MadeFor = (typeof MADE_FOR)[number]

/** Where the `tower` command draws contributions, served in `/schema` as `cli.regions`. */
export const CLI_REGIONS: Region[] = [
  { id: 'card.whoami', subject: 'card', holds: ['lines'], description: 'under the worker in `tower whoami`' },
  { id: 'card.agents', subject: 'card', holds: ['title'], description: 'after the callsign in `tower agents` and `tower whoami`, whole' },
]

/**
 * Something that draws contributions, by name: a renderer, or the `tower` command. `regions` is absent when it declares
 * none, `why` saying why when it is known; `kit`, what it lends the views it hosts; `layout`, its own and the config's
 * (since 1.138), which picks each region's form and budgets.
 */
export type Drawer = { name: string; renderers?: readonly { name: string; madeFor?: MadeFor; listed?: boolean }[]; regions?: Region[]; why?: string; kit?: readonly KitMember[]; layout?: Layout }

/** A region's form as a layout leaves it, and the budget it gives what lands there, when it gives one. @since 1.138 */
export type RegionForm = { overflow: Overflow; budget?: number }

/**
 * One of an extension's commands or contributions and where it lands: `what` names it, `hold` is what a region must
 * hold to draw it, `on` the subject kinds it is offered on (empty for a command with none, which a palette runs), and
 * `at` each drawer's regions that draw it, `undefined` for a drawer that declares none (with its `why`), and `palette`
 * for a command with no `on` where the drawer runs commands: a renderer whose regions hold commands lists them in its
 * palette. `pin`, the id the layout pins it by, when one id does; `forms`, the form of each of a drawer's regions that
 * offers forms (since 1.138).
 */
export type Landing = {
  what: string
  hold: Hold
  on: string[]
  pin?: string
  at: { drawer: string; regions: string[] | undefined; why?: string; palette?: true; forms?: Record<string, RegionForm> }[]
}

/**
 * Whether a region for subjects of `region` draws one of `kind`: the same kind, `item.*` against any collection's items,
 * or a `collection` region against one collection (`collection.<id>`).
 */
const forKind = (region: string, kind: string) =>
  region === kind ||
  (region === 'item.*' && kind.startsWith('item.')) ||
  (kind === 'item.*' && region.startsWith('item.')) ||
  (region === 'collection' && kind.startsWith('collection.'))

/**
 * An ask is listed by the floor or the board its subject belongs to. One folded on the board may be about anything, so
 * any region holding asks draws it; one folded on another kind is about that floor's things, so the board's don't.
 */
const drawsAsk = (region: Region, on: string[]) => on.includes('board') || region.subject !== 'board'

const draws = (region: Region, hold: Hold, on: string[]) =>
  region.holds.includes(hold) && (hold === 'asks' ? drawsAsk(region, on) : on.some((kind) => forKind(region.subject, kind)))

/** The budget key that counts `hold`, when one does. */
const budgetOf = (hold: Hold) => (Object.keys(BUDGETS) as (keyof typeof BUDGETS)[]).find((key) => (BUDGETS[key] as readonly Hold[]).includes(hold))

/** The form of each of `regions` that offers forms, under `layout`, and the budget it gives `hold`. */
const formsOf = (regions: Region[], hold: Hold, layout: Layout | undefined): Record<string, RegionForm> | undefined => {
  const offering = regions.filter((r): r is Region & { overflows: Overflow[] } => !!r.overflows?.length)
  const key = budgetOf(hold)
  return offering.length
    ? Object.fromEntries(offering.map((r) => [r.id, { overflow: overflowOf(r, layout?.[r.id]), ...(key && layout?.[r.id]?.[key] !== undefined && { budget: layout[r.id]![key] }) }]))
    : undefined
}

/**
 * Whether the region `id` leaves out what opted out of it (`optsOut`): unless the drawer's layout orders or pins it
 * there, as `layoutOf` un-hides it.
 */
const leavesOut = (id: string, layout: Layout | undefined, what: string, optsOut: string[] = []): boolean =>
  optsOut.includes(id) && !layout?.[id]?.order?.includes(what) && !layout?.[id]?.pinned?.includes(what)

/** Whether a region lets in what names `optsInto`: one declared opt-in (`optIn`) only what names it there. */
const letsIn = (region: Region, optsInto: string[] | undefined): boolean => !region.optIn || !!optsInto?.includes(region.id)

const landed = (drawers: Drawer[], what: string, hold: Hold, on: string[], pin?: string, optsOut?: string[], optsInto?: string[]): Landing => ({
  what,
  hold,
  on,
  ...(pin && { pin }),
  at: drawers.map((d) => {
    const regions = d.regions?.filter((r) => draws(r, hold, on) && letsIn(r, optsInto) && !leavesOut(r.id, d.layout, what, optsOut))
    const forms = regions && formsOf(regions, hold, d.layout)
    return {
      drawer: d.name,
      regions: regions?.map((r) => r.id),
      ...(!d.regions && d.why && { why: d.why }),
      ...(hold === 'commands' && !on.length && d.regions?.some((r) => r.holds.includes('commands')) && { palette: true as const }),
      ...(forms && { forms }),
    }
  }),
})

/**
 * Where a view lands: in each region holding views of a kind it is on, at a scale it draws, that it asks for when the
 * region is opt-in and doesn't opt out of, of a drawer lending all it needs; with the form of each that draws its views
 * as entries.
 */
const viewLanded = (drawers: Drawer[], what: string, view: { on: string[]; scales: Scale[]; needs?: KitMember[]; optsInto?: string[]; optsOut?: string[] }): Landing => ({
  what,
  hold: 'views',
  on: view.on,
  pin: what,
  at: drawers.map((d) => {
    const lacks = (view.needs ?? []).filter((m) => !d.kit?.includes(m))
    const regions = d.regions?.filter((r) => draws(r, 'views', view.on) && (!r.scale || view.scales.includes(r.scale)) && letsIn(r, view.optsInto) && !leavesOut(r.id, d.layout, what, view.optsOut))
    const forms = regions && !lacks.length && formsOf(regions.filter((r) => r.opens), 'views', d.layout)
    return {
      drawer: d.name,
      regions: regions && (lacks.length ? [] : regions.map((r) => r.id)),
      ...(!d.regions && d.why && { why: d.why }),
      ...(d.regions && lacks.length && regions?.length && { why: `lends no ${lacks.join(', ')}` }),
      ...(forms && { forms }),
    }
  }),
})

type FoldDecl = NonNullable<Manifest['folds']>[string]

/** What a fold contributes beside its part: what it adds with code and what it projects from its facts. @since 1.138 */
export const foldAdds = (fold: FoldDecl | undefined): Add[] => [...new Set([...(fold?.adds ?? []), ...(Object.keys(fold?.project ?? {}) as Add[])])]

/** Whether `manifest`'s fold on `kind` contributes lines, added or projected. @since 1.138 */
export const addsLinesOn = (manifest: Pick<Manifest, 'folds'>, kind: string): boolean => foldAdds(manifest.folds?.[kind]).includes('lines')

/**
 * Where each of an extension's commands, views and fold contributions lands, per drawer: a command in regions holding
 * commands on its `on`; a fold's actions in those holding verbs, and commands too when it declares any; its badges,
 * lines and tidy in those holding them on its kind, a region declared opt-in only when its `optsInto` names it; its asks wherever asks are held. Slots go to the slot loop, which
 * no region draws.
 */
export const landing = (drawers: Drawer[], extension: Pick<Manifest, 'folds' | 'commands' | 'views'> & { cap: string }): Landing[] => [
  ...Object.entries(extension.commands ?? {}).map(([name, c]) => landed(drawers, `${extension.cap}/${name}`, 'commands', c.on ?? [], `${extension.cap}/${name}`, c.optsOut)),
  ...Object.entries(extension.views ?? {}).map(([name, v]) => viewLanded(drawers, `${extension.cap}/${name}`, v)),
  ...Object.entries(extension.folds ?? {}).flatMap(([kind, fold]) =>
    foldAdds(fold).flatMap((add): Landing[] => {
      const what = `${extension.cap} ${add}`
      if (add === 'slots') return []
      if (add === 'actions') return [landed(drawers, what, 'verbs', [kind]), ...(extension.commands ? [landed(drawers, what, 'commands', [kind])] : [])]
      return [landed(drawers, what, add, [kind], add === 'lines' ? extension.cap : undefined, undefined, fold?.optsInto)]
    }),
  ),
]

/** How a region's form treats what lands there, in words; nothing for `wrap`, which draws it all, a title, drawn whole or cut with its tip, or a hue, one per card. */
const formWords = (l: Landing, drawer: string, region: string, form: RegionForm): string | undefined => {
  const key = budgetOf(l.hold)
  if (form.overflow === 'wrap' || l.hold === 'title' || l.hold === 'hue') return undefined
  if (form.overflow === 'scroll') return 'scroll'
  if (form.overflow === 'count') return `count: ${form.budget ?? 0}`
  if (form.budget !== undefined && key) return `menu: ${form.budget} in place; more with ${region}.${key}`
  const pin = l.pin ? `; pin it with renderers.${drawer}.layout ${region}.pinned "${l.pin}"` : l.hold === 'verbs' ? `; pin each with renderers.${drawer}.layout ${region}.pinned` : ''
  return `menu: in ⋯ when there's no room${pin}`
}

/** A region a landing goes to, with its form in words when it isn't `wrap`. */
const regionWords = (l: Landing, drawer: string, region: string, forms: Record<string, RegionForm> | undefined): string => {
  const words = forms?.[region] && formWords(l, drawer, region, forms[region])
  return words ? `${region} (${words})` : region
}

/**
 * Where one landing goes, in a line, with how each region's form treats it: `stress/a3 on card (commands): page
 * card.head (menu: in ⋯ when there's no room; pin it with renderers.page.layout card.head.pinned "stress/a3");
 * tower3d: no region holds commands`.
 */
export const landingLine = (l: Landing): string => {
  const at = l.at.map(({ drawer, regions, why, palette, forms }) =>
    regions === undefined
      ? `${drawer}: ${why ?? 'declares no regions'}`
      : palette
        ? `${drawer} its palette`
        : regions.length
          ? `${drawer} ${regions.map((r) => regionWords(l, drawer, r, forms)).join(', ')}`
          : `${drawer}: ${why ?? `no region holds ${l.hold}`}`,
  )
  return `${l.what} ${l.on.length ? `on ${l.on.join(', ')}` : 'on no subject, run from a palette'} (${l.hold}): ${at.join('; ')}`
}

/** Whether a region can mount a view, independent of the subject currently open there. */
export const fitsRegion = (v: Pick<ExtensionView['views'][number], 'scales' | 'needs' | 'optsInto' | 'regions'>, region: Region, kit: readonly KitMember[]) =>
  (!region.scale || v.scales.includes(region.scale)) &&
  (v.needs ?? []).every((m) => (kit as readonly string[]).includes(m)) &&
  (!region.optIn || !!v.optsInto?.includes(region.id)) &&
  !v.regions?.includes(region.id)

/** The contributions a renderer can show, grouped by region before a subject is selected. @since 2.156 */
export const placements = (drawer: Drawer, e: Omit<ExtensionView, 'state' | 'problems' | 'bundled'>) => {
  const regions = [...(drawer.regions ?? []), ...e.regions]
  const hosts = (r: Region, v: ExtensionView['views'][number]) =>
    r.holds.includes('views') && fitsRegion(v, r, drawer.kit ?? []) && !leavesOut(r.id, drawer.layout, v.id, v.optsOut) &&
    !drawer.layout?.[r.id]?.hidden?.includes(v.id)
  return regions.flatMap((region) => {
    const { id, presents } = region
    const visible = (name: string, out?: string[]) => !leavesOut(id, drawer.layout, name, out) && !drawer.layout?.[id]?.hidden?.includes(name)
    const views = e.views.filter((v) => hosts(region, v) && (draws(region, 'views', v.on) ||
      (region.anySubject && !regions.some((r) => !r.anySubject && r.scale === region.scale && draws(r, 'views', v.on) && hosts(r, v)))))
    const commands = e.commands.filter((c) => (c.on?.length ? draws(region, 'commands', c.on) : presents?.includes('palette')) &&
      visible(`${e.provides}/${c.name}`, c.optsOut))
    const additions = Object.entries(e.adds ?? {}).flatMap(([kind, parts]) =>
      parts.filter((add) => add === 'actions' ? draws(region, 'verbs', [kind]) || (e.commands.length && draws(region, 'commands', [kind])) :
        add !== 'slots' && draws(region, add, [kind])))
    const adds = [...new Set(additions)]
    const settings = (e.offeredSettings ?? []).filter((s) => id === `settings.${s.tab}`)
    const fields = presents?.includes('spawn') ? e.spawn?.fields ?? [] : []
    const themes = presents?.includes('themes') ? Object.entries(e.themes?.[drawer.name] ?? {}) : []
    const renderers = (e.renderers ?? []).filter((name) => {
      const target = drawer.renderers?.find((r) => r.name === name)
      return name !== drawer.name && target?.listed !== false && presents?.includes(target?.madeFor ? 'screen' : 'renderers')
    })
    return views.length || commands.length || adds.length || settings.length || fields.length || themes.length || renderers.length
      ? [{ region, views, commands, adds, settings, fields, themes, renderers }] : []
  })
}
