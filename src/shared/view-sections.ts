import { sectionSubject, type Subject, subsectionSubject } from './subjects.ts'
import type { Tower } from './shelf-page.ts'
import type { Kit, RegionHandle } from './views.ts'
import { esc } from './format.ts'
import { contentsShown, type ContentsEntry, sectionLabels, sectionsHtml, sectionsOf, subsectionsOf } from './markdown.ts'
import { SOURCE_MARK } from './source-lines.ts'
import { ICON } from './icons.ts'
import { drawerHtml, popoverButtonHtml, popoverHtml, toolbarButtonHtml, toolbarHtml } from './elements.ts'
import { copyTelling } from './clipboard.ts'
import { type DocColumn, type DocWidth, readViewer, type Viewer, VIEWER_DEFAULT, VIEWER_KEYS } from './viewer.ts'
import { claimDrawnLinks } from './references.ts'
import { contain, DOCUMENT_SANDBOX, type LinkTo, writeImageLinks, writeLinks } from './view-frame.ts'
import { type Drawn, frameDoc } from './view-item.ts'
import { frameSource, PASSAGE_RULES, pickPassages, type Picks, sourceLinesIn, type Where } from './view-passages.ts'
import { documentFoot, FOOT_RULES, frameMarks, MARK_RULES, markPassages, type Marks } from './view-marks.ts'

/**
 * A markdown document drawn by sections (`sectionsOf`), as `tower/document` and `tower/shelf` draw one: in a frame
 * where nothing runs, raw HTML kept and images read beside it. Each section, and each sub-section under a heading
 * deeper than the sections' (`subsectionsOf`), is a viewer subject on the page's bus, of the subject whose document it
 * is, and what is offered on it (`section.acts`, `subsection.acts`) opens from a ⋯ level with its first block, drawn
 * over the frame in the page's own document: in a popover beside it on a fine pointer, in a drawer from the window's
 * foot on a coarse one. One offered nothing has no ⋯. The ⋯ stands beside the column's text where the column leaves it
 * room, else inside it, the block kept clear of it, on the side `docGutterSide` names. One marked on the bus
 * (`Bus.mark`) is drawn marked, its ⋯ and its part of the frame lit and its marks' labels heading its menu. Text picked in the frame is a `passage` of the document (`pickPassages`), its source lines read here.
 *
 * A toolbar spans the document: the contents shown or hidden, whether the document reads as a column or at the
 * frame's full width (`docWidth`), where the column sits in the frame while it reads as one, and Copy, the whole
 * markdown as written. Under 560 px the frame is narrower than the column's measure, so a document reads full there
 * and neither the width nor the column's place is offered. A document whose contents (`contentsShown`) hold three entries or more has them: a column
 * beside the frame while the frame keeps `FRAME_MIN_PX` beside it, else from the toolbar, in a popover on a fine pointer
 * and in a drawer from the window's foot on a coarse one, whose scrim takes a press on the document; the entry being
 * read is marked as the gutter's rows are placed. The viewer's choices of sides, width, column and contents are kept in
 * `tower.store` (`VIEWER_KEYS`) and followed live.
 */

/** How wide the contents are as a column, and the least the frame keeps beside them: narrower, they open from the toolbar. */
const CONTENTS_PX = 208
const FRAME_MIN_PX = 520

/** How long a frame's scroll rests before it counts as settled, in ms. */
const SETTLE_MS = 300

/** How far below the frame's top a heading is still the one being read, in pixels: one scrolled to sits at the top. */
const READING_PX = 16

const COLUMNS: DocColumn[] = ['left', 'center', 'right']
const COLUMN_WORDS: Record<DocColumn, string> = { left: 'Column on the left', center: 'Column in the centre', right: 'Column on the right' }
const COLUMN_ICON: Record<DocColumn, string> = { left: ICON.columnLeft, center: ICON.columnCenter, right: ICON.columnRight }
/** Where the column sits in the frame: its article's margins. */
const COLUMN_CSS: Record<DocColumn, string> = { left: 'article { margin-left: 0; margin-right: auto; }', center: 'article { margin-left: auto; margin-right: auto; }', right: 'article { margin-left: auto; margin-right: 0; }' }
/** A document at the frame's full width: its article's measure lifted, its padding the margin it keeps. */
const FULL_CSS = 'article { max-width: none; margin: 0; }'
const WIDTH_CSS = (width: DocWidth, column: DocColumn) => (width === 'full' ? FULL_CSS : COLUMN_CSS[column])

