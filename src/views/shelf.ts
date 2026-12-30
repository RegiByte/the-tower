import type { Board, Floor, ShelfEntry } from '/lib/board.js'
import { onDisk, rendererUrl, shelfKind, shelfPage, shelfPaths, shelfSource } from '/lib/cards.js'
import { actsHtml, closeHtml, componentsLayer, dateInName, failedHtml, fileButtonsHtml, fileCall, ICON, itemListCss, type ListRow, type Mount, mountItemList, type ViewAct, viewCss } from '/lib/view.js'
import { base, esc, tagOf } from '/lib/words.js'
import type { RelayedUi, Tower } from '../shared/shelf-page.ts'
import { decoded, type LinkTo, NO_HREF } from '../shared/view-frame.ts'
import type { Drawn } from '../shared/view-item.ts'
import type { Headline } from '../shared/titles.ts'
import { drawSections, SECTIONS_RULES } from '../shared/view-sections.ts'

/**
 * `tower/shelf`, a shelf entry's view, by its kind: a page framed with the relay at an origin of its own (an `html`
 * entry's, a declared renderer's), a url framed when something answers there, or a markdown collection's files as a list
 * to search (`mountItemList`, titled by `titles/shelf/<project>/<n>`, grouped by month where their names carry a date)
 * beside the file drawn by sections (`drawSections`), each a viewer subject of the entry. In a narrow pane the list and
 * the file take turns. Its location's `args` name the file of the collection shown. The renderer holding it gives its
 * own controls as `ShelfOptions`' `acts`, before the close.
 */

/** `tower/shelf`'s options: `acts`, the renderer's own controls in its head. @since 2.188 */
export type ShelfOptions = { acts?: ViewAct[] }

const ID = 'tower/shelf'

