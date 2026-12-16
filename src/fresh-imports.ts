/**
 * Fresh imports of a folder's modules. Node keeps every module it loaded until the process ends: an ES module by its
 * URL, so it is loaded again only under another, `?v=<version>`, and a CommonJS one by its path, so it is loaded again
 * only once let go of. tsx loads as CommonJS every `.js` and `.ts` under no `"type": "module"`, whatever it is written
 * as, so a folder's graph can hold both. A resolve hook carries the version to every module imported inside the
 * folder, its `node_modules` aside, so a new version loads the folder's whole graph again, and what lies outside it
 * (the tower's own modules, packages) stays the one instance. Each old ES graph stays in memory until the process ends.
 */
import { realpathSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** Each version's folder, and each folder's latest version: folders as URLs ending in `/`. */
const folders = new Map<string, string>()
const latest = new Map<string, string>()

/** The CommonJS modules Node keeps, by path: one record for the whole process. */
const kept = createRequire(import.meta.url).cache

/** Whether `url` is of a module inside `folder`, its `node_modules` aside: the folder may itself stand in one, an extension installed as a package. */
const inside = (folder: string, url: string) => url.startsWith(folder) && !url.slice(folder.length - 1).includes('/node_modules/')

/** The version the importing module was loaded as: its URL's, or its folder's latest for a CommonJS one, whose URL carries none. */
const versionOf = (parent: string | undefined) => {
  if (!parent || !URL.canParse(parent)) return undefined
  return new URL(parent).searchParams.get('v') ?? [...latest].find(([folder]) => inside(folder, parent))?.[1]
}

registerHooks({
  resolve: (specifier, context, nextResolve) => {
    const resolved = nextResolve(specifier, context)
    const version = versionOf(context.parentURL)
    const folder = version === undefined ? undefined : folders.get(version)
    if (!folder || !inside(folder, resolved.url)) return resolved
    const url = new URL(resolved.url)
    url.searchParams.set('v', version!)
    return { ...resolved, url: url.href }
  },
})

/** `file` of `dir`, and every module it imports inside `dir`, loaded as `version`: a version not seen before loads them again. */
export const importFresh = (dir: string, file: string, version: string): Promise<Record<string, unknown>> => {
  // Node names a module by its real path, so a folder linked into place is known by the one the link names.
  const folder = pathToFileURL(`${realpathSync(dir)}${path.sep}`).href
  for (const at of Object.keys(kept)) if (inside(folder, pathToFileURL(at).href)) delete kept[at]
  folders.set(version, folder)
  latest.set(folder, version)
  return import(`${pathToFileURL(path.join(fileURLToPath(folder), file)).href}?v=${version}`)
}
