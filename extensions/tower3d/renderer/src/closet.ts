import json from '../wardrobe.json'
import { problems, type Catalogue, type Wardrobe } from './wardrobe.ts'

/** The wardrobe workers are dressed from (extensions/tower3d/renderer/wardrobe.json), embedded by the build. A JSON import types its tuples as arrays, so it is cast: the tests parse the file against its schema (test/wardrobe.test.ts). */
export const WARDROBE = json as unknown as Wardrobe

/** Throws every name the wardrobe holds that the catalogue has no part for, and every fit it cannot apply. */
export function checkWardrobe(c: Catalogue) {
  const wrong = problems(WARDROBE, c)
  if (wrong.length) throw new Error(`extensions/tower3d/renderer/wardrobe.json:\n${wrong.map((p) => `  ${p}`).join('\n')}`)
}
