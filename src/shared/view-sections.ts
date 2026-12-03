import { sectionSubject, type Subject } from './subjects.ts'
import type { Tower } from './shelf-page.ts'
import type { Kit, RegionHandle } from './views.ts'
import { esc } from './format.ts'
import { contentsShown, type ContentsEntry, sectionLabels, sectionsHtml, sectionsOf } from './markdown.ts'
import { linesPicked, SOURCE_MARK, type SourceLines } from './source-lines.ts'
import { ICON } from './icons.ts'
import { popoverButtonHtml, popoverHtml, toolbarButtonHtml, toolbarHtml } from './elements.ts'
import { copyTelling } from './clipboard.ts'
import { type DocColumn, readViewer, type Viewer, VIEWER_DEFAULT, VIEWER_KEYS } from './viewer.ts'
import { contain, DOCUMENT_SANDBOX, type LinkTo, writeLinks } from './view-frame.ts'
import { type Drawn, frameDoc } from './view-item.ts'
import { frameSource, PASSAGE_RULES, pickPassages, type Picks, type Where } from './view-passages.ts'

/**
 * A markdown document drawn by sections (`sectionsOf`), as `tower/document` and `tower/shelf` draw one: in a frame
 * where nothing runs, raw HTML kept and images read beside it. Each section is a viewer subject on the page's bus, of
 * the subject whose document it is, and takes the commands offered on it in a gutter beside the frame
 * (`section.acts`), one row per section kept level with it; the gutter is hidden while no row holds any. A section
 * marked on the bus (`Bus.mark`) is drawn marked, its marks' labels on its row and its part of the frame lit. Text
 * picked in the frame is a `passage` of the document (`pickPassages`), its source lines read here.
 *
 * A toolbar spans the document and its gutter: the contents shown or hidden, where the column sits in the frame, and
 * Copy, the whole markdown as written. A document whose contents (`contentsShown`) hold three entries or more has them: a column
 * beside the frame while the frame keeps `FRAME_MIN_PX` beside it, else a popover from the toolbar; the entry being
 * read is marked as the gutter's rows are placed. The viewer's choices of sides, column and contents are kept in
 * `tower.store` (`VIEWER_KEYS`) and followed live.
 */

/** How wide the contents are as a column, and the least the frame keeps beside them: narrower, they open from the toolbar. */
const CONTENTS_PX = 208
const FRAME_MIN_PX = 520

/** How far below the frame's top a heading is still the one being read, in pixels: one scrolled to sits at the top. */
const READING_PX = 16

const COLUMNS: DocColumn[] = ['left', 'center', 'right']
const COLUMN_WORDS: Record<DocColumn, string> = { left: 'Column on the left', center: 'Column in the centre', right: 'Column on the right' }
const COLUMN_ICON: Record<DocColumn, string> = { left: ICON.columnLeft, center: ICON.columnCenter, right: ICON.columnRight }
/** Where the column sits in the frame: its article's margins. */
const COLUMN_CSS: Record<DocColumn, string> = { left: 'article { margin-left: 0; margin-right: auto; }', center: 'article { margin-left: auto; margin-right: auto; }', right: 'article { margin-left: auto; margin-right: 0; }' }

