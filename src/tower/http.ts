/**
 * The control tower's HTTP server (`core:http`): a local web view of every project and session, built from the logs.
 *
 *   GET  /              the renderer the config picks (`renderer`, `page` unless set): a redirect to it at `/r/<name>/`
 *   GET  /r/<name>/[<file>]   a renderer the core or the config declares: its entry, or any file below its root but hidden ones, at the
 *                       tower's origin; an HTML page saying why when it isn't declared or built or the config can't be read
 *   GET  /x/<cap>/<file>   a file of the client folder of the extension providing <cap> (the bundled one's while none runs),
 *                          its commands' modules, a `.ts` served bundled as `.js`, importing what it reaches below src/
 *                          by URL, with CORS as a renderer's; `/x/tower/` the core's view modules (`CORE_VIEWS`), from src/views/
 *   GET  /renderers     {default, renderers}: every renderer, with its root, entry, settings, whether it is built, and what its
 *                       renderer.json declares: regions, kit, keeps and layout, and the config's layout for it, configLayout, with
 *                       its problems, layoutProblems (src/renderers.ts)
 *   GET  /board         SSE: {v, board}, the API's version and the board, again whenever the board changes, or {v, error: {code, message}}
 *   GET  /board/changes SSE: /board's first event, then {v, served, change} per change (src/shared/board-patch.ts); a whole board again restarts the chain
 *                       while the tower can't build it (`config` until the config is fixed)
 *   GET  /schema        every verb's input and reply and every hook's payload and answer, the core's and each running extension's,
 *                       every read, the error and an extension's manifest, as JSON Schema (src/shared/api.ts, src/shared/extensions.ts),
 *                       and every core verb's flow, its stages open, wrapped or sealed (src/shared/flows.ts), and where the `tower` command
 *                       draws contributions (`cli.regions`, src/shared/regions.ts)
 *   GET  /extensions    {extensions, topology, chains, answers, composites, launchers}: every extension the tower found, as the board shows them, the tower's
 *                       resources as braided orders them, with their graph as Mermaid text, the chain around each verb or hook, each hook's
 *                       answerers, what the core's composites call and the launch contributors (src/tower/extensions.ts)
 *   GET  /screen/<id>   SSE: a snapshot of the session's screen, then its output as the host logs it
 *   GET  /tower.js      the client a renderer page includes to read the board and drive the system (src/shared/shelf-page.ts);
 *                       `?v=<major>.<minor>` pins the version the page was written against
 *   GET  /frame-keys.js a framed page's keys sent to the tower framing it, appended to every html page served sandboxed
 *   GET  /frame-picks.js a framed page's selection sent to the tower framing it, appended the same way
 *   GET  /origins       the web page of each project directory's origin remote, by directory
 *   GET  /config        the config file as it holds it now, parsed: what the config verbs edit (src/config-edit.ts)
 *   GET  /patterns      what users found doing with the tower, from the checkout's docs/patterns/*.md (src/shared/capabilities.ts)
 *   GET  /conversations/<id>  the saved conversations of every session its worker ran as up to it, its own first, each with its session and its turns in full (the last `brief.pairs` when set), read from the logs
 *   GET  /conversations/<id>/<conversation>  one of the session's saved conversations with every one of its turns
 *   GET  /conversations/<id>/tool/<call>  one tool call of the session: its input as logged, its permission check, how it ended
 *                                         and `ask`, the call as the ask about it, one shape for every runtime
 *   GET  /archive/<project>  the project's cards the board leaves out, newest first (src/bridge/board.ts `onBoard`)
 *   GET  /landing?project&branch  what landing changed on a branch: each commit landed as an edited copy, and git range-diff
 *   GET  /changes/<id>  what changed in each of the session's repos, as git reads it now, `?scope=all|uncommitted|<commit>`; once its
 *                       worktree's folders are gone, the commits of the branch cut under its name in each repo still holding it (src/changes.ts)
 *   GET  /stats?from&to&bucket&project   stats over every session's log and what landed on each project's default
 *                                        branches, read from git now (src/bridge/stats.ts), the query by its schema
 *   GET  /shell/<id>    SSE: a snapshot of the shell's screen, then its output, from the terms daemon
 *   GET  /job/<id>/screen  SSE: a snapshot of the job's screen, then its output and its end, from the jobs daemon while it keeps it
 *   GET  /jobs          every job the jobs log holds, newest first, each in its state (src/bridge/jobs.ts `jobsNow`)
 *   GET  /mux           SSE: screen, terminal, shell, job, version and messaging streams multiplexed on one connection; POST /mux/watch {mux, key, path},
 *                       /mux/unwatch {mux, key}
 *   GET  /shelf/<project>/<n>          the files of the project's nth shelf entry, relative to its hub (an item entry's: its id, while its collection holds it)
 *   GET  /shelf/<project>/<n>/<file>   one of them, or a file beside or below an html entry's page
 *   GET  /run/<project>/<n>[/<file>]   an html or item entry as a renderer of its own, at the tower's origin; an HTML page saying why when the config can't be read
 *   GET  /upload/<name>   a temporary image upload by its basename
 *   GET  /collection/<project>/<collection>/<item>   one of a collection's files
 *   GET  /shown/<id>/<path>   a file the session showed (its absolute path), or what a page it showed pulls in: anything
 *                             beside or below an html file, an image beside or below a markdown one, none of it hidden
 *   GET  /thumbnail/<id>/<path>   an image the session showed, drawn small and cached (src/thumbnails.ts)
 *   GET  /titles/shown/<id>   each file the session showed as a list names it: title, first line, when it changed, its size
 *   GET  /design.css    the design tokens as variables, and the faces
 *   GET  /lib/<module>.js   the library: what code outside the core builds on, each module a file of `src/lib/` naming its
 *                       re-exports, served like the files below and held by test/served-exports.json; `/lib/extension.js`
 *                       is server code, and a browser that loads it is told so
 *   GET  /lib-ui/<module>.js   the tower's elements: each module a file of `src/lib-ui/` defining its `tower-*` tags,
 *                       what each takes and fires held by test/served-exports.json; `/lib-ui/sdk.js`, the UI SDK they
 *                       build on, and `/lib-ui/markdown-engine.js`, the markdown editor's, each bundled once, are internal
 *   GET  /fonts/<file>  a face the design names
 *   GET  /shared/<file>.js, /src/<path>.js, /vendor/<package>.js   internal, not contract: each file below src/ a library module,
 *                       core view or client reaches, transpiled alone with its imports as URLs, and each npm package one
 *                       imports, bundled as one module; every page gets one instance of each (src/tower/served.ts). At
 *                       `<url>.<hash>.js`, the text a renderer page's import map named, cached as immutable
 *   POST /spawn {project, cwd? | cut: {name?, branch?, base? | from}, model?, effort?, prompt?, startedFrom?, by?, hire?} | /spawn/unsent {project, text, startedFrom?} | /resume {id, conversation, prompt?} | /keys {id, data, by?}
 *        | /resize {id, cols, rows} | /kill {id, by?}   relayed to the host; a `cut` first cuts (or forks) a worktree in every dir of the project
 *   POST /worktree/recut {project, name} | /worktree/prune {project, name} | /worktree/remove {project, name}
 *        | /worktree/discard {project, name, author, held}
 *        | /branch/recut {project, name} | /branch/delete {project, name} | /tidy {project}   the tower's worktrees and kept branches, through git
 *   POST /shell/spawn {project, cwd} | /shell/keys {id, data} | /shell/resize {id, cols, rows} | /shell/kill {id}
 *        relayed to the terms daemon
 *   POST /submit {id, text, by?}   type a prompt into a session's composer and submit it
 *   POST /submit/at-prompt {id, text, by?}   the same, only while it sits at its prompt with nothing in its composer
 *   POST /submit/after-clear {id, text, by?}   the same, its composer cleared first
 *   POST /fact {name: show | keep | leave, value?}   a fact a running worker logs about its own session, through the host
 *   POST /collection/create {project, collection, name?, ext, content | data} | /collection/write {project, collection, id, content, modifiedAt}
 *        | /collection/restore {project, collection, id, content} | /collection/delete {project, collection, id}
 *   POST /config/add {key, value} | /config/append {key, value} | /config/set {key, value, was} | /config/remove {key, was}
 *        one edit of the config file, `was` the value read at the key, checked, the file written whole and read again (src/config-edit.ts)
 *   POST /reap {id}     end what the session left running;  /reap/process {id, pid}  one of those processes
 *   POST /open {dir}    open a project directory in a new window of the user's editor
 *   POST /reveal {path} | /edit {path, line?}   show a path the system names in Finder, or open it in the user's editor
 *   POST /<capability>/<verb>   an extension's verb;  GET /<capability>/<read>  an extension's read (src/tower/calls.ts)
 *
 * Every command's body, up to 28 MB, is parsed by its schema in src/shared/api.ts, or an extension's manifest, through
 * the dispatch, for the caller the `tower` command's headers claim (`CALLER_HEADERS`), the user when they claim none. A
 * deprecated verb or read answers with RFC 9745's `Deprecation` header, and a `Link` to what to use instead. A failure,
 * of a command or a read, answers `{t: 'error', code, message}` with the code's status (`ERROR_STATUS`).
 */
