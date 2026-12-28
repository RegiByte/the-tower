import { existsSync, readFileSync, realpathSync, statSync, type Stats as FileStats } from 'node:fs'
import type http from 'node:http'
import path from 'node:path'
import { platform } from '../platform.ts'
import { thumbnailOf } from '../thumbnails.ts'
import { versionOf } from '../collections.ts'
import { type ApiError } from '../shared/api.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { mediaTypeOf, THUMBNAIL_TYPES } from '../shared/media.ts'
import { headlineOf, titled } from '../shared/titles.ts'
import { realBeside, shownReach } from '../shelf.ts'
import { bundledPage, hasModuleScript, readModule } from './shown-modules.ts'
import type { ConfigResource, SystemResource } from './spine.ts'
import { withFrameScripts, sandboxed, scriptRead, serveSandboxed, serveBytes, type ReadReply, json, failed } from './http-replies.ts'

type Deps = {
  paths: ConfigResource['paths']
  system: SystemResource
}

export const shownFiles = ({ paths, system }: Deps) => {
  /**
   * A file a worker showed, or one a page it showed pulls in, sandboxed like a shelf's: `not_found` when nothing it
   * showed serves the path or the file is gone, `refused` saying why when the shown read's rule keeps it from the
   * tower. A file an html page pulls in is read with its links followed, so a page's assets linked in from elsewhere
   * load.
   */
  function shownFile(id: string, file: string): ReadReply {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const reach = shownReach(session.facts.shown, file)
    if (!reach) return failed('not_found', `${id} showed no "${file}"`)
    const found =
      reach.t === 'shown' ? shownStat(file)
        : reach.pages.some((page) => path.extname(page) === '.html') ? regularAt(file, file)
          : reportStat(reach.pages, file)
    if (found.t === 'gone') return failed('not_found', `"${file}" is gone`)
    if (found.t === 'refused') return failed('refused', found.why)
    return { t: 'file', file, shownBy: id }
  }

  /**
   * Whether a module file the shown read would serve a page `id` showed, by its path and type, is only gone: nothing
   * at its path, in a folder that is there to watch. One refused for its reach is never this. A module whose folder is
   * gone too isn't: a folder watch doesn't see a folder below it made again, so it is followed again on the page's
   * next change.
   */
  const moduleGone = (id: string, file: string): boolean => {
    const session = system.session(id)
    return session !== undefined && shownReach(session.facts.shown, file) !== undefined && mediaTypeOf(file) === 'text/javascript'
      && !existsSync(file) && existsSync(path.dirname(file))
  }

  /** Why the shown read won't serve a file to a page `id` showed as a module: `shownFile` refuses it, or it is no JavaScript file. */
  const moduleRefusal = (id: string, file: string): string | undefined => {
    const reply = shownFile(id, file)
    if (reply.t === 'json') return (reply.body as ApiError).code === 'refused' ? 'the shown read refuses it' : 'nothing this session showed serves it here, or it is gone'
    if (mediaTypeOf(file) !== 'text/javascript') return `"${path.basename(file)}" is no JavaScript file, the only kind of module bundled here`
    return undefined
  }

  /** A file the session showed, as `shownFile` serves it, drawn small (`thumbnailOf`): an image of a type `sips` reads. */
  async function shownThumbnail(id: string, file: string): Promise<ReadReply> {
    const shown = shownFile(id, file)
    if (shown.t !== 'file') return shown
    if (!THUMBNAIL_TYPES.has(mediaTypeOf(file))) return failed('invalid', `"${file}" is no image a thumbnail is drawn of (${[...THUMBNAIL_TYPES].join(', ')}): read it whole at /shown/${id}${file}`)
    const { name, drawThumbnail } = platform()
    if (!drawThumbnail) return failed('unavailable', `The tower draws no thumbnails on ${name}, which has no thumbnailer it counts on: read the image whole at /shown/${id}${file}`)
    return { t: 'file', file: await thumbnailOf(drawThumbnail, paths.cache, file) }
  }

  /** Whether a file system error is the tower being refused (its permissions, a folder macOS keeps from it), not a file gone. */
  const isRefusal = (err: unknown) => (err as NodeJS.ErrnoException).code === 'EACCES' || (err as NodeJS.ErrnoException).code === 'EPERM'

  /** A shown file's text, or none when the tower is refused it: one such file costs only its own title. */
  const textIfReadable = (file: string): string | undefined => {
    try {
      return readFileSync(file, 'utf8')
    } catch (err) {
      if (isRefusal(err)) return undefined
      throw err
    }
  }

  /** What a look at a path found: what it answered, nothing there, or why the tower can't look. */
  type Looked<T> = { t: 'at'; at: T } | { t: 'gone' } | { t: 'refused'; why: string }

  /**
   * A file system call at a path a shown file is read at: `gone` when nothing is there, refused when the tower may not
   * look or the links on the path loop; any other error fails the read.
   */
  const look = <T>(call: () => T): Looked<T> => {
    try {
      return { t: 'at', at: call() }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code === 'ENOENT' || code === 'ENOTDIR') return { t: 'gone' }
      if (isRefusal(err) || code === 'ELOOP') return { t: 'refused', why: (err as Error).message }
      throw err
    }
  }

  /** What a file that is no regular file is, as a refusal names it. */
  const kindOf = (stat: FileStats) =>
    stat.isSymbolicLink() ? 'a link' : stat.isDirectory() ? 'a folder' : stat.isFIFO() ? 'a FIFO' : stat.isSocket() ? 'a socket' : stat.isCharacterDevice() || stat.isBlockDevice() ? 'a device' : 'no regular file'

  /** Refused, as no regular file: reading a FIFO or a device would hold the tower, and a folder has no bytes to serve. */
  const irregular = (file: string, stat: FileStats): Looked<FileStats> => ({ t: 'refused', why: `"${file}" is ${kindOf(stat)}: the shown read serves regular files alone` })

  /**
   * A shown file's stat, as the shown read serves it: a regular file still at the real path it was shown at. `tower
   * show` names a file by its real path, so a link anywhere on that path was put there since, the file or a folder
   * above it, and is refused, not followed; a folder moved with a link left in its place refuses its showings too.
   */
  const shownStat = (file: string): Looked<FileStats> => {
    const real = look(() => realpathSync(file))
    if (real.t !== 'at') return real
    if (real.at !== file) return { t: 'refused', why: `"${file}" leads to ${real.at} now, through a link put on its path since it was shown: show the file again` }
    return regularAt(file, file)
  }

  /** The stat of the regular file at `real`, the path `file` is read at, its links followed. */
  const regularAt = (file: string, real: string): Looked<FileStats> => {
    const stat = look(() => statSync(real))
    if (stat.t !== 'at') return stat
    return stat.at.isFile() ? stat : irregular(file, stat.at)
  }

  /**
   * The stat of a file only shown markdown reports pull in, as the shown read serves it: a regular file its links lead
   * to inside the real folder of one of the reports, in nothing hidden there. A link beside a report may lead anywhere,
   * among content the worker didn't write, and a report's images leave the tower in exports.
   */
  const reportStat = (reports: string[], file: string): Looked<FileStats> => {
    const real = look(() => realpathSync(file))
    if (real.t !== 'at') return real
    const dirs = [...new Set(reports.map((report) => realpathSync(path.dirname(report))))]
    if (!dirs.some((dir) => realBeside(dir, real.at))) {
      return { t: 'refused', why: `"${file}" leads to ${real.at}, outside ${dirs.join(' and ')} or hidden in it: a shown report pulls in files of its own real folder alone` }
    }
    return regularAt(file, real.at)
  }

  /**
   * Each file the session showed as a list names it, by its path (`Headline`), newest first, each once; a file since
   * gone left out, one the tower can't read or look at named by its file name.
   */
  function shownTitles(id: string): ReadReply {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const targets = [...new Set(session.facts.shown.filter((s) => s.kind === 'file').map((s) => s.target).reverse())]
    const nameOf = (file: string) => path.basename(file).replace(/\.[^.]+$/, '')
    return json(
      targets.flatMap((file): Reads['titles/shown/<id>'] => {
        const stat = shownStat(file)
        if (stat.t === 'gone') return []
        if (stat.t === 'refused') return [{ id: file, title: nameOf(file), line: '', refused: stat.why }]
        return [{ ...headlineOf(file, nameOf(file), titled(file) ? textIfReadable(file) : undefined, versionOf(stat.at)), size: stat.at.size }]
      }) satisfies Reads['titles/shown/<id>'],
    )
  }

  /**
   * A file the shown read serves, sandboxed: an html page loaded as a page with its local module scripts bundled into
   * it (`bundledPage`), since at the null origin it runs at no module beside it would load; any other file as written.
   */
  const serveShown = async (req: http.IncomingMessage, res: http.ServerResponse, file: string, id: string) => {
    if (mediaTypeOf(file) !== 'text/html' || scriptRead(req)) return serveSandboxed(req, res, file)
    const { html } = await shownPage(id, file, readFileSync(file, 'utf8'))
    serveBytes(res, file, sandboxed(file), () => withFrameScripts(html))
  }

  /**
   * A shown html page as the shown read serves it (`bundledPage`), and the module files it is made of beside its own
   * text: those its bundling read, and those it would read but found gone (`moduleGone`), which come back at their path. A page with no module script is made of none.
   */
  const shownPage = async (id: string, file: string, text: string): Promise<{ html: string; modules: string[] }> => {
    if (!hasModuleScript(text)) return { html: text, modules: [] }
    const modules = new Set<string>()
    const refusal = (f: string) => {
      const why = moduleRefusal(id, f)
      if (why !== undefined && moduleGone(id, f)) modules.add(f)
      return why
    }
    const read = (f: string) => {
      modules.add(f)
      return readModule(f)
    }
    const html = await bundledPage(text, { file, base: `/shown/${id}`, refusal, read })
    return { html, modules: [...modules] }
  }

  return { shownFile, shownTitles, shownThumbnail, serveShown, shownPage }
}
