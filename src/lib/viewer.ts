/** The library's `/lib/viewer.js`: what a viewer keeps, and their appearance. */
export {
  reducedMotion,
} from '../shared/prefs.ts'
export {
  /** @provisional */ seenMarker,
} from '../shared/seen-marker.ts'
export {
  readViewer,
  sawAll,
  seenOf,
  /** @provisional */ VIEWER_DEFAULT,
  VIEWER_KEYS,
} from '../shared/viewer.ts'
export {
  DISMISSED_KEY,
} from '../shared/waits.ts'
export type {
  DocColumn,
  DocSide,
  Viewer,
} from '../shared/viewer.ts'