/** How far a ⋯ stands from the column's text, in pixels. */
const MORE_GAP = 4

/** The region each kind of a document's parts opens its ⋯ on. */
const ACTS = { section: 'section.acts', subsection: 'subsection.acts' } as const

/** The look of a document drawn by sections, inside the view that draws it. */
export const SECTIONS_RULES = `& .doc-view { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  & .doc-bar { flex: none; display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-m); border-bottom: 1px solid var(--line); background: var(--panel); }
  & .doc-tools { flex: 1 0 max-content; }
  & .doc-bar .icon-btn { min-width: var(--control); min-height: var(--control); padding: 0; border: 1px solid transparent; border-radius: var(--radius-control); background: none; color: var(--muted); }
  & .doc-bar .icon-btn:hover { color: var(--ink); border-color: var(--line); }
  & .doc-bar .icon-btn[aria-pressed="true"] { color: var(--ink); border-color: var(--line); background: var(--panel-2); }
  & .doc-bar [data-document-head]:empty { display: none; }
  & .doc-view { container: doc / inline-size; }
  & .doc-view.full .doc-bar [data-doc-column] { display: none; }
  @container doc (max-width: 559px) {
    & .doc-bar :is([data-doc-column], [data-doc-width]) { display: none; }
  }
  @media (pointer: coarse) {
    & .doc-bar .icon-btn { min-width: 44px; min-height: 44px; }
  }
  & .doc-split { position: relative; flex: 1; min-height: 0; display: flex; }
  ${PASSAGE_RULES}
  ${MARK_RULES}
  ${FOOT_RULES}
  & .doc-frame { position: relative; flex: 1; min-width: 0; display: flex; }
  & .doc-frame > iframe { flex: 1; min-width: 0; border: 0; background: var(--panel); }
  & .doc-mores { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  & .doc-more { position: absolute; top: 0; left: 0; display: grid; place-items: center; width: var(--control); height: var(--control); padding: 0; pointer-events: auto;
    border: 1px solid transparent; border-radius: var(--radius-control); background: none; color: var(--faint); cursor: pointer; }
  & .doc-more:hover, & .doc-more[aria-expanded="true"] { color: var(--ink); border-color: var(--line); }
  & .doc-more.marked { color: var(--ink); background: var(--selected-fill); }
  @media (pointer: coarse) {
    & .doc-more { width: 44px; height: 44px; }
  }
  & .doc-more-pop [data-tower-popover="body"] { display: grid; gap: var(--sp-2xs); max-width: 280px; padding: 3px; }
  & .doc-more-pop .doc-more-head { padding: var(--sp-2xs) var(--sp-s) 0; }
  & .doc-more-head { margin: 0; overflow-wrap: anywhere; color: var(--faint); font-size: var(--fs-xs); }
  & .doc-more-drawer .doc-more-head { display: none; }
  & .doc-more-drawer [data-tower-drawer="body"] { padding: 0 0 var(--sp-m); }
  & .doc-more-drawer tower-toolbar [data-slot="toolbar"] { flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 0; }
  & .doc-more-drawer tower-toolbar .icon-btn { display: flex; justify-content: flex-start; align-items: center; gap: var(--sp-m); width: 100%; min-height: 48px; padding: 0 var(--sp-l);
    border: 0; border-top: 1px solid var(--line); border-radius: 0; background: none; color: var(--ink); font: var(--fs-xl)/1.3 var(--ui); text-align: left; }
  & .doc-more-drawer tower-toolbar .icon-btn:active { background: var(--hover); }
  & .doc-more-drawer tower-toolbar .icon-btn .icon { flex: none; width: var(--icon-m); height: var(--icon-m); color: var(--accent); }
  & .doc-more-drawer tower-toolbar .icon-btn:not(:has(small))::after { content: attr(data-tip); }
  & .doc-more-drawer tower-toolbar .icon-btn small { padding: 0; font-size: inherit; }
  & .doc-contents { order: -2; flex: none; width: ${CONTENTS_PX}px; overflow-y: auto; padding: var(--sp-xl) var(--sp-m); border-right: 1px solid var(--line); background: var(--panel); scrollbar-width: thin; }
  & .doc-split.contents-right > .doc-contents { order: 2; border-right: 0; border-left: 1px solid var(--line); }
  & .doc-view:is(.narrow, .contents-off) .doc-contents { display: none; }
  & .doc-contents-pop [data-tower-popover="body"] { width: 240px; padding: var(--sp-m); }
  & .doc-toc-head { margin: 0 0 var(--sp-s); }
  & .doc-toc { display: grid; gap: 1px; margin: 0; padding: 0; list-style: none; }
  & .doc-toc button { display: block; width: 100%; max-width: none; padding: 3px var(--sp-s); border: 0; border-radius: var(--radius-control); background: none; color: var(--muted);
    font-family: inherit; font-size: var(--fs-s); font-weight: 400; line-height: 1.35; text-align: left; white-space: normal; overflow-wrap: anywhere; cursor: pointer; }
  & .doc-toc button:hover { color: var(--ink); background: color-mix(in oklab, var(--ink) 6%, transparent); }
  & .doc-contents-drawer [data-tower-drawer="body"] { padding: 0 var(--sp-l) var(--sp-m); }
  & .doc-contents-drawer .doc-toc-head { display: none; }
  & .doc-contents-drawer .doc-toc button { min-height: 44px; font-size: var(--fs-m); }
  & .doc-toc button.sub { padding-left: calc(var(--sp-s) + 12px); font-size: var(--fs-xs); }
  & .doc-toc button[aria-current="true"] { color: var(--accent); background: color-mix(in oklab, var(--accent) 8%, transparent); }`