const STYLE = `${componentsLayer(itemListCss)}
${viewCss(
  ID,
  `&[data-view] :is(button, a):not(.item-list *) { max-width: 100%; padding: var(--sp-2xs) var(--sp-s); font-size: var(--fs-s); font-weight: 400; border-radius: var(--radius-control); background: none; color: var(--muted);
    border: 1px solid transparent; text-decoration: none; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  &[data-view] :is(button, a):not(.item-list *):hover { background: var(--hover); color: var(--ink); }
  & .shelf-files { flex: none; width: 300px; border-right: 1px solid var(--line); background: var(--panel-2); --item-list-bg: var(--panel-2); }
  & .shelf-reader { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  & .shelf-doc { flex: 1; min-height: 0; display: flex; }
  & .shelf-back { display: none; }
  & .shelf-head .entry-files { display: contents; }
  & .shelf-head .shown-file:not(:empty) { display: flex; align-items: center; gap: var(--sp-2xs); padding-right: var(--sp-m); border-right: 1px solid var(--line); }
  & .shelf-head .shown-file small { max-width: 220px; overflow: hidden; text-overflow: ellipsis; color: var(--faint); font: var(--fs-xs)/1.4 var(--mono); }
  & { container: shelf / inline-size; }
  @container shelf (max-width: 559px) {
    & .shelf-head { flex-wrap: nowrap; }
    & .shelf-head .label { flex: 0 1 auto; min-width: 0; }
    & .shelf-head .actions { flex: none; flex-wrap: nowrap; gap: var(--sp-s); }
    & .shelf-head .dim, & .shelf-head .shown-file small { display: none; }
    & .shelf-head .shown-file:not(:empty) { padding-right: 0; border-right: 0; }
    &:has(.shelf-body[data-at="list"]) .shelf-head .shown-file, &:has(.shelf-body[data-at="doc"]) .shelf-head .shown-file:not(:empty) + .entry-files { display: none; }
    & .shelf-files { flex: 1; width: auto; border-right: 0; }
    & .shelf-body[data-at="list"] .shelf-reader, & .shelf-body[data-at="doc"] .shelf-files { display: none; }
    &[data-view] .shelf-body .shelf-back { display: flex; font-size: var(--fs-s); align-items: center; gap: var(--sp-2xs); flex: none; min-height: var(--control); padding: 0 var(--sp-m); border: none; border-bottom: 1px solid var(--line);
      border-radius: 0; background: var(--panel-2); color: var(--muted); font-weight: 400; }
    & .shelf-back .icon { width: var(--icon-m); height: var(--icon-m); }
  }
  @media (pointer: coarse) {
    & .shelf-back, & .shelf-head .actions :is(button, a) { min-height: 44px; }
    & .shelf-head .actions button { min-width: 44px; }
  }
  ${SECTIONS_RULES}`,
)}`

/** A kept item by its tag, as every renderer calls it; any other file by its name. */
const fileName = (entry: ShelfEntry, file: string) => ('item' in entry ? tagOf(file) : base(file).replace(/\.md$/, ''))

export const mount: Mount = (host, { tower, board, subject, kit, args, options }) => {
  const opts = options as ShelfOptions
  const { project, n } = subject.value as { project: string; n: number }
  const f = board.floors.find((f) => f.id === project) as Floor
  const entry = f.shelf![n]
  const named = entry as ShelfEntry & { url?: string; renderer?: string }
  const kind = shelfKind(entry)
  const path = (file?: string) => `shelf/${project}/${n}${file ? '/' + file.split('/').map(encodeURIComponent).join('/') : ''}`
  /** The files of an `md` entry, once read, and the one shown. */
  let files: string[] = []
  let shown = args?.[0]
  let closed = false
  /** The file drawn by sections, while one is, and which file it is. */
  let drawn: Drawn | undefined
  let drawnFile: string | undefined
  /** Stops following the versions of the file shown, while one is followed. */
  let unwatch: (() => void) | undefined
  /** Counts the draws begun: a read that settles after a newer draw began draws nothing. */
  let draws = 0
  /** Where the file drawn again was scrolled to, kept until its frame has loaded and can say. */
  let scrollWanted: number | undefined
  const offs: (() => void)[] = []

  const own = ({ html: `/run/${project}/${n}`, url: named.url, renderer: named.renderer && rendererUrl(named.renderer) } as Record<string, string | undefined>)[kind]
  const tab = own ? `<a href="${esc(own)}" target="_blank" rel="noreferrer">${ICON.remote} new tab</a>` : ''
  const paths = shelfPaths(f, entry)
  host.innerHTML = `<style>${STYLE}</style><div class="shelf-head"><span class="label">${esc(entry.label)}</span><span class="dim">${esc(f.name)} · ${esc(shelfSource(entry))}</span>
    <span class="actions"><span class="shown-file"></span><span class="entry-files">${paths.file ? fileButtonsHtml(paths.file) : ''}${paths.folder ? fileButtonsHtml(paths.folder) : ''}</span>${tab}${actsHtml(opts.acts ?? [])}${closeHtml(board.keys)}</span></div><div class="shelf-body"></div>`
  const body = host.querySelector<HTMLElement>('.shelf-body')!

  const ui: RelayedUi = {
    select: ({ id }) => kit.display(`card:${id}`),
    home: () => kit.display('board'),
    shelf: ({ project, n }) => kit.display(`shelf:${project}/${n}`),
    go: ({ location }) => kit.go(location),
    display: ({ subject, view }) => kit.display(subject, view === undefined ? {} : { view }),
  }

  /** The relay of the page framed, while one is: told whether the view is shown. */
  let relay: ReturnType<Tower['relay']> | undefined

  /** A page framed with the relay, at an opaque origin: an `html` entry's, or a declared renderer's. */
  const showPage = (url: string) => {
    body.innerHTML = `<iframe class="page" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock" allow="clipboard-write"></iframe>`
    const framed = tower.relay(body.querySelector('iframe')!, url, { self: { project, n }, ui, stored: () => {} })
    relay = framed
    offs.push(() => framed.close())
  }

  /** A `url` page gets the viewer's scheme alone, the only message it gets, which carries nothing private. */
  const sendScheme = () => body.querySelector<HTMLIFrameElement>('iframe.url')?.contentWindow?.postMessage({ t: 'scheme', scheme: tower.prefs.get().scheme }, '*')

  /** A frame of a page nobody serves would show the browser's error: say so instead, with a way to look again. */
  const showUrl = async (url: string) => {
    const up = await fetch(url, { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false)
    if (closed) return
    body.innerHTML = up
      ? `<iframe class="page url" src="${esc(url)}" allow="clipboard-read; clipboard-write"></iframe>`
      : `<div class="shelf-empty">nothing answers at ${esc(url)}<br><br><button data-shelf-retry>look again</button></div>`
    body.querySelector('iframe')?.addEventListener('load', sendScheme)
  }

  /**
   * The file shown, followed on disk while it is shown, each new version drawn again (`drawDoc`) and the list's
   * titles read again; a file deleted stays drawn as it was until it is written again. Only a file the user picks
   * (`pickDoc`) is named in the location, so one shown because it comes first leaves a link on the list.
   */
  const showDoc = (file: string) => {
    shown = file
    drawList()
    shownButtons()
    unwatch?.()
    let first = true
    unwatch = tower.versions(path(file), (msg) => {
      if (msg.t === 'error') return kit.toast(msg.message)
      if (first) return void (first = false)
      if (msg.modifiedAt === null) return void draws++
      void readTitles()
      void drawDoc(file)
    })
    return drawDoc(file)
  }

  /** A file the user picked in the list: shown, and named in the location. */
  const pickDoc = (file: string) => {
    kit.go({ view: ID, subject: subject.key, args: [file] })
    return showDoc(file)
  }

  /**
   * The file drawn by sections, its links written where they go: its sections are of the entry's file, a subject keyed
   * `<entry key>/<file>` whose text is that file, so each file's sections and their marks are its own. The file drawn
   * again opens where it was scrolled to.
   */
  const drawDoc = async (file: string) => {
    const draw = ++draws
    const md = await tower.text(path(file)).catch((err: Error) => (kit.toast(err.message), undefined))
    const el = body.querySelector<HTMLElement>('.shelf-doc')
    if (md === undefined || closed || shown !== file || draw !== draws || !el) return
    const scroll = drawnFile === file ? drawn?.scroll?.() ?? scrollWanted : undefined
    scrollWanted = scroll
    drawn?.close()
    const of = { ...subject, key: `${subject.key}/${file}`, value: { ...(subject.value as object), text: path(file), type: 'text/markdown' } }
    drawn = drawSections(el, {
      tower, kit, of, ...('item' in entry ? {} : { source: onDisk(f.hub, file) }), text: md, url: `/${path(file)}`, title: fileName(entry, file), docCss: '', links: () => placed(file),
      ...(scroll !== undefined && { opened: (doc: Document) => doc.defaultView!.scrollTo(0, scroll) }),
    })
    drawnFile = file
  }

  /**
   * A link from `from` to another file of the collection opens it here, by the hash `kit.href` gives the shelf's location
   * on it; one to a file it doesn't hold is refused, as is every one where the renderer lends no `href`.
   */
  const placed = (from: string) => (href: string): LinkTo | undefined => {
    const target = new URL(href, `http://shelf/${from}`)
    if (target.host !== 'shelf' || target.protocol !== 'http:') return undefined
    const file = decoded(target.pathname.slice(1))
    if (file === undefined) return { t: 'refused', why: 'it holds a % that starts no escape' }
    if (!files.includes(file)) return { t: 'refused', why: `${file} is not in this collection` }
    if (!kit.href) return { t: 'refused', why: NO_HREF }
    return { t: 'page', hash: kit.href({ view: ID, subject: subject.key, args: [file] }) }
  }

  /** The files of an `md` entry as read, each with its title and first line. */
  let headlines: Headline[] = []
  /** The list of files, while an `md` entry is open. */
  let list: ReturnType<typeof mountItemList> | undefined
  const drawList = () =>
    list?.draw(
      headlines.map((h): ListRow => ({ key: h.id, title: h.title, line: h.line, meta: fileName(entry, h.id), at: dateInName(h.id) })),
      shown,
    )
  /**
   * The file shown's own Finder and editor buttons, in the head, named, apart from the glob's folder's. An item's file is
   * the entry's own, whose buttons the head already has.
   */
  const shownButtons = () => {
    const at = host.querySelector<HTMLElement>('.shown-file')
    if (at && 'md' in entry) at.innerHTML = shown === undefined ? '' : `<small>${esc(base(shown))}</small>${fileButtonsHtml(onDisk(f.hub, shown))}`
  }

  /** The entry's titles read again, the rows drawn anew: a heading renamed in the file shown shows in its row. */
  const readTitles = async () => {
    const read = await tower.get(`titles/${path()}` as 'titles/shelf/<project>/<n>').catch((err: Error) => void kit.toast(err.message))
    if (!read || closed) return
    headlines = read
    drawList()
  }

  /** The files of an `md` entry, the one the location names shown, else the first; a narrow pane starts on the list unless the location names one. */
  const showCollection = async () => {
    const read = await tower.get(`titles/${path()}` as 'titles/shelf/<project>/<n>').catch((err: Error) => {
      if (!closed) body.innerHTML = failedHtml(shelfSource(entry), err.message, 'data-shelf-retry')
    })
    if (!read || closed) return
    if (!read.length) return void (body.innerHTML = `<div class="shelf-empty">no file matches ${esc(shelfSource(entry))}</div>`)
    headlines = read
    files = read.map((h) => h.id)
    body.dataset.at = shown !== undefined && files.includes(shown) ? 'doc' : 'list'
    body.innerHTML = `<div class="shelf-files"></div><div class="shelf-reader"><button class="shelf-back" data-back>${ICON.back}${esc(entry.label)}</button><div class="shelf-doc"></div></div>`
    list = mountItemList(body.querySelector<HTMLElement>('.shelf-files')!, entry.label, 'no file', (file) => {
      body.dataset.at = 'doc'
      void pickDoc(file)
    })
    void showDoc(shown !== undefined && files.includes(shown) ? shown : files[0])
  }

  const open = () => {
    drawn?.close()
    drawn = undefined
    drawnFile = undefined
    list = undefined
    body.innerHTML = ''
    if (kind === 'html') showPage(`/${path(shelfPage(entry))}`)
    if (kind === 'renderer') showPage(rendererUrl(named.renderer!))
    if (kind === 'url') void showUrl(named.url!)
    if (kind === 'md') void showCollection()
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    if (target.closest('[data-home]')) return kit.display('board')
    const act = target.closest<HTMLElement>('.shelf-head [data-act]')
    if (act) return void host.dispatchEvent(new CustomEvent('act', { bubbles: true, detail: { id: act.dataset.act } }))
    if (target.closest('[data-shelf-retry]')) return open()
    if (target.closest('[data-back]')) body.dataset.at = 'list'
  })

  /** The viewer's appearance changed: a drawn document is drawn again in it, a url page told its scheme. */
  const restyle = () => {
    if (kind === 'md' && shown !== undefined && files.includes(shown)) void drawDoc(shown)
    sendScheme()
  }
  offs.push(tower.prefs.on(restyle), tower.onScheme(restyle))

  open()

  return {
    update(_: Board) {
      drawn?.update?.()
    },
    show: (s) => !!drawn?.show?.(s),
    visible: (on) => (drawn?.visible?.(on), relay?.visible(on)),
    close() {
      closed = true
      unwatch?.()
      drawn?.close()
      offs.forEach((off) => off())
    },
  }
}