/** The look of a document drawn by sections, inside the view that draws it. */
export const SECTIONS_RULES = `& .doc-view { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  & .doc-bar { flex: none; display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-m); border-bottom: 1px solid var(--line); background: var(--panel); }
  & .doc-tools { flex: 1; min-width: 0; }
  & .doc-bar .icon-btn { min-width: var(--control); min-height: var(--control); padding: 0; border: 1px solid transparent; border-radius: var(--radius-control); background: none; color: var(--muted); }
  & .doc-bar .icon-btn:hover { color: var(--ink); border-color: var(--line); }
  & .doc-bar .icon-btn[aria-pressed="true"] { color: var(--ink); border-color: var(--line); background: var(--panel-2); }
  & .doc-bar [data-doc-copy] { margin-left: auto; }
  & .doc-view { container: doc / inline-size; }
  @container doc (max-width: 559px) {
    & .doc-bar [data-doc-column] { display: none; }
  }
  @media (pointer: coarse) {
    & .doc-bar .icon-btn { min-width: 44px; min-height: 44px; }
  }
  & .doc-split { position: relative; flex: 1; min-height: 0; display: flex; }
  ${PASSAGE_RULES}
  & .doc-split > iframe { flex: 1; min-width: 0; border: 0; background: var(--panel); }
  & .doc-gutter { order: 1; position: relative; flex: none; width: min(168px, 30%); overflow: hidden; border-left: 1px solid var(--line); background: var(--panel); }
  & .doc-split.gutter-left > .doc-gutter { order: -1; border-left: 0; border-right: 1px solid var(--line); }
  & .doc-contents { order: -2; flex: none; width: ${CONTENTS_PX}px; overflow-y: auto; padding: var(--sp-xl) var(--sp-m); border-right: 1px solid var(--line); background: var(--panel); scrollbar-width: thin; }
  & .doc-split.contents-right > .doc-contents { order: 2; border-right: 0; border-left: 1px solid var(--line); }
  & .doc-view:is(.narrow, .contents-off) .doc-contents { display: none; }
  & .doc-contents-pop [data-tower-popover="body"] { width: 240px; padding: var(--sp-m); }
  & .doc-toc-head { margin: 0 0 var(--sp-s); }
  & .doc-toc { display: grid; gap: 1px; margin: 0; padding: 0; list-style: none; }
  & .doc-toc button { display: block; width: 100%; max-width: none; padding: 3px var(--sp-s); border: 0; border-radius: var(--radius-control); background: none; color: var(--muted);
    font-family: inherit; font-size: var(--fs-s); font-weight: 400; line-height: 1.35; text-align: left; white-space: normal; overflow-wrap: anywhere; cursor: pointer; }
  & .doc-toc button:hover { color: var(--ink); background: color-mix(in oklab, var(--ink) 6%, transparent); }
  & .doc-toc button.sub { padding-left: calc(var(--sp-s) + 12px); font-size: var(--fs-xs); }
  & .doc-toc button[aria-current="true"] { color: var(--accent); background: color-mix(in oklab, var(--accent) 8%, transparent); }
  & .doc-row { position: absolute; top: 0; left: 0; right: 0; display: grid; gap: var(--sp-2xs); padding: var(--sp-xs) var(--sp-m); background: var(--panel); }
  & .doc-row > .doc-label { overflow-wrap: anywhere; color: var(--faint); font-size: var(--fs-xs); }
  & .doc-row > .doc-acts { display: flex; flex-wrap: wrap; gap: var(--sp-2xs); }
  & .doc-row.marked { box-shadow: inset 3px 0 0 var(--ink); }
  & .doc-row.marked > .doc-label { color: var(--ink); }`

/** How a marked section reads in the frame, beside the document's own styles. */
const MARKED_CSS = `.tower-marked { box-shadow: -3px 0 0 var(--ink); background: color-mix(in oklab, var(--ink) 5%, transparent); }`

/** A section's row in the gutter: its label, and the element its region fills. */
type Row = { el: HTMLElement; label: HTMLElement; acts: HTMLElement }

/**
 * Where each row sits, from its section's anchor's top and the rows' heights, both as read in one frame: level with
 * its anchor, never over the row before it.
 */
const rowTops = (anchors: number[], heights: number[]) =>
  anchors.reduce<number[]>((tops, top, i) => [...tops, i ? Math.max(top, tops[i - 1] + heights[i - 1]) : top], [])

/** The last of `tops` (each a heading's, in the frame's viewport) at or above `line`, the first when none is. */
const readingAt = (tops: number[], line: number) => Math.max(0, tops.findLastIndex((top) => top <= line))

/**
 * The last of `tops` within a view `height` tall, the first when none is: what is read once a document is scrolled to
 * its end, where its last headings may never reach the view's top.
 */
const readingAtEnd = (tops: number[], height: number) => Math.max(0, tops.findLastIndex((top) => top < height))

/**
 * Keeps the gutter's rows level with their sections' anchors in the frame (decision `markdown-safe`), and tells
 * `reading` which of `entries`, the elements the contents go to, is the one being read (`readingAt`), when there are
 * any. Nothing is heard inside a frame where nothing runs, so each animation frame while seen reads the frame's scroll
 * position, and when it or the size of the frame's body changed, reads every anchor, row and entry, then writes every
 * row. `visible(false)` stops until `visible(true)`, which places the rows again; `close` ends it.
 */
