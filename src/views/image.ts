import { esc } from '/lib/words.js'
import { type Body, typeView, versioned } from '../shared/view-item.ts'

/**
 * `tower/image`, the image view: the image in a `<tower-zoom>`, opened whole and centred, panned and zoomed inside the
 * view, over the sunk paper.
 */

const RULES = `& .item-image { flex: 1; min-width: 0; min-height: 0; display: flex; background: var(--sunk); }
  & .item-image tower-zoom { flex: 1; min-width: 0; --zoom-padding: var(--sp-xl); }`

const zoomHtml = (src: string, alt: string) =>
  `<div class="item-image"><tower-zoom data-owned="children" label="${esc(alt)}"><img src="${esc(src)}" alt="${esc(alt)}" draggable="false"></tower-zoom></div>`

export const mount = typeView({
  id: 'tower/image',
  rules: RULES,
  draw: (el, at: Body) => void (el.innerHTML = zoomHtml(versioned(at), at.title)),
  restyled: false,
})
