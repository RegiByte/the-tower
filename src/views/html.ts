import { esc } from '/lib/words.js'
import type { FromPage, ToPage } from '../shared/shelf-page.ts'
import { type Body, type Drawn, typeView, versioned } from '../shared/view-item.ts'
import { PASSAGE_RULES, pickPassages, reportedSource } from '../shared/view-passages.ts'
import { documentFoot, FOOT_RULES, MARK_RULES, markPassages, reportedMarks, sourceOf } from '../shared/view-marks.ts'

/**
 * `tower/html`, the html view: the page framed where it runs at an origin of its own, with no API. A page with a
 * source (`sourceOf`: a file a worker showed, a document by its home), served by the tower with `/frame-picks.js`
 * added, reports what is picked in it, and the pick is a `passage` of what it draws (`reportedSource`), heard only from
 * that page, by the token it alone is given: once it navigates anywhere else, nothing it says is a pick. Its
 * `document.head` and `document.foot` regions are drawn above and below it, the foot's band in the page's own ground. A kept item's page reports to no one.
 */

const RULES = `& .html-view { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  & .html-bar { flex: none; display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-2xs) var(--sp-m); border-bottom: 1px solid var(--line); background: var(--panel); }
  & .html-bar::before { content: ''; flex: 1; }
  & .html-bar > * { flex: none; }
  & .html-bar:not(:has(> :not(:empty))) { display: none; }
  & .html-split { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; }
  & .html-split > iframe { flex: 1; min-width: 0; }
  ${PASSAGE_RULES}
  ${MARK_RULES}
  ${FOOT_RULES}`

const frameHtml = (at: Body) =>
  `<iframe class="page" title="${esc(at.title)}" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock" allow="clipboard-write" src="${versioned(at)}"></iframe>`

/**
 * The band under the page in the page's own ground, asked of each document the frame loads (`ground`): one that paints
 * none, or doesn't answer, as a page the frame navigated to without `/frame-picks.js`, leaves the view's own.
 */
function followGround(frame: HTMLIFrameElement, band: HTMLElement) {
  const heard = (e: MessageEvent) => {
    const msg = e.data as FromPage | undefined
    if (e.source === frame.contentWindow && msg?.t === 'ground') band.style.backgroundColor = msg.colour ?? ''
  }
  const ask: ToPage = { t: 'ground' }
  const loaded = () => ((band.style.backgroundColor = ''), frame.contentWindow?.postMessage(ask, '*'))
  frame.addEventListener('load', loaded)
  addEventListener('message', heard)
  return () => (frame.removeEventListener('load', loaded), removeEventListener('message', heard))
}

function draw(el: HTMLElement, at: Body): Drawn | undefined {
  const source = sourceOf(at)
  if (source === undefined) return void (el.innerHTML = frameHtml(at))
  el.innerHTML = `<div class="html-view"><div class="html-bar" data-document-head></div><div class="html-split">${frameHtml(at)}</div><div data-document-foot></div></div>`
  const split = el.querySelector<HTMLElement>('.html-split')!
  const frame = split.querySelector('iframe')!
  const head = el.querySelector<HTMLElement>('[data-document-head]')!
  const foot = el.querySelector<HTMLElement>('[data-document-foot]')!
  const regions = documentFoot(at.kit, foot, at.subject, source, (s) => [at.kit.region(head, 'document.head', s)])
  const unground = followGround(frame, foot)
  const picks = pickPassages(frame, split, at.kit, reportedSource(frame, at.subject))
  const marks = markPassages(frame, split, at.kit, at.subject, reportedMarks(frame), (found) => regions.found(found))
  return {
    update: () => (picks.update(), regions.update()),
    show: (s) => s.kind === 'passage' && marks.reveal(s.key),
    visible: (on) => (picks.visible(on), marks.visible(on)),
    close: () => (picks.close(), marks.close(), regions.close(), unground()),
  }
}

/** The page's glance: the page framed, its top cut at the region's edge. */
const glance = (el: HTMLElement, at: Body) => void (el.innerHTML = frameHtml(at))

export const mount = typeView({ id: 'tower/html', rules: RULES, draw, glance, restyled: false })
