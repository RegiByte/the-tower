import { typeView, unshownGlanceHtml, unshownHtml } from '../shared/view-item.ts'

/** `tower/file`, the fallback for a file of a type no view draws: left to Finder and the editor. */
export const mount = typeView({ id: 'tower/file', rules: '', draw: (el, at) => void (el.innerHTML = unshownHtml(at)), glance: (el, at) => void (el.innerHTML = unshownGlanceHtml(at)), restyled: false })