/**
 * How a marked part reads in the frame, beside the document's own styles, and the room the block a ⋯ stands level
 * with keeps for it where the ⋯ stands inside the column (`more-inside`, on the side `more-left` says).
 */
const FRAME_CSS = `a.image-open img { cursor: zoom-in; }
  .tower-marked { box-shadow: -3px 0 0 var(--ink); background: color-mix(in oklab, var(--ink) 5%, transparent); }
  :root { --tower-more: calc(var(--control) + ${MORE_GAP}px); }
  @media (pointer: coarse) { :root { --tower-more: ${44 + MORE_GAP}px; } }
  .more-inside .tower-acts { padding-right: var(--tower-more); }
  .more-inside.more-left .tower-acts { padding-right: 0; padding-left: var(--tower-more); }`

/** A section's or a sub-section's ⋯ and what its menu holds: its label, and the element its region fills. */
type More = { button: HTMLElement; menu: HTMLElement; head: HTMLElement; acts: HTMLElement }

/** A `<tower-popover>` or `<tower-drawer>` as a section's menu opens in it. */
type Sheet = HTMLElement & { body: HTMLElement; open: boolean }

/**
 * Where a part is drawn in the frame: `block`, the element its ⋯ stands level with; `span`, the element holding the
 * whole part, drawn lit while it is marked and scrolled to when it is shown.
 */
type Placed = { block: HTMLElement; span: HTMLElement }

/**
 * Where each ⋯ stands in the frame's viewport, from what was read in one frame: its part's first block's top and
 * line height, the column's text edges, the frame's width, the ⋯'s size and the side it stands on. Level with the
 * block's first line; beside the text where the column's margin holds it, else inside the text's edge (`inside`), as
 * far as the frame's edge allows.
 */
const moreSpots = (blocks: { top: number; line: number }[], text: { left: number; right: number }, width: number, size: number, left: boolean) => {
  const outside = left ? text.left >= size + MORE_GAP : width - text.right >= size + MORE_GAP
  const x = left ? (outside ? text.left - size - MORE_GAP : Math.max(0, text.left)) : outside ? text.right + MORE_GAP : Math.min(width, text.right) - size
  return { inside: !outside, spots: blocks.map((b) => ({ x, y: b.top + (b.line - size) / 2 })) }
}

/** The last of `tops` (each a heading's, in the frame's viewport) at or above `line`, the first when none is. */
const readingAt = (tops: number[], line: number) => Math.max(0, tops.findLastIndex((top) => top <= line))

/**
 * The last of `tops` within a view `height` tall, the first when none is: what is read once a document is scrolled to
 * its end, where its last headings may never reach the view's top.
 */
const readingAtEnd = (tops: number[], height: number) => Math.max(0, tops.findLastIndex((top) => top < height))

/** The height of `block`'s first line, in pixels: its line height, or its font's size by the browser's `normal`. */
const lineOf = (block: Element) => {
  const style = getComputedStyle(block)
  return parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2
}

