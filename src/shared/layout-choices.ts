import type { Board } from '../bridge/board.ts'
import type { Renderer } from './model.ts'
import { isOnScreen, type Layout, type LayoutEntry, type Region } from './regions.ts'
import type { ScreenGroup, SectionChoice } from './settings.ts'
import { subjectAt, type Subject } from './subjects.ts'
import { declaredLayout, layoutOf, offeredIn, ordered, usableConfigLayout, viewsOf } from './views.ts'

/**
 * The choices a viewer makes about how a renderer lays out its regions, read from data any page holds: the board, the
 * renderer as `GET /renderers` serves it, and the viewer's layer of its layout (`tower.store`'s `layoutKey`). Each
 * write returns that layer anew; the caller keeps it.
 */

/** Every region `renderer` draws: its own, then those of the started extensions. @since 2.47 */
export const regionsOf = (board: Board, renderer: Pick<Renderer, 'regions'>): Region[] => [
  ...(renderer.regions ?? []),
  ...board.extensions.filter((e) => e.state === 'started').flatMap((e) => e.regions),
]

/** The layers under the viewer's: the extensions' defaults, the renderer's own and the config's. @since 2.47 */
export const layoutBelow = (board: Board, renderer: Renderer): Layout => layoutOf(declaredLayout(board, renderer.layout ?? {}), usableConfigLayout(renderer), undefined)

/** The layout `renderer` draws by, the viewer's layer `stored` over the rest. @since 2.47 */
export const layoutWith = (board: Board, renderer: Renderer, stored: Layout | undefined): Layout =>
  layoutOf(declaredLayout(board, renderer.layout ?? {}), usableConfigLayout(renderer), stored)

/** Each region the renderer labels that isn't a stack of views, its buttons on screen or in the menu only (`LayoutEntry.onScreen`). @since 2.47 */
export const screenGroups = (regions: Region[], layout: Layout): ScreenGroup[] =>
  regions.flatMap((r) => (r.label && r.arity !== 'all' ? [{ region: r.id, label: r.label, on: isOnScreen(layout[r.id]) }] : []))

/**
 * The regions whose sections a viewer opens, folds or turns off: a labelled stack of views (arity `all`) drawn in place,
 * not one that asks views in by name (`optIn`) nor one whose entries open elsewhere (`opens`). The page's
 * `board.sections`. @since 2.47
 */
export const sectionRegions = (regions: Region[]): Region[] => regions.filter((r) => r.arity === 'all' && r.label && !r.optIn && !r.opens && r.holds.includes('views'))

/**
 * The sections `region` could draw on the board, the hidden ones included, each open, folded or off as `layout` says.
 * @since 2.47
 */
export const sectionChoices = (board: Board, renderer: Renderer, layout: Layout, region: Region): SectionChoice[] => {
  const unhidden = { ...layout, [region.id]: { ...layout[region.id], hidden: [] } }
  const on = subjectAt(board, 'board') as Subject
  return ordered(offeredIn(viewsOf(board), region, unhidden, renderer.kit ?? [], on), layout[region.id]?.order).map((v) => ({
    view: v.id,
    label: v.words.label,
    state: layout[region.id]?.hidden?.includes(v.id) ? 'off' : layout[region.id]?.folded?.includes(v.id) ? 'folded' : 'open',
  }))
}

/**
 * The viewer's layer with region `id`'s buttons on screen or in the menu only: the key dropped where the layers below
 * already say so. @since 2.47
 */
export const withOnScreen = (stored: Layout, below: LayoutEntry | undefined, id: string, on: boolean): Layout => {
  const { onScreen: _, ...rest } = stored[id] ?? {}
  return { ...stored, [id]: { ...rest, ...(on !== isOnScreen(below) && { onScreen: on }) } }
}

/**
 * The viewer's layer with view `view`'s section in region `id` folded to its heading, or open. Their `folded` replaces
 * the layers' below whole, so it is written whole, and dropped while it says what the layers below say. @since 2.47
 */
export const withFolded = (stored: Layout, below: LayoutEntry | undefined, id: string, view: string, on: boolean): Layout => {
  const under = below?.folded ?? []
  const { folded: was = under, ...rest } = stored[id] ?? {}
  const folded = [...was.filter((v) => v !== view), ...(on ? [view] : [])]
  const same = folded.length === under.length && folded.every((v) => under.includes(v))
  return { ...stored, [id]: { ...rest, ...(!same && { folded }) } }
}

/**
 * The viewer's layer with view `view` hidden from region `id`, or shown again. A view a layer below hides is shown by
 * naming it in their `order`, which un-hides it (`layoutOf`), after the views the region orders now. @since 2.47
 */
export const withShown = (stored: Layout, below: LayoutEntry | undefined, id: string, view: string, on: boolean): Layout => {
  const { hidden: was = [], order: orderWas, ...rest } = stored[id] ?? {}
  const hidden = [...was.filter((v) => v !== view), ...(on ? [] : [view])]
  const unhide = on && below?.hidden?.includes(view)
  const base = orderWas ?? below?.order ?? []
  const order = unhide && !base.includes(view) ? [...base, view] : orderWas
  return { ...stored, [id]: { ...rest, ...(hidden.length && { hidden }), ...(order && { order }) } }
}
