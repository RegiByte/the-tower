/**
 * tower.js: the live board and the tower's verbs for a renderer page. Include it with
 *
 *   <script src="/tower.js"></script>
 *
 * and the page gets `window.tower`:
 *
 *   tower.subscribe((board, self) => draw(board))   called with the board held, before `subscribe` returns, or with the
 *                                                   first once the tower answers, then on every change, once for the
 *                                                   changes that arrive together (a resumed stream's); returns unsubscribe
 *   tower.onBoardError((err) => show(err.message))  called now and whenever the tower can't build the board, with an Error whose
 *                                                   `code` is config (until the user fixes the config) or internal; the next
 *                                                   board, through `subscribe`, means it recovered; returns unsubscribe
 *   tower.onChange((change, board, prev) => …)      called on each change, before `subscribe`'s callbacks, with what moved
 *                                                   (`Change`, /lib/board.js), the new board and the one before it; not
 *                                                   for a whole board (the first, after an error or a reconnect the tower
 *                                                   can't resume: one it resumes replays each change), nor in a
 *                                                   framed page, whose boards come whole; returns unsubscribe
 *   await tower.conversations(sessionId)            the saved conversations of every session its worker ran as up to it, its own first,
 *                                                   then each earlier session's, latest first: each with its `session` ({id, callsign,
 *                                                   startedAt}), latest prompt and answer, and `turns`, the last few (config
 *                                                   `brief.pairs`) oldest first, in full, each with Claude's `steps` on the way to its
 *                                                   answer, and `earlier` when it holds turns before them
 *   await tower.conversation(sessionId, id)         one of those conversations with every one of its turns
 *   await tower.toolCall(sessionId, callId)         one tool call of a turn's steps: its input as logged, its permission check, how it ended
 *                                                   and `ask`, the call as the ask about it, one shape for every runtime
 *   await tower.archive(project)                    the project's cards the board leaves out, newest first: read when a past list opens,
 *                                                   and again when `board.archiveAt` or the floor's `archived` moves
 *   await tower.stats({ from, to, bucket, project })  stats over every session's log (`/stats`): every field optional,
 *                                                   times in epoch ms, `bucket` 'hour' or 'day'; the last seven local days by day
 *   await tower.landing({ project, branch })         what landing changed on a worktree's or kept branch's `branch` (`/landing`), when
 *                                                   the board says it is carried: per repo, each commit landed edited, its copy and
 *                                                   `git range-diff` between them
 *   await tower.renderer()                          this page's renderer, when it is served as one at `/r/<name>/`, on its own or framed
 *                                                   on a shelf: { name, root, entry, available, settings }, `settings` what the
 *                                                   config keeps for it, and what its renderer.json declares (regions, kit,
 *                                                   keeps, layout); null for any other page
 *   await tower.get('origins')                      any read of the API: JSON as data, a shelf file as text
 *   await tower.get('patterns')                     what users found doing with the tower, one story each (/lib/capabilities.js has
 *                                                   the capabilities, and the tips a renderer shows of both)
 *   await tower.get('extensions')                   every extension the tower found, as board.extensions shows it, and its
 *                                                   resources as braided orders them: { extensions, topology, chains, answers, composites, launchers },
 *                                                   `topology.mermaid` the graph
 *   await tower.text('collection/<p>/<c>/<item>')   any read of the API as text, whatever its type
 *   await tower.blob('shown/<id>/<path>')           any read of the API as a Blob of its type, such as an image to draw
 *   await tower.call('spawn', { project, cwd })     any command of the API: spawn, resume, submit, resize, kill, reap, open, shell/*, collection/*
 *                                                   a failure rejects with an Error whose `code` is invalid, not_found, refused or unavailable
 *   await tower.call('reveal', { path })            a path the system names (a project's, the system root's, a shown file) in Finder,
 *   await tower.call('edit', { path, line })        or in the user's editor, a file at `line` if given
 *   await tower.run(callOf(card, 'resume'))         a call the board offers (`callOf`, /lib/board.js), with the fields the user supplies: run(callOf(floor, 'spawn'), { cwd })
 *   tower.keys(id, data) / tower.shellKeys(id, data)  keystrokes, delivered in order
 *   tower.watch('screen/<id>', (msg) => …)          a stream: `screen/<id>`, `terminal/<id>`, `shell/<id>` or `version/<read>`, ending at `x` or `error`; returns unwatch
 *   tower.versions('shown/<id>/<path>', (msg) => …)   each new version of the file a read serves (a showing, a shelf file, a kept item):
 *                                                   `{ t: 'version', modifiedAt }` as watching begins and on each change, or the `error`
 *                                                   that ends it; returns unwatch
 *   tower.messaging(after, (msg) => …)             messaging's facts past the cursor `after`, in order and each once, then each as
 *                                                   it is written: `{ t: 'fact', fact }`, or the `error` that ends it; returns unwatch
 *   tower.ui('select', { id }) / ('home') / ('shelf', { project, n })   the framing tower's own view, when framed
 *   tower.ui('go', { location }) / ('display', { subject, view? })      a location (`hashOf`, /lib/layout.js), or a subject or its key shown
 *                                                   where the framing page's layout puts it
 *   tower.relay(frame, url, { self, ui, stored })   a page framed by this page, given the board and the API: `frame` an
 *                                                   iframe sandboxed without allow-same-origin, loaded with `url` (its hash kept); `self` the
 *                                                   shelf entry it is ({ project, n }), left out for a renderer framed on its own (since 2.114);
 *                                                   `ui` this page's `select`, `home`, `shelf`, `go`, `display`, and `at`, the framed page's hash;
 *                                                   `stored(key)` called on each key it sets in tower.store; returns { close,
 *                                                   visible(on) }, `visible` telling the page whether its frame is shown (since 2.133)
 *   tower.prefs.get()                               the viewer's appearance (`Tower['prefs']`, /lib/client.js): scheme, ui, display and mono
 *                                                   faces, termSize, motion, contrast, waits, scale; on this page's root before it paints
 *   tower.prefs.set({ mono: 'Fira Code' })          change some of it, for every page of theirs, through the tower when framed
 *   tower.prefs.on((prefs) => …)                    called whenever it changes; returns unsubscribe
 *   tower.prefs.attributes()                        the root's attributes as html, for a document drawn in a frame without
 *                                                   tower.js: `<html ${tower.prefs.attributes()}>`
 *   tower.visible() / tower.onVisible((visible) => …)   whether the page is shown: its document visible and, framed, its
 *                                                   frame shown where the framing page put it, not kept hidden; `onVisible`
 *                                                   is called whenever that changes, returns unsubscribe (since 2.133)
 *   tower.scheme() / tower.onScheme((scheme) => …)   the colour scheme drawn, 'light' or 'dark', the system's when the viewer
 *                                                   chose none; returns unsubscribe
 *   tower.onThemes(() => …)                         called once a change of this renderer's themes (the offered theme the config's
 *                                                   `renderers.<name>.theme` picks and its `themes`, loaded after its own) has
 *                                                   loaded: read again what the page computes from the tokens, such as a
 *                                                   terminal's colours; returns unsubscribe. A page loads with its themes.
 *   tower.theme.get()                               this renderer's theme: { screen, tower, drawn }, each the id of a theme an
 *                                                   extension offers it or null for its own look; `screen` this screen's choice,
 *                                                   undefined while it follows the tower's (the config's `renderers.<name>.theme`)
 *   tower.theme.use(id) / tower.theme.follow()      draw a theme on this screen, live, kept per renderer in tower.store, the
 *                                                   config's tweak sheets still over it; or the tower's again
 *   await tower.theme.pick(id)                      make it the tower's, through config/add, set or remove (null): rejects
 *                                                   with `changed` when the config moved under it
 *   tower.theme.sheet(id)                           the stylesheet of the renderer's themes picking `id`, for a frame to link
 *                                                   A renderer whose `renderer.json` names `themesOf` (since 2.54) draws in that
 *                                                   renderer's themes: onThemes and every tower.theme member read and pick its.
 *   tower.remember(value) / await tower.recall()    a value kept for this page in the viewer's browser (null if none)
 *   tower.store.set(key, value) / await tower.store.get(key)   a value kept in the viewer's browser under a key every page
 *                                                   shares, the tower page included (null if none), such as the files viewed in a diff
 *   tower.store.on((key) => …)                      called on each key this page sets, a page it relays included, and (since 2.32,
 *                                                   outside a frame) each key another window of the viewer's sets; returns unsubscribe
 *   tower.framed                                    whether the page runs inside the tower
 *   tower.version                                   the API version this script speaks, `"<major>.<minor>"`, checked on every board
 *   tower.served                                    what the tower served this script from: { id, version }, the code this page runs
 *                                                   and its release (`git describe`, null outside git)
 *   tower.stale() / tower.onStale((served) => …)    what the tower serves now, while its id isn't `tower.served.id`: the page runs
 *                                                   code the tower no longer serves until it is reloaded (null while the
 *                                                   same); `onStale` is called whenever that changes, returns unsubscribe
 *   tower.viewer                                    this page's viewer id: its board stream names it, and it says the user acted
 *                                                   on it (`viewer/active`) as they focus it, press or type; it is the page the
 *                                                   user is at while it is the board's `viewers.active` (undefined when framed)
 *   tower.select(id)                                say the worker this page has selected, its session id, or null for none: the
 *                                                   board's `viewers.selected[tower.viewer]`, said again whenever the board
 *                                                   doesn't carry it, as after a tower restart (nothing when framed)
 *
 * A version is `<major>.<minor>`: a minor adds (a field, a verb, a read, a stream) and a major breaks (a rename, a
 * removal, a changed meaning). A board from a tower of another major, or of an older minor than this script's, stops
 * at the version check. A renderer kept apart from the tower names the version it was written against,
 *
 *   <script src="/tower.js?v=2.0"></script>
 *
 * and the script refuses to load into a tower of another major or an older minor; a page that names none moves with
 * the tower.
 *
 * `self` is `{ project, n }`: the page is the nth entry of that project's shelf (`undefined` on its own). `board`
 * is the `Board` of
 * /lib/board.js, and `tower` the `Tower` of /lib/client.js. `GET /schema` describes the API.
 *
 * Boards are read-only, frozen: the tower sends a page its board as changes (`/board/changes`), and every part of a
 * board that a change didn't touch is the same object as in the board before it, so `board.floors[i] ===
 * prev.floors[j]` says that floor didn't change.
 *
 * Framed in the tower (a shelf entry), the page speaks to the tower over `postMessage` and the tower relays. A
 * renderer at `/r/<name>/`, or a shelf entry opened at `/run/<project>/<n>`, runs at the tower's origin and calls the
 * routes directly, every stream multiplexed on one connection.
 */
