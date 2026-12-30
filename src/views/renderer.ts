import { rendererUrl } from '/lib/cards.js'
import { rendererLocation } from '/lib/layout.js'
import { ICON, type Mount, viewCss } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { Renderer } from '../shared/model.ts'
import type { RelayedUi } from '../shared/shelf-page.ts'

/**
 * `tower/renderer`, a renderer of the tower framed where the page puts it (the tower page's stage, over its sidebar and
 * main pane): relayed at an opaque origin as a shelf entry's renderer is, so it gets the board and the API through the
 * page and holds no connection of its own. It opens at the hash its location's one arg holds, and the location
 * follows the hash the framed page says it is at, so a reload or Back lands where it was. The framed page is told
 * whether it is shown (`tower.visible`), so one the page keeps hidden can rest. A renderer that left the tower's list
 * says why.
 */

const ID = 'tower/renderer'

const STYLE = viewCss(
  ID,
  `& { display: flex; flex-direction: column; min-height: 0; }
  & .stage-head { flex: none; display: flex; align-items: center; gap: var(--sp-l); padding: var(--sp-xs) var(--sp-l); background: var(--panel); font-size: var(--fs-s);
    border: 1px solid var(--line); border-width: var(--fit-hair) var(--fit-hair) 1px; border-radius: var(--fit-outer) var(--fit-outer) var(--fit-inner) var(--fit-inner); }
  & .stage-head b { font-weight: 700; color: var(--ink); }
  & .stage-head a { margin-left: auto; display: inline-flex; align-items: center; gap: var(--sp-2xs); padding: var(--sp-2xs) var(--sp-s); border-radius: var(--radius-control); color: var(--muted); text-decoration: none; }
  & .stage-head a:hover, & .stage-head a:focus-visible { color: var(--ink); background: var(--hover); }
  & .stage-head .icon { width: var(--icon-s); height: var(--icon-s); }
  & iframe { flex: 1; min-height: 0; width: 100%; border: var(--fit-hair) solid var(--line); border-radius: var(--fit-inner); background: var(--wall); }
  & .stage-gone { margin: auto; color: var(--muted); text-align: center; }`,
)

export const mount: Mount = (host, { tower, subject, kit, args }) => {
  const renderer = subject.value as Renderer
  const name = renderer.name
  const title = renderer.title ?? name
  const url = rendererUrl(name)
  const hash = args?.[0] ?? ''
  host.innerHTML = `<style>${STYLE}</style><div class="stage-head"><b>${esc(title)}</b><a href="${esc(url)}#${esc(hash)}" target="_blank" rel="noopener" data-tip="open ${esc(title)} in a tab of its own">${ICON.remote} its own tab</a></div>`

  if (!renderer.available) {
    host.insertAdjacentHTML('beforeend', `<p class="stage-gone">${esc(title)} isn't built: ${esc(renderer.root)}/${esc(renderer.entry)} doesn't exist</p>`)
    return { update: () => {}, close: () => {} }
  }

  const frame = Object.assign(document.createElement('iframe'), { title })
  frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-forms')
  frame.setAttribute('allow', 'clipboard-write; fullscreen')
  host.append(frame)
  const tab = host.querySelector<HTMLAnchorElement>('.stage-head a')!

  let at = hash
  const ui: RelayedUi = {
    select: ({ id }) => kit.display(`card:${id}`),
    home: () => kit.display('board'),
    shelf: ({ project, n }) => kit.display(`shelf:${project}/${n}`),
    go: ({ location }) => kit.go(location),
    display: ({ subject, view }) => kit.display(subject, view === undefined ? {} : { view }),
    at: ({ hash }) => {
      if (hash === at) return
      at = hash
      tab.href = `${url}#${hash}`
      kit.go(rendererLocation(name, hash))
    },
  }
  const relay = tower.relay(frame, `${url}${hash ? `#${hash}` : ''}`, { ui, stored: () => {} })

  return {
    update: () => {},
    visible: (on) => relay.visible(on),
    close: () => relay.close(),
  }
}
