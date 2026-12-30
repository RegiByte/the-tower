import { esc } from '/lib/words.js'
import { typeView, versioned } from '../shared/view-item.ts'

/** `tower/video`, the video view: the video, whole, centred, with the browser's controls; its glance, its first frame. */
export const mount = typeView({
  id: 'tower/video',
  rules: `& .item-video { flex: 1; min-width: 0; display: grid; place-items: center; overflow: auto; padding: var(--sp-xl); }
  & .item-video video { max-width: 100%; max-height: 100%; }`,
  draw: (el, at) => void (el.innerHTML = `<div class="item-video"><video src="${versioned(at)}" controls aria-label="${esc(at.title)}"></video></div>`),
  glance: (el, at) => void (el.innerHTML = `<div class="item-video"><video src="${versioned(at)}#t=0.1" preload="metadata" muted aria-label="${esc(at.title)}"></video></div>`),
  restyled: false,
})
