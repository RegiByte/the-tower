import { findCard, type Board, type CardShown } from '/lib/board.js'
import { shownTitle } from '/lib/cards.js'
import type { Tower } from '/lib/client.js'
import { documentCss, frameLook } from '/lib/design.js'
import { type Mount, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * `tower/link`, the view of an address a worker showed (`text/uri-list`): a url framed as it is, a link as a page whose
 * one click opens it, as a browser opens no tab by itself. A framed url that answers nothing a browser takes as a web
 * page (a server stopped or not up yet, a port that speaks no HTTP, an http page under an https one) shows a browser's
 * blank or its own error, which the frame keeps from the page, so the address is also asked once without credentials:
 * while it fails or has not answered in time, the frame's place says so, and a late answer brings the frame back.
 */

const ID = 'tower/link'

/** How long a framed url has to begin answering before the frame's place says nothing answers. */
const REACH_MS = 15_000

const CSS = `:where([data-view="${ID}"]) {
  & > iframe { flex: 1; min-height: 0; width: 100%; border: 0; background: #fff; }
  & > iframe.doc { background: var(--panel); }
  & > iframe[hidden] { display: none; }
  & > .unreached { flex: 1; padding: var(--sp-xl) var(--sp-3xl); color: var(--muted); }
  & > .unreached[hidden] { display: none; }
  & > .unreached h2 { margin: 0 0 var(--sp-m); color: var(--ink); font: var(--name-weight) var(--fs-xl)/1.2 var(--display); letter-spacing: var(--name-tracking); }
  & > .unreached p { margin: 0 0 var(--sp-l); }
}`

const DOC_CSS = `article { max-width: 980px; margin: 0; padding: var(--sp-xl) var(--sp-3xl) 48px; }`

type Address = CardShown & { card: string; project: string }

/** The link page, a document frame: the design's tokens and `article`, its link opening a tab of its own. */
const linkPage = (tower: Tower, callsign: string, s: Address) =>
  `<!doctype html><html ${frameLook(tower).root}><meta charset="utf-8"><base target="_blank">${frameLook(tower).links}<style>${documentCss}${DOC_CSS}</style><article><h4>${esc(callsign)} asks you to open</h4><h2>${esc(shownTitle(s))}</h2><p><code>${esc(s.target)}</code></p>
    <p><a href="${esc(s.target)}" rel="noreferrer"><b>Open ↗</b></a></p></article>`

/** The callsign of the worker that showed `s`, as the board holds it. */
const callsignOf = (board: Board, s: Address) => findCard(board, s.card)?.callsign ?? s.card

export const mount: Mount = (host, { tower, board: first, subject }) => {
  let board = first
  const s = subject.value as Address
  host.innerHTML =
    s.kind === 'url'
      ? `<style>${viewLayer(CSS)}</style><iframe title="${esc(shownTitle(s))}" allow="clipboard-read; clipboard-write"></iframe>
        <div class="unreached" role="status" hidden><h2>Nothing at <code>${esc(s.target)}</code> answers as a web page</h2>
        <p>The server may have stopped or not be up yet, it may speak something other than HTTP, or this page can’t reach it from where it is open.</p><button type="button" data-again>Try again</button></div>`
      : `<style>${viewLayer(CSS)}</style><iframe class="doc" title="${esc(shownTitle(s))}" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>`
  const frame = host.querySelector('iframe')!
  const unreached = host.querySelector<HTMLElement>('.unreached')
  const settle = (answered: boolean) => ((frame.hidden = !answered), (unreached!.hidden = answered))
  /** One ask at a time: Try again drops the one before. A slow first answer (a cold compile) turns the note back into the frame. */
  let asking: AbortController | undefined
  const reach = () => {
    asking?.abort()
    const ask = (asking = new AbortController())
    settle(true)
    frame.src = s.target
    const late = setTimeout(() => settle(false), REACH_MS)
    void fetch(s.target, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: ask.signal })
      .then(() => true, () => false)
      .then((answered) => {
        clearTimeout(late)
        if (!ask.signal.aborted) settle(answered)
      })
    ask.signal.addEventListener('abort', () => clearTimeout(late))
  }
  unreached?.querySelector('[data-again]')!.addEventListener('click', reach)
  if (s.kind === 'url') reach()
  const draw = () => s.kind === 'link' && (frame.srcdoc = linkPage(tower, callsignOf(board, s), s))
  draw()
  const offs = [tower.onScheme(draw), tower.prefs.on(draw), tower.onThemes(draw)]
  return {
    update(next) {
      board = next
    },
    close: () => (asking?.abort(), offs.forEach((off) => off())),
  }
}
