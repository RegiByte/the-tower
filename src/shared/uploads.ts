/** The bound on a file a page hands the tower (`upload`): checked by the page before it reads the file, and by the tower. */

import { esc } from './format.ts'
import { ICON } from './icons.ts'

/** In decimal megabytes, as Finder counts a file's size. */
export const UPLOAD_LIMIT = 20_000_000

/** Megabytes, as Finder shows them: one decimal under ten. */
export const megabytes = (bytes: number): string => {
  const mb = bytes / 1_000_000
  return `${mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb)} MB`
}

/** Why a file of `size` bytes can't be uploaded, or `undefined` when it can. @since 2.121 */
export const uploadRefusal = (name: string, size: number): string | undefined =>
  size > UPLOAD_LIMIT ? `${name} is ${megabytes(size)}: the tower takes files up to ${megabytes(UPLOAD_LIMIT)}` : undefined

/** A file's bytes, base64, as `upload` and `collection/create` take them. @since 2.121 */
export const base64Of = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).slice((reader.result as string).indexOf(',') + 1))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

/** What uploads a file's bytes, base64, and answers the path it was copied to: a renderer's call to `upload`. */
export type Upload = (name: string, data: string) => Promise<string>

/**
 * The paths `files` were copied to, uploaded one by one; refused whole, before any is read, when one is over the bound,
 * the error naming it. @since 2.188
 */
export async function uploadAll(files: File[], upload: Upload): Promise<string[]> {
  const refusal = files.map((file) => uploadRefusal(file.name, file.size)).find(Boolean)
  if (refusal) throw new Error(refusal)
  const paths = []
  for (const file of files) paths.push(await upload(file.name, await base64Of(file)))
  return paths
}

/**
 * Types `text` into `field` over its selection, a space apart from the text around it, the caret after it: as a
 * terminal takes a file's path pasted in.
 */
export function typeAtCaret(field: HTMLTextAreaElement, text: string): void {
  const { selectionStart: at, selectionEnd: end, value } = field
  const before = at && !/\s/.test(value[at - 1]) ? ' ' : ''
  const after = end < value.length && !/\s/.test(value[end]) ? ' ' : ''
  field.focus()
  field.setRangeText(`${before}${text}${after}`, at, end, 'end')
}

/** What a field says while its files go up. */
const uploadingLine = (n: number): string => `Uploading ${n === 1 ? 'a file' : `${n} files`}…`

/**
 * A field's attach button: it picks files (on a phone, its photos, its camera or its files) whose paths go in the
 * field (`wireAttach`). `tip` says what it attaches.
 */
export const attachHtml = (tip: string): string =>
  `<div class="attach"><button type="button" class="attach-btn" data-attach aria-label="Attach files" data-tip="${esc(tip)}">${ICON.attach}<span>Attach</span></button><span class="attach-status" role="status" data-attach-status></span><input type="file" multiple hidden data-attach-files></div>`

/**
 * Runs the attach button `attachHtml` drew in `root`: the files picked go up through `upload`, its status saying so
 * while they go, and each batch's paths to `take` as it is through. An upload refused or failed is said in the status,
 * beside the button pressed, until the next. Answers the same for files given otherwise (dropped, pasted), a batch given
 * while another goes up counted with it.
 */
export function wireAttach(root: HTMLElement, upload: Upload, take: (paths: string[]) => void): (files: File[]) => void {
  const button = () => root.querySelector<HTMLButtonElement>('[data-attach]')!
  const picker = () => root.querySelector<HTMLInputElement>('[data-attach-files]')!
  const attach = attachSaying(root, upload, take, (going) => (going ? button().setAttribute('aria-busy', 'true') : button().removeAttribute('aria-busy')))
  root.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-attach]') && !button().hasAttribute('aria-busy')) picker().click()
  })
  root.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    if (!input.matches('[data-attach-files]') || !input.files?.length) return
    const files = [...input.files]
    input.value = ''
    attach(files)
  })
  return attach
}

/**
 * Files given to a field go up through `upload`, `root`'s `[data-attach-status]` saying so while they go, and each
 * batch's paths to `take` as it is through; an upload refused or failed is said there until the next. `going` is told
 * whether any file is still on its way, after every change.
 */
export function attachSaying(root: HTMLElement, upload: Upload, take: (paths: string[]) => void, going: (any: boolean) => void): (files: File[]) => void {
  const status = () => root.querySelector<HTMLElement>('[data-attach-status]')!
  const say = (text: string, refused: boolean) => {
    status().textContent = text
    status().classList.toggle('refused', refused)
  }
  /** Files on their way up, of every batch given. */
  let up = 0
  return (files: File[]) => {
    up += files.length
    going(true)
    say(uploadingLine(up), false)
    const through = () => {
      up -= files.length
      going(up > 0)
    }
    void uploadAll(files, upload).then(
      (paths) => {
        through()
        say(up ? uploadingLine(up) : '', false)
        take(paths)
      },
      (err: Error) => {
        through()
        say(err.message, true)
      },
    )
  }
}
