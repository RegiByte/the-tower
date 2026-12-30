import { esc } from '/lib/words.js'
import { textLines } from '../shared/source-lines.ts'
import { bodyText, documentText, type Body, type Drawn, frameDoc, typeView } from '../shared/view-item.ts'
import { frameSource, offsetIn, PASSAGE_RULES, pickPassages, type Picks, type Where } from '../shared/view-passages.ts'
import { documentFoot, frameMarks, FOOT_RULES, MARK_RULES, markPassages, type Marks, sourceOf } from '../shared/view-marks.ts'

/**
 * `tower/text`, the view of text drawn as written, in a document frame where nothing runs, from the design's tokens;
 * links open a tab of their own. Text picked in it is a `passage` of the subject drawn (`pickPassages`), its lines
 * the file's own, and its words keep their indentation: what the frame draws is the file as written. Drawn again, it
 * opens where the draw it replaces was scrolled to.
 */

const RULES = `& .text-view { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  & .text-split { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; }
  & .text-split > iframe { flex: 1; min-width: 0; }
  ${PASSAGE_RULES}
  ${MARK_RULES}
  ${FOOT_RULES}`

/** The frame's document of text as written, in its `<article>`: srcdoc for a frame whose `writeText` writes the text once it loads. */
const textDoc = (at: Body) => frameDoc(at.tower, at.docCss, '<base target="_blank"><article></article>')

/** Writes `text` into the article of a frame's `doc` (`textDoc`), as written: the `<pre>` returned. */
const writeText = (doc: Document, text: string) => {
  const pre = doc.createElement('pre')
  pre.className = 'item-text'
  pre.textContent = text
  doc.querySelector('article')!.append(pre)
  return pre
}

async function draw(el: HTMLElement, at: Body): Promise<Drawn | undefined> {
  const text = await documentText(el, at)
  if (typeof text !== 'string') return text
  el.innerHTML = `<div class="text-view"><div class="text-split"><iframe title="${esc(at.title)}" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe></div><div data-document-foot></div></div>`
  const split = el.querySelector<HTMLElement>('.text-split')!
  const frame = split.querySelector('iframe')!
  const source = sourceOf(at)
  const regions = source === undefined ? undefined : documentFoot(at.kit, el.querySelector<HTMLElement>('[data-document-foot]')!, at.subject, source)
  let picks: Picks | undefined
  let marks: Marks | undefined
  let closed = false
  let seen = true
  let loaded = false
  frame.addEventListener('load', function bind() {
    frame.removeEventListener('load', bind)
    const doc = frame.contentDocument
    if (closed || !doc) return
    const pre = writeText(doc, text)
    const where: Where = (_, range) => {
      const [from, to] = [offsetIn(pre, range.startContainer, range.startOffset), offsetIn(pre, range.endContainer, range.endOffset)]
      const picked = text.slice(from, to)
      const [start, end] = [from + (picked.length - picked.replace(/^\n+/, '').length), to - (picked.length - picked.replace(/\s+$/, '').length)]
      return { quote: text.slice(start, end), ...textLines(text, start, end) }
    }
    picks = pickPassages(frame, split, at.kit, frameSource(frame, where, at.subject))
    marks = markPassages(frame, split, at.kit, at.subject, frameMarks(frame, where), (found) => regions?.found(found))
    if (!seen) (picks.visible(false), marks.visible(false))
    if (at.scroll !== undefined) doc.defaultView!.scrollTo(0, at.scroll)
    loaded = true
  })
  frame.srcdoc = textDoc(at)
  return {
    update: () => (picks?.update(), regions?.update()),
    show: (s) => s.kind === 'passage' && !!marks?.reveal(s.key),
    scroll: () => (loaded ? frame.contentDocument?.defaultView?.scrollY : undefined),
    visible: (on) => ((seen = on), picks?.visible(on), marks?.visible(on)),
    close: () => ((closed = true), picks?.close(), marks?.close(), regions?.close()),
  }
}

/** The text's glance: its first lines as written, cut at the region's edge. */
async function glance(el: HTMLElement, at: Body): Promise<Drawn | undefined> {
  const text = await bodyText(el, at)
  if (typeof text !== 'string') return undefined
  el.innerHTML = `<iframe title="${esc(at.title)}" sandbox="allow-same-origin"></iframe>`
  const frame = el.querySelector('iframe')!
  let closed = false
  frame.addEventListener('load', function bind() {
    frame.removeEventListener('load', bind)
    if (!closed && frame.contentDocument) writeText(frame.contentDocument, text)
  })
  frame.srcdoc = textDoc(at)
  return { close: () => void (closed = true) }
}

export const mount = typeView({ id: 'tower/text', rules: RULES, draw, glance, restyled: true })
