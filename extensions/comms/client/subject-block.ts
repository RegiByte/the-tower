import type { Subject } from '/lib/board.js'
import { ICON, type RegionHandle, type ViewCtx } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { notesWords, QUOTE, watchNotes } from './notes.ts'

/**
 * The document or image a discussion is about, at its top, under the discussion's head: a glance of it (`board.glance`,
 * the top of it drawn by the view its type picks, cut to a third of the pane, inert), and a foot line: the way to the
 * whole document, its notes not sent yet, and Fold. Folded, the block is its foot alone. A pane too short to keep its
 * messages and composer beside the glance shows it folded until the viewer chooses; what the viewer chooses is kept
 * per document in the view's state (`FOLDED`). The glance is mounted only while it is shown, so a folded block loads
 * nothing of the document.
 */

/** Where the viewer's choice of fold is kept, by document home: true folded, false shown; a document with none follows the pane. */
const FOLDED = 'subject.folded'

/** Under this height, in px, a pane shows the block folded until the viewer chooses. */
const SHORT_PX = 520

export const SUBJECT_CSS = `
  & .subject { flex: none; display: flex; flex-direction: column; border-block-end: 1px solid var(--line); background: var(--panel); }
  & .subject .glance { position: relative; height: clamp(140px, 34cqh, 320px); overflow: hidden; }
  & .subject .glance > [data-glance], & .subject .glance .view-root { height: 100%; }
  & .subject .cover { position: absolute; inset: 0; width: 100%; min-height: 0; padding: 0; border: 0; background: none; cursor: zoom-in; }
  & .subject .cover:hover ~ .subject-foot [data-open-subject] { text-decoration: underline; }
  & .subject.folded .glance { display: none; }
  & .subject-foot { display: flex; align-items: center; gap: var(--sp-l); min-height: var(--control); padding: var(--sp-2xs) var(--sp-l) var(--sp-2xs) var(--sp-xl); font-size: var(--fs-s); color: var(--muted); }
  & .subject-foot .act { display: inline-flex; align-items: center; gap: var(--sp-xs); min-height: var(--control); }
  & .subject-foot [data-open-subject] { color: var(--accent); }
  & .subject-foot .icon { width: var(--icon-s); height: var(--icon-s); flex: none; }
  & .subject-foot .notes-unsent { display: inline-flex; align-items: center; gap: var(--sp-xs); min-width: 0; color: var(--ink); }
  & .subject-foot .notes-unsent[hidden] { display: none; }
  & .subject-foot [data-fold-subject] { margin-inline-start: auto; color: var(--muted); }
  & .subject.folded [data-fold-subject] .icon { transform: rotate(-90deg); }
  @media (pointer: coarse) { & .subject-foot .act { min-height: 44px; } }
`

const CARET = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'

/** The block's markup, its glance `id`d for Fold to name; a gone document has neither glance nor ways to it. */
const blockHtml = (id: string, name: string, gone: boolean) => `<section class="subject" aria-label="${esc(name)}">
  ${gone ? '' : `<div class="glance" id="${id}"><div data-glance></div><button type="button" class="cover" data-open-subject tabindex="-1" aria-hidden="true"></button></div>`}
  <div class="subject-foot">
    ${gone ? '' : `<button type="button" class="act" data-open-subject>${ICON.doc}<span>Open the document</span></button>`}
    <span class="notes-unsent" hidden>${QUOTE}<span></span></span>
    ${gone ? '' : `<button type="button" class="act" data-fold-subject aria-controls="${id}">${CARET}<span></span></button>`}
  </div>
</section>`

/**
 * The block for the document of discussion `home`, drawn into `slot`, `id` naming its glance; `open` opens the whole
 * document beside its discussion. `show` draws the document as it stands on the board, `undefined` while it is gone.
 */
export const subjectBlock = (slot: HTMLElement, ctx: Pick<ViewCtx, 'kit' | 'tower' | 'state'>, home: string, id: string, open: () => void) => {
  const name = home.split('/').pop()!
  const pane = slot.closest<HTMLElement>('.pane') ?? slot
  let region: RegionHandle | undefined
  /** The document as the board last had it, undefined while it is gone or not read yet. */
  let at: Subject | undefined
  let drawn: 'none' | 'gone' | 'there' = 'none'
  /** The viewer's choice for this document, undefined until they make one. */
  let chosen: boolean | undefined
  let short = pane.clientHeight < SHORT_PX
  let unsent = 0

  const paint = () => {
    const block = slot.querySelector<HTMLElement>('.subject')
    if (!block) return
    const folded = chosen ?? short
    block.classList.toggle('folded', folded)
    if (folded || !at) (region?.close(), (region = undefined))
    else region ??= ctx.kit.region(block.querySelector<HTMLElement>('[data-glance]')!, 'board.glance', at)
    const fold = block.querySelector<HTMLButtonElement>('[data-fold-subject]')
    if (fold) {
      fold.setAttribute('aria-expanded', String(!folded))
      fold.querySelector('span')!.textContent = folded ? 'Show' : 'Fold'
    }
    const notes = block.querySelector<HTMLElement>('.notes-unsent')!
    notes.hidden = !unsent
    notes.querySelector('span')!.textContent = unsent ? `${notesWords(unsent)} on this document ${unsent === 1 ? 'is' : 'are'} not sent yet` : ''
  }

  void ctx.state.get(FOLDED).then((all) => {
    const kept = (all as Record<string, boolean> | undefined)?.[home]
    if (chosen === undefined && kept !== undefined) (chosen = kept), paint()
  })
  const sized = new ResizeObserver(() => {
    const now = pane.clientHeight < SHORT_PX
    if (now !== short) (short = now), paint()
  })
  sized.observe(pane)
  const unwatch = watchNotes(ctx.tower, (notes) => ((unsent = notes[home] ?? 0), paint()))

  slot.addEventListener('click', async (e) => {
    const target = e.target as Element
    if (target.closest('[data-open-subject]')) return open()
    if (!target.closest('[data-fold-subject]')) return
    chosen = !(chosen ?? short)
    paint()
    const all = ((await ctx.state.get(FOLDED)) as Record<string, boolean> | undefined) ?? {}
    ctx.state.set(FOLDED, { ...all, [home]: chosen })
  })

  return {
    show(subject: Subject | undefined) {
      const next = subject ? 'there' : 'gone'
      at = subject
      if (next !== drawn) {
        region?.close()
        region = undefined
        slot.innerHTML = blockHtml(id, name, !subject)
        drawn = next
        return paint()
      }
      if (subject) region?.update(subject)
    },
    close() {
      region?.close()
      sized.disconnect()
      unwatch()
    },
  }
}
