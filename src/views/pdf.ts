import { esc } from '/lib/words.js'
import { type Body, typeView, versioned } from '../shared/view-item.ts'

/**
 * `tower/pdf`, the PDF view: the document in the browser's own viewer, framed with no `sandbox`, since a browser opens
 * no viewer in a sandboxed frame. The file is served unsandboxed for the same reason (`sandboxed` in the tower's http):
 * the viewer runs the document in an engine of its own, never as script at the tower's origin. Its glance is the same,
 * cut at the region's edge.
 */
export const mount = typeView({
  id: 'tower/pdf',
  rules: `& .item-pdf { flex: 1; min-width: 0; display: flex; }
  & .item-pdf > iframe { flex: 1; min-width: 0; border: 0; }`,
  draw: viewer,
  glance: viewer,
  restyled: false,
})

/** The document in the browser's viewer. */
function viewer(el: HTMLElement, at: Body) {
  el.innerHTML = `<div class="item-pdf"><iframe title="${esc(at.title)}" src="${versioned(at)}"></iframe></div>`
}