function followSections(frame: HTMLIFrameElement, anchors: HTMLElement[], rows: HTMLElement[], entries: HTMLElement[], reading: (i: number) => void) {
  const win = frame.contentWindow!
  const doc = frame.contentDocument!
  let tick = 0
  let seen = true
  let moved = true
  let scrolled = win.scrollY
  const place = () => {
    const tops = rowTops(anchors.map((a) => a.getBoundingClientRect().top), rows.map((r) => r.offsetHeight))
    rows.forEach((row, i) => void (row.style.transform = `translateY(${tops[i]}px)`))
    if (!entries.length) return
    const entryTops = entries.map((e) => e.getBoundingClientRect().top)
    const height = doc.documentElement.scrollHeight
    const atEnd = height > win.innerHeight && win.scrollY + win.innerHeight >= height - 1
    reading(atEnd ? readingAtEnd(entryTops, win.innerHeight) : readingAt(entryTops, READING_PX))
  }
  const look = () => {
    tick = requestAnimationFrame(look)
    if (win.scrollY !== scrolled) (scrolled = win.scrollY), (moved = true)
    if (moved) (moved = false), place()
  }
  const resized = new ResizeObserver(() => void (moved = true))
  const start = () => {
    resized.observe(doc.body)
    moved = true
    tick = requestAnimationFrame(look)
  }
  const stop = () => {
    resized.disconnect()
    cancelAnimationFrame(tick)
  }
  start()
  return {
    visible(on: boolean) {
      if (on === seen) return
      seen = on
      if (on) start()
      else stop()
    },
    /** The rows' sizes changed: what they hold. */
    replace: () => void (moved = true),
    close: stop,
  }
}

/** The source lines `range` spans, read from the marks `sectionsHtml` wrote before each block (`linesPicked`). */
function rangeLines(doc: Document, range: Range): SourceLines | undefined {
  const before: SourceLines[] = []
  const within: SourceLines[] = []
  const marks = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT)
  for (let mark = marks.nextNode(); mark; mark = marks.nextNode()) {
    const found = SOURCE_MARK.exec(mark.nodeValue ?? '')
    if (!found) continue
    const at = range.comparePoint(mark, 0)
    if (at > 0) break
    ;(at < 0 ? before : within).push({ from: Number(found[1]), to: Number(found[2]) })
  }
  return linesPicked(before, within)
}

/** Where a range is in a document drawn by sections: its words and the source lines of the blocks it spans. */
const sectionsWhere: Where = (doc, range) => ({ quote: range.toString().trim(), ...rangeLines(doc, range) })

/**
 * What a document drawn by sections is drawn from: `of`, the subject whose document it is (its sections' parent);
 * `text`, its markdown; `url`, where it is served, which its images and links are read against; `title`, the
 * frame's; `docCss`, the frame's styles beside the design's; `links`, where each link in the frame goes; `opened`,
 * told the frame's document once it is drawn, unless a section was asked for first.
 */
export type Sectioned = {
  tower: Tower
  kit: Kit
  of: Subject
  text: string
  url: string
  title: string
  docCss: string
  links: (doc: Document) => (href: string) => LinkTo | undefined
  opened?: (doc: Document) => void
}

/** The keys of `tower.store` a document's layout is drawn from. */
const LAYOUT_KEYS = new Set<string>([VIEWER_KEYS.docContentsSide, VIEWER_KEYS.docGutterSide, VIEWER_KEYS.docColumn, VIEWER_KEYS.docContents])

/** A document's contents as a list of buttons, each going to its entry (`data-doc-entry`, its place in `entries`). */
const contentsHtml = (entries: ContentsEntry[]) =>
  `<p class="eyebrow doc-toc-head">Contents</p><ol class="doc-toc">${entries.map((e, i) => `<li><button type="button"${e.sub ? ' class="sub"' : ''} data-doc-entry="${i}">${esc(e.label)}</button></li>`).join('')}</ol>`

/**
 * The button of the contents, which opens them as the popover `id` while the pane is narrow, and shows or hides their
 * column otherwise.
 */
const contentsButtonHtml = (id: string) =>
  popoverButtonHtml(id, `<button type="button" class="icon-btn" data-doc-contents data-owned="attributes" aria-label="Contents" data-tip="Contents">${ICON.contents}</button>`)

/** The toolbar's buttons: the column's three places, and Copy. */
const toolsHtml = () =>
  [
    ...COLUMNS.map((c) => `<button type="button" class="icon-btn" data-doc-column="${c}" data-owned="attributes" aria-label="${COLUMN_WORDS[c]}" data-tip="${COLUMN_WORDS[c]}" aria-pressed="false">${COLUMN_ICON[c]}</button>`),
    `<button type="button" class="icon-btn" data-doc-copy data-owned="attributes" aria-label="Copy the markdown" data-tip="Copy the markdown, as written">${ICON.copy}</button>`,
  ]
    .map(toolbarButtonHtml)
    .join('')

/**
 * The element a sub-heading of the contents is drawn as in its section's anchor: the one after the mark `sectionsHtml`
 * wrote for the line it is written on, among the anchor's own nodes.
 */
