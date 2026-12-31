/** The library's `/lib/view.js`: a view's types and chrome, the host that mounts views, the clipboard, panels drawn and kept, controls pressed, files and items, picking a floor, attaching files to a field, icons, highlighted code. */
export {
  /** @provisional */ composerTools,
  /** @provisional */ inTurns,
  /** @provisional */ insertPlace,
  /** @provisional */ keptWith,
  /** @provisional */ wordsAt,
} from '../shared/draft-insert.ts'
export type {
  /** @provisional */ InsertPlace,
  /** @provisional */ OpenComposer,
} from '../shared/draft-insert.ts'
export {
  clearCopyStatus,
  copyTelling,
  copyText,
  copyWithStatus,
} from '../shared/clipboard.ts'
export {
  chooseSnooze,
} from '../shared/snooze-menu.ts'
export type {
  SnoozeMenu,
} from '../shared/snooze-menu.ts'
export {
  fileButtonsHtml,
  fileCall,
  fileSpansHtml,
} from '../shared/file-acts.ts'
export {
  /** @provisional */ highlightCss,
  highlightLines,
} from '../shared/highlight.ts'
export {
  drawnHue,
  drawnHueText,
  huedTextHtml,
  hueProperties,
  hueStyle,
  NO_HUE,
  swatchHtml,
} from '../shared/hue-drawn.ts'
export type {
  HueProperty,
} from '../shared/hue-drawn.ts'
export {
  GIST_ICON,
  ICON,
  originIcon,
  runtimeIcon,
  SHELF_ICON,
  withIcons,
} from '../shared/icons.ts'
export type {
  IconName,
} from '../shared/icons.ts'
export {
  attachHtml,
  base64Of,
  typeAtCaret,
  uploadAll,
  uploadRefusal,
  wireAttach,
} from '../shared/uploads.ts'
export type {
  Upload,
} from '../shared/uploads.ts'
export {
  allFloorsRow,
  floorPickCss,
  floorPickHtml,
  floorRows,
  floorSheet,
} from '../shared/floor-picker.ts'
export {
  byMonth,
  dateInName,
  itemGroupsHtml,
  mountItemList,
  rowsMatching,
} from '../shared/item-list.ts'
export { itemListCss } from '../shared/design.ts'
export type {
  ListRow,
  MonthGroup,
} from '../shared/item-list.ts'
export {
  collectionTrayHtml,
  deletable,
  deleteAsk,
  foldTrayHtml,
  itemFile,
  /** @provisional */ itemKind,
  itemPath,
  itemsCss,
  /** @provisional */ itemTextHtml,
  keptFile,
  keptFolder,
  keptOf,
  keptTitles,
  /** @provisional */ keptTrayTitles,
  mountKeptTray,
  openItemOf,
  pressTrayHtml,
  /** @provisional */ readsText,
  traysInOrder,
} from '../shared/items.ts'
export {
  failedHtml,
  settledHtml,
} from '../shared/panel-html.ts'
export {
  drawPanel,
  keepingFocus,
  /** @provisional */ keepShownTabs,
  /** @provisional */ morphPanel,
  writeSince,
} from '../shared/panel-kit.ts'
export {
  /** @provisional */ badgeCss,
  extensionProblemsCss,
  panelsCss,
} from '../shared/panels-css.ts'
export {
  pressOf,
  pressing,
  pressingAs,
} from '../shared/press.ts'
export type {
  Press,
} from '../shared/press.ts'
export {
  actsHtml,
  closeHtml,
  componentsLayer,
  keyedTip,
  PANE_FIT,
  paintOnce,
  rendererLayer,
  viewCss,
  sayAnswering,
  viewLayer,
} from '../shared/view-parts.ts'
export type {
  ViewAct,
} from '../shared/view-parts.ts'
export {
  passageKey,
  viewHost,
} from '../shared/view-host.ts'
export type {
  /** @provisional */ Found,
} from '../shared/view-marks.ts'
export {
  pageSource,
  pickPassages,
  sourceLinesIn,
} from '../shared/view-passages.ts'
export type {
  Picked,
} from '../shared/view-passages.ts'
export type {
  SourceLines,
} from '../shared/source-lines.ts'
export type {
  Hosted,
  HostDeps,
  Placed,
  ViewHost,
} from '../shared/view-host.ts'
export type {
  /** @provisional */ Bus,
  CommandKit,
  DisplayOpts,
  Kit,
  /** @provisional */ Location,
  Mount,
  /** @provisional */ Mounted,
  /** @provisional */ Pane,
  /** @provisional */ Placing,
  RegionHandle,
  /** @provisional */ RegionOptions,
  Tab,
  TabWords,
  View,
  /** @provisional */ ViewCtx,
} from '../shared/views.ts'
export {
  /** @provisional */ claimDrawnLinks,
  /** @provisional */ copyLabel,
  /** @provisional */ linkReferences,
  /** @provisional */ linkSubjects,
  /** @provisional */ linksIn,
  /** @provisional */ messageReferences,
  /** @provisional */ referenceCss,
  /** @provisional */ referencedIn,
  /** @provisional */ sourcesHtml,
  /** @provisional */ subjectBadgeHtml,
  /** @provisional */ subjectLabelHtml,
  /** @provisional */ subjectLampHtml,
  /** @provisional */ labelledSubjects,
  /** @provisional */ threadHome,
} from '../shared/references.ts'
export type { DocumentLink, RefLinks } from '../shared/references.ts'
export { viewDialog } from '../shared/view-dialog.ts'
export { sendHome } from '../shared/send-home.ts'
export {
  /** @provisional */ contributionRegions,
  /** @provisional */ contributionsCss,
  /** @provisional */ drawCount,
  /** @provisional */ pinsForLines,
  /** @provisional */ FIT_MARGIN,
  /** @provisional */ isDrawn,
} from '../shared/contribution-regions.ts'
export type {
  /** @provisional */ ContributionsDeps,
  /** @provisional */ PlacedRegion,
} from '../shared/contribution-regions.ts'
export {
  /** @provisional */ gapBeside,
  /** @provisional */ lineWidth,
} from '../shared/fit.ts'
export {
  /** @provisional */ actionsHtml,
  /** @provisional */ iconButtonsHtml,
} from '../shared/action-region.ts'
export {
  /** @provisional */ badgesHtml,
} from '../shared/adds.ts'
export {
  /** @provisional */ tabRegions,
  /** @provisional */ tabRegionsCss,
} from '../shared/tab-regions.ts'
export type {
  /** @provisional */ PaneScope,
  /** @provisional */ TabRegionsDeps,
} from '../shared/tab-regions.ts'
