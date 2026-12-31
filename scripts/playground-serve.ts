/**
 * Serves the playground (`renderers/playground/`) with no tower behind it, for the tools that open it `?alone`
 * (`lib-ui-check.ts`, `playground-check.ts`): its own files, also at `/r/playground/` where a tower serves them and
 * where its scenes' fixtures name them, the design, its fonts, the two extension clients its scenes import, and every
 * module `/lib` and `/lib-ui` serve.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fontFile } from '../src/packages.ts'
import { designCss, fonts } from '../src/shared/design.ts'
import { clientModule, servedModule } from '../src/tower/served.ts'
import { freePort } from '../src/headless.ts'

const PLAYGROUND = path.join(import.meta.dirname, '..', 'renderers', 'playground')
const TYPES: Record<string, string> = { '.html': 'text/html', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' }

/** Serves the playground, the design and every module it reaches, on a free port; `open` counts the requests not yet answered. */
export async function servePlayground() {
  let open = 0
  const server = createServer(async (req, res) => {
    open++
    res.once('close', () => open--)
    const url = (req.url ?? '/').split('?')[0]!
    try {
      const own = path.join(PLAYGROUND, url === '/' ? 'index.html' : url.replace(/^\/r\/playground\//, '/'))
      if (own.startsWith(PLAYGROUND + path.sep) && existsSync(own) && statSync(own).isFile())
        return res.writeHead(200, { 'content-type': TYPES[path.extname(own)] ?? 'text/javascript' }).end(readFileSync(own))
      if (url === '/design.css') return res.writeHead(200, { 'content-type': 'text/css' }).end(designCss())
      const font = fonts.find((f) => url === `/fonts/${f.file}`)
      if (font) return res.writeHead(200, { 'content-type': 'font/woff2' }).end(readFileSync(fontFile(font)))
      const client = /^\/x\/([a-z0-9-]+)\/([\w-]+)\.js$/.exec(url)
      const clientFile = client && path.resolve('extensions', client[1]!, 'client', `${client[2]}.ts`)
      if (clientFile && existsSync(clientFile)) return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await clientModule(clientFile))
      const module = servedModule(url)
      if (!module) return res.writeHead(404).end()
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(await module)
    } catch (err) {
      res.writeHead(500).end(String(err))
    }
  })
  const port = await freePort()
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${port}/`, open: () => open, close: () => server.close() }
}
