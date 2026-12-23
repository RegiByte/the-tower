/**
 * Pending version stamps. Between releases a tree stamps what it adds with a pending version, the major followed by
 * `.%NEXT:<name>%`, `<name>` being `tower` for the API or an extension's id: every pull request writes the same text,
 * so parallel ones merge, and the release step (`npm run tool:stamps -- release`) writes the number in its place. The
 * tower reads a pending stamp as that number where it reads a version (`API_VERSION`, a manifest, a `since`, what
 * `/schema` and `tower types` give out): the last release's minor plus one at the same major, or the major's `.0`, so
 * everything it serves is `<major>.<minor>` and an unreleased build already speaks the version its release will.
 */
import { RELEASED } from './released.ts'

/** Every pending stamp in a text: its major, and the name it versions. */
export const PENDING = /(?<![\d.])(0|[1-9]\d*)\.%NEXT:([a-z][a-z0-9-]*)%/g

/** Whether `version` is a pending stamp. */
export const isPending = (version: string): boolean => /^\d+\.%NEXT:[a-z][a-z0-9-]*%$/.test(version)

/** The number a pending stamp of `name` at `major` takes: the release's minor plus one, or `<major>.0` for a new major or name. */
export const nextOf = (name: string, major: number, released: Record<string, string>): string => {
  const last = released[name]
  if (last === undefined) return `${major}.0`
  const [rm, rn] = last.split('.').map(Number) as [number, number]
  if (major < rm) throw new Error(`a pending stamp of ${name} at major ${major}, below its release ${last}`)
  return major === rm ? `${major}.${rn + 1}` : `${major}.0`
}

/** A text's pending stamps read as the numbers the release after `released` gives them. */
export const stampsAfter =
  (released: Record<string, string>) =>
  (text: string): string =>
    text.replace(PENDING, (_, major: string, name: string) => nextOf(name, Number(major), released))

/** `text` with every pending stamp read as the number the next release gives it. */
export const readStamps = stampsAfter(RELEASED)
