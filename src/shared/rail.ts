import type { Board } from '../bridge/board.ts'
import type { Renderer } from './model.ts'
import type { KitMember, Layout, Region } from './regions.ts'
import { boardSubject } from './subjects.ts'
import { hashOf, type Location, offeredIn, RENDERER_VIEW, rendererLocation, type View, viewsOf } from './views.ts'

/**
 * The rail (decision `rail`): the column that picks what the sidebar and the main pane hold, derived from the board and
 * `GET /renderers` alone, so every renderer draws the same list (`<tower-rail>`). Its entries are Floors, the renderer's
 * own sidebar; each surface, a view at `side` scale on the board that asks for `board.rail`, drawn in the sidebar while
 * its entry is open, its places opening in the main pane; and each renderer listed to the user, framed over the sidebar
 * and the main pane. Which entry is open is read from the location, never stored.
 */

/** The region a renderer declares to host the rail (`railHost`). */
export const RAIL_REGION = 'board.rail'

/** The view whose `tab` export says the Floors entry's tally: who waits on the user. */
const FLOORS_TALLY = 'tower/waiting'

/**
 * An entry of the rail: `id` its key in the layout's `order` and `hidden` and in the places kept (`floors`, a surface's
 * view id, `renderer:<name>`); `tally`, the view whose `tab` export, on the board, says its badge.
 */
export type RailEntry =
  | { t: 'floors'; id: 'floors'; label: string; hint: string; tally?: View }
  | { t: 'surface'; id: string; label: string; hint: string; icon?: View['words']['icon']; view: View; home: string | undefined; tally: View }
  | { t: 'renderer'; id: string; label: string; hint: string; renderer: Renderer }

/** `GET /renderers`: the renderers served and the name `/` serves. */
type Served = { default: string; renderers: readonly Renderer[] }

/**
 * The renderer that hosts the rail drawn in renderer `here`: `here` itself when it declares `board.rail`, else the
 * default renderer when it does, else the first that does. A renderer that declares none carries the rail as a guest,
 * its links opening the host.
 */
export const railHost = ({ default: fallback, renderers }: Served, here: string): Renderer | undefined => {
  const hosts = renderers.filter((r) => r.regions?.some((g) => g.id === RAIL_REGION))
  return hosts.find((r) => r.name === here) ?? hosts.find((r) => r.name === fallback) ?? hosts[0]
}

/** The renderers on the rail: those listed to the user, made for any screen, but the host. */
const railRenderers = (renderers: readonly Renderer[], host: Renderer) =>
  renderers.filter((r) => r.name !== host.name && r.listed !== false && r.madeFor === undefined)

/** The first view of `view`'s extension that the host's main pane offers on the board: where its entry opens with no place kept. */
const homeOf = (view: View, offered: View[]) => offered.find((v) => v.cap === view.cap && v.id !== view.id)?.id

/**
 * The rail's entries in `host` (`railHost`), Floors first, then the surfaces and the renderers, in the layout's `order`
 * of `board.rail` less its `hidden` (the host's own layout, the config's and the viewer's, as `layoutOf` merged them).
 */
export const railEntries = (board: Board, renderers: readonly Renderer[], host: Renderer, layout: Layout): RailEntry[] => {
  const regions = host.regions ?? []
  const rail = regions.find((g) => g.id === RAIL_REGION) as Region
  const main = regions.find((g) => g.id === 'board.main')
  const kit = (host.kit ?? []) as readonly KitMember[]
  const views = viewsOf(board)
  const subject = boardSubject(board)
  const panes = main ? offeredIn(views, main, layout, kit, subject) : []
  const tally = views.find((v) => v.id === FLOORS_TALLY)
  const floors: RailEntry = { t: 'floors', id: 'floors', label: 'Floors', hint: 'every floor and who works on it', ...(tally && { tally }) }
  const surfaces = offeredIn(views, rail, layout, kit, subject).map(
    (v): RailEntry => ({ t: 'surface', id: v.id, label: v.words.label, hint: v.words.hint ?? '', ...(v.words.icon && { icon: v.words.icon }), view: v, home: homeOf(v, panes), tally: v }),
  )
  const framed = railRenderers(renderers, host).map(
    (r): RailEntry => ({ t: 'renderer', id: `renderer:${r.name}`, label: r.title ?? r.name, hint: r.available ? `${r.title ?? r.name}, framed here` : `not built: ${r.root}/${r.entry} doesn't exist`, renderer: r }),
  )
  const { order = [], hidden = [] } = layout[RAIL_REGION] ?? {}
  const rest = [...surfaces, ...framed].filter((e) => !hidden.includes(e.id))
  const rank = (e: RailEntry) => (order.includes(e.id) ? order.indexOf(e.id) : order.length)
  return [floors, ...rest.map((e, n) => ({ e, n })).sort((a, b) => rank(a.e) - rank(b.e) || a.n - b.n).map(({ e }) => e)]
}

/**
 * The entry a location of the host names: a renderer framed names its own, a view of a surface's extension names that
 * surface, anything else Floors.
 */
export const railCurrent = (entries: readonly RailEntry[], location: Location | undefined): string => {
  if (location?.view === RENDERER_VIEW && location.subject?.startsWith('renderer:')) return location.subject
  const cap = location?.view.slice(0, location.view.indexOf('/'))
  return entries.find((e) => e.t === 'surface' && e.view.cap === cap)?.id ?? 'floors'
}

/** The hash an entry opens at in the host when it keeps no place: the skyline, a surface's home, a renderer where it opens. */
export const railHome = (entry: RailEntry): string =>
  entry.t === 'floors' ? '' : entry.t === 'renderer' ? hashOf(rendererLocation(entry.renderer.name)) : entry.home ? hashOf({ view: entry.home, subject: 'board' }) : ''

/** Where `tower.store` keeps each entry's last place in the host `name`, a hash by entry id: view state, safe to lose. */
export const railPlacesKey = (name: string) => `rail.places.${name}`

/** @deprecated 2.116: read by nothing, since each host keeps its places apart: use `railPlacesKey(host)`. */
export const RAIL_PLACES_KEY = 'rail.places'

/** The places kept, by entry id. */
export type RailPlaces = Record<string, string>
