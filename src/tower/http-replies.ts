import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import type http from 'node:http'
import path from 'node:path'
import { sendBody } from './encoding.ts'
import { apiError, ERROR_STATUS, isApiError, type ErrorCode } from '../shared/api.ts'
import { esc } from '../shared/format.ts'
import { type ReadBytes } from '../shared/extensions.ts'
import { type Config } from '../shared/model.ts'
import { MEDIA_TYPES, mediaTypeOf, UNKNOWN_TYPE } from '../shared/media.ts'

/**
 * The bytes a `Range` header asks of a body this long: one range, inclusive, or `unsatisfiable` when it starts past
 * the end. A header that isn't a single byte range is ignored, as HTTP allows, and the whole body is sent.
 */
const byteRange = (header: string | undefined, size: number): { start: number; end: number } | 'unsatisfiable' | undefined => {
  const [, first, last] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? []
  if (first === undefined || (!first && !last) || (first && last && Number(last) < Number(first))) return undefined
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1
  return start >= size ? 'unsatisfiable' : { start, end }
}

/** What a page run on its own shows in place of itself when it can't be served: a reader of it is in a browser tab. */
export const problemPage = (title: string, detail: string, fix: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Tower: ${esc(title)}</title>
<link rel="stylesheet" href="/design.css">
<style>
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--wall); color: var(--ink); font: var(--fs-xl)/1.5 var(--ui); }
main { max-width: 640px; margin: var(--sp-xl); padding: var(--sp-2xl) var(--sp-3xl); background: var(--panel); border: 1px solid var(--broken); border-radius: var(--radius); }
h1 { margin: 0 0 var(--sp-l); font: 800 var(--fs-2xl)/1.2 var(--display); }
pre { margin: var(--sp-l) 0; padding: var(--sp-l); white-space: pre-wrap; overflow-wrap: anywhere; font: var(--fs-m)/1.5 var(--mono); background: var(--panel-2); border-radius: var(--radius); }
code { font: var(--fs-m) var(--mono); overflow-wrap: anywhere; }
p { margin: var(--sp-l) 0 0; color: var(--muted); }
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<pre>${esc(detail)}</pre>
<p>${fix}</p>
</main>
</body>
</html>
`

/** The design and the renderers reach framed pages too, at an opaque origin: fonts and modules load only with CORS. */
export const ANY_ORIGIN = { 'access-control-allow-origin': '*' }

/** A response a browser must not keep: with no validators it may hold one for the life of its process. */
export const FRESH = { 'cache-control': 'no-store' }

/** A validator naming `body` by its hash: the same bytes, the same tag, whichever tower serves them. */
const etagOf = (body: string | Buffer) => `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"`

/** A body the browser keeps but asks about each time: answered 304 while its hash is the one it holds. */
function revalidatedWith(req: http.IncomingMessage, res: http.ServerResponse, type: string, body: string | Buffer, more: http.OutgoingHttpHeaders) {
  const etag = etagOf(body)
  const headers = { 'cache-control': 'no-cache', etag, ...more }
  if (req.headers['if-none-match'] === etag) return res.writeHead(304, headers).end()
  return sendBody(req, res, 200, { 'content-type': type, ...headers }, body)
}

/** A served text, revalidated by its hash, that framed pages at an opaque origin load too. */
export const revalidated = (req: http.IncomingMessage, res: http.ServerResponse, type: string, body: string | Buffer) =>
  revalidatedWith(req, res, type, body, ANY_ORIGIN)

/** A read's JSON body, revalidated by its hash, readable by the tower's own origin alone as every read is. */
export const revalidatedRead = (req: http.IncomingMessage, res: http.ServerResponse, body: unknown) =>
  revalidatedWith(req, res, 'application/json', JSON.stringify(body), {})

/**
 * A shelved page runs its own scripts at an origin of its own, opened in a frame or a tab alike: it can't reach the
 * tower's routes as the tower.
 */
const SHELF_SANDBOX = 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock'

