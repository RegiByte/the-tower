import { existsSync } from 'node:fs'
import path from 'node:path'
import { collectionOn, contributedRefusal, contributedTo, ownedRefusal, type FloorCollectionType } from '../bridge/stores.ts'
import { createItem, deleteItem, itemPath, itemVersion, putItem, restoreItem, writeItem } from '../collections.ts'
import { reveal, runEditor, writeUpload } from '../machine.ts'
import { apiError, ITEM_EXT } from '../shared/api.ts'
import { ConfigError, editorArgv, projectDirs, worktreeName, type EditorAction } from '../shared/model.ts'
import { realPath } from '../shared/real-path.ts'
import { uploadRefusal } from '../shared/uploads.ts'
import { OK, type Answer } from './answers.ts'
import type { Handlers } from './dispatch.ts'
import type { ExtensionsResource } from './extensions.ts'
import type { ConfigResource, SystemResource } from './spine.ts'

type Deps = {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  system: Pick<SystemResource, 'sessions'>
  holder: Pick<ExtensionsResource, 'registry'>
}

type FileHandlers = Pick<Handlers, 'open' | 'reveal' | 'edit' | 'upload' | 'collection/create' | 'collection/write' | 'collection/restore' | 'collection/delete'>

export const fileHandlers = ({ paths, readConfig, system, holder }: Deps): FileHandlers => {
  /** Does `action` in the user's editor: a command the tower can't find is a config error. */
  async function inEditor(action: EditorAction, values: Record<string, string>): Promise<void> {
    const config = readConfig()
    const argv = editorArgv(config, action, values)
    try {
      await runEditor(argv)
    } catch (err) {
      const from = config.editor ? `editor.${action} in the config` : 'the default editor: set editor in the config'
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new ConfigError(`"${argv[0]}" (${from}) is not on the tower's PATH`)
      throw err
    }
  }

  /** A file name's extension, lower case, when it is one an item could carry: none otherwise. */
  const extOf = (name: string): string => {
    const ext = path.extname(name).slice(1).toLowerCase()
    return ITEM_EXT.test(ext) ? ext : ''
  }

  /** A project's main checkout or one of its worktrees. */
  async function openDir(dir: string): Promise<Answer> {
    const projects = Object.values(readConfig().projects)
    if (!projects.some((p) => projectDirs(p).includes(dir) || worktreeName(p, dir) !== undefined)) return apiError('not_found', `"${dir}" is not a project directory or a worktree of one`)
    if (!existsSync(dir)) return apiError('lost', `"${dir}" is gone`)
    await inEditor('window', { dir })
    return OK
  }

  const isWithin = (dir: string, target: string): boolean => {
    const rel = path.relative(dir, target)
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
  }

  /** Why the system doesn't name `target`, if it doesn't: it names its projects' dirs, its root and the files workers showed. */
  const unnamed = (target: string): string | undefined => {
    const file = realPath(target)
    const named =
      Object.values(readConfig().projects).some((p) => projectDirs(p).some((dir) => isWithin(realPath(dir), file))) ||
      isWithin(realPath(path.dirname(paths.config)), file) ||
      system.sessions().some((s) => s.facts.shown.some((shown) => shown.kind === 'file' && realPath(shown.target) === file))
    return named ? undefined : `"${target}" is inside no project directory nor the system root, and no worker showed it`
  }

  /** A path the system names, as it is on disk: refused when the system doesn't name it, `lost` when it is gone. */
  async function onPath(target: string, act: (file: string) => Promise<void>): Promise<Answer> {
    const file = path.resolve(target)
    const refusal = unnamed(file)
    if (refusal) return apiError('not_found', refusal)
    if (!existsSync(file)) return apiError('lost', `"${file}" is gone`)
    await act(file)
    return OK
  }

  /** Acts only on a collection the floor keeps, declared by the config or by an extension on there. */
  const onFloor = (project: string, collection: string, act: (on: FloorCollectionType) => Answer) => {
    const on = collectionOn(readConfig(), project, collection, holder.registry().stores)
    return on ? act(on) : apiError('not_found', `"${project}" has no collection "${collection}"`)
  }

  /** A generic write: only to a collection no extension owns. */
  const inCollection = (project: string, collection: string, change: () => Answer) =>
    onFloor(project, collection, (on) => {
      const refused = ownedRefusal(collection, on)
      return refused ? apiError('refused', refused) : change()
    })

  /** The item an extension contributes to a collection under `id`, read in place from its folder. */
  const contributedItem = (project: string, collection: string, id: string) =>
    contributedTo(readConfig(), project, collection, holder.registry().stores).find((i) => i.id === id)

  /** A change to an item of the store's: one only an extension contributes is refused, saying how to drop it from view. */
  const toItem = (project: string, collection: string, id: string, change: (file: string) => Answer) =>
    inCollection(project, collection, () => {
      const file = itemPath(paths, project, collection, id)
      if (existsSync(file)) return change(file)
      const theirs = contributedItem(project, collection, id)
      return theirs
        ? apiError('refused', `${project}/${collection}/${id} is ${contributedRefusal(theirs.from!, project)}`)
        : apiError('not_found', `${project}/${collection} holds no item "${id}"`)
    })

  /**
   * A write to an item: the store's, or one an extension contributes, whose first write makes the store's own copy
   * under its id, which shadows it from then on. Either is refused once it moved on from `modifiedAt`.
   */
  const writeTo = (project: string, collection: string, id: string, content: string, modifiedAt: number) =>
    inCollection(project, collection, () => {
      const moved = () => apiError('refused', `${project}/${collection}/${id} changed since version ${modifiedAt}`)
      const file = itemPath(paths, project, collection, id)
      if (existsSync(file)) return itemVersion(file) === modifiedAt ? { t: 'written', modifiedAt: writeItem(paths, project, collection, id, content) } : moved()
      const theirs = contributedItem(project, collection, id)
      if (!theirs) return apiError('not_found', `${project}/${collection} holds no item "${id}"`)
      return theirs.modifiedAt === modifiedAt ? { t: 'written', modifiedAt: putItem(paths, project, collection, id, content) } : moved()
    })

  return {
    open: ({ dir }) => openDir(dir),
    reveal: ({ path: target }) => onPath(target, reveal),
    edit: ({ path: target, line }) =>
      onPath(target, (file) => (line === undefined ? inEditor('open', { path: file }) : inEditor('goto', { path: file, line: String(line) }))),
    upload: ({ name, data }) => {
      const bytes = Buffer.from(data, 'base64')
      const refusal = uploadRefusal(name, bytes.length)
      return refusal ? apiError('invalid', refusal) : { t: 'uploaded', path: writeUpload(bytes, extOf(name)) }
    },
    'collection/create': (input) =>
      inCollection(input.project, input.collection, () => ({
        t: 'created',
        ...createItem(paths, input.project, input.collection, input.name, input.ext, 'data' in input ? Buffer.from(input.data, 'base64') : input.content),
      })),
    'collection/write': ({ project, collection, id, content, modifiedAt }) => writeTo(project, collection, id, content, modifiedAt),
    'collection/restore': ({ project, collection, id, content }) =>
      inCollection(project, collection, () => {
        const modifiedAt = restoreItem(paths, project, collection, id, content)
        return modifiedAt === undefined ? apiError('refused', `${project}/${collection} already holds an item "${id}"`) : { t: 'created', id, modifiedAt }
      }),
    'collection/delete': ({ project, collection, id }) => toItem(project, collection, id, () => (deleteItem(paths, project, collection, id), OK)),
  }
}
