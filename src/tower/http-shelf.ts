import { existsSync, readFileSync } from 'node:fs'
import type http from 'node:http'
import path from 'node:path'
import { containedText, itemPath, itemsIn, itemVersion } from '../collections.ts'
import { ITEM_ID } from '../shared/api.ts'
import { shelfKind, shelfPage } from '../shared/shelf-words.ts'
import { inside } from '../inside.ts'
import { shelfItem, type CollectionItem, type Config, type Project, type ShelfEntry } from '../shared/model.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { tagOf } from '../shared/tags.ts'
import { headlineOf, titled, type Headline } from '../shared/titles.ts'
import { shelfFiles, shelfServes } from '../shelf.ts'
import { collectionItems, collectionOn, contributedTo, floorShelf } from '../bridge/stores.ts'
import type { ExtensionsResource } from './extensions.ts'
import type { ConfigResource } from './spine.ts'
import { FRESH, serveFile, fail, type ReadReply, json, failed, type WithConfig } from './http-replies.ts'

type Deps = {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  extensions: ExtensionsResource
  withConfig: WithConfig
  extensionDir: (cap: string) => string | undefined
}

export const shelfFilesOf = ({ paths, readConfig, extensions, withConfig, extensionDir }: Deps) => {
  /** A floor's shelf entry `n`: of the config's entries, then the extensions' on the floor. */
  const shelfEntry = (config: Config, projectId: string, n: number): ShelfEntry | undefined =>
    config.projects[projectId] && floorShelf(config, projectId, extensions.registry().stores)[n]

  function shelf(projectId: string, n: number, file: string | undefined): ReadReply {
    const config = readConfig()
    const project = config.projects[projectId]
    const entry = shelfEntry(config, projectId, n)
    if (!entry) return failed('not_found', `"${projectId}" has no shelf entry ${n}`)
    if (file === undefined) return json(shelfFiles(project, entry).filter((f) => !('message' in shelfFile(projectId, project, entry, f))))
    if (!shelfServes(project, entry, file)) return failed('not_found', `The shelf entry serves no "${file}"`)
    const found = shelfFile(projectId, project, entry, file)
    if ('message' in found) return failed('not_found', found.message)
    return { t: 'file', file: found.file }
  }

  /** Each file of shelf entry `n` as a list names it (`Headline`), in the entry's order, its name standing in for a title its text lacks. */
  function shelfTitles(projectId: string, n: number): ReadReply {
    const config = readConfig()
    const project = config.projects[projectId]
    const entry = shelfEntry(config, projectId, n)
    if (!entry) return failed('not_found', `"${projectId}" has no shelf entry ${n}`)
    return json(
      shelfFiles(project, entry).flatMap((name): Headline[] => {
        const found = shelfFile(projectId, project, entry, name)
        if ('message' in found || !existsSync(found.file)) return []
        const text = titled(name) ? readFileSync(found.file, 'utf8') : undefined
        return [headlineOf(name, 'item' in entry ? tagOf(name) : path.basename(name).replace(/\.[^.]+$/, ''), text, itemVersion(found.file))]
      }) satisfies Reads['titles/shelf/<project>/<n>'],
    )
  }

  /** A file an entry serves, on disk: under the hub, or an `item` entry's in its collection, which must hold it. */
  function shelfFile(projectId: string, project: Project, entry: ShelfEntry, file: string): { file: string } | { message: string } {
    if (!('item' in entry)) return { file: path.join(project.hub, file) }
    const { collection, id } = shelfItem(entry)
    if (!entry.item.includes('/') || !ITEM_ID.test(id)) return { message: `The shelf entry names "${entry.item}": an item is named "<collection>/<id>", the id its file name` }
    if (!isDeclared(projectId, collection)) return { message: `The shelf entry names "${entry.item}", and "${projectId}" keeps no collection "${collection}"` }
    const found = itemFile(projectId, collection, id)
    return found ? { file: found } : { message: `The shelf entry names "${entry.item}", and ${projectId}/${collection} holds no item "${id}"` }
  }

  /** An `html` or `item` entry's page run as a renderer of its own: at the tower's origin, so `/tower.js` calls the routes directly. */
  const run = (res: http.ServerResponse, projectId: string, n: number, file: string | undefined, query: string) =>
    withConfig(res, (config) => {
      const project = config.projects[projectId]
      const entry = shelfEntry(config, projectId, n)
      if (!entry || shelfKind(entry) !== 'html') return fail(res, 'not_found', `"${projectId}" has no html or item shelf entry ${n}`)
      if (file === undefined) return res.writeHead(302, { location: `/run/${projectId}/${n}/${shelfPage(entry)}${query}`, ...FRESH }).end()
      if (!shelfServes(project, entry, file)) return fail(res, 'not_found', `The shelf entry serves no "${file}"`)
      const found = shelfFile(projectId, project, entry, file)
      if ('message' in found) return fail(res, 'not_found', found.message)
      serveFile(res, found.file, {})
    })

  /** A collection's file, sandboxed like a shelf's: an html item opened by its URL runs at an origin of its own. */
  function collectionItem(project: string, collection: string, id: string): ReadReply {
    if (!isDeclared(project, collection)) return failed('not_found', `"${project}" has no collection "${collection}"`)
    if (!ITEM_ID.test(id)) return failed('invalid', `"${id}" is not an item id`)
    const file = itemFile(project, collection, id)
    return file ? { t: 'file', file } : failed('not_found', `${project}/${collection} holds no item "${id}"`)
  }

  /** Each item of a collection as a list names it (`Headline`), by id, its tag standing in for a title its text lacks. */
  function collectionTitles(project: string, collection: string): ReadReply {
    if (!isDeclared(project, collection)) return failed('not_found', `"${project}" has no collection "${collection}"`)
    const items = collectionItems(itemsIn(paths, project, collection), contributedTo(readConfig(), project, collection, extensions.registry().stores))
    const textOf = (item: CollectionItem) => containedText(paths, item, (err) => extensions.itemOutside(item.from!, collection, err))
    return json(items.map((item) => headlineOf(item.id, tagOf(item.id), titled(item.id) ? textOf(item) : undefined, item.modifiedAt)) satisfies Reads['titles/collection/<project>/<collection>'])
  }

  /** An item's file: the store's, or else the one an extension contributes under its id; `undefined` with neither. */
  const itemFile = (project: string, collection: string, id: string): string | undefined => {
    const own = itemPath(paths, project, collection, id)
    if (existsSync(own)) return own
    const item = contributedTo(readConfig(), project, collection, extensions.registry().stores).find((i) => i.id === id)
    const within = item?.from && extensionDir(item.from)
    return item?.file && within ? inside(within, item.file) : item?.file
  }

  const isDeclared = (project: string, collection: string) => collectionOn(readConfig(), project, collection, extensions.registry().stores) !== undefined

  return { shelf, shelfTitles, run, collectionItem, collectionTitles }
}