import { defineResource, type StartedResource } from 'braided'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, statSync, type Stats as FileStats } from 'node:fs'
import { readFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import type { Writable } from 'node:stream'
import { z } from 'zod'
import { workerContext, workerDirectory } from '../bridge/workers.ts'
import { boardSummary } from '../bridge/summary.ts'
import { accountsOf } from '../bridge/rate-limits.ts'
import { bucketStart, outsideIn, stats, weeklyBudget, weeklyRead, type Stats, type WeeklyBudget } from '../bridge/stats.ts'
import { pace } from '../shared/limits.ts'
import { eventStream, sendBody } from './encoding.ts'
import { withLiveness } from '../bridge/status.ts'
import { briefOf, toolCallOf, wholeConversation } from '../bridge/turns.ts'
import { isLive } from '../bridge/verbs.ts'
import { changesIn, goneChangesIn } from '../changes.ts'
import { platform } from '../platform.ts'
import { thumbnailOf } from '../thumbnails.ts'
import { containedText, itemPath, itemsIn, itemVersion, versionOf } from '../collections.ts'
import { readLanded } from '../landed.ts'
import { originUrl, REPO, uploadedFile } from '../machine.ts'
import { fontFile, packageDir } from '../packages.ts'
import { readPatterns } from '../patterns.ts'
import { declaredOf, defaultName, defaultRenderer, layoutReachOf, pickedThemeUrls, rendererFile, renderersOf, themeFile, themedAs, themesOf, themesPicking, themeSheet, themeUrls, withLayoutProblems, type Themes } from '../renderers.ts'
import { CLI_REGIONS } from '../shared/regions.ts'
import { API_VERSION, apiError, ApiError as ApiErrorSchema, CALLER_HEADERS, ERROR_STATUS, HOOK_DEADLINE, HOOKS, isApiError, ITEM_ID, QUERIES, READ_REPLIES, refusal, TRANSPORT, VERBS, VIEWER_ID, VIEWER_RENDERER, type ApiError, type ErrorCode, type Query, type RouteInput } from '../shared/api.ts'
import { readStamps } from '../shared/versions.ts'
import { FLOWS } from '../shared/flows.ts'
import { megabytes, UPLOAD_LIMIT } from '../shared/uploads.ts'
import boardSchema from '../shared/board.schema.json' with { type: 'json' }
import { exemptionsBy } from '../shared/crews.ts'
import { esc } from '../shared/format.ts'
import { shelfKind, shelfPage } from '../shared/shelf-words.ts'
import { attachJob, attachShell } from '../shared/client.ts'
import { jobsNow } from '../bridge/jobs.ts'
import type { JobStream } from '../shared/jobs.ts'
import { designCss, fonts } from '../shared/design.ts'
import { BUNDLED, MANIFEST_SCHEMA, qualifiedOf, tooDeep, type Caller, type Deprecated, type ReadBytes, READ_BYTES_LIMIT } from '../shared/extensions.ts'
import { BUNDLED_DIR, bundledClient, clientSource, isBundledDir, previewIn } from '../extensions.ts'
import { inside } from '../inside.ts'
import { fileVersions } from '../file-versions.ts'
import { placedOn } from '../bridge/board.ts'
import { briefConfig, callsignsOf, ConfigError, outsideProject, projectDirs, sessionDirs, shelfItem, towerHosts, worktreeName, type CollectionItem, type Config, type Project, type Renderer, type SessionLog, type ShelfEntry } from '../shared/model.ts'
import type { Reads, ScreenMsg, TerminalMsg, VersionMsg } from '../shared/shelf-page.ts'
import type { MessagingMsg } from '../messaging/reads.ts'
import type { ShellStream } from '../shared/terms.ts'
import { MEDIA_TYPES, mediaTypeOf, THUMBNAIL_TYPES, UNKNOWN_TYPE } from '../shared/media.ts'
import { tagOf } from '../shared/tags.ts'
import { headlineOf, titled, type Headline } from '../shared/titles.ts'
import { realBeside, shelfFiles, shelfServes, shownReach } from '../shelf.ts'
import { followPage } from '../page-versions.ts'
import { bundledPage, hasModuleScript, readModule } from './shown-modules.ts'
import { readConfig as readConfigFile } from '../system.ts'
import { logFileOf, readLog, turnEvents } from '../tail.ts'
import { landingOf, WorktreeError } from '../worktrees.ts'
import { errorOf, OK, type Answer } from './answers.ts'
import type { DispatchResource } from './dispatch.ts'
import { collectionItems, collectionOn, contributedTo, floorShelf } from '../bridge/stores.ts'
import { contributedRenderers, heldRenderers, offeredThemes } from '../bridge/extensions.ts'
import type { ExtensionsResource } from './extensions.ts'
import type { PerfResource } from './perf.ts'
import type { PublisherResource } from './publisher.ts'
import type { ScreensResource } from './screens.ts'
import { clientModule, CORE_VIEWS_DIR, FRAME_KEYS, FRAME_PICKS, hashedUrl, importMap, moduleEntries, moduleGraph, servedModule, towerClient, unhashedUrl, withImportMap, withModuleUrls, withPreloads } from './served.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'

/**
 * The bytes a `Range` header asks of a body this long: one range, inclusive, or `unsatisfiable` when it starts past
 * the end. A header that isn't a single byte range is ignored, as HTTP allows, and the whole body is sent.
 */
const byteRange = (header: string | undefined, size: number): { start: number; end: number } | 'unsatisfiable' | undefined => {
  const [, first, last] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? []
  if (first === undefined || (!first && !last) || (first && last && Number(last) < Number(first))) return undefined
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1
  return start >= size ? 'unsatisfiable' : { start, end }
}

/** What a page run on its own shows in place of itself when it can't be served: a reader of it is in a browser tab. */
const problemPage = (title: string, detail: string, fix: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Tower: ${esc(title)}</title>
<link rel="stylesheet" href="/design.css">
<style>
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--wall); color: var(--ink); font: var(--fs-xl)/1.5 var(--ui); }
main { max-width: 640px; margin: var(--sp-xl); padding: var(--sp-2xl) var(--sp-3xl); background: var(--panel); border: 1px solid var(--broken); border-radius: var(--radius); }
h1 { margin: 0 0 var(--sp-l); font: 800 var(--fs-2xl)/1.2 var(--display); }
pre { margin: var(--sp-l) 0; padding: var(--sp-l); white-space: pre-wrap; overflow-wrap: anywhere; font: var(--fs-m)/1.5 var(--mono); background: var(--panel-2); border-radius: var(--radius); }
code { font: var(--fs-m) var(--mono); overflow-wrap: anywhere; }
p { margin: var(--sp-l) 0 0; color: var(--muted); }
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<pre>${esc(detail)}</pre>
<p>${fix}</p>
</main>
</body>
</html>
`

type Deps = {
  'core:config': ConfigResource
  'core:system': SystemResource
  'core:perf': PerfResource
  'core:publisher': PublisherResource
  'core:dispatch': DispatchResource
  'core:extensions': ExtensionsResource
  'core:screens': ScreensResource
  'core:messaging': MessagingResource
}

/** The server on the config's port as it is at start: it serves there until it is halted. */
export const httpServer = defineResource({
  dependencies: ['core:config', 'core:system', 'core:perf', 'core:publisher', 'core:dispatch', 'core:extensions', 'core:screens', 'core:messaging'],
  start: async ({ 'core:config': { paths, read: readConfig, port: configPort, served: servedNow }, 'core:system': system, 'core:perf': perf, 'core:publisher': { currentBoard, observedBoard, latestBoard, everyCard, archivedCards, streamBoard, streamChanges }, 'core:dispatch': dispatch, 'core:extensions': extensions, 'core:screens': mirrors, 'core:messaging': messaging }: Deps) => {
    const PORT = configPort()

    const STATIC: Record<string, [file: string, type: string]> = {
      '/xterm.js': [path.join(packageDir('@xterm/xterm'), 'lib', 'xterm.js'), 'text/javascript'],
      '/xterm.css': [path.join(packageDir('@xterm/xterm'), 'css', 'xterm.css'), 'text/css'],
      '/addon-fit.js': [path.join(packageDir('@xterm/addon-fit'), 'lib', 'addon-fit.js'), 'text/javascript'],
      '/addon-web-links.js': [path.join(packageDir('@xterm/addon-web-links'), 'lib', 'addon-web-links.js'), 'text/javascript'],
      '/addon-unicode-graphemes.js': [path.join(packageDir('@xterm/addon-unicode-graphemes'), 'lib', 'addon-unicode-graphemes.js'), 'text/javascript'],
      '/marked.js': [path.join(packageDir('marked'), 'lib', 'marked.umd.js'), 'text/javascript'],
      '/frame-keys.js': [FRAME_KEYS, 'text/javascript'],
      '/frame-picks.js': [FRAME_PICKS, 'text/javascript'],
    }

    /** The design and the renderers reach framed pages too, at an opaque origin: fonts and modules load only with CORS. */
    const ANY_ORIGIN = { 'access-control-allow-origin': '*' }

    /** A response a browser must not keep: with no validators it may hold one for the life of its process. */
    const FRESH = { 'cache-control': 'no-store' }

    /** A validator naming `body` by its hash: the same bytes, the same tag, whichever tower serves them. */
    const etagOf = (body: string | Buffer) => `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"`

    /** A text the browser keeps but asks about each time: answered 304 while its hash is the one it holds. */
    function revalidated(req: http.IncomingMessage, res: http.ServerResponse, type: string, body: string | Buffer) {
      const etag = etagOf(body)
      const headers = { 'cache-control': 'no-cache', etag, ...ANY_ORIGIN }
      if (req.headers['if-none-match'] === etag) return res.writeHead(304, headers).end()
      return sendBody(req, res, 200, { 'content-type': type, ...headers }, body)
    }

    function design(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
      if (url === '/design.css') return revalidated(req, res, 'text/css', designCss())
      const font = fonts.find((f) => url === `/fonts/${f.file}`)
      if (!font) return fail(res, 'not_found', `No face at "${url}"`)
      res
        .writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'max-age=86400', ...ANY_ORIGIN })
        .end(readFileSync(fontFile(font)))
    }

    /** The tower's own modules named by import maps, kept across changes for the life of the process. */
    const named = new Map<string, string>()

    /** A renderer build can change filenames too. Keep two distinct graphs per HTML page for loads in flight. */
    const rendererGraphs = new Map<string, Map<string, string>[]>()
    const remember = (page: string, imports: Record<string, string>, modules: Map<string, string>) => {
      const next = new Map<string, string>()
      for (const [plain, hashed] of Object.entries(imports)) {
        const texts = plain.startsWith('/r/') ? next : named
        texts.set(hashed, modules.get(plain)!)
      }
      const current = rendererGraphs.get(page)?.[0]
      if (!current && !next.size) return
      if (current && current.size === next.size && [...next.keys()].every((url) => current.has(url))) return
      rendererGraphs.set(page, current ? [next, current] : [next])
    }

    const immutableModule = (req: http.IncomingMessage, res: http.ServerResponse, text: string) =>
      sendBody(req, res, 200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=31536000, immutable', ...ANY_ORIGIN }, text)

    /**
     * A file's URL answers its text as it is now; a hashed URL, the text it named, cached for good, or, for a hash this
     * tower never named (a page still open across a restart), the text as it is now, not cached.
     */
    async function served(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
      const base = unhashedUrl(url)
      const now = base === undefined ? undefined : servedModule(base)
      if (!now) {
        const plain = servedModule(url)
        if (!plain) return fail(res, 'not_found', `The tower serves no module at "${url}"`)
        return revalidated(req, res, 'text/javascript', await plain)
      }
      const text = await now
      const kept = hashedUrl(base!, text) === url ? text : named.get(url)
      if (kept === undefined) return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, text)
      return immutableModule(req, res, kept)
    }

    /**
     * A shelved page runs its own scripts at an origin of its own, opened in a frame or a tab alike: it can't reach the
     * tower's routes as the tower.
     */
    const SHELF_SANDBOX = 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock'

    /**
     * What a sandboxed html page gets appended: its selection and its keys sent to the tower framing it, with no API and
     * at its own origin.
     */
    const FRAME_KEYS_TAG = '\n<script src="/frame-picks.js"></script>\n<script src="/frame-keys.js"></script>\n'

    /** The tower's own modules and styles, sent as their bare type. */
    const SCRIPTS = ['text/javascript', 'text/css']

    /** What a served file is sent as: its media type, with the charset of the text a worker writes. */
    const FILE_TYPES: Record<string, string> = Object.fromEntries(
      Object.entries(MEDIA_TYPES).map(([ext, type]) => [ext, type.startsWith('text/') && !SCRIPTS.includes(type) ? `${type}; charset=utf-8` : type]),
    )

    /**
     * A served file's guard against running as the tower: the CSP sandbox, or for a video, a sound or a PDF, which run
     * no script at the tower's origin and which a browser won't play or open as a sandboxed document, a type the browser
     * may not second-guess.
     */
    const sandboxedAs = (type: string): http.OutgoingHttpHeaders =>
      /^(video\/|audio\/|application\/pdf$)/.test(type) ? { 'x-content-type-options': 'nosniff' } : { 'content-security-policy': SHELF_SANDBOX }

    const sandboxed = (file: string) => sandboxedAs(mediaTypeOf(file))

    /**
     * A viewer that stops reading (a suspended tab, a frozen web view) is closed once it has read nothing of what waits
     * for it this long, or once this much waits: a stream's bytes can't be skipped, and its client reconnects and starts
     * again from a snapshot. A burst (every monitor's snapshot on one connection) can wait for a moment, well under both.
     */
    const STALL_MS = 30_000
    const MAX_BEHIND = 64 * 1024 * 1024

    /** Each event stream with writes waiting, and the timer that closes it unless they drain first. */
    const stalls = new Map<Writable, NodeJS.Timeout>()

    const unstall = (out: Writable) => {
      clearTimeout(stalls.get(out))
      stalls.delete(out)
    }

    const sse = (out: Writable, data: unknown) => {
      if (out.writableEnded || out.destroyed) return
      out.write(`data: ${JSON.stringify(data)}\n\n`)
      if (out.writableLength > MAX_BEHIND) return void out.destroy()
      if (!out.writableNeedDrain || stalls.has(out)) return
      stalls.set(out, setTimeout(() => out.destroy(), STALL_MS))
      out.once('drain', () => unstall(out))
    }

    function archive(project: string): ReadReply {
      if (!Object.hasOwn(readConfig().projects, project)) return failed('not_found', `No project "${project}" in the config`)
      return json(archivedCards(project, Date.now()))
    }

    /** Each session's log as read for one request, read once: only the events a brief or a tool call reads. */
    const logsRead = () => {
      const logs = new Map<string, SessionLog>()
      return (sessionId: string) => logs.get(sessionId) ?? logs.set(sessionId, readLog(logFileOf(paths, sessionId), turnEvents(system.session(sessionId)!.header)).log).get(sessionId)!
    }

    function conversations(id: string): ReadReply {
      const session = system.session(id)
      if (!session) return failed('not_found', `No session "${id}"`)
      const config = readConfig()
      const { project } = placedOn(config)(session).header
      if (!Object.hasOwn(config.projects, project)) return failed('not_found', `No project "${project}" in the config`)
      const { pairs } = briefConfig(config, project)
      return json(briefOf(session, system.sessions(), logsRead(), pairs, callsignsOf(config)))
    }

    function conversation(id: string, conversationId: string): ReadReply {
      const session = system.session(id)
      if (!session) return failed('not_found', `No session "${id}"`)
      const whole = wholeConversation(session, system.sessions(), logsRead(), conversationId, callsignsOf(readConfig()))
      if (!whole) return failed('not_found', `Session "${id}" saved no conversation "${conversationId}"`)
      return json(whole satisfies Reads['conversations/<id>/<conversation>'])
    }

    function toolCall(id: string, call: string): ReadReply {
      if (!system.session(id)) return failed('not_found', `No session "${id}"`)
      const read = toolCallOf(logsRead()(id), call)
      if (!read) return failed('not_found', `Session "${id}" logged no tool call "${call}"`)
      return json(read satisfies Reads['conversations/<id>/tool/<call>'])
    }

    async function changes(id: string, { scope }: z.output<(typeof QUERIES)['changes/<id>']>): Promise<ReadReply> {
      const session = system.session(id)
      if (!session) return failed('not_found', `No session "${id}"`)
      const config = readConfig()
      const { project, cwd } = placedOn(config)(session).header
      if (!Object.hasOwn(config.projects, project)) return failed('not_found', `No project "${project}" in the config`)
      const read = scope === 'all' || scope === 'uncommitted' ? scope : { commit: scope }
      const outside = outsideProject(config.projects[project], cwd)
      if (outside) return failed('not_found', outside)
      if (existsSync(cwd)) return json(await changesIn(sessionDirs(config.projects[project], cwd), read))
      const name = worktreeName(config.projects[project], cwd)
      if (name === undefined) return failed('not_found', `${cwd} is gone, and it is no worktree whose branch could be read instead`)
      return json(await goneChangesIn(projectDirs(config.projects[project]), name, read))
    }

    const DAY_MS = 86_400_000
    const BUCKET_MS = { hour: 3_600_000, day: DAY_MS }
    /** About three months of hours: a series longer than any chart draws. */
    const MAX_BUCKETS = 2400

    async function summaryRead({ project }: z.output<typeof QUERIES['board/summary']>): Promise<ReadReply> {
      const board = await currentBoard()
      if (project === undefined) return json(boardSummary(board, servedNow, board.floors) satisfies Reads['board/summary'])
      const floor = board.floors.find((f) => f.id === project)
      if (!floor) return failed('not_found', `No floor "${project}" on the board: GET /board/summary lists every floor`)
      return json(boardSummary(board, servedNow, [floor]) satisfies Reads['board/summary'])
    }

    /** What landing changed on a branch of a project, read from git now. */
    async function landingRead(query: z.output<typeof QUERIES.landing>): Promise<ReadReply> {
      const project = readConfig().projects[query.project]
      if (!project) return failed('not_found', `No project "${query.project}"`)
      try {
        return json(await landingOf(project, query.branch))
      } catch (err) {
        if (!(err instanceof WorktreeError)) throw err
        return failed(err.code, err.message)
      }
    }

    /** The weekly budget with its pace at `now`: a read is answered once, so it can carry what the board leaves to the renderer. */
    const budgetAt = (budget: WeeklyBudget | undefined, now: number) => budget && { ...budget, pace: pace(budget, budget.day, now) }

    /** By default, the day `to` falls in and the six whole local days before it. */
    async function statsRead(query: z.output<typeof QUERIES.stats>): Promise<ReadReply> {
      const now = Date.now()
      const { to = now, bucket, project } = query
      const from = query.from ?? bucketStart(bucketStart(to, 'day') - 6 * DAY_MS + DAY_MS / 2, 'day')
      if (from >= to) return failed('invalid', '`from` must come before `to`')
      if ((to - from) / BUCKET_MS[bucket] > MAX_BUCKETS) return failed('invalid', `At most ${MAX_BUCKETS} ${bucket}s: narrow the window or take days`)
      const sessions = system.sessions().map(placedOn(readConfig()))
      const scoped = sessions.filter((s) => project === undefined || s.header.project === project)
      const projects = Object.entries(readConfig().projects).filter(([id]) => project === undefined || id === project)
      const dirs = [...new Set(projects.flatMap(([, p]) => projectDirs(p)))]
      const reads = await Promise.all(dirs.map((dir) => readLanded(dir, from, to)))
      const read = new Map(dirs.map((dir, i) => [dir, reads[i]]))
      const landed = Object.fromEntries(projects.map(([id, p]) => [id, projectDirs(p).map((dir) => read.get(dir)!)]))
      const [account] = accountsOf(readConfig(), sessions, extensions.readings())
      return json({ ...stats(scoped, landed, { from, to, bucket }), budget: budgetAt(weeklyBudget(account.sessions, account.streams, now), now), weekly: weeklyRead(account.sessions, account.streams, { from, to }), outside: outsideIn(account.sessions, account.streams, { from, to }) } satisfies Stats)
    }

    async function origins(): Promise<ReadReply> {
      const dirs = Object.values(readConfig().projects).flatMap(projectDirs)
      const urls = await Promise.all(
        dirs.map(async (dir) => {
          try {
            return [dir, await originUrl(dir)]
          } catch (err) {
            console.error(`origin of ${dir}:`, (err as Error).message)
            return [dir, undefined]
          }
        }),
      )
      return json(Object.fromEntries(urls.filter(([, url]) => url)))
    }

    type Stop = () => void

    /**
     * A snapshot of the session's screen, then its output as the host logs it; a session no longer running has only
     * its snapshot, its last frame. `undefined` for a session nobody logged.
     */
    async function screenStream(id: string, send: (msg: ScreenMsg) => void): Promise<Stop | undefined> {
      const session = system.session(id)
      if (!session) return
      const { facts } = session
      const running = isLive(withLiveness(facts.state, id, system.live()?.ids ?? new Set()).status)
      if (running) {
        const stop = await mirrors.watch(id, {
          snapshot: ({ data, cols, rows }) => send({ t: 'snapshot', data, cols, rows, exited: false }),
          event: (event) => {
            if (event[1] === 'o') send({ t: 'o', data: event[2] })
            if (event[1] === 'r') send({ t: 'r', size: event[2] })
            if (event[1] === 'x') send({ t: 'x', exitCode: event[2].exitCode })
          },
        })
        if (stop) return stop
      }
      send({ t: 'snapshot', ...(await mirrors.lastFrame(id)), exited: true })
      return () => {}
    }

    /** How many terminals are open on each session. */
    const terminals = new Map<string, number>()

    /** A session's screen stream, opened by an interactive terminal: its snapshot says how many others are open. */
    async function terminalStream(id: string, send: (msg: TerminalMsg) => void): Promise<Stop | undefined> {
      const others = terminals.get(id) ?? 0
      terminals.set(id, others + 1)
      let open = true
      const close = () => {
        if (!open) return
        open = false
        if (terminals.get(id) === 1) terminals.delete(id)
        else terminals.set(id, terminals.get(id)! - 1)
      }
      const stop = await screenStream(id, (msg) => send(msg.t === 'snapshot' ? { ...msg, terminals: others } : msg)).catch((err) => {
        close()
        throw err
      })
      if (!stop) {
        close()
        return
      }
      return () => {
        stop()
        close()
      }
    }

    const shellStream = (id: string, send: (msg: ShellStream) => void): Stop => attachShell(paths.terms, id, send)
    const jobStream = (id: string, send: (msg: JobStream) => void): Stop => attachJob(paths.jobsSocket, id, send)
    /** The ids the jobs daemon holds; `undefined` while it doesn't run. */
    const heldIds = () => {
      const held = system.heldJobs()
      return held && new Set(held.map((j) => j.id))
    }

    const openSse = (req: http.IncomingMessage, res: http.ServerResponse) => {
      const out = eventStream(req, res)
      return out.on('close', () => unstall(out))
    }

    async function streamScreen(id: string, req: http.IncomingMessage, res: http.ServerResponse) {
      if (!system.session(id)) return fail(res, 'not_found', `No session "${id}"`)
      const out = openSse(req, res)
      let gone = false
      let stop: Stop | undefined
      req.on('close', () => ((gone = true), stop?.()))
      stop = await screenStream(id, (msg) => sse(out, msg))
      if (gone) stop?.()
    }

    /** A daemon's stream of a PTY, a shell's or a job's, until its end or an error, which close the response. */
    function streamPty<M extends { t: string }>(stream: (id: string, send: (msg: M) => void) => Stop, id: string, req: http.IncomingMessage, res: http.ServerResponse) {
      const out = openSse(req, res)
      const stop = stream(id, (msg) => {
        sse(out, msg)
        if (msg.t === 'x' || msg.t === 'error') out.end()
      })
      req.on('close', stop)
    }

    /**
     * Streams multiplexed onto one SSE connection per client: a browser holds at most six connections to a host, and
     * every live screen would otherwise take one. The client opens `GET /mux`, learns its id from the first message,
     * then adds and drops streams by `POST /mux/watch {mux, key, path}` and `/mux/unwatch {mux, key}`. Each event
     * arrives as `{key, data}`, `data` being a message of the stream at `path` (src/shared/shelf-page.ts `Streams`).
     */
    type Mux = { out: Writable; streams: Map<string, Promise<Stop | undefined>> }
    const muxes = new Map<string, Mux>()

    function openMux(req: http.IncomingMessage, res: http.ServerResponse) {
      const id = randomUUID()
      const mux: Mux = { out: openSse(req, res), streams: new Map() }
      muxes.set(id, mux)
      sse(mux.out, { t: 'mux', id })
      req.on('close', () => {
        muxes.delete(id)
        for (const stream of mux.streams.values()) void stream.then((stop) => stop?.())
      })
    }

    const versions = fileVersions()

    /**
     * The versions of a shown html page as the shown read serves it (`followPage`): of the page and of every module file
     * its bundle reads or would read but finds gone (`shownPage`), found again by the same bundling on each change.
     */
    const shownPageVersions = (id: string, page: string, send: (msg: VersionMsg) => void): Promise<Stop> =>
      followPage(page, async () => {
        const text = statSync(page, { throwIfNoEntry: false })?.isFile() ? readFileSync(page, 'utf8') : undefined
        return text === undefined ? [] : (await shownPage(id, page, text)).modules
      }, versions.watch, send)

    /**
     * The versions of the file a read serves (`version/shown/<id>/<path>`), the read answered first as over HTTP for
     * `caller`: refused with its failure, or as `invalid` when what it answers is no file.
     */
    async function versionStream(read: string, send: (msg: VersionMsg) => void, caller: Caller): Promise<Stop | ApiError> {
      const pathname = `/${read}`
      for (const entry of READS) {
        const match = 'read' in entry && entry.path.exec(pathname)
        if (!match) continue
        const params = Object.fromEntries(Object.entries(match.groups ?? {}).map(([name, value]) => [name, value === undefined ? undefined : decodeURIComponent(value)]))
        const reply = await answered(entry, params, {}, caller)
        if (reply.t === 'file') return reply.shownBy !== undefined && mediaTypeOf(reply.file) === 'text/html' ? shownPageVersions(reply.shownBy, reply.file, send) : versions.watch(reply.file, send)
        if (isApiError(reply.body)) return reply.body
        return apiError('invalid', `${read} answers no file: a version is a file's, of a read that serves one (shown, shelf, collection)`)
      }
      return apiError('not_found', `No read at "${read}" serves a file`)
    }

    const streamAt = (path: string, send: (msg: ScreenMsg | TerminalMsg | ShellStream | JobStream | VersionMsg | MessagingMsg) => void, caller: Caller): Promise<Stop | ApiError | undefined> => {
      if (path === 'messaging/live') return Promise.resolve(messaging.live(send))
      const version = /^version\/(.+)$/.exec(path)?.[1]
      if (version) return versionStream(version, send, caller)
      const screen = /^screen\/([\w-]+)$/.exec(path)?.[1]
      if (screen) return screenStream(screen, send)
      const terminal = /^terminal\/([\w-]+)$/.exec(path)?.[1]
      if (terminal) return terminalStream(terminal, send)
      const shell = /^shell\/([\w-]+)$/.exec(path)?.[1]
      if (shell) return Promise.resolve(shellStream(shell, send))
      const job = /^job\/([\w-]+)\/screen$/.exec(path)?.[1]
      return Promise.resolve(job ? jobStream(job, send) : undefined)
    }

    async function muxWatch({ mux: muxId, key, path }: RouteInput['mux/watch'], caller: Caller): Promise<Answer> {
      const mux = muxes.get(muxId)
      if (!mux) return apiError('not_found', `No mux "${muxId}"`)
      void mux.streams.get(key)?.then((stop) => stop?.())
      const stream = streamAt(path, (data) => sse(mux.out, { key, data }), caller)
      /** A stream that fails to open answers its watch with the failure, and the mux holds it as one with nothing to stop. */
      mux.streams.set(key, stream.then((opened) => (typeof opened === 'function' ? opened : undefined), () => undefined))
      const opened = await stream
      if (!opened) return apiError('not_found', `Nothing streams at "${path}"`)
      return typeof opened === 'function' ? OK : opened
    }

    function muxUnwatch({ mux: muxId, key }: RouteInput['mux/unwatch']): Answer {
      const mux = muxes.get(muxId)
      void mux?.streams.get(key)?.then((stop) => stop?.())
      mux?.streams.delete(key)
      return OK
    }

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

    const htmlPage = (res: http.ServerResponse, status: number, page: string) => res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...FRESH }).end(page)

    /** A page opened in a browser tab, read with the config: a config it can't read shows as a page saying so. */
    function withConfig<T>(res: http.ServerResponse, serve: (config: Config) => T): T | undefined {
      try {
        return serve(readConfig())
      } catch (err) {
        if (!(err instanceof ConfigError)) throw err
        htmlPage(res, ERROR_STATUS.config, problemPage('The config needs a fix', err.message, `Fix <code>${esc(paths.config)}</code> and reload this page.`))
      }
    }

    /** `/`: the configured renderer, at its own URL, so its files resolve below its root. */
    const home = (res: http.ServerResponse, query: string) =>
      withConfig(res, (config) => res.writeHead(302, { location: `/r/${defaultRenderer(config, renderersOf(config, contributedRenderers(extensions.accepted())), heldRenderers(extensions.refused())).name}/${query}`, ...FRESH }).end())

    /** A declared renderer: trusted like the tower page, at the tower's origin, so `/tower.js` calls the routes directly. */
    const rendered = (req: http.IncomingMessage, res: http.ServerResponse, name: string, file: string | undefined, query: string) =>
      withConfig(res, (config) => {
        const renderers = renderersOf(config, contributedRenderers(extensions.accepted()))
        const renderer = renderers.find((r) => r.name === name)
        const built = renderers.filter((r) => r.available).map((r) => `<a href="/r/${esc(r.name)}/">${esc(r.name)}</a>`).join(', ')
        const held = heldRenderers(extensions.refused())
        if (!renderer && Object.hasOwn(held, name)) return htmlPage(res, ERROR_STATUS.unavailable, problemPage(`The renderer "${name}" isn't served`, held[name].why.replace(/^./, (c) => c.toUpperCase()), `What to do: ${esc(held[name].fix)}. Then reload this page, or open one that is built: ${built}.`))
        if (!renderer) return htmlPage(res, ERROR_STATUS.not_found, problemPage(`No renderer "${name}"`, `The renderers are ${renderers.map((r) => r.name).join(', ')}`, `Declare it in <code>renderers</code> in <code>${esc(paths.config)}</code>, or open one that is built: ${built}.`))
        if (file === undefined) return res.writeHead(302, { location: `/r/${name}/${query}`, ...FRESH }).end()
        if (!renderer.available) {
          const entry = path.join(renderer.root, renderer.entry)
          const how = isBundledDir(renderer.root) ? `Run <code>npm run build</code> in <code>${esc(REPO)}</code>` : 'Build the renderer into its root'
          return htmlPage(res, ERROR_STATUS.unavailable, problemPage(`${name} isn't built`, `${entry} doesn't exist`, `${how} and reload this page, or open one that is built: ${built}.`))
        }
        const full = servedFile(renderer, file || renderer.entry)
        const available = full && statSync(full, { throwIfNoEntry: false })?.isFile()
        if (file.endsWith('.js') && /^\?tower-hash=[0-9a-f]{10}$/.test(query)) {
          if (available) {
            for (const graphs of rendererGraphs.values()) {
              for (const graph of graphs) {
                const text = graph.get(req.url!)
                if (text !== undefined) return immutableModule(req, res, text)
              }
            }
          }
          res.setHeader('cache-control', 'no-store')
          return fail(res, 'not_found', `This revision of "${file}" is no longer available. Reload the page to load the current version.`)
        }
        if (!available) return fail(res, 'not_found', `The renderer "${name}" serves no "${file}"`)
        if (mediaTypeOf(full) !== 'text/html') return keptFile(req, res, full, ANY_ORIGIN)
        return preloaded(req, res, renderer, `/r/${name}/${file}`, full, themeUrls(themesNow(config))[themedAs(renderer)] ?? [])
      })

    /** Each renderer's themes as the config and the accepted extensions give them now. */
    const themesNow = (config: Config): Themes => themesOf(config, offeredThemes(extensions.accepted()))

    /** The theme a query picks in place of the config's: `?theme=<id>`, `?theme=` for the renderer's own look; absent, none. */
    const pickOf = (search: string): { theme: string | null } | undefined => {
      const query = new URLSearchParams(search)
      return query.has('theme') ? { theme: query.get('theme') || null } : undefined
    }

    /** Why a renderer's themes can't pick `theme`: no accepted extension offers it there. */
    const notOffered = (res: http.ServerResponse, name: string, theme: string) =>
      fail(res, 'not_found', `No extension the tower accepted offers the theme "${theme}" to the renderer "${name}": board.offeredThemes lists those it offers`)

    /**
     * `/renderers/<name>/themes.css`: the stylesheet importing the renderer's themes, empty when it has none; with
     * `?theme=`, the themes picking that one in place of the config's (`themesPicking`), each imported with the same query.
     */
    const themesCss = (req: http.IncomingMessage, res: http.ServerResponse, name: string, search: string) =>
      withConfig(res, (config) => {
        const pick = pickOf(search)
        if (!pick) return revalidated(req, res, 'text/css', themeSheet(themeUrls(themesNow(config))[name] ?? []))
        const files = themesPicking(config, offeredThemes(extensions.accepted()), name, pick.theme)
        if (!files) return notOffered(res, name, String(pick.theme))
        return revalidated(req, res, 'text/css', themeSheet(pickedThemeUrls(name, files, pick.theme)))
      })

    /**
     * Theme `n` of a renderer: its stylesheet alone, of the list `?theme=` picks when it names one. Only the renderer's
     * pages and the frames they draw load it, at the tower's origin, so it carries no CORS header.
     */
    const themeServed = (res: http.ServerResponse, name: string, n: number, file: string, search: string) =>
      withConfig(res, (config) => {
        const pick = pickOf(search)
        const files = pick ? themesPicking(config, offeredThemes(extensions.accepted()), name, pick.theme) : themesNow(config)[name]
        if (pick && !files) return notOffered(res, name, String(pick.theme))
        const theme = themeFile({ [name]: files ?? [] }, name, n, file)
        const offered = Object.values(offeredThemes(extensions.accepted())).flat().find((t) => t.file === theme)
        const full = theme && offered ? inside(offered.dir, theme) : theme
        return full ? serveFile(res, full, {}) : fail(res, 'not_found', `The renderer "${name}" has no theme ${n} that serves "${file}"`)
      })

    /**
     * `html` linking the stylesheet that imports a renderer's themes, naming their URLs: at the end of its head, or of
     * the document when it writes no `</head>`, after `/design.css` either way, which declares the layers first.
     */
    const withThemes = (html: string, renderer: string, themes: string[]) => {
      const link = `<link rel="stylesheet" href="/renderers/${encodeURIComponent(renderer)}/themes.css" data-tower-themes="${esc(themes.join(' '))}">\n`
      return html.includes('</head>') ? html.replace('</head>', `${link}</head>`) : html + link
    }

    /**
     * `html` naming the renderer whose themes its page draws in, when it draws in another's (`themesOf`), as
     * `data-tower-themes-of` on its root, read by `/tower.js` as it loads: on its `<html>` tag, or on one put after
     * its doctype when it writes none, whose attributes the parser gives the root.
     */
    const withThemesOf = (html: string, renderer: Renderer) => {
      const of = declaredOf(renderer)?.themesOf
      if (!of) return html
      const attribute = ` data-tower-themes-of="${esc(of)}"`
      return /<html\b/i.test(html) ? html.replace(/<html\b/i, (tag) => tag + attribute) : html.replace(/^(\s*<!doctype[^>]*>)?/i, (doctype) => `${doctype}<html${attribute}>`)
    }

    /**
     * A renderer's html page with what its module scripts import, at any depth: an import map naming each file and
     * package at its hashed URL, so a reload asks only for what changed, unless the page has its own map; a
     * `modulepreload` link for each module, so the browser asks for them all at once, not one level of imports after
     * another; and, when the renderer has `themes` (their URLs), the stylesheet importing them, naming them, so the page
     * draws themed from its first frame and its scripts run once the themes have loaded (`/tower.js` follows a change of
     * them).
     */
    async function preloaded(req: http.IncomingMessage, res: http.ServerResponse, renderer: Renderer, url: string, file: string, themes: string[]) {
      const read = withThemesOf(readFileSync(file, 'utf8'), renderer)
      const html = themes.length ? withThemes(read, themedAs(renderer), themes) : read
      const own = `/r/${renderer.name}/`
      const textOf = (module: string) => {
        if (!module.startsWith(own)) return moduleText(module)
        const found = servedFile(renderer, decodeURIComponent(module.slice(own.length)))
        return Promise.resolve(found && path.extname(found) === '.js' && statSync(found, { throwIfNoEntry: false })?.isFile() ? readFileSync(found, 'utf8') : undefined)
      }
      const entries = moduleEntries(html, url)
      const modules = await moduleGraph(entries.map((e) => e.url.pathname), textOf)
      const mapped = /<script\b[^>]*\btype\s*=\s*["']?importmap/i.test(html)
      const imports = mapped ? {} : importMap(modules)
      remember(`${renderer.name}:${file}`, imports, modules)
      const preloads = withPreloads(withModuleUrls(html, entries, imports), [...new Set([...modules.keys()].map((m) => imports[m] ?? m))])
      return sendBody(req, res, 200, { 'content-type': FILE_TYPES['.html'], ...FRESH, ...ANY_ORIGIN }, mapped ? preloads : withImportMap(preloads, imports))
    }

    /** A module's text as the tower serves it at `url`, if it serves one there: what a page's imports reach. */
    async function moduleText(url: string): Promise<string | undefined> {
      const source = servedModule(url)
      if (source) return source
      const client = /^\/x\/(?<cap>[a-z][a-z0-9-]*)\/(?<file>.+)$/.exec(url)?.groups
      const found = client && (client.cap === 'tower' ? clientSource(CORE_VIEWS_DIR, client.file!) : clientFileOf(client.cap!, client.file!))
      if (!found) return undefined
      return path.extname(found) === '.ts' ? clientModule(found) : readFileSync(found, 'utf8')
    }

    /** The client folder of the extension providing `cap` and the extension's own folder: the running one's, else the bundled one's. */
    function clientDirOf(cap: string): { client: string; within: string } | undefined {
      const live = extensions.live(cap)
      if (live.t === 'up') return live.a.manifest.client === undefined ? undefined : { client: path.join(live.a.dir, live.a.manifest.client), within: live.a.dir }
      const client = bundledClient(cap)
      return client === undefined ? undefined : { client, within: path.join(BUNDLED_DIR, cap) }
    }

    /** The source the client folder of the extension providing `cap` serves at `file`, which stays inside the extension's folder. */
    function clientFileOf(cap: string, file: string): string | undefined {
      const dir = clientDirOf(cap)
      const source = dir && clientSource(dir.client, file)
      return source && inside(dir.within, source)
    }

    /**
     * A file of the client folder of the extension providing `cap`: the running one's, else the bundled one's, so a
     * renderer built on a bundled client keeps loading while that extension is off. A `.ts` source is served bundled.
     */
    async function clientFile(req: http.IncomingMessage, res: http.ServerResponse, cap: string, file: string) {
      if (cap === 'tower') return coreViewFile(req, res, file)
      if (!clientDirOf(cap)) return fail(res, 'not_found', `No running extension provides ${cap} with a client folder`)
      const source = clientFileOf(cap, file)
      if (!source) return fail(res, 'not_found', `${cap}'s client serves no "${file}"`)
      if (path.extname(source) === '.ts') {
        return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, await clientModule(source))
      }
      return keptFile(req, res, source, ANY_ORIGIN)
    }

    /** The folder of the accepted extension providing `cap`: what every file it serves stays inside. */
    const extensionDir = (cap: string): string | undefined => extensions.accepted().find((a) => a.provides === cap)?.dir

    /**
     * The file `renderer` serves at `file`: below its root, and inside the folder of the extension contributing it while
     * its root is still in that folder. A root the config sets elsewhere is the user's, measured against itself alone.
     */
    function servedFile(renderer: Renderer, file: string): string | undefined {
      const full = rendererFile(renderer, file)
      const extension = renderer.from && extensionDir(renderer.from)
      const rel = extension && path.relative(extension, renderer.root)
      const within = extension && !rel!.startsWith('..') && !path.isAbsolute(rel!) ? extension : undefined
      return full && within ? inside(within, full) : full
    }

    /** A module of the core's views (`CORE_VIEWS`, `views.ts`), served from `src/views/` as a client is. */
    async function coreViewFile(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
      const source = clientSource(CORE_VIEWS_DIR, file)
      if (!source) return fail(res, 'not_found', `The core serves no view module "${file}"`)
      return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, await clientModule(source))
    }

    /** Every renderer, and the name of the one `/` opens, which says so itself when nothing serves that name. */
    function renderersRead(): ReadReply {
      const config = readConfig()
      const renderers = renderersOf(config, contributedRenderers(extensions.accepted()))
      const reach = layoutReachOf(extensions.accepted().map((a) => a.manifest))
      return json({ default: defaultName(config), renderers: withLayoutProblems(renderers, reach) } satisfies Reads['renderers'])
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

    /** An item's file: the store's, or else the one an extension contributes under its id; `undefined` with neither. */
    const itemFile = (project: string, collection: string, id: string): string | undefined => {
      const own = itemPath(paths, project, collection, id)
      if (existsSync(own)) return own
      const item = contributedTo(readConfig(), project, collection, extensions.registry().stores).find((i) => i.id === id)
      const within = item?.from && extensionDir(item.from)
      return item?.file && within ? inside(within, item.file) : item?.file
    }

    const isDeclared = (project: string, collection: string) => collectionOn(readConfig(), project, collection, extensions.registry().stores) !== undefined

    const serveFile = (res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders) => serveBytes(res, file, headers, readFileSync)

    /** Whether a script is reading the response (`sec-fetch-dest: empty`), not loading it as a page or a frame. */
    const scriptRead = (req: http.IncomingMessage) => req.headers['sec-fetch-dest'] === 'empty'

    /**
     * A file served sandboxed: an html page with `/frame-picks.js` and `/frame-keys.js` appended after it, which keeps its doctype first;
     * read by a script, the file as written.
     */
    const serveSandboxed = (req: http.IncomingMessage, res: http.ServerResponse, file: string) =>
      mediaTypeOf(file) === 'text/html' && !scriptRead(req)
        ? serveBytes(res, file, sandboxed(file), (f) => readFileSync(f, 'utf8') + FRAME_KEYS_TAG)
        : serveFile(res, file, sandboxed(file))

    /**
     * A file the shown read serves, sandboxed: an html page loaded as a page with its local module scripts bundled into
     * it (`bundledPage`), since at the null origin it runs at no module beside it would load; any other file as written.
     */
    const serveShown = async (req: http.IncomingMessage, res: http.ServerResponse, file: string, id: string) => {
      if (mediaTypeOf(file) !== 'text/html' || scriptRead(req)) return serveSandboxed(req, res, file)
      const { html } = await shownPage(id, file, readFileSync(file, 'utf8'))
      serveBytes(res, file, sandboxed(file), () => html + FRAME_KEYS_TAG)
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

    /** Bytes a read made, sent as they are with their type, under the headers a shown file of that type gets. */
    const serveMade = (res: http.ServerResponse, { type, bytes }: ReadBytes) =>
      res.writeHead(200, { 'content-type': type, 'content-length': bytes.byteLength, ...FRESH, ...sandboxedAs(type) }).end(bytes)

    /** Media whose format is compressed already: gzip would spend the work and save nothing. */
    const COMPRESSED = /^(image\/(?!svg)|video\/|audio\/|font\/)/

    /**
     * A file the browser keeps but asks about each time, answered 304 while the file's identity (inode, mtime, size)
     * is the one it holds, so an edit on disk reaches the next load without the file read or hashed to know it:
     * gzipped when its format isn't compressed already, the bytes a range asks for as they are.
     */
    const keptFile = (req: http.IncomingMessage, res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders) => {
      const { ino, mtimeNs, size } = statSync(file, { bigint: true })
      const etag = `"${ino.toString(36)}-${mtimeNs.toString(36)}-${size.toString(36)}"`
      const kept = { 'cache-control': 'no-cache', etag, ...headers }
      if (req.headers['if-none-match'] === etag) return res.writeHead(304, kept).end()
      const body = readFileSync(file)
      const type = FILE_TYPES[path.extname(file)] ?? UNKNOWN_TYPE
      if (req.headers.range !== undefined || COMPRESSED.test(type)) return serveBytes(res, file, kept, () => body)
      return sendBody(req, res, 200, { 'content-type': type, 'accept-ranges': 'bytes', ...kept }, body)
    }

    const serveBytes = (res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders, read: (file: string) => Buffer | string) => {
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return fail(res, 'not_found', `"${file}" is not a file`)
      const content = read(file)
      const body = typeof content === 'string' ? Buffer.from(content) : content
      const head = { 'content-type': FILE_TYPES[path.extname(file)] ?? UNKNOWN_TYPE, 'accept-ranges': 'bytes', ...FRESH, ...headers }
      const range = byteRange(res.req.headers.range, body.length)
      if (range === undefined) return res.writeHead(200, { ...head, 'content-length': body.length }).end(body)
      if (range === 'unsatisfiable') return res.writeHead(416, { ...head, 'content-range': `bytes */${body.length}` }).end()
      const slice = body.subarray(range.start, range.end + 1)
      res.writeHead(206, { ...head, 'content-range': `bytes ${range.start}-${range.end}/${body.length}`, 'content-length': slice.length }).end(slice)
    }

    /** The mux's verbs, which hold this server's connections: every other verb is the dispatch's. */
    const MUX: { [R in keyof typeof TRANSPORT]: (input: RouteInput[R], caller: Caller) => Answer | Promise<Answer> } = { 'mux/watch': muxWatch, 'mux/unwatch': muxUnwatch }

    /**
     * The largest command body read: an `upload` of the largest file it takes, base64, with room to spare. The other
     * large requests are a `collection/write` of a self-contained html item and a `reviews/append` carrying a diff.
     */
    const MAX_BODY = Math.ceil((UPLOAD_LIMIT * 4) / 3) + 1_000_000

    /** A command's body, or `undefined` once it passes `MAX_BODY`: the rest is left unread. */
    const readBody = (req: http.IncomingMessage): Promise<string | undefined> =>
      new Promise((resolve) => {
        if (Number(req.headers['content-length']) > MAX_BODY) return resolve(undefined)
        const chunks: Buffer[] = []
        let size = 0
        const onData = (chunk: Buffer) => {
          size += chunk.length
          if (size <= MAX_BODY) return void chunks.push(chunk)
          req.off('data', onData).pause()
          resolve(undefined)
        }
        req.on('data', onData)
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      })

    const send = (res: http.ServerResponse, answer: unknown) =>
      res.writeHead(isApiError(answer) ? ERROR_STATUS[answer.code] : 200, { 'content-type': 'application/json' }).end(JSON.stringify(answer))

    const fail = (res: http.ServerResponse, code: ErrorCode, message: string) => send(res, apiError(code, message))

    /** What a read is asked: its path's named groups, decoded (an optional group that didn't match is `undefined`), its query parsed, and who reads. */
    type Asked<Q> = { params: Record<string, string | undefined>; query: Q; caller: Caller }

    /**
     * What a read answers: a body sent as JSON, its status an error's when it is one; or a file, served sandboxed, with
     * `shownBy`, the session whose shown read serves it, when that read's pages are served with their modules bundled.
     */
    type ReadReply = { t: 'json'; body: unknown; headers?: http.OutgoingHttpHeaders } | { t: 'file'; file: string; shownBy?: string }

    const json = (body: unknown): ReadReply => ({ t: 'json', body })

    const failed = (code: ErrorCode, message: string): ReadReply => json(apiError(code, message))

    /** A read's reply over HTTP: a file sandboxed as the request loads it, a page or a script's read. */
    const write = (req: http.IncomingMessage, res: http.ServerResponse, reply: ReadReply) => {
      if (reply.t === 'file') return reply.shownBy === undefined ? serveSandboxed(req, res, reply.file) : serveShown(req, res, reply.file, reply.shownBy)
      if (reply.headers) setHeaders(res, reply.headers)
      send(res, reply.body)
    }

    /** The media types beside `text/*` whose files are text. */
    const TEXT_TYPES = new Set(['application/json', 'application/x-ndjson', 'image/svg+xml'])

    const isText = (type: string) => type.startsWith('text/') || TEXT_TYPES.has(type)

    /**
     * A read's reply as an extension takes it: a copy of the body, a text file's text as written, or any other file's
     * bytes with its media type, read without holding the tower and refused past `READ_BYTES_LIMIT`.
     */
    const taken = async (reply: ReadReply): Promise<unknown> => {
      if (reply.t === 'json') return JSON.parse(JSON.stringify(reply.body))
      const stat = statSync(reply.file, { throwIfNoEntry: false })
      if (!stat?.isFile()) return apiError('not_found', `"${reply.file}" is not a file`)
      const type = mediaTypeOf(reply.file)
      if (isText(type)) return readFileSync(reply.file, 'utf8')
      const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
      if (stat.size > READ_BYTES_LIMIT) return apiError('invalid', `"${reply.file}" holds ${mb(stat.size)}, past the ${mb(READ_BYTES_LIMIT)} ctx.read answers of a file that isn't text: GET of the read's path over HTTP serves it whole`)
      const buf = await readFile(reply.file)
      return { t: 'bytes', type, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) } satisfies ReadBytes
    }

    const isMux = (name: string): name is keyof typeof TRANSPORT => Object.hasOwn(TRANSPORT, name)

    /** The caller a request claims: a worker by the `tower` command's session header, else the user. */
    const callerOf = (req: http.IncomingMessage): Caller => {
      const session = req.headers[CALLER_HEADERS.session]
      const via = req.headers[CALLER_HEADERS.client] === 'cli' ? 'cli' : 'http'
      return typeof session === 'string' && session ? { t: 'worker', id: session, via, within: [] } : { t: 'user', via, within: [] }
    }

    /**
     * A deprecated verb's or read's answer says so (RFC 9745): `Deprecation` dated `@0`, since a manifest names the version
     * it was deprecated in and no date, and a `Link` to what to use instead.
     */
    const deprecation = (deprecated: Deprecated): http.OutgoingHttpHeaders => {
      const use = deprecated.use && qualifiedOf(deprecated.use)
      return { deprecation: '@0', ...(use && { link: `</${use.cap === 'tower' ? use.name : deprecated.use}>; rel="successor-version"` }) }
    }

    const deprecate = (res: http.ServerResponse, deprecated: Deprecated | undefined) => {
      if (deprecated) setHeaders(res, deprecation(deprecated))
    }

    const setHeaders = (res: http.ServerResponse, headers: http.OutgoingHttpHeaders) => {
      for (const [name, value] of Object.entries(headers)) res.setHeader(name, value!)
    }

    const parseJson = (text: string): { json: unknown } | undefined => {
      try {
        return { json: JSON.parse(text) }
      } catch {
        return undefined
      }
    }

    /**
     * Every command: the mux's handled here, every other verb through the dispatch, the core's as `tower/<verb>`, which
     * parses its body and checks its reply.
     */
    async function command(req: http.IncomingMessage, res: http.ServerResponse, route: string) {
      const core = Object.hasOwn(VERBS, route)
      const q = qualifiedOf(route)
      if (!core && !isMux(route) && (!q || q.cap === 'tower')) return fail(res, 'not_found', `No verb "${route}"`)
      if (core || isMux(route)) perf.active?.route(res, `POST /${route}`)
      else if (perf.active && q) {
        const live = extensions.live(q.cap)
        if (live.t === 'up' && Object.hasOwn(live.a.manifest.verbs ?? {}, q.name)) perf.active.route(res, `POST /${route}`)
      }
      const text = await readBody(req)
      if (text === undefined) {
        res.setHeader('connection', 'close')
        return fail(res, 'invalid', `The body is over ${megabytes(MAX_BODY)}`)
      }
      const body = parseJson(text)
      if (!body) return fail(res, 'invalid', 'The body is not JSON')
      if (isMux(route)) {
        const input = TRANSPORT[route].input.safeParse(body.json)
        if (!input.success) return fail(res, 'invalid', z.prettifyError(input.error))
        return send(res, await (MUX[route] as (input: unknown, caller: Caller) => Answer | Promise<Answer>)(input.data, callerOf(req)))
      }
      if (!core) deprecate(res, dispatch.deprecationOf(q!.cap, q!.name))
      send(res, await dispatch.call(core ? `tower/${route}` : route, body.json, callerOf(req)))
    }

    const LOOPBACK_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`])

    /**
     * A name from the config's `hosts`, reached at the tower's port or, through a proxy, at the scheme's default port,
     * where the page may be served over https. Read on each request, so an edit to `hosts` holds at once.
     */
    const namedHostOrigins = (host: string): string[] =>
      towerHosts(readConfig()).some((name) => host === name || host === `${name}:${PORT}`) ? [`http://${host}`, `https://${host}`] : []

    /**
     * Any page open in the browser can reach the tower: through DNS rebinding, under a foreign Host, or with a
     * cross-site POST, which browsers send without a preflight but always mark with its Origin. A GET passes on its Host
     * alone: no read changes the system (what it writes is `cache/`), and a page at another origin can't read the answer.
     */
    const isFromTower = (req: http.IncomingMessage): boolean => {
      const host = req.headers.host ?? ''
      const origins = LOOPBACK_HOSTS.has(host) ? [`http://${host}`] : namedHostOrigins(host)
      return origins.length > 0 && (req.method !== 'POST' || origins.includes(req.headers.origin ?? ''))
    }

    type Served = {
      req: http.IncomingMessage
      res: http.ServerResponse
      /** The path's named groups, decoded; an optional group that didn't match is `undefined`. */
      params: Record<string, string | undefined>
      /** The url's query string with its `?`, or `''`: what a redirect carries on. */
      search: string
    }

    /** Every read the API declares: the keys of `Reads` and of `QUERIES`. */
    type ReadName = keyof Reads | Query

    /** A read's query schema in `QUERIES`, or none for a read that takes no query. */
    type QueryOf<N extends ReadName> = N extends Query ? (typeof QUERIES)[N] : z.ZodUnknown

    /** What a GET route that is no API read is: a page the tower serves, a stream, or the API's own description. */
    type Kind = 'page' | 'stream' | 'schema'

    /**
     * A GET route: `path` matched against the pathname, its named groups the params; the query string parsed by the
     * read's schema in `QUERIES` before `serve` runs, refused as `invalid` when it doesn't parse, and ignored by a route
     * that declares none. An entry is the API read it `read`s, a name of `Reads` or `QUERIES`, or says its `kind`.
     */
    type StreamDoc = { description: string; read?: string; message?: object }

    /** A route the tower serves on the response itself: a page, a stream or the schema. */
    type PlainRoute = { path: RegExp; kind: Kind; stream?: StreamDoc; serve(served: Served): unknown }

    /** An API read: its answer as a value, written over HTTP by `route` and taken by `read` for an extension's `ctx.read`. */
    type ApiRoute<N extends ReadName = ReadName> = { path: RegExp; read: N; query?: z.ZodType; answer(asked: Asked<z.output<QueryOf<N>>>): ReadReply | Promise<ReadReply> }

    type Read = PlainRoute | ApiRoute

    const apiRead = <N extends ReadName>(name: N, entry: Pick<ApiRoute<N>, 'path' | 'answer'>): ApiRoute<N> => ({
      ...entry,
      read: name,
      query: name in QUERIES ? QUERIES[name as Query] : undefined,
    })

    const plain = (kind: Kind, entry: Pick<PlainRoute, 'path' | 'serve'>): PlainRoute => ({ ...entry, kind })

    const streamRead = (stream: StreamDoc, entry: Pick<PlainRoute, 'path' | 'serve'>): PlainRoute => ({ ...plain('stream', entry), stream })

    type BoardStream = typeof streamBoard

    /** A board stream with the viewer and renderer its query names. */
    const boardStream = (req: http.IncomingMessage, res: http.ServerResponse, search: string, open: BoardStream) => {
      const query = new URLSearchParams(search)
      const viewer = query.get('viewer') ?? undefined
      const renderer = query.get('renderer') ?? undefined
      if (viewer !== undefined && !VIEWER_ID.test(viewer)) return fail(res, 'invalid', `viewer ${JSON.stringify(viewer)} is no viewer id: 8 to 64 letters, digits and dashes`)
      if (renderer !== undefined && (viewer === undefined || !VIEWER_RENDERER.test(renderer))) return fail(res, 'invalid', `renderer ${JSON.stringify(renderer)} names no renderer of a viewer: give viewer too, and a renderer's name`)
      return open(req, res, viewer === undefined ? undefined : { viewer, ...(renderer !== undefined && { renderer }) })
    }

    /** Every GET route but the served files: reads, the streams, the renderers and the floors' pages. */
    const READS = [
      plain('page', { path: /^\/$/, serve: ({ res, search }) => home(res, search) }),
      streamRead({
        description: 'The whole system as one view, again whenever it changes.',
        read: "GET /board is SSE, one `data:` line per change, each a `message`: an envelope, the board is its `board` field. A page names itself with `?viewer=<id>`, which `viewer/active` and `viewer/selected` (1.172) then take, and its renderer with `&renderer=<name>` (1.129). One event: `curl -sN -m 2 <address>/board | grep -m1 '^data:' | cut -c7-`",
        message: boardSchema,
      }, { path: /^\/board$/, serve: ({ req, res, search }) => boardStream(req, res, search, streamBoard) }),
      streamRead({
        description: 'The board as changes: the whole board first, then each change from the board before it.',
        read: "GET /board/changes is SSE: its first event is /board's envelope with the whole `board`, and so is any event that starts the chain again (after the tower could not build a board, or once a client that fell behind has caught up); every other is `{v, served, change}`, the board before it with `change` applied, its shape in src/shared/board-patch.ts. Takes /board's `viewer` and `renderer`.",
      }, { path: /^\/board\/changes$/, serve: ({ req, res, search }) => boardStream(req, res, search, streamChanges) }),
      apiRead('perf', { path: /^\/perf$/, answer: () => json(perf.read()) }),
      apiRead('board/workers', { path: /^\/board\/workers$/, answer: async () => json(workerDirectory(await observedBoard()) satisfies Reads['board/workers']) }),
      apiRead('board/workers/<id>', {
        path: /^\/board\/workers\/(?<id>[^/]+)$/,
        answer: async ({ params }) => {
          const session = params.id!
          const context = workerContext(await observedBoard(), session)
          return context ? json(context) : failed('not_found', `The tower has no session "${session}"`)
        },
      }),
      apiRead('board/summary', { path: /^\/board\/summary$/, answer: ({ query }) => summaryRead(query) }),
      apiRead('messaging/pending', { path: /^\/messaging\/pending$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/pending'](query, caller)) }),
      apiRead('messaging/reach', { path: /^\/messaging\/reach$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/reach'](query, caller)) }),
      apiRead('messaging/activity', { path: /^\/messaging\/activity$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/activity'](query, caller)) }),
      apiRead('messaging/sent', { path: /^\/messaging\/sent$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/sent'](query, caller)) }),
      apiRead('document/<project>/<repo>/<path>', { path: /^\/document\/(?<project>[^/]+)\/(?<repo>[^/]+)\/(?<path>.+)$/, answer: ({ params, query }) => {
        const home = `doc:${params.project}/${params.repo}/${params.path}`
        const file = messaging.documentFile(home, query.checkout)
        return file ? { t: 'file', file } : failed('not_found', `No copy of ${home} is available in the repo or its worktrees`)
      } }),
      apiRead('messaging/participants', { path: /^\/messaging\/participants$/, answer: ({ query }) => json(messaging.reads['messaging/participants'](query)) }),
      apiRead('messaging/documents', { path: /^\/messaging\/documents$/, answer: ({ query }) => json(messaging.reads['messaging/documents'](query)) }),
      apiRead('messaging/locations', { path: /^\/messaging\/locations$/, answer: ({ query }) => json(messaging.reads['messaging/locations'](query)) }),
      apiRead('messaging/threads', { path: /^\/messaging\/threads$/, answer: ({ query }) => json(messaging.reads['messaging/threads'](query)) }),
      apiRead('messaging/thread/<m>', { path: /^\/messaging\/thread\/(?<m>m?\d+)$/, answer: async ({ params, query, caller }) => json(await messaging.reads['messaging/thread/<m>'](params.m!, query, caller)) }),
      apiRead('messaging/history', { path: /^\/messaging\/history$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/history'](query, caller)) }),
      apiRead('messaging/facts', { path: /^\/messaging\/facts$/, answer: ({ query }) => json(messaging.reads['messaging/facts'](query)) }),
      apiRead('messaging/channels', { path: /^\/messaging\/channels$/, answer: () => json(messaging.reads['messaging/channels']()) }),
      apiRead('messaging/cooldown', { path: /^\/messaging\/cooldown$/, answer: async ({ caller }) => json(await messaging.reads['messaging/cooldown'](caller)) }),
      apiRead('messaging/follows', { path: /^\/messaging\/follows$/, answer: async ({ query, caller }) => json(await messaging.reads['messaging/follows'](query, caller)) }),
      apiRead('messaging/followers', { path: /^\/messaging\/followers$/, answer: ({ query }) => json(messaging.reads['messaging/followers'](query)) }),
      apiRead('messaging/notice', { path: /^\/messaging\/notice$/, answer: ({ caller }) => json(messaging.reads['messaging/notice'](caller)) }),
      streamRead({ description: 'The screen, terminal, shell, job, version and messaging streams on one connection; POST /mux/watch {mux, key, path} adds one, /mux/unwatch {mux, key} drops it.' }, { path: /^\/mux$/, serve: ({ req, res }) => openMux(req, res) }),
      plain('schema', { path: /^\/schema$/, serve: ({ res }): void => void res.writeHead(200, { 'content-type': 'application/json' }).end(apiSchema()) }),
      apiRead('origins', { path: /^\/origins$/, answer: () => origins() }),
      apiRead('config', { path: /^\/config$/, answer: () => json(readConfigFile(paths.config) satisfies Reads['config']) }),
      apiRead('extensions', {
        path: /^\/extensions$/,
        answer: () => {
          const read = extensions.read()
          const cards = latestBoard().floors.flatMap((f) => f.cards)
          return json({ ...read, extensions: read.extensions.map((e) => ({ ...e, exempted: exemptionsBy(cards, e.provides), words: extensions.words(e.id) })) } satisfies Reads['extensions'])
        },
      }),
      apiRead('extensions/preview', { path: /^\/extensions\/preview$/, answer: ({ query }) =>
          (BUNDLED as readonly string[]).includes(query.id)
            ? failed('invalid', `${query.id} is a bundled extension's id, whose folder the config never replaces: preview yours under an id of its own, with provides: "${query.id}" to replace the bundled one`)
            : json(previewIn(readConfig(), query) satisfies Reads['extensions/preview']),
      }),
      apiRead('patterns', { path: /^\/patterns$/, answer: () => json(readPatterns() satisfies Reads['patterns']) }),
      apiRead('renderers', { path: /^\/renderers$/, answer: () => renderersRead() }),
      plain('page', { path: /^\/renderers\/(?<name>[\w-]+(?:\.[\w-]+)?)\/themes\.css$/, serve: ({ req, res, params, search }) => themesCss(req, res, params.name!, search) }),
      plain('page', { path: /^\/renderers\/(?<name>[\w-]+(?:\.[\w-]+)?)\/themes\/(?<n>\d+)\/(?<file>.+)$/, serve: ({ res, params, search }) => themeServed(res, params.name!, Number(params.n), params.file!, search) }),
      apiRead('archive/<project>', { path: /^\/archive\/(?<project>[\w-]+)$/, answer: ({ params }) => archive(params.project!) }),
      apiRead('conversations/<id>', { path: /^\/conversations\/(?<id>[\w-]+)$/, answer: ({ params }) => conversations(params.id!) }),
      apiRead('conversations/<id>/<conversation>', { path: /^\/conversations\/(?<id>[\w-]+)\/(?<conversation>[\w-]+)$/, answer: ({ params }) => conversation(params.id!, params.conversation!) }),
      apiRead('conversations/<id>/tool/<call>', { path: /^\/conversations\/(?<id>[\w-]+)\/tool\/(?<call>[\w-]+)$/, answer: ({ params }) => toolCall(params.id!, params.call!) }),
      apiRead('changes/<id>', { path: /^\/changes\/(?<id>[\w-]+)$/, answer: ({ params, query }) => changes(params.id!, query) }),
      plain('stream', { path: /^\/screen\/(?<id>[\w-]+)$/, serve: ({ req, res, params }) => streamScreen(params.id!, req, res) }),
      plain('stream', { path: /^\/shell\/(?<id>[\w-]+)$/, serve: ({ req, res, params }) => streamPty(shellStream, params.id!, req, res) }),
      plain('stream', { path: /^\/job\/(?<id>[\w-]+)\/screen$/, serve: ({ req, res, params }) => streamPty(jobStream, params.id!, req, res) }),
      apiRead('jobs', { path: /^\/jobs$/, answer: () => json(jobsNow(system.jobs(), heldIds()) satisfies Reads['jobs']) }),
      apiRead('stats', { path: /^\/stats$/, answer: ({ query }) => statsRead(query) }),
      apiRead('landing', { path: /^\/landing$/, answer: ({ query }) => landingRead(query) }),
      apiRead('upload/<name>', {
        path: /^\/upload\/(?<name>[^/]+)$/,
        answer: ({ params }) => {
          const file = uploadedFile(params.name!)
          return file && mediaTypeOf(file).startsWith('image/') ? { t: 'file', file } : failed('not_found', 'Temporary image upload missing. Attach the file again.')
        },
      }),
      apiRead('collection/<project>/<collection>/<item>', { path: /^\/collection\/(?<project>[\w-]+)\/(?<collection>[\w.-]+)\/(?<item>[^/]+)$/, answer: ({ params }) => collectionItem(params.project!, params.collection!, params.item!) }),
      apiRead('shelf/<project>/<n>', { path: /^\/shelf\/(?<project>[\w-]+)\/(?<n>\d+)$/, answer: ({ params }) => shelf(params.project!, Number(params.n), undefined) }),
      apiRead('titles/collection/<project>/<collection>', { path: /^\/titles\/collection\/(?<project>[\w-]+)\/(?<collection>[\w.-]+)$/, answer: ({ params }) => collectionTitles(params.project!, params.collection!) }),
      apiRead('titles/shelf/<project>/<n>', { path: /^\/titles\/shelf\/(?<project>[\w-]+)\/(?<n>\d+)$/, answer: ({ params }) => shelfTitles(params.project!, Number(params.n)) }),
      apiRead('shelf/<project>/<n>/<file>', { path: /^\/shelf\/(?<project>[\w-]+)\/(?<n>\d+)\/(?<file>.+)$/, answer: ({ params }) => shelf(params.project!, Number(params.n), params.file) }),
      plain('page', { path: /^\/run\/(?<project>[\w-]+)\/(?<n>\d+)(?:\/(?<file>.+))?$/, serve: ({ res, params, search }) => run(res, params.project!, Number(params.n), params.file, search) }),
      plain('page', { path: /^\/r\/(?<name>[\w-]+(?:\.[\w-]+)?)(?:\/(?<file>.*))?$/, serve: ({ req, res, params, search }) => rendered(req, res, params.name!, params.file, search) }),
      plain('page', { path: /^\/x\/(?<cap>[a-z][a-z0-9-]*)\/(?<file>.+)$/, serve: ({ req, res, params }) => clientFile(req, res, params.cap!, params.file!) }),
      apiRead('shown/<id>/<path>', { path: /^\/shown\/(?<id>[\w-]+)(?<path>\/.+)$/, answer: ({ params }) => shownFile(params.id!, params.path!) }),
      apiRead('thumbnail/<id>/<path>', { path: /^\/thumbnail\/(?<id>[\w-]+)(?<path>\/.+)$/, answer: ({ params }) => shownThumbnail(params.id!, params.path!) }),
      apiRead('titles/shown/<id>', { path: /^\/titles\/shown\/(?<id>[\w-]+)$/, answer: ({ params }) => shownTitles(params.id!) }),
    ] as const satisfies readonly Read[]

    /** A route's pattern as a client reads it: its named groups as `{name}`, an optional tail in brackets. */
    const pathOf = (path: RegExp) =>
      path.source
        .replace(/^\^|\$$/g, '')
        .replace(/\(\?:\\\/\(\?<(\w+)>[^()]*\)\)\?/g, '[/{$1}]')
        .replace(/\(\?<(\w+)>[^()]*\)/g, '{$1}')
        .replaceAll('\\/', '/')

    const keyOf = (entry: Read) => ('read' in entry ? entry.read : pathOf(entry.path).slice(1).replace(/\{(\w+)\}/g, '<$1>') || '/')

    /** The streams: each declared on its `READS` entry, and the one only `/mux` reaches. */
    const describeStreams = (reads: readonly Read[]): Record<string, StreamDoc> => ({
      ...Object.fromEntries(reads.flatMap((entry) => ('stream' in entry && entry.stream ? [[keyOf(entry), entry.stream]] : []))),
      'terminal/<id>': { description: 'The screen stream as an interactive terminal opens it (`TerminalMsg`).' },
      'messaging/live': { description: "Messaging as it is written (`MessagingMsg`): the log's last `n` once watching, then each fact as it is written, a message's and a reaction's with their thread's `root` and `home`. A reader reads `messaging/facts` from its own cursor up to that `n`, so a reconnect loses nothing; `tower.messaging` does both. A reader is no board viewer. @since 2.107" },
      'version/<read>': { description: 'The version of the file a read serves (`shown/<id>/<path>`, a shelf file, a kept item) once watching, then on each change to the file at its path (for a shown html page, to a module file bundled into it too: its version is the latest of theirs): `VersionMsg`, `modifiedAt` in epoch ms or null while there is none. `tower.versions` reads it.' },
    })

    /** Every entry of `READS` as `{ path, kind, query?, reply? }`, keyed by its API read or, for a route that is none, by its path. */
    const describeReads = (reads: readonly Read[]) =>
      Object.fromEntries(
        reads.map((entry) => {
          const path = pathOf(entry.path)
          const kind = 'read' in entry ? 'json' : entry.kind
          const reply = 'read' in entry && Object.hasOwn(READ_REPLIES, entry.read) ? READ_REPLIES[entry.read as keyof typeof READ_REPLIES] : undefined
          return [
            keyOf(entry),
            { path, kind, ...('read' in entry && entry.query && { query: z.toJSONSchema(entry.query, { io: 'input' }) }), ...(reply && { reply: z.toJSONSchema(reply) }) },
          ]
        }),
      )

    const coreVerbs = Object.fromEntries(Object.entries(VERBS).map(([verb, { input, reply }]) => [verb, { input: z.toJSONSchema(input, { io: 'input' }), reply: z.toJSONSchema(reply) }]))
    const coreReads = describeReads(READS)
    const streams = describeStreams(READS)
    const error = z.toJSONSchema(ApiErrorSchema)
    const coreHooks = Object.fromEntries(
      Object.entries(HOOKS).map(([name, { payload, answer, combine, required, absent, field, deadline, description, since }]) => [
        `tower/${name}`,
        {
          payload: z.toJSONSchema(payload),
          answer: z.toJSONSchema(answer),
          failure: required ? 'refuses' : 'reported',
          combine,
          ...(required && { required }),
          ...(absent && { absent }),
          ...(field && { field }),
          deadline: deadline ?? HOOK_DEADLINE,
          description,
          'x-since': since,
        },
      ]),
    )

    /** What a manifest says of a verb or read beside its schemas: its scope and words, and that it is on its way out. */
    const declared = ({ scope, description, deprecated }: { scope: string; description?: string; deprecated?: Deprecated }) => ({
      scope,
      ...(description !== undefined && { description }),
      ...(deprecated && { deprecated }),
    })

    /** The contract for renderers in any language: the core's verbs and reads, and each running extension's by qualified name. */
    const apiSchema = (): string => {
      const accepted = extensions.accepted()
      return readStamps(JSON.stringify({
        v: API_VERSION,
        verbs: {
          ...coreVerbs,
          ...Object.fromEntries(
            accepted.flatMap((a) => Object.entries(a.manifest.verbs ?? {}).map(([name, v]) => [`${a.provides}/${name}`, { input: v.input, reply: v.reply, ...declared(v), ...(v.words && { words: v.words }) }])),
          ),
        },
        reads: {
          ...coreReads,
          ...Object.fromEntries(
            accepted.flatMap((a) =>
              Object.entries(a.manifest.reads ?? {}).map(([name, r]) => [
                `${a.provides}/${name}`,
                {
                  path: `/${a.provides}/${name.replace(/<(\w+)(\.\.\.)?>/g, '{$1$2}')}`,
                  kind: r.serves ?? 'json',
                  ...(r.query && { query: r.query }),
                  ...(r.reply && { reply: r.reply }),
                  ...declared(r),
                },
              ]),
            ),
          ),
        },
        hooks: {
          ...coreHooks,
          ...Object.fromEntries(accepted.flatMap((a) => Object.entries(a.manifest.hooks ?? {}).map(([name, hook]) => [`${a.provides}/${name}`, hook]))),
        },
        flows: FLOWS,
        streams,
        error,
        extension: MANIFEST_SCHEMA,
        cli: { regions: CLI_REGIONS },
      }))
    }

    type ServedReads = Extract<(typeof READS)[number], ApiRoute>['read']

    /** Types only when every read the API declares has an entry in `READS`; otherwise the missing reads are the type. */
    const everyReadServed: Exclude<ReadName, ServedReads> extends never ? true : Exclude<ReadName, ServedReads> = true
    void everyReadServed

    /** A core read's reply to `params` and `query`, the query parsed by the read's schema first, refused as `invalid` when it doesn't parse. */
    const answered = (entry: ApiRoute, params: Asked<unknown>['params'], query: unknown, caller: Caller): ReadReply | Promise<ReadReply> => {
      const parsed = (entry.query ?? z.unknown()).safeParse(query)
      if (!parsed.success) return failed('invalid', refusal(entry.query!, parsed.error))
      return (entry.answer as (asked: Asked<unknown>) => ReadReply | Promise<ReadReply>)({ params, query: parsed.data, caller })
    }

    /**
     * The first of `READS` whose path matches the pathname, its params decoded: an API read answered and its reply
     * written, any other route served; else the read of the extension whose capability the path's first segment names:
     * its reply, or the file it answers, served sandboxed.
     */
    async function route(req: http.IncomingMessage, res: http.ServerResponse, pathname: string, search: string) {
      for (const entry of READS) {
        const match = entry.path.exec(pathname)
        if (!match) continue
        perf.active?.route(res, `GET ${pathOf(entry.path)}`)
        const params = Object.fromEntries(Object.entries(match.groups ?? {}).map(([name, value]) => [name, value === undefined ? undefined : decodeURIComponent(value)]))
        if ('read' in entry) return write(req, res, await answered(entry, params, Object.fromEntries(new URLSearchParams(search)), callerOf(req)))
        return entry.serve({ req, res, params, search })
      }
      const [, cap, ...rest] = pathname.split('/')
      const found = rest.length ? await dispatch.readAt(cap, rest.join('/'), callerOf(req)) : undefined
      if (!found) return fail(res, 'not_found', `Nothing at "${pathname}"`)
      if ('t' in found) return send(res, found)
      perf.active?.route(res, `GET /${cap}/${found.name}`)
      deprecate(res, dispatch.deprecationOf(cap, found.name))
      const answer = await dispatch.read(cap, found.name, found.params, Object.fromEntries(new URLSearchParams(search)), callerOf(req))
      if (found.serves === 'file' && !isApiError(answer)) return serveSandboxed(req, res, (answer as { file: string }).file)
      if (found.serves === 'bytes' && !isApiError(answer)) return serveMade(res, answer as ReadBytes)
      send(res, answer)
    }

    /**
     * A core read by its name in `READS` (`conversations/<id>`), for an extension's `ctx.read`, answered as over HTTP for
     * `caller`: its body (an `ApiError` when it failed), or a file's text as written.
     */
    const read = async (name: string, params: Record<string, string>, query: Record<string, string>, caller: Caller): Promise<unknown> => {
      const deep = tooDeep(caller, `tower/${name}`)
      if (deep) return apiError('refused', deep)
      const entry = READS.find((e): e is Extract<(typeof READS)[number], ApiRoute> => 'read' in e && e.read === name)
      if (!entry) return apiError('not_found', `The core has no read "${name}": \`tower api\` lists them`)
      try {
        return await taken(await answered(entry, params, query, caller))
      } catch (err) {
        return errorOf(err)
      }
    }

    async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
      if (!isFromTower(req)) {
        res.writeHead(403).end()
        return
      }
      const url = req.url ?? '/'
      try {
        decodeURIComponent(url.split('?')[0])
      } catch {
        return fail(res, 'invalid', 'The path has a malformed % escape')
      }
      const asset = STATIC[url]
      const [pathname, search] = url.split('?')
      if (req.method === 'GET') {
        if (asset) {
          perf.active?.route(res, `GET ${url}`)
          return revalidated(req, res, asset[1], readFileSync(asset[0]))
        }
        if (pathname === '/tower.js') {
          perf.active?.route(res, 'GET /tower.js')
          return revalidated(req, res, 'text/javascript', towerClient(servedNow))
        }
        const designAsset = /^\/(design\.css|fonts(?=\/))/.exec(url)
        if (designAsset) {
          perf.active?.route(res, `GET /${designAsset[1]}`)
          return design(req, res, url)
        }
        const module = /^\/(lib|lib-ui|shared|src|vendor)\//.exec(pathname)
        if (module) {
          perf.active?.route(res, `GET /${module[1]}`)
          return served(req, res, pathname)
        }
        return route(req, res, pathname, search === undefined ? '' : `?${search}`)
      }
      if (req.method === 'POST') return command(req, res, pathname.slice(1))
      fail(res, 'not_found', `Nothing at "${pathname}"`)
    }

    /** An error thrown inside an async request handler would otherwise end the whole tower. */
    const server = http.createServer((req, res) => {
      const done = perf.active?.request(res)
      const handled = handle(req, res).catch((err: Error) => {
        console.error(`${req.method} ${req.url}:`, err)
        if (res.headersSent) res.end()
        else send(res, errorOf(err))
      })
      if (done) void handled.then(done)
    })

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(PORT, '127.0.0.1', () => {
        server.off('error', reject)
        resolve()
      })
    })
    /** Messaging's one writer opens only now: a second tower on the same root never holds the port. */
    messaging.open()

    /** Every connection closed, and its streams stopped with it. */
    const stop = async () => {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      for (const timer of stalls.values()) clearTimeout(timer)
      stalls.clear()
      await closed
    }

    return { port: PORT, read, stop }
  },
  halt: ({ stop }) => stop(),
})
export type HttpResource = StartedResource<typeof httpServer>
