import type { Board, Floor, ShelfEntry } from '/lib/board.js'
import { onDisk, rendererUrl, shelfKind, shelfPage, shelfPaths, shelfSource } from '/lib/cards.js'
import { closeHtml, failedHtml, fileButtonsHtml, fileCall, ICON, type Mount, viewCss } from '/lib/view.js'
import { base, esc, tagOf } from '/lib/words.js'
import type { RelayedUi } from '../shared/shelf-page.ts'
import { decoded, type LinkTo, NO_HREF } from '../shared/view-frame.ts'
import type { Drawn } from '../shared/view-item.ts'
import { drawSections, SECTIONS_RULES } from '../shared/view-sections.ts'

/**
 * `tower/shelf`, a shelf entry's view, by its kind: a page framed with the relay at an origin of its own (an `html`
 * entry's, a declared renderer's), a url framed when something answers there, or a markdown collection's files listed
 * and drawn by sections (`drawSections`), each a viewer subject of the entry. Its location's `args` name the file of the collection shown.
 */

const ID = 'tower/shelf'

const STYLE = viewCss(
  ID,
  `&[data-view] :is(button, a) { max-width: 100%; padding: var(--sp-2xs) var(--sp-m); font-size: var(--fs-xs); font-weight: 700; border-radius: var(--radius-pill); background: var(--pw); color: var(--pt);
    border: 1px solid transparent; text-decoration: none; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  &[data-view] :is(button, a):hover { border-color: color-mix(in oklab, var(--pt) 40%, transparent); }
  & .shelf-files { flex: none; width: 260px; overflow-y: auto; padding: var(--sp-m) 0; border-right: 1px solid var(--line); background: var(--panel-2); font-size: var(--fs-m);
    scrollbar-width: thin; scrollbar-color: var(--line) transparent; scrollbar-gutter: stable; }
  & .shelf-files button { display: block; width: 100%; padding: var(--sp-xs) var(--sp-xl); border: none; border-radius: 0; background: none; color: var(--muted); font-weight: 400; text-align: left;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  & .shelf-files button:hover { color: var(--ink); }
  & .shelf-files button:focus-visible { outline-offset: -2px; }
  & .shelf-file { display: flex; align-items: center; padding-right: var(--sp-s); }
  & .shelf-file > button { flex: 1; min-width: 0; }
  & .shelf-files .file-act { display: grid; place-items: center; width: var(--control); padding: 0; }
  & .shelf-files button.sel { color: var(--ink); font-weight: 700; box-shadow: inset 3px 0 0 var(--p, var(--ink)); background: var(--panel); }
  & .shelf-doc { flex: 1; min-width: 0; display: flex; }
  & { container: shelf / inline-size; }
  @container shelf (max-width: 559px) {
    & .shelf-head .dim { display: none; }
    & .shelf-body { flex-direction: column; }
    & .shelf-files { width: auto; display: flex; gap: var(--sp-s); overflow-x: auto; overflow-y: hidden; padding: var(--sp-s) var(--sp-l); border-right: 0; border-bottom: 1px solid var(--line); scrollbar-width: none; }
    & .shelf-file { flex: none; padding-right: 0; }
    & .shelf-files button { width: auto; padding: var(--sp-xs) var(--sp-l); border: 1px solid var(--line); border-radius: var(--radius-pill); }
    & .shelf-files button.sel { box-shadow: none; border-color: var(--p, var(--ink)); }
    & .shelf-files .file-act { display: none; }
  }
  @media (pointer: coarse) {
    & .shelf-files button, & .shelf-head .actions :is(button, a) { min-height: 44px; }
    & .shelf-head .actions button { min-width: 44px; }
  }
  ${SECTIONS_RULES}`,
)

/** A kept item by its tag, as every renderer calls it; any other file by its name. */
const fileName = (entry: ShelfEntry, file: string) => ('item' in entry ? tagOf(file) : base(file).replace(/\.md$/, ''))

export const mount: Mount = (host, { tower, board, subject, kit, args }) => {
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
    <span class="actions">${paths.file ? fileButtonsHtml(paths.file) : ''}${paths.folder ? fileButtonsHtml(paths.folder) : ''}${tab}${closeHtml(board.keys)}</span></div><div class="shelf-body"></div>`
  const body = host.querySelector<HTMLElement>('.shelf-body')!

  const ui: RelayedUi = {
    select: ({ id }) => kit.display(`card:${id}`),
    home: () => kit.display('board'),
    shelf: ({ project, n }) => kit.display(`shelf:${project}/${n}`),
    go: ({ location }) => kit.go(location),
    display: ({ subject, view }) => kit.display(subject, view === undefined ? {} : { view }),
  }

  /** A page framed with the relay, at an opaque origin: an `html` entry's, or a declared renderer's. */
  const showPage = (url: string) => {
    body.innerHTML = `<iframe class="page" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock" allow="clipboard-write"></iframe>`
    const relay = tower.relay(body.querySelector('iframe')!, url, { self: { project, n }, ui, stored: () => {} })
    offs.push(() => relay.close())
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
   * The file shown: picked in the list, and followed on disk while it is shown, each new version drawn again
   * (`drawDoc`); a file deleted stays drawn as it was until it is written again.
   */
  const showDoc = (file: string) => {
    shown = file
    kit.go({ view: ID, subject: subject.key, args: [file] })
    for (const el of body.querySelectorAll<HTMLElement>('[data-doc]')) {
      el.classList.toggle('sel', el.dataset.doc === file)
      if (el.dataset.doc === file) el.setAttribute('aria-current', 'true')
      else el.removeAttribute('aria-current')
    }
    unwatch?.()
    let first = true
    unwatch = tower.versions(path(file), (msg) => {
      if (msg.t === 'error') return kit.toast(msg.message)
      if (first) return void (first = false)
      if (msg.modifiedAt === null) return void draws++
      void drawDoc(file)
    })
    return drawDoc(file)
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
      tower, kit, of, text: md, url: `/${path(file)}`, title: fileName(entry, file), docCss: '', links: () => placed(file),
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

  /** The files of an `md` entry, the one the location names shown, else the first. */
  const showCollection = async () => {
    const read = await tower.get(path() as 'shelf/<project>/<n>').catch((err: Error) => {
      if (!closed) body.innerHTML = failedHtml(shelfSource(entry), err.message, 'data-shelf-retry')
    })
    if (!read || closed) return
    if (!read.length) return void (body.innerHTML = `<div class="shelf-empty">no file matches ${esc(shelfSource(entry))}</div>`)
    files = read
    body.innerHTML = `<div class="shelf-files">${files.map((file) => `<div class="shelf-file"><button data-doc="${esc(file)}" data-tip="${esc(file)}">${esc(fileName(entry, file))}</button>${fileButtonsHtml(onDisk(f.hub, file))}</div>`).join('')}</div>
    <div class="shelf-doc"></div>`
    void showDoc(shown !== undefined && files.includes(shown) ? shown : files[0])
  }

  const open = () => {
    drawn?.close()
    drawn = undefined
    drawnFile = undefined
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
    if (target.closest('[data-shelf-retry]')) return open()
    const doc = target.closest<HTMLElement>('[data-doc]')?.dataset.doc
    if (doc) void showDoc(doc)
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
    visible: (on) => drawn?.visible?.(on),
    close() {
      closed = true
      unwatch?.()
      drawn?.close()
      offs.forEach((off) => off())
    },
  }
}