const headingAt = (anchor: HTMLElement, line: number): HTMLElement => {
  for (const node of anchor.childNodes) {
    if (node.nodeType === Node.COMMENT_NODE && Number(SOURCE_MARK.exec(node.nodeValue ?? '')?.[1]) === line) return (node as Comment).nextElementSibling as HTMLElement
  }
  throw new Error(`No heading of the contents is drawn at line ${line}: sectionsHtml writes a source mark before every block`)
}

/** Ids of the contents' popovers, one per document drawn, unique in the page. */
let popovers = 0

type Popover = HTMLElement & { body: HTMLElement; open: boolean }

/**
 * `at`'s document drawn by sections into `el`. Once the frame has loaded the shell it wrote, each section's element is
 * made with the frame's document, filled there and held by reference as its anchor: never looked up, never filled on
 * a node of the page's own document, where an `onerror` in raw HTML would run as the tower. A frame that navigated
 * away holds a document this didn't write, and nothing is bound there.
 */
export function drawSections(el: HTMLElement, at: Sectioned): Drawn {
  const { tower, kit, of, text, url, title } = at
  const sections = sectionsOf(text)
  const subjects = sections.map((s) => sectionSubject(of, s))
  const labels = sectionLabels(sections)
  const contents = contentsShown(text)
  const popId = `doc-contents-${++popovers}`
  el.innerHTML = `<div class="doc-view"><div class="doc-bar">${contents.length ? contentsButtonHtml(popId) : ''}${toolbarHtml('The document', 'doc-tools')}</div><div class="doc-split"><iframe title="${esc(title)}" sandbox="${DOCUMENT_SANDBOX}"></iframe><div class="doc-gutter" role="group" aria-label="on each section" hidden></div>${
    contents.length ? `<nav class="doc-contents" aria-label="Contents">${contentsHtml(contents)}</nav>` : ''
  }</div>${contents.length ? popoverHtml(popId, 'Contents', { align: 'start' }, 'doc-contents-pop') : ''}</div>`
  const view = el.querySelector<HTMLElement>('.doc-view')!
  const split = el.querySelector<HTMLElement>('.doc-split')!
  const frame = el.querySelector('iframe')!
  const gutter = el.querySelector<HTMLElement>('.doc-gutter')!
  const bar = el.querySelector<HTMLElement>('.doc-bar')!
  el.querySelector<HTMLElement & { body: HTMLElement }>('tower-toolbar')!.body.innerHTML = toolsHtml()
  const contentsButton = bar.querySelector<HTMLElement>('[data-doc-contents]')
  const popover = el.querySelector<Popover>('tower-popover')
  if (popover) popover.body.innerHTML = contentsHtml(contents)

  const rows: Row[] = labels.map((label) => {
    const row = document.createElement('div')
    row.className = 'doc-row'
    row.innerHTML = `<span class="doc-label">${esc(label)}</span><span class="doc-acts"></span>`
    gutter.append(row)
    return { el: row, label: row.querySelector<HTMLElement>('.doc-label')!, acts: row.querySelector<HTMLElement>('.doc-acts')! }
  })
  const regions: RegionHandle[] = rows.map((row, i) => kit.region(row.acts, 'section.acts', subjects[i]))
  for (const s of subjects) kit.bus.publish(s, of.key)

  let anchors: HTMLElement[] = []
  /** What each entry of the contents goes to in the frame, once it is drawn. */
  let targets: HTMLElement[] = []
  let follow: ReturnType<typeof followSections> | undefined
  let wanted: Subject | undefined
  let closed = false
  let seen = true
  let loaded = false
  let layout: Viewer = VIEWER_DEFAULT
  /** Whether the frame would keep less than `FRAME_MIN_PX` beside the contents as a column. */
  let narrow = false
  /** Where the column sits, as the frame's own style, once it is drawn. */
  let columnStyle: HTMLStyleElement | undefined
  /** The entry of the contents being read. */
  let read = -1

  const lay = () => {
    split.classList.toggle('contents-right', layout.docContentsSide === 'right')
    split.classList.toggle('gutter-left', layout.docGutterSide === 'left')
    view.classList.toggle('contents-off', !layout.docContents)
    view.classList.toggle('narrow', narrow)
    for (const b of bar.querySelectorAll<HTMLElement>('[data-doc-column]')) b.setAttribute('aria-pressed', String(b.dataset.docColumn === layout.docColumn))
    if (contentsButton && narrow) contentsButton.removeAttribute('aria-pressed')
    else contentsButton?.setAttribute('aria-pressed', String(layout.docContents))
    if (columnStyle) columnStyle.textContent = COLUMN_CSS[layout.docColumn]
  }
  const reread = () =>
    readViewer(tower.store.get).then((viewer) => {
      if (closed) return
      layout = viewer
      lay()
    })
  const unstored = tower.store.on((key) => void (LAYOUT_KEYS.has(key) && reread()))
  void reread()

  const measure = () => {
    if (!contents.length) return
    const was = narrow
    narrow = split.clientWidth - CONTENTS_PX - (gutter.hidden ? 0 : gutter.offsetWidth) < FRAME_MIN_PX
    if (narrow === was) return
    if (!narrow && popover?.open) popover.open = false
    lay()
  }
  const resized = new ResizeObserver(measure)
  resized.observe(split)

  const fit = () => {
    gutter.hidden = !rows.some((r) => r.acts.childElementCount)
    measure()
  }
  fit()
  lay()

  const reading = (i: number) => {
    if (i === read) return
    read = i
    for (const b of view.querySelectorAll<HTMLElement>('[data-doc-entry]')) {
      if (Number(b.dataset.docEntry) === i) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    }
  }

  const drawMarks = () => {
    subjects.forEach((s, i) => {
      const marks = kit.bus.marks(s.key)
      const label = marks.length ? `${marks.map((m) => m.label).join(' · ')} · ${labels[i]}` : labels[i]
      rows[i].el.classList.toggle('marked', marks.length > 0)
      rows[i].label.textContent = label
      anchors[i]?.classList.toggle('tower-marked', marks.length > 0)
    })
    follow?.replace()
  }
  const unheard = kit.bus.onMark('section', drawMarks)
  drawMarks()

  let picks: Picks | undefined

  const scrollTo = (s: Subject) => {
    const i = subjects.findIndex((t) => t.key === s.key)
    if (i < 0) return false
    if (!anchors.length) return ((wanted = s), true)
    anchors[i].scrollIntoView({ block: 'start' })
    return true
  }

  popover?.addEventListener('openchange', (e) => {
    const { value, reason } = (e as CustomEvent<{ value: boolean; reason: string }>).detail
    if (!value || reason !== 'trigger-press' || narrow) return
    e.preventDefault()
    tower.store.set(VIEWER_KEYS.docContents, !layout.docContents)
  })

  view.addEventListener('click', (e) => {
    const target = e.target as Element
    const column = target.closest<HTMLElement>('[data-doc-column]')?.dataset.docColumn
    if (column) return tower.store.set(VIEWER_KEYS.docColumn, column)
    if (target.closest('[data-doc-copy]')) return void copyTelling(text, 'the markdown', kit.toast)
    const entry = target.closest<HTMLElement>('[data-doc-entry]')?.dataset.docEntry
    if (entry === undefined || !targets.length) return
    targets[Number(entry)].scrollIntoView({ block: 'start' })
    if (popover?.open) popover.open = false
  })

  frame.addEventListener('load', function bind() {
    frame.removeEventListener('load', bind)
    const doc = frame.contentDocument
    if (closed || !doc) return
    const article = doc.createElement('article')
    anchors = sectionsHtml(text, url).map((html) => {
      const section = doc.createElement('div')
      section.innerHTML = html
      contain(section)
      article.append(section)
      return section
    })
    doc.body.append(article)
    targets = contents.map((entry) => (entry.sub ? headingAt(anchors[entry.section], entry.line) : anchors[entry.section]))
    columnStyle = Object.assign(doc.createElement('style'), { textContent: COLUMN_CSS[layout.docColumn] })
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: MARKED_CSS }), columnStyle)
    drawMarks()
    writeLinks(doc, at.links(doc))
    follow = followSections(frame, anchors, rows.map((r) => r.el), targets, reading)
    picks = pickPassages(frame, split, kit, of, frameSource(frame, sectionsWhere))
    if (!seen) (follow.visible(false), picks.visible(false))
    if (wanted) scrollTo(wanted)
    else at.opened?.(doc)
    loaded = true
  })
  frame.srcdoc = frameDoc(at.tower, at.docCss, '')

  return {
    update() {
      regions.forEach((r, i) => r.update(subjects[i]))
      picks?.update()
      fit()
      follow?.replace()
    },
    show: (s) => s.kind === 'section' && scrollTo(s),
    scroll: () => (loaded ? frame.contentDocument?.defaultView?.scrollY : undefined),
    visible(on) {
      seen = on
      follow?.visible(on)
      picks?.visible(on)
    },
    close() {
      closed = true
      unheard()
      unstored()
      resized.disconnect()
      follow?.close()
      picks?.close()
      regions.forEach((r) => r.close())
      for (const s of subjects) kit.bus.clear(s.key)
    },
  }
}