const FRAME_SCRIPTS = '<script src="/frame-picks.js"></script><script src="/frame-keys.js"></script>'

/** A doctype at a page's start, after a byte order mark, white space and comments, which may come before it. */
const LEADING_DOCTYPE = /^\uFEFF?(?:\s|<!--[\s\S]*?-->)*<!doctype[^>]*>/i

/**
 * A sandboxed html page with the scripts that send its selection and its keys to the tower framing it, with no API and
 * at its own origin: first after its doctype, so they load before any policy the page declares in a `<meta>` (which
 * governs only what follows it: a page that allows inline scripts alone would refuse them later on), and the doctype
 * still first, so the page keeps its mode.
 */
export const withFrameScripts = (html: string): string => {
  const doctype = LEADING_DOCTYPE.exec(html)?.[0] ?? ''
  return doctype + FRAME_SCRIPTS + html.slice(doctype.length)
}

/** The tower's own modules and styles, sent as their bare type. */
const SCRIPTS = ['text/javascript', 'text/css']

/** What a served file is sent as: its media type, with the charset of the text a worker writes. */
export const FILE_TYPES: Record<string, string> = Object.fromEntries(
  Object.entries(MEDIA_TYPES).map(([ext, type]) => [ext, type.startsWith('text/') && !SCRIPTS.includes(type) ? `${type}; charset=utf-8` : type]),
)

/**
 * A served file's guard against running as the tower: the CSP sandbox, or for a video, a sound or a PDF, which run
 * no script at the tower's origin and which a browser won't play or open as a sandboxed document, a type the browser
 * may not second-guess.
 */
const sandboxedAs = (type: string): http.OutgoingHttpHeaders =>
  /^(video\/|audio\/|application\/pdf$)/.test(type) ? { 'x-content-type-options': 'nosniff' } : { 'content-security-policy': SHELF_SANDBOX }

export const sandboxed = (file: string) => sandboxedAs(mediaTypeOf(file))

export const htmlPage = (res: http.ServerResponse, status: number, page: string) => res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...FRESH }).end(page)

export const serveFile = (res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders) => serveBytes(res, file, headers, readFileSync)

/** Whether a script is reading the response (`sec-fetch-dest: empty`), not loading it as a page or a frame. */
export const scriptRead = (req: http.IncomingMessage) => req.headers['sec-fetch-dest'] === 'empty'

/** A file served sandboxed: an html page `withFrameScripts`; read by a script, the file as written. */
export const serveSandboxed = (req: http.IncomingMessage, res: http.ServerResponse, file: string) =>
  mediaTypeOf(file) === 'text/html' && !scriptRead(req)
    ? serveBytes(res, file, sandboxed(file), (f) => withFrameScripts(readFileSync(f, 'utf8')))
    : serveFile(res, file, sandboxed(file))

/** What runs as code when an extension's read serves it: a page, and a script a page or a worker it starts loads. */
const RUNS = /^(text\/html|text\/javascript)$/

/**
 * What an extension's read serves under, by its media type: a page or a script as a shown file is, at an origin of its
 * own with its scripts; anything else under a sandbox that runs no script, since an extension may serve what it fetched
 * (a README's SVG), which opened in a tab of its own would otherwise run its script at the tower's address.
 */
const readAs = (type: string): http.OutgoingHttpHeaders => (RUNS.test(type) || /^(video\/|audio\/|application\/pdf$)/.test(type) ? sandboxedAs(type) : { 'content-security-policy': 'sandbox' })

/** A file an extension's read answers: an html page as `serveSandboxed` serves it, anything else under `readAs`. */
export const serveRead = (req: http.IncomingMessage, res: http.ServerResponse, file: string) =>
  mediaTypeOf(file) === 'text/html' ? serveSandboxed(req, res, file) : serveFile(res, file, readAs(mediaTypeOf(file)))

/** Bytes a read made, sent as they are with their type, under `readAs`. */
export const serveMade = (res: http.ServerResponse, { type, bytes }: ReadBytes) =>
  res.writeHead(200, { 'content-type': type, 'content-length': bytes.byteLength, ...FRESH, ...readAs(type.split(';')[0]!.trim()) }).end(bytes)

