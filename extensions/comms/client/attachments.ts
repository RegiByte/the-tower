import type { Board } from '/lib/board.js'
import { base64Of, uploadRefusal, type ViewCtx } from '/lib/view.js'
import { ATTACHMENTS, TOWER_WIDE, attachmentLine, attachmentsDir } from './model.ts'

/** The images a page draws: what an attachment of these types is drawn as inline. */
export const DRAWN = /^image\/(png|jpeg|gif|webp|avif|bmp|svg\+xml)$/

/** A file's name before and after its last dot, the extension as the attachments collection takes it. */
const partsOf = (file: File) => {
  const dot = file.name.lastIndexOf('.')
  return dot > 0 ? { name: file.name.slice(0, dot), ext: file.name.slice(dot + 1).toLowerCase() } : { name: file.name, ext: '' }
}

/** Why `file` can't be attached, or `undefined` when it can. */
export const attachRefusal = (file: File) =>
  uploadRefusal(file.name, file.size) ?? (/^[a-z0-9]+$/.test(partsOf(file).ext) ? undefined : `${file.name} has no extension of letters and digits: attach it under a name that has one`)

export { attachmentsDir }

/** Keep the path for a retry when sending fails after the file was written. */
export const keepAttachment = async (tower: ViewCtx['tower'], board: Board, a: { file: File; path?: string }) => {
  const refusal = attachRefusal(a.file)
  if (refusal) throw new Error(refusal)
  if (!a.path) {
    const dir = attachmentsDir(board)
    if (!dir) throw new Error('the board has no attachments collection: Messages keeps attached files there')
    const { name, ext } = partsOf(a.file)
    const { id } = await tower.call('collection/create', { project: TOWER_WIDE, collection: ATTACHMENTS, name, ext, data: await base64Of(a.file) })
    a.path = `${dir}/${id}`
  }
  return attachmentLine(a.file.name, a.path, DRAWN.test(a.file.type))
}
