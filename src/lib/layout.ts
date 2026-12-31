/** The library's `/lib/layout.js`: regions, contributions ranked and fitted, views picked, locations and display. */
export {
  actionId,
  actionWords,
  addedActions,
  /** @provisional */ badgeGlyphOf,
  /** @provisional */ badgeHtml,
  /** @provisional */ badgeHtmlWith,
  badgesOf,
  /** @provisional */ exemptionsOf,
  /** @provisional */ glyphOf,
  glyphHtml,
  /** @provisional */ headRanked,
  /** @provisional */ isCommand,
  isFresh,
  /** @provisional */ lineId,
  /** @provisional */ marksOf,
  offeredIds,
  rankedActions,
  /** @provisional */ rankedBadges,
  /** @provisional */ optedBadges,
  rankedLines,
  /** @provisional */ rendererGlyphOf,
  viewGlyphOf,
} from '../shared/adds.ts'
export {
  actionRegion,
  addedButtonHtml,
  drawnActions,
  heldIn,
} from '../shared/action-region.ts'
export type { ActionRegionOf } from '../shared/action-region.ts'
export {
  fill,
} from '../shared/fill.ts'
export {
  shownTabHref,
} from '../shared/shown-tab.ts'
export {
  /** @provisional */ placements,
  /** @provisional */ overflowOf,
  /** @provisional */ isOnScreen,
  /** @provisional */ drawnEntry,
} from '../shared/regions.ts'
export {
  /** @provisional */ NO_KIT,
  runActionOn,
  runAdded,
  /** @provisional */ runCommandWith,
} from '../shared/run-command.ts'
export {
  /** @provisional */ busOf,
  declaredLayout,
  /** @provisional */ displayed,
  /** @provisional */ hashOf,
  layoutKey,
  layoutOf,
  /** @provisional */ locationOf,
  /** @provisional */ offeredIn,
  /** @provisional */ openable,
  openWithChoices,
  /** @provisional */ dialogLabel,
  /** @provisional */ ordered,
  /** @provisional */ paneShows,
  pickedFor,
  /** @provisional */ pickView,
  /** @provisional */ placedEntries,
  /** @provisional */ RENDERER_VIEW,
  /** @provisional */ rendererLocation,
  replacingView,
  /** @provisional */ sectionViews,
  /** @provisional */ shownOf,
  usableConfigLayout,
  /** @provisional */ viewOn,
  viewsOf,
} from '../shared/views.ts'
export type {
  OpenWith,
} from '../shared/views.ts'
export {
  /** @provisional */ RAIL_PLACES_KEY,
  /** @provisional */ RAIL_REGION,
  /** @provisional */ railCurrent,
  /** @provisional */ railEntries,
  /** @provisional */ railHome,
  /** @provisional */ railHost,
  /** @provisional */ railPlacesKey,
} from '../shared/rail.ts'
export type {
  /** @provisional */ RailEntry,
  /** @provisional */ RailPlaces,
} from '../shared/rail.ts'
export {
  /** @provisional */ layoutBelow,
  /** @provisional */ layoutWith,
  regionsOf,
  /** @provisional */ screenGroups,
  /** @provisional */ sectionChoices,
  /** @provisional */ sectionRegions,
  /** @provisional */ withFolded,
  /** @provisional */ withOnScreen,
  /** @provisional */ withShown,
} from '../shared/layout-choices.ts'
export type {
  /** @provisional */ Glyph,
  /** @provisional */ HeadItem,
  Ranked,
} from '../shared/adds.ts'
export type {
  Hold,
  /** @provisional */ KitMember,
  Layout,
  LayoutEntry,
  /** @provisional */ Overflow,
  /** @provisional */ Region,
  /** @provisional */ Scale,
} from '../shared/regions.ts'
