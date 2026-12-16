import json from '../wardrobe.json'
import { parseWardrobe, problems, type Catalogue } from './wardrobe.ts'

/** The wardrobe workers are dressed from (extensions/tower3d/renderer/wardrobe.json), embedded by the build and checked as it loads. */
export const WARDROBE = parseWardrobe(json, 'extensions/tower3d/renderer/wardrobe.json')

/** Throws every name the wardrobe holds that the catalogue has no part for, and every fit it cannot apply. */
export function checkWardrobe(c: Catalogue) {
  const wrong = problems(WARDROBE, c)
  if (wrong.length) throw new Error(`extensions/tower3d/renderer/wardrobe.json:\n${wrong.map((p) => `  ${p}`).join('\n')}`)
}