/**
 * Keeps each ⋯ level with its block in the frame, `blocks` in the order of `buttons` (decision `markdown-safe`), beside the
 * column's text (`moreSpots`), and tells `reading` which of `entries`, the elements the contents go to, is the one
 * being read (`readingAt`), when there are any. Nothing is heard inside a frame where nothing runs, so each animation
 * frame while seen reads the frame's scroll position, and when it or the size of the frame's body changed, reads
 * every anchor and entry, then writes every ⋯; once the scroll rests, it fires a bubbling `kept` on the frame for the
 * renderer to keep where it is. `left` says the side the ⋯ stand on. `visible(false)` stops until
 * `visible(true)`, which places them again; `close` ends it.
 */
function followSections(frame: HTMLIFrameElement, blocks: HTMLElement[], buttons: HTMLElement[], entries: HTMLElement[], reading: (i: number) => void, left: () => boolean) {
  const win = frame.contentWindow!
  const doc = frame.contentDocument!
  const article = doc.querySelector('article')!
  let tick = 0
  let seen = true
  let moved = true
  let scrolled = win.scrollY
  const place = () => {
    const tops = blocks.map((b) => ({ top: b.getBoundingClientRect().top, line: lineOf(b) }))
    const box = article.getBoundingClientRect()
    const style = getComputedStyle(article)
    const text = { left: box.left + parseFloat(style.paddingLeft), right: box.right - parseFloat(style.paddingRight) }
    const size = buttons.find((b) => !b.hidden)?.offsetWidth
    if (size) {
      const { inside, spots } = moreSpots(tops, text, doc.documentElement.clientWidth, size, left())
      doc.documentElement.classList.toggle('more-inside', inside)
      doc.documentElement.classList.toggle('more-left', left())
      buttons.forEach((b, i) => void (b.style.transform = `translate(${spots[i].x}px, ${spots[i].y}px)`))
    }
    if (!entries.length) return
    const entryTops = entries.map((e) => e.getBoundingClientRect().top)
    const height = doc.documentElement.scrollHeight
    const atEnd = height > win.innerHeight && win.scrollY + win.innerHeight >= height - 1
    reading(atEnd ? readingAtEnd(entryTops, win.innerHeight) : readingAt(entryTops, READING_PX))
  }
  /** Says where the frame is scrolled to has settled, by a bubbling `kept` (`Mounted.kept`): a link pressed in it leaves unheard. */
  let settling = 0
  const settled = () => frame.dispatchEvent(new Event('kept', { bubbles: true }))
  const look = () => {
    tick = requestAnimationFrame(look)
    if (win.scrollY !== scrolled) {
      scrolled = win.scrollY
      moved = true
      clearTimeout(settling)
      settling = window.setTimeout(settled, SETTLE_MS)
    }
    if (moved) (moved = false), place()
  }
  const resized = new ResizeObserver(() => void (moved = true))
  const start = () => {
    resized.observe(doc.body)
    resized.observe(frame)
    moved = true
    tick = requestAnimationFrame(look)
  }
  const stop = () => {
    resized.disconnect()
    cancelAnimationFrame(tick)
    clearTimeout(settling)
  }
  start()
  return {
    visible(on: boolean) {
      if (on === seen) return
      seen = on
      if (on) start()
      else stop()
    },
    /** What the ⋯ stand by changed: which are drawn, or the side they stand on. */
    replace: () => void (moved = true),
    close: stop,
  }
}

/** Where a range is in a document drawn by sections: its words and the source lines of the blocks it spans. */
const sectionsWhere: Where = (doc, range) => ({ quote: range.toString().trim(), ...sourceLinesIn(doc.body, range) })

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
  /** Path or document home for the document toolbar. @since 2.162 */
  source?: string
  text: string
  url: string
  title: string
  docCss: string
  links: (doc: Document) => (href: string) => LinkTo | undefined
  opened?: (doc: Document) => void
}

/**
 * A markdown document's article, written into its frame's `doc`: a block per section as `sectionsHtml` draws it, read
 * beside `url`, with nothing in it that loads a document of its own (`contain`).
 */
const articleIn = (doc: Document, text: string, url: string): HTMLElement => {
  const article = doc.createElement('article')
  for (const html of sectionsHtml(text, url)) {
    const section = doc.createElement('div')
    section.innerHTML = html
    contain(section)
    article.append(section)
  }
  doc.body.append(article)
  return article
}

/**
 * A markdown document's glance: its article as `drawSections` draws it, in a frame where nothing runs, its links
 * named as a reader sees them, in the default column (`VIEWER_DEFAULT`), faded at the cut.
 */