/** Media whose format is compressed already: gzip would spend the work and save nothing. */
const COMPRESSED = /^(image\/(?!svg)|video\/|audio\/|font\/)/

/**
 * A file the browser keeps but asks about each time, answered 304 while the file's identity (inode, mtime, size)
 * is the one it holds, so an edit on disk reaches the next load without the file read or hashed to know it:
 * gzipped when its format isn't compressed already, the bytes a range asks for as they are.
 */
export const keptFile = (req: http.IncomingMessage, res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders) => {
  const { ino, mtimeNs, size } = statSync(file, { bigint: true })
  const etag = `"${ino.toString(36)}-${mtimeNs.toString(36)}-${size.toString(36)}"`
  const kept = { 'cache-control': 'no-cache', etag, ...headers }
  if (req.headers['if-none-match'] === etag) return res.writeHead(304, kept).end()
  const body = readFileSync(file)
  const type = FILE_TYPES[path.extname(file)] ?? UNKNOWN_TYPE
  if (req.headers.range !== undefined || COMPRESSED.test(type)) return serveBytes(res, file, kept, () => body)
  return sendBody(req, res, 200, { 'content-type': type, 'accept-ranges': 'bytes', ...kept }, body)
}

export const serveBytes = (res: http.ServerResponse, file: string, headers: http.OutgoingHttpHeaders, read: (file: string) => Buffer | string) => {
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return fail(res, 'not_found', `"${file}" is not a file`)
  const content = read(file)
  const body = typeof content === 'string' ? Buffer.from(content) : content
  const head = { 'content-type': FILE_TYPES[path.extname(file)] ?? UNKNOWN_TYPE, 'accept-ranges': 'bytes', ...FRESH, ...headers }
  const range = byteRange(res.req.headers.range, body.length)
  if (range === undefined) return res.writeHead(200, { ...head, 'content-length': body.length }).end(body)
  if (range === 'unsatisfiable') return res.writeHead(416, { ...head, 'content-range': `bytes */${body.length}` }).end()
  const slice = body.subarray(range.start, range.end + 1)
  res.writeHead(206, { ...head, 'content-range': `bytes ${range.start}-${range.end}/${body.length}`, 'content-length': slice.length }).end(slice)
}

export const send = (res: http.ServerResponse, answer: unknown) =>
  res.writeHead(isApiError(answer) ? ERROR_STATUS[answer.code] : 200, { 'content-type': 'application/json' }).end(JSON.stringify(answer))

export const fail = (res: http.ServerResponse, code: ErrorCode, message: string) => send(res, apiError(code, message))

/**
 * What a read answers: a body sent as JSON, its status an error's when it is one; a body sent as JSON that the browser
 * keeps and revalidates by its hash (`revalidated`), for a read a page asks again unchanged; or a file, served
 * sandboxed, with `shownBy`, the session whose shown read serves it, when that read's pages are served with their
 * modules bundled.
 */
export type ReadReply =
  | { t: 'json'; body: unknown; headers?: http.OutgoingHttpHeaders }
  | { t: 'revalidated'; body: unknown }
  | { t: 'file'; file: string; shownBy?: string }

export const json = (body: unknown): ReadReply => ({ t: 'json', body })

export const revalidatedJson = (body: unknown): ReadReply => ({ t: 'revalidated', body })

/** A read's JSON body, its status an error's when it is one, gzipped when the client takes it. */
export const sendJson = (req: http.IncomingMessage, res: http.ServerResponse, answer: unknown) =>
  sendBody(req, res, isApiError(answer) ? ERROR_STATUS[answer.code] : 200, { 'content-type': 'application/json' }, JSON.stringify(answer))

export const failed = (code: ErrorCode, message: string): ReadReply => json(apiError(code, message))

export type WithConfig = <T>(res: http.ServerResponse, serve: (config: Config) => T) => T | undefined
