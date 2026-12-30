import { esc } from '/lib/words.js'
import type { Mount, Mounted } from '../shared/views.ts'
import { viewCss } from '../shared/view-parts.ts'
import { type Body, typeView, versioned } from '../shared/view-item.ts'

/**
 * `tower/image`, the image view: the image in a `<tower-zoom>`, opened whole and centred, panned and zoomed inside the
 * view, over the sunk paper; its glance, the image fitted whole. On a location with an arg, the arg is the read of an image of the subject's, such as one a
 * document shows, drawn alone in its place.
 */

const RULES = `& .item-image { flex: 1; min-width: 0; min-height: 0; display: flex; background: var(--sunk); }
  & .item-image tower-zoom { flex: 1; min-width: 0; --zoom-padding: var(--sp-xl); }`

const zoomHtml = (src: string, alt: string) =>
  `<div class="item-image"><tower-zoom data-owned="children" label="${esc(alt)}"><img src="${esc(src)}" alt="${esc(alt)}" draggable="false"></tower-zoom></div>`

const ofSubject = typeView({
  id: 'tower/image',
  rules: `${RULES}\n  & .image-glance { flex: 1; min-width: 0; min-height: 0; padding: var(--sp-m); background: var(--sunk); }\n  & .image-glance img { width: 100%; height: 100%; object-fit: contain; }`,
  draw: (el, at: Body) => void (el.innerHTML = zoomHtml(versioned(at), at.title)),
  glance: (el, at: Body) => void (el.innerHTML = `<div class="image-glance"><img src="${versioned(at)}" alt="${esc(at.title)}" draggable="false"></div>`),
  restyled: false,
})

/** An image the tower serves at `read`, alone; a read leading off the tower's own paths is refused. */
const ofRead = (host: HTMLElement, read: string): Mounted => {
  const url = new URL(`/${read}`, location.origin)
  if (url.origin !== location.origin || url.pathname !== `/${read}`) throw new Error(`tower/image draws an image the tower serves; ${read} is not one of its paths`)
  const name = decodeURIComponent(read.split('/').pop() ?? read)
  host.innerHTML = `<style>${viewCss('tower/image', `${RULES}\n& { display: flex; }`)}</style>${zoomHtml(url.pathname, name)}`
  return { update: () => {}, close: () => host.replaceChildren() }
}

export const mount: Mount = (host, ctx) => (ctx.args?.[0] === undefined ? ofSubject(host, ctx) : ofRead(host, ctx.args[0]))