export function glanceSections(el: HTMLElement, at: Pick<Sectioned, 'tower' | 'kit' | 'text' | 'url' | 'title' | 'docCss'>): Drawn {
  el.innerHTML = `<iframe title="${esc(at.title)}" sandbox="${DOCUMENT_SANDBOX}"></iframe><div class="glance-cut"></div>`
  const frame = el.querySelector('iframe')!
  let closed = false
  frame.addEventListener('load', function bind() {
    frame.removeEventListener('load', bind)
    const doc = frame.contentDocument
    if (closed || !doc) return
    const article = articleIn(doc, at.text, at.url)
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: WIDTH_CSS(VIEWER_DEFAULT.docWidth, VIEWER_DEFAULT.docColumn) }))
    void claimDrawnLinks(at.tower, article).catch((err: Error) => at.kit.toast(err.message))
  })
  frame.srcdoc = frameDoc(at.tower, at.docCss, '')
  return { close: () => void (closed = true) }
}

/** The keys of `tower.store` a document's layout is drawn from. */
const LAYOUT_KEYS = new Set<string>([VIEWER_KEYS.docContentsSide, VIEWER_KEYS.docGutterSide, VIEWER_KEYS.docColumn, VIEWER_KEYS.docWidth, VIEWER_KEYS.docContents])

/** A document's contents as a list of buttons, each going to its entry (`data-doc-entry`, its place in `entries`). */
const contentsHtml = (entries: ContentsEntry[]) =>
  `<p class="eyebrow doc-toc-head">Contents</p><ol class="doc-toc">${entries.map((e, i) => `<li><button type="button"${e.sub ? ' class="sub"' : ''} data-doc-entry="${i}">${esc(e.label)}</button></li>`).join('')}</ol>`

/**
 * The button of the contents, which opens them as the popover `id` while the pane is narrow, and shows or hides their
 * column otherwise.
 */
const contentsButtonHtml = (id: string) =>
  popoverButtonHtml(id, `<button type="button" class="icon-btn" data-doc-contents data-owned="attributes" aria-label="Contents" data-tip="Contents">${ICON.contents}</button>`)

/** The width and column controls. */
const toolsHtml = () =>
  [
    `<button type="button" class="icon-btn" data-doc-width data-owned="attributes" aria-label="Full width" data-tip="Full width: the document across the pane" aria-pressed="false">${ICON.widthFull}</button>`,
    ...COLUMNS.map((c) => `<button type="button" class="icon-btn" data-doc-column="${c}" data-owned="attributes" aria-label="${COLUMN_WORDS[c]}" data-tip="${COLUMN_WORDS[c]}" aria-pressed="false">${COLUMN_ICON[c]}</button>`),
  ]
    .map(toolbarButtonHtml)
    .join('')

/** The line a mark `sectionsHtml` wrote names, none for any other node. */
const markedLine = (node: Node) => (node.nodeType === Node.COMMENT_NODE ? Number(SOURCE_MARK.exec(node.nodeValue ?? '')?.[1] ?? NaN) : NaN)

/** The mark `sectionsHtml` wrote before the block written on `line`, within a section's anchor. */
const markAt = (anchor: HTMLElement, line: number): Comment => {
  const marks = anchor.ownerDocument.createTreeWalker(anchor, NodeFilter.SHOW_COMMENT)
  for (let mark = marks.nextNode(); mark; mark = marks.nextNode()) if (markedLine(mark) === line) return mark as Comment
  throw new Error(`No block is drawn at line ${line}: sectionsHtml writes a source mark before every block`)
}

/** The element a heading written on `line` is drawn as in its section's anchor: the one after its mark. */
const headingAt = (anchor: HTMLElement, line: number): HTMLElement => markAt(anchor, line).nextElementSibling as HTMLElement

/**
 * A sub-section running over source lines `from` to `to` drawn as one element in its section's anchor, so it is lit
 * and scrolled to as a section is: its mark and the nodes after it are moved into an element made in its place, up to
 * the mark of a line past `to`. Wrapped in source order, a sub-section's element holds those of the ones under it.
 */
const wrapSpan = (anchor: HTMLElement, from: number, to: number): HTMLElement => {
  const span = anchor.ownerDocument.createElement('div')
  markAt(anchor, from).before(span)
  for (let node = span.nextSibling; node && !(markedLine(node) > to); node = span.nextSibling) span.append(node)
  return span
}

/** Ids of the popovers a document opens, one count per document drawn, unique in the page. */
let popovers = 0

