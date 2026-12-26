import type { BoxGuide, Guide, ModelGuide, Theme } from './scene.ts'

/**
 * What draws a scene's data without parsing it: the parsing and its schemas are in `scene.ts`, which Tower 3D's daily
 * bundle imports types from alone, so the schemas' library stays out of it.
 */

/** A theme laid over another: per pack, the atlas and the swaps `over` names win. */
export const layTheme = (under: Theme | undefined, over: Theme | undefined): Theme => ({
  atlas: { ...under?.atlas, ...over?.atlas },
  swaps: { ...under?.swaps, ...over?.swaps },
})
export const isBoxGuide = (g: Guide): g is BoxGuide => 'size' in g
export const isModelGuide = (g: Guide): g is ModelGuide => 'model' in g

/** A label's height when its document names none. */
export const LABEL_HEIGHT = 0.12
