import { esc } from '/lib/words.js'
import { typeView, versioned } from '../shared/view-item.ts'

/**
 * `tower/pdf`, the PDF view: the document in the browser's own viewer, framed with no `sandbox`, since a browser opens
 * no viewer in a sandboxed frame. The file is served unsandboxed for the same reason (`sandboxed` in the tower's http):
 * the viewer runs the document in an engine of its own, never as script at the tower's origin.
 */
export const mount = typeView({
  id: 'tower/pdf',
  rules: `& .item-pdf { flex: 1; min-width: 0; display: flex; }
  & .item-pdf > iframe { flex: 1; min-width: 0; border: 0; }`,
  draw: (el, at) => void (el.innerHTML = `<div class="item-pdf"><iframe title="${esc(at.title)}" src="${versioned(at)}"></iframe></div>`),
  restyled: false,
})
