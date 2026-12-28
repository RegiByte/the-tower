import { documentCss, type FrameLook } from '/lib/design.js'
import { documentHtml } from '/lib/markdown.js'

/**
 * The sandbox of a markdown frame: nothing runs, links open a tab of their own, and the panel reaches in to keep where
 * it was scrolled when the file is drawn again. It never gets `allow-scripts`: with `allow-same-origin` a script in the
 * file would run as Tower 3D and could lift its own sandbox.
 */
export const MD_SANDBOX = 'allow-same-origin allow-popups allow-popups-to-escape-sandbox'

/**
 * Markdown served at `url` as a page in the viewer's appearance, its root's attributes `root` (`tower.prefs.attributes`),
 * for a frame without scripts (`documentHtml` keeps raw HTML). Its policy runs no script either: a tab a link opens leaves
 * the sandbox with the tower's origin, and WebKit opens one on a `javascript:` link unless the page's policy refuses it.
 */
export const mdPage = (text: string, url: string, look: FrameLook) =>
  `<!doctype html><html ${look.root}><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'none'"><base target="_blank">${look.links}
    <style>${documentCss}</style><article>${documentHtml(text, url)}</article>`
