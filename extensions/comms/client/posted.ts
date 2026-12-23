import '/lib-ui/dialog.js'
import { zoomImage } from '/lib-ui/zoom.js'
import type { Board } from '/lib/board.js'
import { ICON, itemPath } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { ATTACHMENTS, TOWER_WIDE, attachmentsDir } from './model.ts'

const reEscaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** Where the page reads an attachment from, by its id as `esc` wrote it in html, as an attribute's value. */
const attachmentUrl = (escaped: string) => esc(`/${itemPath(TOWER_WIDE, ATTACHMENTS, escaped.replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e]!))}`)

/**
 * A message's html with each image and link naming a file of the attachments collection (`dir`) read from the tower:
 * consecutive images share a wrapping row of previews that open whole, and any other file is a named link.
 */
export const attachedHtml = (html: string, board: Board) => {
  const dir = attachmentsDir(board)
  if (!dir || !html.includes(esc(dir))) return html
  const at = reEscaped(esc(`${dir}/`))
  const image = `<img src="${at}([^"/.][^"/]*)"([^>]*)>`
  const imageRun = new RegExp(`${image}(?:(?:<br>|\\s)*${image})*`, 'g')
  const images = new RegExp(image, 'g')
  const count = [...html.matchAll(images)].length
  return html
    .replace(imageRun, (run) => {
      const cards = run.replace(images, (_, id: string, rest: string) =>
        `<button type="button" class="shot" data-image aria-haspopup="dialog"><img src="${attachmentUrl(id)}"${rest}></button>`)
      return `<span class="shots" data-image-count="${count}">${cards.replace(/<\/button>(?:<br>|\s)+(?=<button)/g, '</button>')}</span>`
    })
    .replace(new RegExp(`<a href="${at}([^"/.][^"/]*)"([^>]*)>`, 'g'), (_, id: string, rest: string) => `<a class="file" href="${attachmentUrl(id)}"${rest}>${ICON.doc}`)
}

const imagePairs = ':is(.msg, .brief-view) .shots[data-image-count="2"]:has(> :nth-child(2))'

/** The images' natural proportions give the columns that reach the same height. */
const sizeImagePair = (pair: HTMLElement) => {
  const ratios = [...pair.querySelectorAll('img')].map((img) => img.naturalWidth / img.naturalHeight)
  const [left, right] = ratios
  if (!left || !right) return
  pair.style.setProperty('--pair-columns', `minmax(0, ${left}fr) minmax(0, ${right}fr)`)
  pair.style.setProperty('--pair-ratio', String(left + right))
}

export { attachmentsDir }

export const sizeImagePairs = (root: ParentNode) => root.querySelectorAll<HTMLElement>(imagePairs).forEach(sizeImagePair)

export const sizeLoadedPair = (img: HTMLImageElement) => {
  const pair = img.closest<HTMLElement>(imagePairs)
  if (pair) sizeImagePair(pair)
}

export const openImage = (shot: HTMLElement, closed: () => void) => {
  shot.focus({ preventScroll: true })
  const img = shot.querySelector('img')!
  const name = img.alt || 'Attached image'
  const dialog = document.createElement('tower-dialog')
  dialog.className = 'image-preview'
  dialog.setAttribute('label', name)
  document.body.append(dialog)
  dialog.body.append(zoomImage(img.src, name))
  const remove = () => {
    dialog.remove()
    closed()
  }
  dialog.addEventListener('openchange', (event) => {
    if (event.target === dialog && !(event as CustomEvent).detail.value) remove()
  })
  dialog.open = true
  return () => {
    dialog.open = false
    remove()
  }
}

export const attachmentCss = `
  & .md .shots { display: flex; flex-wrap: wrap; gap: var(--sp-xs); margin: var(--sp-xs) 0; }
  & .md button.shot { flex: none; display: block; width: 112px; max-width: 100%; height: 112px; padding: 0; border: 0; background: none; cursor: zoom-in; }
  & .md button.shot img { display: block; box-sizing: border-box; width: 100%; height: 100%; object-fit: cover; border: 1px solid var(--line); border-radius: var(--radius-card); }
  & :is(.msg, .brief-view) .shots:is([data-image-count="1"], [data-image-count="2"]) { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; justify-items: start; }
  & :is(.msg, .brief-view) .shots:is([data-image-count="1"], [data-image-count="2"]) .shot { width: fit-content; height: auto; }
  & :is(.msg, .brief-view) .shots:is([data-image-count="1"], [data-image-count="2"]) img { width: auto; height: auto; max-width: 100%; max-height: var(--shot-limit); }
  & ${imagePairs} {
    max-width: calc(var(--shot-limit) * var(--pair-ratio) + var(--sp-xs));
    grid-template-columns: var(--pair-columns, repeat(2, minmax(0, 1fr)));
    & .shot, & .shot img { width: 100%; }
    & .shot img { border: 0; outline: 1px solid var(--line); outline-offset: -1px; }
    & .shot:hover img { outline-color: var(--accent); }
    & .shot:focus-visible img { outline: 2px solid var(--accent); outline-offset: -2px; }
  }
  & .md button.shot:hover img { border-color: var(--accent); }
  & .md button.shot:focus-visible img { border-color: var(--accent); outline: 2px solid var(--accent); outline-offset: -2px; }
  & .md .shots + br { display: none; }
  & .md a.file { display: inline-flex; align-items: center; gap: var(--sp-xs); }
`