/** Whether a section's menu opens in a drawer: the pointer is a finger, too coarse for a popover beside a ⋯. */
const coarse = () => matchMedia('(pointer: coarse)').matches

/**
 * `at`'s document drawn by sections into `el`. Once the frame has loaded the shell it wrote, each section's element is
 * made with the frame's document, filled there and held by reference as its anchor: never looked up, never filled on
 * a node of the page's own document, where an `onerror` in raw HTML would run as the tower. A frame that navigated
 * away holds a document this didn't write, and nothing is bound there.
 *
 * Each part's region is drawn into its menu from the start, held in the view while no ⋯ has opened it, so whether
 * it is offered anything is known before any opens. A menu opens in the popover or the drawer, moved there, and stays
 * until another opens; a view mounted in it by a press is closed with the menu, the region drawn anew.
 */
export function drawSections(el: HTMLElement, at: Sectioned): Drawn {
  const { tower, kit, of, text, url, title } = at
  const sections = sectionsOf(text)
  const subsections = subsectionsOf(text)
  const subjects = [...sections.map((s) => sectionSubject(of, s)), ...subsections.map((s) => subsectionSubject(of, s))]
  const labels = [...sectionLabels(sections), ...subsections.map((s) => s.heading)]
  const contents = contentsShown(text)
  const n = ++popovers
  const popId = `doc-contents-${n}`
  el.innerHTML = `<div class="doc-view"><div class="doc-bar">${contents.length ? contentsButtonHtml(popId) : ''}${toolbarHtml('The document', 'doc-tools')}<div data-document-head></div><button type="button" class="icon-btn" data-doc-copy aria-label="Copy the markdown" data-tip="Copy the markdown, as written">${ICON.copy}</button></div><div class="doc-split"><div class="doc-frame"><iframe title="${esc(title)}" sandbox="${DOCUMENT_SANDBOX}"></iframe><div class="doc-mores" role="group" aria-label="on each section"></div></div>${
    contents.length ? `<nav class="doc-contents" aria-label="Contents">${contentsHtml(contents)}</nav>` : ''
  }</div><div data-document-foot></div>${contents.length ? popoverHtml(popId, 'Contents', { align: 'start' }, 'doc-contents-pop') : ''}${popoverHtml(`doc-more-${n}`, 'On the section', { align: 'end' }, 'doc-more-pop')}${drawerHtml('', 'bottom', 'doc-more-drawer')}${contents.length ? drawerHtml('Contents', 'bottom', 'doc-contents-drawer') : ''}<div class="doc-held" hidden></div></div>`
  const view = el.querySelector<HTMLElement>('.doc-view')!
  const split = el.querySelector<HTMLElement>('.doc-split')!
  const frame = el.querySelector('iframe')!
  const layer = el.querySelector<HTMLElement>('.doc-mores')!
  const held = el.querySelector<HTMLElement>('.doc-held')!
  const bar = el.querySelector<HTMLElement>('.doc-bar')!
  el.querySelector<HTMLElement & { body: HTMLElement }>('tower-toolbar')!.body.innerHTML = toolsHtml()
  const documentRegions = at.source
    ? documentFoot(kit, el.querySelector<HTMLElement>('[data-document-foot]')!, of, at.source, (s) => [kit.region(bar.querySelector('[data-document-head]')!, 'document.head', s)])
    : undefined
  const contentsButton = bar.querySelector<HTMLElement>('[data-doc-contents]')
  const popover = contents.length ? el.querySelector<Sheet>(`#${popId}`) : null
  if (popover) popover.body.innerHTML = contentsHtml(contents)
  const contentsDrawer = el.querySelector<Sheet>('.doc-contents-drawer')
  if (contentsDrawer) contentsDrawer.body.innerHTML = contentsHtml(contents)
  const morePop = el.querySelector<Sheet>('.doc-more-pop')!
  const drawer = el.querySelector<Sheet>('.doc-more-drawer')!

  const mores: More[] = labels.map((label, i) => {
    const button = document.createElement('button')
    Object.assign(button, { type: 'button', className: 'doc-more', hidden: true, innerHTML: ICON.more })
    button.dataset.docMore = String(i)
    button.setAttribute('aria-expanded', 'false')
    button.setAttribute('aria-label', `On “${label}”`)
    button.dataset.tip = `On “${label}”`
    layer.append(button)
    const menu = document.createElement('div')
    menu.className = 'doc-more-menu'
    menu.innerHTML = `<p class="doc-more-head"></p><div class="doc-more-acts"></div>`
    held.append(menu)
    return { button, menu, head: menu.querySelector<HTMLElement>('.doc-more-head')!, acts: menu.querySelector<HTMLElement>('.doc-more-acts')! }
  })
  const regionAt = (i: number) => kit.region(mores[i].acts, ACTS[subjects[i].kind as keyof typeof ACTS], subjects[i])
  const regions: RegionHandle[] = mores.map((_, i) => regionAt(i))
  for (const s of subjects) kit.bus.publish(s, of.key)

  let anchors: HTMLElement[] = []
  /** Where each part is drawn in the frame, in the order of `subjects`, once it is drawn. */
  let placed: Placed[] = []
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
  /** How wide the document reads and where its column sits, as the frame's own style, once it is drawn. */
  let columnStyle: HTMLStyleElement | undefined
  /** The entry of the contents being read. */
  let read = -1
  /** The part whose menu is open. */
  let opened: number | undefined

  const lay = () => {
    split.classList.toggle('contents-right', layout.docContentsSide === 'right')
    view.classList.toggle('contents-off', !layout.docContents)
    view.classList.toggle('narrow', narrow)
    view.classList.toggle('full', layout.docWidth === 'full')
    bar.querySelector('[data-doc-width]')!.setAttribute('aria-pressed', String(layout.docWidth === 'full'))
    for (const b of bar.querySelectorAll<HTMLElement>('[data-doc-column]')) b.setAttribute('aria-pressed', String(b.dataset.docColumn === layout.docColumn))
    if (contentsButton && narrow) contentsButton.removeAttribute('aria-pressed')
    else contentsButton?.setAttribute('aria-pressed', String(layout.docContents))
    if (columnStyle) columnStyle.textContent = WIDTH_CSS(layout.docWidth, layout.docColumn)
    follow?.replace()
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
    narrow = split.clientWidth - CONTENTS_PX < FRAME_MIN_PX
    if (narrow === was) return
    if (!narrow && popover?.open) popover.open = false
    lay()
  }
  const resized = new ResizeObserver(measure)
  resized.observe(split)

  /** Each ⋯ drawn while its region holds something to press, and its block keeping room for it. */
  const fit = () => {
    mores.forEach((m, i) => {
      const offered = !m.acts.hidden && !!m.acts.querySelector('button')
      m.button.hidden = !offered
      placed[i]?.block.classList.toggle('tower-acts', offered)
    })
    follow?.replace()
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
      mores[i].button.classList.toggle('marked', marks.length > 0)
      mores[i].head.textContent = marks.length ? `${marks.map((m) => m.label).join(' · ')} · ${labels[i]}` : labels[i]
      placed[i]?.span.classList.toggle('tower-marked', marks.length > 0)
    })
  }
  const unheard = [kit.bus.onMark('section', drawMarks), kit.bus.onMark('subsection', drawMarks)]
  drawMarks()

  const openMenu = (i: number) => {
    const sheet = coarse() ? drawer : morePop
    if (opened !== undefined) menuClosed()
    opened = i
    mores[i].button.setAttribute('aria-expanded', 'true')
    sheet.setAttribute('label', mores[i].head.textContent ?? labels[i])
    sheet.body.replaceChildren(mores[i].menu)
    if (sheet === drawer) drawer.open = true
    else void (morePop as Sheet & { openFrom(el: Element): Promise<void> }).openFrom(mores[i].button)
  }
  /** The open menu is closed: a view a press mounted in it is closed with it. */
  const menuClosed = () => {
    if (opened === undefined) return
    const i = opened
    opened = undefined
    mores[i].button.setAttribute('aria-expanded', 'false')
    if (!mores[i].acts.querySelector('.view-root')) return
    regions[i].close()
    regions[i] = regionAt(i)
    fit()
  }
  for (const sheet of [morePop, drawer]) {
    sheet.addEventListener('openchange', (e) => {
      if (e.target !== sheet || (e as CustomEvent<{ value: boolean }>).detail.value) return
      sheet.open = false
      menuClosed()
    })
    sheet.addEventListener('done', (e) => {
      e.stopPropagation()
      sheet.open = false
      menuClosed()
    })
  }

  let picks: Picks | undefined
  let marks: Marks | undefined

  const scrollTo = (s: Subject) => {
    const i = subjects.findIndex((t) => t.key === s.key)
    if (i < 0) return false
    if (!placed.length) return ((wanted = s), true)
    placed[i].span.scrollIntoView({ block: 'start' })
    return true
  }

  popover?.addEventListener('openchange', (e) => {
    const { value, reason } = (e as CustomEvent<{ value: boolean; reason: string }>).detail
    if (e.target !== popover || !value || reason !== 'trigger-press') return
    if (narrow && !coarse()) return
    e.preventDefault()
    if (narrow && contentsDrawer) contentsDrawer.open = true
    else tower.store.set(VIEWER_KEYS.docContents, !layout.docContents)
  })
  contentsDrawer?.addEventListener('openchange', (e) => {
    if (e.target === contentsDrawer && !(e as CustomEvent<{ value: boolean }>).detail.value) contentsDrawer.open = false
  })

  view.addEventListener('click', (e) => {
    const target = e.target as Element
    const more = target.closest<HTMLElement>('[data-doc-more]')?.dataset.docMore
    if (more !== undefined) return openMenu(Number(more))
    const column = target.closest<HTMLElement>('[data-doc-column]')?.dataset.docColumn
    if (column) return tower.store.set(VIEWER_KEYS.docColumn, column)
    if (target.closest('[data-doc-width]')) return tower.store.set(VIEWER_KEYS.docWidth, layout.docWidth === 'full' ? 'column' : 'full')
    if (target.closest('[data-doc-copy]')) return void copyTelling(text, 'the markdown', kit.toast)
    const entry = target.closest<HTMLElement>('[data-doc-entry]')?.dataset.docEntry
    if (entry === undefined || !targets.length) return
    targets[Number(entry)].scrollIntoView({ block: 'start' })
    if (popover?.open) popover.open = false
    if (contentsDrawer?.open) contentsDrawer.open = false
  })

  frame.addEventListener('load', function bind() {
    frame.removeEventListener('load', bind)
    const doc = frame.contentDocument
    if (closed || !doc) return
    const article = articleIn(doc, text, url)
    anchors = [...article.children] as HTMLElement[]
    placed = [
      ...anchors.map((a) => ({ block: (a.firstElementChild as HTMLElement | null) ?? a, span: a })),
      ...subsections.map((sub) => {
        const span = wrapSpan(anchors[sections.findIndex((s) => s.n === sub.section)], sub.from, sub.to)
        return { block: span.firstElementChild as HTMLElement, span }
      }),
    ]
    targets = contents.map((entry) => (entry.sub ? headingAt(anchors[entry.section], entry.line) : anchors[entry.section]))
    columnStyle = Object.assign(doc.createElement('style'), { textContent: WIDTH_CSS(layout.docWidth, layout.docColumn) })
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: FRAME_CSS }), columnStyle)
    drawMarks()
    writeLinks(doc, at.links(doc))
    void claimDrawnLinks(tower, article).catch((err: Error) => kit.toast(err.message))
    if (kit.href) writeImageLinks(doc, of.key, kit.href)
    follow = followSections(frame, placed.map((p) => p.block), mores.map((m) => m.button), targets, reading, () => layout.docGutterSide === 'left')
    fit()
    picks = pickPassages(frame, split, kit, frameSource(frame, sectionsWhere, of))
    marks = markPassages(frame, el.querySelector<HTMLElement>('.doc-frame')!, kit, of, frameMarks(frame, sectionsWhere), (found) => documentRegions?.found(found))
    if (!seen) (follow.visible(false), picks.visible(false), marks.visible(false))
    if (wanted) scrollTo(wanted)
    else at.opened?.(doc)
    loaded = true
  })
  frame.srcdoc = frameDoc(at.tower, at.docCss, '')

  return {
    update() {
      documentRegions?.update()
      regions.forEach((r, i) => r.update(subjects[i]))
      picks?.update()
      fit()
    },
    show: (s) => (s.kind === 'passage' ? !!marks?.reveal(s.key) : (s.kind === 'section' || s.kind === 'subsection') && scrollTo(s)),
    scroll: () => (loaded ? frame.contentDocument?.defaultView?.scrollY : undefined),
    visible(on) {
      seen = on
      follow?.visible(on)
      picks?.visible(on)
      marks?.visible(on)
    },
    close() {
      closed = true
      unheard.forEach((off) => off())
      unstored()
      resized.disconnect()
      follow?.close()
      picks?.close()
      marks?.close()
      documentRegions?.close()
      regions.forEach((r) => r.close())
      for (const s of subjects) kit.bus.clear(s.key)
    },
  }
}