;(() => {
  if (window.tower) return

  /**
   * @typedef {import('../shared/shelf-page.ts').BoardError} BoardError
   * @typedef {import('../shared/shelf-page.ts').BoardMsg} BoardMsg
   * @typedef {import('../shared/shelf-page.ts').ChangeMsg} ChangeMsg
   * @typedef {import('../shared/board-patch.ts').KeysChange} KeysChange
   * @typedef {import('../shared/shelf-page.ts').FromPage} FromPage
   * @typedef {import('../shared/shelf-page.ts').Served} Served
   * @typedef {import('../shared/shelf-page.ts').ShelfSelf} ShelfSelf
   * @typedef {import('../shared/shelf-page.ts').StreamMsg} StreamMsg
   * @typedef {import('../shared/shelf-page.ts').VersionMsg} VersionMsg
   * @typedef {import('../shared/shelf-page.ts').ToPage} ToPage
   * @typedef {import('../shared/shelf-page.ts').Tower} Tower
   * @typedef {import('../bridge/board.ts').Board} Board
   * @typedef {import('../shared/prefs.ts').Prefs} Prefs
   * @typedef {import('../shared/shelf-page.ts').ThemePick} ThemePick
   */
  /** An API error as an `Error` with its code. @typedef {Error & { code: BoardError['code'] }} Failure */
  /** The tower's latest word on the board. @typedef {{ board: Board, self: ShelfSelf | undefined, error?: undefined } | { error: Failure, board?: undefined, self?: undefined }} Latest */
  /**
   * How the page reaches the tower: the routes at its origin, or the framing tower over `postMessage`.
   * @typedef {{
   *   board(): unknown,
   *   call: Tower['call'],
   *   get(path: string): Promise<any>,
   *   text(path: string): Promise<string>,
   *   blob(path: string): Promise<Blob>,
   *   watch(path: string, fn: (msg: StreamMsg) => void): () => void,
   *   ui: Tower['ui'],
   *   setPrefs(patch: Partial<Prefs>): void,
   *   remember(value: unknown): void,
   *   recall(): Promise<unknown>,
   *   store: Omit<Tower['store'], 'on'>,
   *   viewer: string | undefined,
   *   select: Tower['select'],
   * }} Api
   */
  /** A message of `/mux`: the connection's id, then each watched stream's messages by key. @typedef {{ t: 'mux', id: string } | { t?: undefined, key: string, data: StreamMsg }} MuxMsg */
  /** A page's message, with the token its relay knows it by. @typedef {FromPage & { token: string }} PageMsg */
  /** A message that awaits an answer, before `request` gives it its id. @typedef {FromPage extends infer M ? M extends { id: number } ? Omit<M, 'id'> : never : never} Request */

  /** Filled in by the tower as it serves this script, from src/shared/api.ts. @type {typeof import('../shared/api.ts').API_VERSION} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const VERSION = API_VERSION
  /** Filled in by the tower as it serves this script: the code it runs and serves (`servedNow`, src/tower/served.ts). @type {Served} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const SERVED = SERVED
  /**
   * The appearance a viewer starts from and the families CSS names by keyword, from src/shared/prefs.ts; the shipped
   * faces each stack ends in, from src/shared/design.ts.
   * @type {Prefs}
   */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const PREFS_DEFAULT = PREFS_DEFAULT
  /** @type {typeof import('../shared/prefs.ts').PREF_CHOICES} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const PREF_CHOICES = PREF_CHOICES
  /** @type {typeof import('../shared/prefs.ts').TERM_SIZES} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const TERM_SIZES = TERM_SIZES
  /** @type {typeof import('../shared/prefs.ts').GENERIC_FACES} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const GENERIC_FACES = GENERIC_FACES
  /** @type {typeof import('../shared/design.ts').type} */
  // @ts-expect-error a name src/tower/served.ts replaces with its value
  const FACES = FACES
  /** @param {string} text */
  const versionOf = (text) => {
    const match = /^(\d+)\.(\d+)$/.exec(text)
    if (!match) throw new Error(`tower.js: "${text}" is not an API version: <major>.<minor>`)
    return { major: Number(match[1]), minor: Number(match[2]) }
  }
  /**
   * Whether a speaker of `speaks` serves a reader written against `wants`: the same major, at least its minor.
   * @param {string} speaks
   * @param {string} wants
   */
  const serves = (speaks, wants) => {
    const [s, w] = [versionOf(speaks), versionOf(wants)]
    return s.major === w.major && s.minor >= w.minor
  }
  const pinned = document.currentScript && new URL(/** @type {HTMLScriptElement} */ (document.currentScript).src).searchParams.get('v')
  if (pinned && !serves(VERSION, pinned)) throw new Error(`tower.js: the tower speaks version ${VERSION}, this page was written against ${pinned}`)
  /** Relayed: framed at an origin of its own, as the tower frames a shelf page. A frame at the tower's origin calls the routes itself. */
  const framed = window.parent !== window && window.origin !== new URL(/** @type {HTMLScriptElement} */ (document.currentScript).src).origin
  if (!framed && window.origin === 'null') throw new Error('tower.js: open this page from its shelf inside the tower, at /run/<project>/<n>, or declare it as a renderer')

  const LOST = 'The tower stopped answering: reconnecting as soon as it is back (tower up starts it).'
  /** How long to wait before opening a stream the browser gave up on, as it does when the tower answers with an error. */
  const REOPEN_MS = 3000
  /** How soon a stream whose connection dropped is opened again: the `retry: 500` the tower sends a browser. */
  const DROPPED_MS = 500
  /**
   * How long a stream may go without a word before it is taken for dead and opened again: the tower beats every 25 s
   * on a quiet stream (`BEAT_MS`, src/tower/encoding.ts), and a socket that died without closing (a sleep, a lost
   * network) stays open in the browser, saying nothing. Two beats missed, with room for a late one.
   */
  const SILENT_MS = 60_000
  /**
   * How long a stream silent for `SILENT_MS` gets to say something more before it is taken for dead, timed from when
   * the page runs again: a page frozen past its silence (a locked phone, an app switched away from, a laptop asleep)
   * runs the overdue watchdog before it reads the beats waiting in a live socket.
   */
  const GRACE_MS = 2000

  /** @type {Set<(board: Board, self: ShelfSelf | undefined) => void>} */
  const subscribers = new Set()
  /** @type {Set<(err: Failure) => void>} */
  const errorWatchers = new Set()
  /** @type {Set<(change: KeysChange, board: Board, prev: Board) => void>} */
  const changeWatchers = new Set()
  /** The tower's latest word on the board: `{ board, self }`, or `{ error }` while it can't build one. @type {Latest | undefined} */
  let latest
  /** What the tower serves, as its latest board said it. @type {Served | undefined} */
  let serving
  /** @type {Set<(served: Served | null) => void>} */
  const staleWatchers = new Set()
  const stale = () => (serving !== undefined && serving.id !== SERVED.id ? serving : null)

  /**
   * The code the tower serves as a board says it, every `onStale` told when that moves `stale()`.
   * @param {Served} served
   */
  const heardServed = (served) => {
    const was = stale()?.id
    serving = served
    if (stale()?.id !== was) staleWatchers.forEach((fn) => fn(stale()))
  }

  /**
   * A `/board` message, or the framing page's relay of one: the board, or why the tower can't build it.
   * @param {BoardMsg | Extract<ToPage, { t: 'board' }>} msg
   * @param {ShelfSelf | undefined} self
   */
  const publish = (msg, self) => {
    heardServed(msg.served)
    checkVersion(msg.v)
    if ('error' in msg) {
      latest = { error: failure(msg.error.message, msg.error.code) }
      for (const fn of errorWatchers) fn(latest.error)
      return
    }
    latest = { board: msg.board, self }
    refollow()
    for (const fn of subscribers) fn(msg.board, self)
  }

  /** @type {Set<() => void>} */
  const themeWatchers = new Set()
  let themesLoaded = 0

  /**
   * A renderer's page follows its themes as the board says them, the screen's choice of theme in place of the
   * config's when it has one (`pick`, `undefined` while it follows the tower's): the tower links the stylesheet
   * importing them into the page it serves, naming their URLs in `data-tower-themes`, and when they or the pick change
   * this links one again, naming the pick in `data-tower-theme`, drops the old link once the new one has loaded, and
   * tells `onThemes` then, so what a page computes from the tokens (a terminal's colours) is read again. A pick that
   * fails to load (one no extension offers any more, kept from before) is dropped and the links before it kept.
   * @param {string[]} urls @param {ThemePick | undefined} pick
   */
  const followThemes = (urls, pick) => {
    if (served !== 'r') return
    const heard = urls.join(' ')
    const picking = pick === undefined ? undefined : pick ?? ''
    const linked = /** @type {HTMLLinkElement[]} */ ([...document.querySelectorAll('link[data-tower-themes]')])
    const last = linked.at(-1)
    if (heard === (last?.dataset.towerThemes ?? '') && picking === last?.dataset.towerTheme) return
    const done = () => (linked.forEach((link) => link.remove()), themeWatchers.forEach((fn) => fn()))
    if (!urls.length && pick === undefined) return done()
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.setAttribute('blocking', 'render')
    link.href = pick === undefined ? `${themesCssOf(themedAs)}?${++themesLoaded}` : `${themeSheet(pick)}&${++themesLoaded}`
    link.dataset.towerThemes = heard
    if (picking !== undefined) link.dataset.towerTheme = picking
    link.addEventListener('load', done, { once: true })
    link.addEventListener('error', pick === undefined ? done : () => link.remove(), { once: true })
    document.head.append(link)
  }

  /** @param {string} renderer */
  const themesCssOf = (renderer) => `/renderers/${encodeURIComponent(renderer)}/themes.css`
  /** The stylesheet of this renderer's themes picking `theme`, the config's tweak sheets over it. @param {ThemePick} theme */
  const themeSheet = (theme) => `${themesCssOf(themedAs)}?${new URLSearchParams({ theme: theme ?? '' })}`

  /** Where `tower.store` keeps this screen's choice of theme for this renderer: `{ theme }`, null while it follows the tower's. */
  const themeKey = () => `theme:${themedAs}`
  /** This screen's choice of theme, as `tower.store` last said it. @type {ThemePick | undefined} */
  let screenTheme
  /** @param {unknown} kept */
  const heardScreenTheme = (kept) => {
    screenTheme = kept && typeof kept === 'object' && 'theme' in kept ? /** @type {{ theme: ThemePick }} */ (kept).theme : undefined
    if (screenTheme !== undefined || latest?.board) refollow()
  }

  /** The config's theme for this renderer, the offered one the board marks picked. @param {Board} board @returns {ThemePick} */
  const towerTheme = (board) => board.offeredThemes[themedAs]?.find((t) => t.picked)?.id ?? null
  /** The screen's choice while an extension offers it to this renderer, `undefined` otherwise. @param {Board} board @returns {ThemePick | undefined} */
  const screenPick = (board) =>
    screenTheme === null || (screenTheme !== undefined && board.offeredThemes[themedAs]?.some((t) => t.id === screenTheme)) ? screenTheme : undefined

  /**
   * The themes followed again: the board's with the screen's pick; before a board, the ones the tower linked into the
   * page with the screen's choice as kept, so a screen's own theme loads before the board arrives.
   */
  const refollow = () => {
    if (latest?.board) return followThemes(latest.board.themes?.[themedAs] ?? [], screenPick(latest.board))
    const linked = /** @type {HTMLLinkElement | undefined} */ ([...document.querySelectorAll('link[data-tower-themes]')].at(-1))
    followThemes(linked?.dataset.towerThemes?.split(' ').filter(Boolean) ?? [], screenTheme)
  }

  /** The tower stopped answering: told once, until a board comes back. */
  const lost = () => {
    if (latest?.error?.code === 'disconnected') return
    latest = { error: failure(LOST, 'disconnected') }
    for (const fn of errorWatchers) fn(latest.error)
  }

  /** @param {string} v */
  const checkVersion = (v) => {
    if (!serves(v, VERSION)) throw new Error(`tower.js: the tower speaks version ${v}, this page version ${VERSION}`)
  }

  /**
   * An API error as an `Error` whose `code` says what went wrong: invalid, not_found, refused or unavailable.
   * @param {string} message
   * @param {BoardError['code']} code
   * @returns {Failure}
   */
  const failure = (message, code) => Object.assign(new Error(message), { code })

  /** @param {Response} res */
  const isJson = (res) => res.headers.get('content-type')?.startsWith('application/json')

  /**
   * A JSON answer as data, anything else (a shelf's markdown) as text.
   * @param {Response} res
   * @returns {Promise<any>}
   */
  const answer = async (res) => {
    const reply = isJson(res) ? await res.json().catch(() => undefined) : await res.text()
    if (reply?.t === 'error') throw failure(reply.message, reply.code)
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    return reply
  }

  /** A successful answer as text, whatever its type; a failure as `answer` throws it. @param {Response} res @returns {Promise<string>} */
  const textOf = (res) => (res.ok ? res.text() : answer(res))
  /** @param {Response} res @returns {Promise<Blob>} */
  const blobOf = (res) => (res.ok ? res.blob() : answer(res))

  /** How long a framed page has to answer `prove` after a load before the relay takes it for another document. */
  const PROVE_MS = 1000
  /**
   * `bytes` random bytes as hex. `getRandomValues`, since `randomUUID` needs a secure context and a tower may be
   * reached by a host name over http.
   * @param {number} bytes
   */
  const randomHex = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

  /**
   * This page's viewer id, new on every load: a frame at the tower's origin, a reload and a duplicated tab are viewers
   * of their own.
   */
  const viewerId = () => randomHex(12)

  /** What `tower.store` prefixes its keys with in the browser's `localStorage`. */
  const STORE_PREFIX = 'tower-store:'

  /** At the tower's origin: the board on first subscribe, and every stream on one connection (`/mux`). @returns {Api} */
  const viaRoutes = () => {
    const [, kind, name, n] = location.pathname.split('/')
    const self = kind === 'run' ? { project: name, n: Number(n) } : undefined
    /** @param {string} verb @param {unknown} body */
    const call = (verb, body) =>
      fetch(`/${verb}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(answer)
    /** @type {Map<string, { path: string, fn: (msg: StreamMsg) => void }>} */
    const watchers = new Map()
    /** @type {string | undefined} */
    let mux
    let keys = 0
    /** Whether `/mux` is open: the first watch opens it, and it stays open, opening itself again when lost. */
    let muxed = false
    /** The watch in flight per key: an unwatch is sent once it has settled, so the tower never drops a stream before it holds it. @type {Map<string, Promise<unknown>>} */
    const settling = new Map()
    /** @param {string} key */
    const watchOn = (key) => {
      const settled = call('mux/watch', { mux, key, path: /** @type {{ path: string }} */ (watchers.get(key)).path }).catch((err) => watchers.get(key)?.fn({ t: 'error', message: err.message }))
      settling.set(key, settled)
      return settled
    }
    /**
     * A stream that opens itself again, at the path `path` gives at each open, so a reopen can name what the page holds:
     * `DROPPED_MS` after its connection dropped, `REOPEN_MS` after an error answer, at once after `SILENT_MS` without a
     * word, its socket dead without the browser knowing, or a reconnect that hangs. `onLost` hears each. Silence is
     * declared `GRACE_MS` after the watchdog runs, so a page that wakes reads what its socket holds first.
     * @template T
     * @param {() => string} path
     * @param {(msg: T, id: string) => void} onMessage
     * @param {() => void} onLost
     */
    const stream = (path, onMessage, onLost) => {
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let silence
      /** @param {number} ms @param {() => void} fire */
      const watch = (ms, fire) => (clearTimeout(silence), (silence = setTimeout(fire, ms)))
      const open = () => {
        const es = new EventSource(path())
        const heard = () => watch(SILENT_MS, () => watch(GRACE_MS, silent))
        const silent = () => (es.close(), onLost(), open())
        es.onmessage = (m) => (heard(), onMessage(JSON.parse(m.data), m.lastEventId))
        es.addEventListener('beat', heard)
        es.onerror = () => {
          const dropped = es.readyState !== EventSource.CLOSED
          es.close()
          clearTimeout(silence)
          onLost()
          setTimeout(open, dropped ? DROPPED_MS : REOPEN_MS)
        }
        heard()
      }
      open()
    }
    const viewer = viewerId()
    /** Whether a `viewer/active` is on its way: the board says the answer, so one at a time is enough. */
    let saying = false
    /**
     * The user acted on this page: say so, unless the board already has it active or it is hidden. Not before the board
     * stream's first message, nor while the stream is lost (a tower restart, a dropped connection): the tower takes the
     * verb only from a viewer whose stream is open, and the first board after it comes back says it again where no
     * viewer is active.
     */
    const acted = () => {
      const open = latest !== undefined && latest.error?.code !== 'disconnected'
      if (saying || !open || document.visibilityState !== 'visible' || latest?.board?.viewers.active === viewer) return
      saying = true
      call('viewer/active', { viewer })
        .catch((/** @type {Failure} */ err) => {
          if (err.code !== 'not_found') throw err
        })
        .finally(() => (saying = false))
    }
    /**
     * Focus, a press and a key are the user acting on this page. A board with no active viewer, as the first one, or
     * the first after the tower restarted, finds the page the user is at by its focus.
     */
    const watchActing = () => {
      addEventListener('focus', acted)
      addEventListener('pointerdown', acted, true)
      addEventListener('keydown', acted, true)
      document.addEventListener('visibilitychange', () => document.hasFocus() && acted())
      subscribers.add((/** @type {Board} */ board) => !board.viewers.active && document.hasFocus() && acted())
      subscribers.add(saySelected)
    }
    /** The worker this page has selected, as `tower.select` last had it. @type {string | null} */
    let selection = null
    /** Whether a `viewer/selected` is on its way: the board says the answer, so one at a time is enough. */
    let selecting = false
    /**
     * Says this page's selection unless the board already carries it: a board after a tower restart has forgotten it.
     * A selection made while a call is on its way is said once it settles, since the board it waits for may come first.
     */
    const saySelected = () => {
      const board = latest?.board
      if (selecting || !board || (board.viewers.selected?.[viewer] ?? null) === selection) return
      selecting = true
      const said = selection
      call('viewer/selected', { viewer, id: said })
        .catch((/** @type {Failure} */ err) => {
          if (err.code !== 'not_found') throw err
        })
        .finally(() => ((selecting = false), selection !== said && saySelected()))
    }
    /** The renderer this page is, which its board stream names: a renderer is served at `/r/<name>/`. */
    const renderer = kind === 'r' ? `&renderer=${encodeURIComponent(name)}` : ''
    /** The board the stream's next change applies to: none before its first board or after an error. @type {Board | undefined} */
    let held
    /** The event id of the board held, which the stream reopens from (`since`): none while no board is held. @type {string | undefined} */
    let heldId
    /** Each message of the board stream, taken in order once the modules that fold it have loaded. @type {Promise<unknown>} */
    let taking = Promise.resolve()
    /**
     * A whole board starts the chain again, frozen; a change is applied to the board held and frozen where it is new. A
     * change that fails to apply leaves no board held, so every change after it fails too, until a whole board comes,
     * in place of changes folded onto a board that missed one.
     * @param {BoardMsg | ChangeMsg} msg
     * @param {string} id
     * @param {typeof import('../shared/board-patch.ts')} patch
     * @param {typeof import('../shared/frozen.ts')} freeze
     */
    const fold = (msg, id, { changedBoard }, { frozen }) => {
      heldId = undefined
      if (!('change' in msg)) return ((held = 'board' in msg ? frozen(msg.board) : undefined), (heldId = held && id), publishSoon(msg))
      heardServed(msg.served)
      checkVersion(msg.v)
      if (!held) throw new Error('tower.js: the board stream sent a change with no board to apply it to: a change came first, or one before it failed to apply')
      const prev = held
      held = undefined
      const board = frozen(changedBoard(prev, msg.change))
      held = board
      heldId = id
      for (const fn of changeWatchers) fn(msg.change, board, prev)
      publishSoon({ v: msg.v, served: msg.served, board })
    }
    /** The board message the events folded so far reached, published once for those that arrived together, as a resume's changes do. @type {BoardMsg | undefined} */
    let soon
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let soonTimer
    /** @param {BoardMsg} msg */
    const publishSoon = (msg) => {
      soon = msg
      soonTimer ??= setTimeout(() => {
        const reached = /** @type {BoardMsg} */ (soon)
        soon = soonTimer = undefined
        publish(reached, self)
      }, 0)
    }
    /** The board stream was lost: a board not yet published waits for the stream to come back, so it never follows the word that it was lost. */
    const boardLost = () => {
      clearTimeout(soonTimer)
      soon = soonTimer = undefined
      lost()
    }
    /** The modules that fold the board stream, loaded with its first message. @type {Promise<[typeof import('../shared/board-patch.ts'), typeof import('../shared/frozen.ts')]> | undefined} */
    let folding
    /** @param {BoardMsg | ChangeMsg} msg @param {string} id */
    const take = (msg, id) => {
      folding ??= Promise.all([import('/shared/board-patch.js'), import('/shared/frozen.js')])
      const loaded = folding
      taking = taking.then(() => loaded).then(([patch, freeze]) => fold(msg, id, patch, freeze)).catch(reportError)
    }
    /** A new mux id means the connection came back, as after a tower restart: every stream starts over with a snapshot. */
    const connect = () => {
      muxed = true
      stream(() => '/mux', (/** @type {MuxMsg} */ msg) => {
        if (msg.t === 'mux') return (mux = msg.id, [...watchers.keys()].forEach(watchOn))
        watchers.get(msg.key)?.fn(msg.data)
      }, () => (mux = undefined))
    }
    return {
      board: () => (stream(() => `/board/changes?viewer=${viewer}${renderer}${heldId ? `&since=${heldId}` : ''}`, take, boardLost), watchActing()),
      viewer,
      select: (id) => ((selection = id), saySelected()),
      call,
      get: (path) => fetch(`/${path}`).then(answer),
      text: (path) => fetch(`/${path}`).then(textOf),
      blob: (path) => fetch(`/${path}`).then(blobOf),
      watch: (path, fn) => {
        const key = String(++keys)
        watchers.set(key, { path, fn })
        if (!muxed) connect()
        if (mux) watchOn(key)
        return () => {
          if (!watchers.delete(key)) return
          const unwatchOn = mux
          const settled = settling.get(key)
          settling.delete(key)
          if (unwatchOn) (settled ?? Promise.resolve()).then(() => call('mux/unwatch', { mux: unwatchOn, key })).catch(() => {})
        }
      },
      ui: () => {},
      setPrefs: (patch) => {
        const next = normalized({ ...prefs, ...patch })
        try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch {}
        applyPrefs(next)
      },
      remember: (value) => {
        try { localStorage.setItem(`tower-page:${location.pathname}`, JSON.stringify(value)) } catch {}
      },
      recall: async () => {
        try { return JSON.parse(localStorage.getItem(`tower-page:${location.pathname}`) ?? 'null') } catch { return null }
      },
      store: {
        set: (key, value) => {
          try { localStorage.setItem(`${STORE_PREFIX}${key}`, JSON.stringify(value)) } catch {}
        },
        get: async (key) => {
          try { return JSON.parse(localStorage.getItem(`${STORE_PREFIX}${key}`) ?? 'null') } catch { return null }
        },
      },
    }
  }

  /** @returns {Api} */
  const viaTower = () => {
    /** @type {Map<number, { resolve: (data: unknown) => void, reject: (err: Failure) => void }>} */
    const pending = new Map()
    /** @type {Map<number, (msg: StreamMsg) => void>} */
    const watchers = new Map()
    let ids = 0
    /** The tower framing this page put a token in its URL; every message carries it back. */
    const token = new URLSearchParams(location.search).get('tower')
    /** @param {FromPage} msg */
    const send = (msg) => window.parent.postMessage({ ...msg, token }, '*')
    /** @param {Request} msg @returns {Promise<any>} */
    const request = (msg) =>
      new Promise((resolve, reject) => {
        const id = ++ids
        pending.set(id, { resolve, reject })
        send({ ...msg, id })
      })
    addEventListener('message', (e) => {
      if (e.source !== window.parent) return
      /** @type {ToPage} */
      const msg = e.data
      if (msg.t === 'prove') return send({ t: 'here', nonce: msg.nonce })
      if (msg.t === 'board') publish(msg, msg.self)
      if (msg.t === 'event') watchers.get(msg.id)?.(msg.data)
      if (msg.t === 'answer') {
        const { resolve, reject } = /** @type {NonNullable<ReturnType<typeof pending.get>>} */ (pending.get(msg.id))
        pending.delete(msg.id)
        if ('error' in msg) reject(failure(msg.error, msg.code))
        else resolve(msg.data)
      }
    })
    send({ t: 'hello' })
    const sayAt = () => send({ t: 'tower', verb: 'at', hash: location.hash.slice(1) })
    sayAt()
    addEventListener('hashchange', sayAt)
    return {
      board: () => {},
      viewer: undefined,
      select: () => {},
      call: (verb, body) => request({ t: 'call', verb, body }),
      get: (path) => request({ t: 'get', path }),
      text: (path) => request({ t: 'text', path }),
      blob: (path) => request({ t: 'blob', path }),
      watch: (path, fn) => {
        const id = ++ids
        watchers.set(id, fn)
        send({ t: 'watch', id, path })
        return () => (watchers.delete(id), send({ t: 'unwatch', id }))
      },
      ui: (verb, fields) => send(/** @type {FromPage} */ ({ t: 'tower', verb, ...fields })),
      setPrefs: (patch) => send({ t: 'tower', verb: 'prefs', prefs: patch }),
      remember: (value) => send({ t: 'remember', value }),
      recall: () => request({ t: 'recall' }),
      store: {
        set: (key, value) => send({ t: 'store', key, value }),
        get: (key) => request({ t: 'stored', key }),
      },
    }
  }

  /**
   * The viewer's appearance on the root, which `/design.css` reads: the scheme as `data-scheme`, motion and contrast
   * as `data-motion` and `data-contrast` when the viewer overrides the system, flashing waits as `data-waits`, where menu
   * hints show as `data-hints`, each face they picked at the head
   * of its stack (`--ui`, `--display`, `--mono`), and the text size as `--scale`. Framed, the tower sends the record; at the tower's origin it is the
   * one the browser keeps under `PREFS_KEY`, shared by every tab.
   */
  const root = document.documentElement
  const darkSystem = matchMedia('(prefers-color-scheme: dark)')
  /** @type {Set<(prefs: Prefs) => void>} */
  const prefsWatchers = new Set()
  /** @type {Set<(scheme: 'light' | 'dark') => void>} */
  const schemeWatchers = new Set()
  /** A face's name as a CSS font family, as `faceFamily` of src/shared/prefs.ts writes it: a generic family's unquoted. @param {string} name */
  const family = (name) => (GENERIC_FACES.includes(name) ? name : `"${name.replace(/["\\]/g, '\\$&')}"`)
  /** @param {Prefs} prefs @param {Face} face */
  const stack = (prefs, face) => `${family(prefs[face])}, ${FACES[face]}`
  /** @typedef {'ui' | 'display' | 'mono'} Face */
  /** @type {Face[]} */
  const FACE_KEYS = ['ui', 'display', 'mono']
  let prefs = PREFS_DEFAULT
  /** @returns {'light' | 'dark'} */
  const scheme = () => prefs.scheme || (darkSystem.matches ? 'dark' : 'light')
  const announceScheme = () => schemeWatchers.forEach((fn) => fn(scheme()))
  /**
   * A record as the page takes it in, whoever wrote it (storage, a framed page, `set`): each choice one of its values,
   * each face a name, the terminal's size a whole number in its range; anything else is the default.
   * @param {any} raw
   * @returns {Prefs}
   */
  const normalized = (raw) => {
    /** @param {keyof Prefs} key @param {(v: unknown) => boolean} ok */
    const pick = (key, ok) => (ok(raw?.[key]) ? raw[key] : PREFS_DEFAULT[key])
    const size = Math.round(Number(raw?.termSize))
    return /** @type {Prefs} */ ({
      ...Object.fromEntries(Object.entries(PREF_CHOICES).map(([key, values]) => [key, pick(/** @type {keyof Prefs} */ (key), (v) => /** @type {unknown[]} */ (values).includes(v))])),
      ...Object.fromEntries(FACE_KEYS.map((face) => [face, pick(face, (v) => typeof v === 'string').trim()])),
      termSize: Number.isFinite(size) ? Math.min(TERM_SIZES.max, Math.max(TERM_SIZES.min, size)) : PREFS_DEFAULT.termSize,
    })
  }
  /** @param {unknown} next */
  const applyPrefs = (next) => {
    const was = scheme()
    prefs = normalized(next)
    root.dataset.scheme = prefs.scheme
    for (const face of FACE_KEYS) prefs[face] ? root.style.setProperty(`--${face}`, stack(prefs, face)) : root.style.removeProperty(`--${face}`)
    for (const key of /** @type {const} */ (['motion', 'contrast', 'waits', 'hints'])) prefs[key] ? (root.dataset[key] = prefs[key]) : delete root.dataset[key]
    scaled() ? root.style.setProperty('--scale', scaled()) : root.style.removeProperty('--scale')
    prefsWatchers.forEach((fn) => fn(prefs))
    if (scheme() !== was) announceScheme()
  }
  /** The root's text size as a factor of the browser's, read by `/design.css` as `--scale`; none at 100%. */
  const scaled = () => (prefs.scale === PREFS_DEFAULT.scale ? '' : String(prefs.scale / 100))
  /** @param {string} text */
  const escAttr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const attributes = () => {
    const faces = [...FACE_KEYS.filter((face) => prefs[face]).map((face) => `--${face}: ${stack(prefs, face)};`), ...(scaled() ? [`--scale: ${scaled()};`] : [])].join(' ')
    const data = /** @type {const} */ (['motion', 'contrast', 'waits', 'hints']).filter((key) => prefs[key]).map((key) => ` data-${key}="${escAttr(prefs[key])}"`).join('')
    return `data-scheme="${escAttr(scheme())}"${data}${faces ? ` style="${escAttr(faces)}"` : ''}`
  }
  darkSystem.addEventListener('change', () => prefs.scheme || announceScheme())
  const PREFS_KEY = 'tower.prefs'
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}')
    } catch { return {} }
  }
  /**
   * Whether the page is shown: its document visible and, framed, the frame shown where the framing page put it, which
   * the tower says with `visible` (a frame hidden in its page keeps its document visible).
   */
  let placed = true
  const shown = () => placed && document.visibilityState === 'visible'
  let wasShown = shown()
  /** @type {Set<(visible: boolean) => void>} */
  const visibleWatchers = new Set()
  const announceVisible = () => {
    const now = shown()
    if (now === wasShown) return
    wasShown = now
    visibleWatchers.forEach((fn) => fn(now))
  }
  document.addEventListener('visibilitychange', announceVisible)
  if (framed) {
    addEventListener('message', (e) => {
      if (e.source !== window.parent) return
      if (e.data.t === 'prefs') applyPrefs(e.data.prefs)
      if (e.data.t === 'visible') ((placed = e.data.visible), announceVisible())
    })
  } else {
    applyPrefs(kept())
    addEventListener('storage', (e) => e.key === PREFS_KEY && applyPrefs(kept()))
  }

  const api = framed ? viaTower() : viaRoutes()
  /** A renderer's page is served below `/r/<name>/`, framed on a shelf or not: its name is in its own path. */
  const [, served, servedAs] = location.pathname.split('/')
  /** The renderer whose themes this page draws in: the one its `renderer.json` names as `themesOf`, else its own. */
  const themedAs = document.documentElement.dataset.towerThemesOf || servedAs
  let listening = false
  const listen = () => listening || ((listening = true), api.board())

  /** A stream ends with its session's or shell's exit. @type {Tower['watch']} */
  const watch = (path, fn) => {
    const stop = api.watch(path, (msg) => {
      fn(msg)
      if (msg.t === 'x' || msg.t === 'error') stop()
    })
    return stop
  }

  /**
   * Each new version of the file a read serves: `fn` gets its modification time (null while it is gone) once watching,
   * then on each change; a version said again is not handed on.
   * @type {Tower['versions']}
   */
  const versions = (read, fn) => {
    /** @type {number | null | undefined} */
    let last
    return watch(`version/${read}`, (streamed) => {
      const msg = /** @type {VersionMsg} */ (/** @type {unknown} */ (streamed))
      if (msg.t === 'error') return fn(msg)
      if (msg.t !== 'version' || msg.modifiedAt === last) return
      last = msg.modifiedAt
      fn(msg)
    })
  }

  /**
   * Messaging's facts after the cursor `after`, in order and each once: what the log holds past it (`messaging/facts`),
   * then each fact as it is written (`messaging/live`). After a reconnect it reads from the last fact it handed on, so
   * none is lost. A failed read hands its error and ends it.
   * @type {Tower['messaging']}
   */
  const messaging = (after, fn) => {
    let cursor = after
    let ended = false
    let queue = Promise.resolve()
    /** @param {import('../messaging/fold.ts').Enriched} fact */
    const hand = (fact) => {
      if (ended || fact.n <= cursor) return
      cursor = fact.n
      fn({ t: 'fact', fact })
    }
    /** Reads the facts past the cursor until it reaches `last`. @param {number} last */
    const catchUp = async (last) => {
      while (!ended && cursor < last) {
        const read = /** @type {import('../messaging/reads.ts').MessagingReads['messaging/facts']} */ (await api.get(`messaging/facts?after=${cursor}&limit=1000`))
        read.facts.forEach(hand)
        if (read.through <= cursor && !read.facts.length) return
        cursor = Math.max(cursor, read.through)
      }
    }
    /** @param {import('../messaging/reads.ts').MessagingMsg} msg */
    const take = async (msg) => {
      if (msg.t === 'error') throw new Error(msg.message)
      if (msg.t === 'messaging') return catchUp(msg.last)
      await catchUp(msg.fact.n - 1)
      hand(msg.fact)
    }
    const stop = watch('messaging/live', (streamed) => {
      const msg = /** @type {import('../messaging/reads.ts').MessagingMsg} */ (/** @type {unknown} */ (streamed))
      queue = queue.then(() => take(msg)).catch((err) => {
        if (ended) return
        end()
        fn({ t: 'error', message: err.message })
      })
    })
    const end = () => ((ended = true), stop())
    return end
  }

  /** @typedef {{ id: string, data: string }} Keys */

  /**
   * Keys that hold Enter, an escape (a named key, a paste, a focus report) or Ctrl+C: Claude reads text and Enter
   * arriving in one write as a paste, and the composer's fold reads Ctrl+C as emptying it only as a write by itself
   * (`heldAfter`, src/bridge/composer.ts).
   */
  const writtenAlone = (/** @type {string} */ data) => /[\r\x1b\x03]/.test(data)

  /**
   * The writes that type `pending`, in order: keys typed for one terminal in a row join into one write, and keys
   * `writtenAlone` are a write of their own.
   * @param {Keys[]} pending
   * @returns {Keys[]}
   */
  const keyWrites = (pending) =>
    pending.reduce((/** @type {Keys[]} */ writes, keys) => {
      const last = writes.at(-1)
      const joins = last && last.id === keys.id && !writtenAlone(last.data) && !writtenAlone(keys.data)
      return joins ? [...writes.slice(0, -1), { id: keys.id, data: last.data + keys.data }] : [...writes, keys]
    }, [])

  /**
   * Keys are written one write at a time, each once the one before is answered; the keys typed meanwhile wait and go
   * as `keyWrites` of them, so a page slow to hear answers types in fewer writes, not later.
   * @param {'keys' | 'shell/keys'} verb
   * @returns {(id: string, data: string) => void}
   */
  const keySender = (verb) => {
    /** @type {Keys[]} */
    let pending = []
    let writing = false
    const write = async () => {
      writing = true
      while (pending.length) {
        const writes = keyWrites(pending)
        pending = []
        for (const keys of writes) await api.call(verb, keys).catch((err) => console.error(`tower.js ${verb}:`, err))
      }
      writing = false
    }
    return (id, data) => {
      pending.push({ id, data })
      if (!writing) void write()
    }
  }

  /** @type {Set<(key: string) => void>} */
  const storeWatchers = new Set()
  /**
   * `tower.store`, telling its watchers each key this page sets, a framed page's through `relay` included, and each key
   * another window of the viewer's sets, which the browser says with a `storage` event.
   * @type {import('../shared/shelf-page.ts').Tower['store']}
   */
  const store = {
    set: (key, value) => (api.store.set(key, value), storeWatchers.forEach((fn) => fn(key))),
    get: api.store.get,
    on(fn) {
      storeWatchers.add(fn)
      return () => storeWatchers.delete(fn)
    },
  }
  if (!framed) addEventListener('storage', (e) => e.key?.startsWith(STORE_PREFIX) && storeWatchers.forEach((fn) => fn(/** @type {string} */ (e.key).slice(STORE_PREFIX.length))))

  if (served === 'r') {
    void api.store.get(themeKey()).then(heardScreenTheme)
    store.on((key) => key === themeKey() && void api.store.get(key).then(heardScreenTheme))
  }

  /** @type {Tower['theme']} */
  const theme = {
    get() {
      const board = latest?.board
      const tower = board ? towerTheme(board) : null
      const shown = board ? screenPick(board) : screenTheme
      return { screen: screenTheme, tower, drawn: shown === undefined ? tower : shown }
    },
    use: (pick) => store.set(themeKey(), { theme: pick }),
    follow: () => store.set(themeKey(), null),
    async pick(pick) {
      const key = ['renderers', themedAs, 'theme']
      const was = (await api.get('config')).renderers?.[themedAs]?.theme
      if (pick === null) return void (was !== undefined && (await api.call('config/remove', { key, was })))
      await (was === undefined ? api.call('config/add', { key, value: pick }) : api.call('config/set', { key, value: pick, was }))
    },
    sheet: themeSheet,
  }

  /**
   * A shelf page framed by this page, given the board and the API over `postMessage` (src/shared/shelf-page.ts). The
   * frame loads `url` with a token new to this relay, and the page sends it with every message: a document the frame
   * navigates to never has it. Nothing is sent until the page says hello. Each load of the frame pauses the relay and
   * asks the frame, without the token, to prove itself (`prove`, with a nonce new to that load): the page echoes the
   * nonce with its token (`here`) and the relay goes on, what it held for the page sent then, since WebKit fires `load` on
   * a same-document hash change too. Only that echo proves the page: a document left can't echo a nonce sent after it
   * went, however late its last words arrive. A frame that doesn't answer within `PROVE_MS` holds another document: its
   * watches close and the relay ends until a page says hello. `self` is the entry the page is; `ui` moves this
   * page's own view (`select`, `home`, `shelf`); `stored` hears each key the page sets in `tower.store`.
   * @type {Tower['relay']}
   */
  const relay = (frame, url, { self, ui, stored }) => {
    const token = randomHex(16)
    let open = true
    let paired = false
    /** Paused since the frame's last load, until the page there proves itself: what it would be sent, held. @type {ToPage[] | undefined} */
    let held
    /** The nonce the last load's `prove` carried, until the page echoes it. @type {string | undefined} */
    let nonce
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let proving
    /** @type {Map<number, () => void>} */
    const watches = new Map()
    const closeWatches = () => {
      for (const unwatch of watches.values()) unwatch()
      watches.clear()
    }
    /** @param {ToPage} msg */
    const toPage = (msg) => {
      if (!open || !paired) return
      if (!held) return frame.contentWindow?.postMessage(msg, '*')
      if (msg.t !== 'board' && msg.t !== 'prefs' && msg.t !== 'visible') held.push(msg)
    }
    const sendBoard = () => {
      if (!latest || !serving) return
      /** @type {{ t: 'board', v: typeof VERSION, served: Served, self: ShelfSelf | undefined }} */
      const msg = { t: 'board', v: VERSION, served: serving, self }
      toPage(latest.error ? { ...msg, error: { code: latest.error.code, message: latest.error.message } } : { ...msg, board: latest.board })
    }
    const sendPrefs = () => toPage({ t: 'prefs', prefs })
    /** Whether the frame is shown where this page put it, as `visible` last said. */
    let placed = true
    const sendPlaced = () => toPage({ t: 'visible', visible: placed })
    /** Where the page's remembered value is kept: one per shelf entry, else one per page framed. */
    const memoryKey = self ? `shelf-page:${self.project}/${self.n}` : `framed-page:${new URL(url, location.href).pathname}`
    /** @type {Record<string, (msg: any) => unknown>} */
    const requests = {
      call: ({ verb, body }) => api.call(verb, body),
      get: ({ path }) => api.get(path),
      text: ({ path }) => api.text(path),
      blob: ({ path }) => api.blob(path),
      recall: () => {
        try { return JSON.parse(localStorage.getItem(memoryKey) ?? 'null') } catch { return null }
      },
      stored: ({ key }) => api.store.get(key),
    }
    /** @type {Record<string, (msg: any) => void>} */
    const towerVerbs = {
      ...ui,
      prefs: ({ prefs }) => api.setPrefs(prefs),
    }
    const onLoad = () => {
      held = []
      nonce = randomHex(8)
      clearTimeout(proving)
      proving = setTimeout(() => {
        if (held) (closeWatches(), (held = undefined), (nonce = undefined), (paired = false))
      }, PROVE_MS)
      frame.contentWindow?.postMessage({ t: 'prove', nonce }, '*')
    }
    /** The page at the frame echoed the last load's nonce: what was held goes, then the prefs and the board. */
    const proven = () => {
      const was = held
      if (!was) return
      clearTimeout(proving)
      held = undefined
      nonce = undefined
      for (const msg of was) toPage(msg)
      sendPrefs()
      sendPlaced()
      sendBoard()
    }
    /** @param {MessageEvent} e */
    const onMessage = async (e) => {
      if (!e.source || e.source !== frame.contentWindow) return
      /** @type {PageMsg | undefined} */
      const msg = e.data
      if (msg?.token !== token) return
      if (msg.t === 'hello') return (clearTimeout(proving), (held = undefined), (nonce = undefined), (paired = true), closeWatches(), sendPrefs(), sendPlaced(), sendBoard())
      if (msg.t === 'here') return void (nonce !== undefined && msg.nonce === nonce && proven())
      if (!paired || msg.t === 'key' || msg.t === 'pick' || msg.t === 'marked' || msg.t === 'ground') return
      if (msg.t === 'tower') return towerVerbs[msg.verb]?.(msg)
      if (msg.t === 'remember') {
        try { localStorage.setItem(memoryKey, JSON.stringify(msg.value)) } catch {}
        return
      }
      if (msg.t === 'store') return (store.set(msg.key, msg.value), stored(msg.key))
      if (msg.t === 'watch') return watches.set(msg.id, watch(msg.path, (data) => toPage({ t: 'event', id: msg.id, data })))
      if (msg.t === 'unwatch') return (watches.get(msg.id)?.(), watches.delete(msg.id))
      /** @param {{ data: unknown } | { error: string, code: import('../shared/api.ts').ErrorCode }} reply */
      const answer = (reply) => toPage({ t: 'answer', id: msg.id, ...reply })
      try {
        answer({ data: await requests[msg.t](msg) })
      } catch (/** @type {any} */ err) {
        answer({ error: err.message, code: err.code })
      }
    }
    addEventListener('message', onMessage)
    frame.addEventListener('load', onLoad)
    const unsubscribe = [window.tower.subscribe(sendBoard), window.tower.onBoardError(sendBoard), window.tower.prefs.on(sendPrefs)]
    const src = new URL(url, location.href)
    src.searchParams.set('tower', token)
    frame.src = src.href
    return {
      close() {
        open = false
        removeEventListener('message', onMessage)
        frame.removeEventListener('load', onLoad)
        clearTimeout(proving)
        unsubscribe.forEach((fn) => fn())
        closeWatches()
      },
      visible(on) {
        if (on === placed) return
        placed = on
        sendPlaced()
      },
    }
  }

  window.tower = {
    framed,
    version: VERSION,
    served: SERVED,
    stale,
    onStale(fn) {
      staleWatchers.add(fn)
      listen()
      return () => staleWatchers.delete(fn)
    },
    viewer: api.viewer,
    select: api.select,
    subscribe(fn) {
      subscribers.add(fn)
      listen()
      if (latest?.board) fn(latest.board, latest.self)
      return () => subscribers.delete(fn)
    },
    onChange(fn) {
      changeWatchers.add(fn)
      listen()
      return () => changeWatchers.delete(fn)
    },
    onBoardError(fn) {
      errorWatchers.add(fn)
      listen()
      if (latest?.error) fn(latest.error)
      return () => errorWatchers.delete(fn)
    },
    conversations: (session) => api.get(`conversations/${encodeURIComponent(session)}`),
    conversation: (session, conversation) => api.get(`conversations/${encodeURIComponent(session)}/${encodeURIComponent(conversation)}`),
    toolCall: (session, call) => api.get(`conversations/${encodeURIComponent(session)}/tool/${encodeURIComponent(call)}`),
    archive: (project) => api.get(`archive/${encodeURIComponent(project)}`),
    renderer: async () => (served === 'r' ? (await api.get('renderers')).renderers.find((/** @type {import('../shared/model.ts').Renderer} */ r) => r.name === servedAs) ?? null : null),
    landing: (query) => api.get(`landing?${new URLSearchParams(query)}`),
    stats: (query = {}) => api.get(`stats?${new URLSearchParams(/** @type {string[][]} */ (Object.entries(query).filter(([, v]) => v !== undefined)))}`),
    get: api.get,
    text: api.text,
    blob: api.blob,
    call: api.call,
    run: ([verb, body], fields) => api.call(verb, /** @type {import('../shared/api.ts').Verbs[typeof verb]} */ ({ ...body, ...fields })),
    keys: keySender('keys'),
    shellKeys: keySender('shell/keys'),
    watch,
    versions,
    messaging,
    relay,
    ui: api.ui,
    remember: api.remember,
    recall: api.recall,
    store,
    prefs: {
      get: () => prefs,
      set: api.setPrefs,
      on(fn) {
        prefsWatchers.add(fn)
        return () => prefsWatchers.delete(fn)
      },
      attributes,
    },
    visible: shown,
    onVisible(fn) {
      visibleWatchers.add(fn)
      return () => visibleWatchers.delete(fn)
    },
    scheme,
    onScheme(fn) {
      schemeWatchers.add(fn)
      return () => schemeWatchers.delete(fn)
    },
    onThemes(fn) {
      themeWatchers.add(fn)
      listen()
      return () => themeWatchers.delete(fn)
    },
    theme,
  }
})()
