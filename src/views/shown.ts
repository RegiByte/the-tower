import { type Card, type CardShown, shownSubject } from '/lib/board.js'
import { shownTitles } from '/lib/cards.js'
import { mediaTypeOf, THUMBNAIL_TYPES } from '/lib/files.js'
import { type Mount, morphPanel, type Tab, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { Headline } from '../shared/titles.ts'

/**
 * `tower/shown`, everything a worker showed (`card.shown`), each target once, newest first: a list by day with each
 * document's title and first line (`titles/shown/<id>`) and each image's thumbnail (`thumbnail/<id>/<path>`), or a grid.
 * A press opens one as the renderer displays a showing. Its list or grid is the viewer's, for every worker, in
 * `tower.store`.
 */

const ID = 'tower/shown'
const AS_KEY = 'shown.as'
type As = 'list' | 'grid'

/** What it keeps of itself to be drawn as the viewer left it (`Mounted.kept`). */
type ShownKept = { top: number }

const CSS = `:where([data-view="${ID}"]) {
  position: absolute; inset: 0;
  & > .shown { position: absolute; inset: 0; overflow-y: auto; background: var(--panel); color: var(--ink); }
  .tools { display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-m) var(--sp-l) var(--sp-s); }
  .tools .what { flex: 1; color: var(--muted); font-size: var(--fs-s); font-weight: 700; }
  .as { display: inline-flex; padding: 2px; border-radius: 10px; background: var(--panel-2); border: 1px solid var(--line); }
  .as button { min-width: 40px; min-height: 32px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--muted); cursor: pointer; }
  .as button[aria-pressed="true"] { background: var(--panel); color: var(--ink); box-shadow: 0 0 0 1px var(--line); }
  .as svg { width: 18px; height: 18px; }
  .day { margin: 0; padding: var(--sp-l) var(--sp-l) var(--sp-s); color: var(--muted); font-size: var(--fs-s); font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
  .item { display: flex; align-items: center; gap: var(--sp-l); width: 100%; min-height: 64px; padding: var(--sp-m) var(--sp-l); border: 0; border-bottom: 1px solid color-mix(in oklab, var(--line) 60%, transparent); background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .item:hover, .item:active { background: var(--hover); }
  .thumb { position: relative; flex: none; width: 48px; height: 48px; box-sizing: border-box; border-radius: 8px; border: 1px solid var(--line); background: var(--panel-2); display: grid; place-items: center; color: var(--muted); font: 700 .625rem/1 var(--mono); text-transform: uppercase; overflow: hidden; }
  img.thumbnail { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .main { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .main b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .main .line { color: var(--muted); font-size: var(--fs-s); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .main small { color: var(--faint); font-size: var(--fs-xs); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 3px; padding: 0 3px var(--sp-xl); }
  .tile { position: relative; aspect-ratio: 1; padding: var(--sp-s); box-sizing: border-box; border-radius: 4px; border: 1px solid color-mix(in oklab, var(--line) 70%, transparent); background: var(--panel-2); color: var(--ink); font: inherit; text-align: left; cursor: pointer; display: grid; align-content: space-between; overflow: hidden; }
  .tile .ext { justify-self: start; padding: 2px 6px; border-radius: 4px; background: var(--panel); border: 1px solid var(--line); color: var(--muted); font: 700 .625rem/1.3 var(--mono); text-transform: uppercase; }
  .tile b { font-size: var(--fs-s); line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .empty { padding: var(--sp-2xl) var(--sp-xl); color: var(--muted); text-align: center; }
}`

const LIST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>'
const GRID_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>'

/** Each target a worker showed once, its latest showing, newest first. */
export const shownOnce = (shown: CardShown[]): CardShown[] => {
  const latest = new Map<string, CardShown>()
  for (const s of shown) if ((latest.get(s.target)?.at ?? -Infinity) <= s.at) latest.set(s.target, s)
  return [...latest.values()].sort((a, b) => b.at - a.at)
}

/** The count of what a worker showed, each target once; nothing said while it showed nothing. */
export const tab: Tab = (_board, subject) => {
  const n = shownOnce((subject.value as Card).shown).length
  return n ? { text: String(n) } : {}
}

const isImage = (s: CardShown) => s.kind === 'file' && THUMBNAIL_TYPES.has(mediaTypeOf(s.target))
const extOf = (s: CardShown) => (s.kind === 'file' ? (/\.([^./]+)$/.exec(s.target)?.[1] ?? 'file') : 'link')
/**
 * An image's thumbnail, over the type label it falls back to: a thumbnail the tower doesn't draw (no thumbnailer on
 * its platform, a file since gone) fails to load, is taken away and isn't asked for again (`dropFailed`).
 */
const thumbnailPath = (s: CardShown) => `/thumbnail/${s.session}${s.target.split('/').map(encodeURIComponent).join('/')}`
const thumbnailImg = (path: string) => `<img class="thumbnail" alt="" loading="lazy" src="${esc(path)}">`
const dayOf = (at: number) => new Date(at).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const timeOf = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

export const mount: Mount = (host, { tower, subject, kit, kept }) => {
  let card = subject.value as Card
  let as: As = 'list'
  /** The title and first line of each file shown, by path, as each session's `titles/shown` read answered. */
  const headlines = new Map<string, Pick<Headline, 'id' | 'title' | 'line'>>()
  /** The sessions read for headlines, by how many showings each had when read. */
  const read = new Map<string, number>()
  host.innerHTML = `<style>${viewLayer(CSS)}</style><div class="shown"></div>`
  const el = host.querySelector<HTMLElement>('.shown')!
  let restoring = kept as ShownKept | undefined
  /** Whether the viewer's list or grid was read: nothing is drawn before, so a kept scroll is restored in the layout it was left in. */
  let laidOut = false

  const readHeadlines = () => {
    const counts = new Map<string, number>()
    for (const s of card.shown) if (s.kind === 'file') counts.set(s.session, (counts.get(s.session) ?? 0) + 1)
    for (const [session, n] of counts) {
      if (read.get(session) === n) continue
      read.set(session, n)
      void tower.get(`titles/shown/${session}` as 'titles/shown/<id>').then((lines) => {
        for (const h of lines) headlines.set(h.id, h)
        draw()
      })
    }
  }

  /** A thumbnail that fails to load leaves the type label and title under it. */
  const failed = new Set<string>()
  const dropFailed = (e: Event) => {
    const img = e.target as HTMLImageElement
    if (!img.matches?.('img.thumbnail')) return
    failed.add(new URL(img.src).pathname)
    img.remove()
  }
  /** The thumbnail of `s`, where one is drawn and hasn't failed. */
  const thumbnailOf = (s: CardShown) => (isImage(s) && !failed.has(thumbnailPath(s)) ? thumbnailImg(thumbnailPath(s)) : '')

  const rowHtml = (s: CardShown, i: number) => {
    const h = s.kind === 'file' ? headlines.get(s.target) : undefined
    const thumb = `<span class="thumb">${esc(extOf(s))}${thumbnailOf(s)}</span>`
    return `<button type="button" class="item" data-at="${i}">${thumb}<span class="main"><b>${esc(s.title ?? h?.title ?? titleOf(s))}</b>${h?.line ? `<span class="line">${esc(h.line)}</span>` : ''}<small>${esc(extOf(s))} · ${esc(timeOf(s.at))}</small></span></button>`
  }

  const tileHtml = (s: CardShown, i: number) =>
    `<button type="button" class="tile" data-at="${i}"><span class="ext">${esc(extOf(s))}</span><b>${esc(s.title ?? headlines.get(s.target)?.title ?? titleOf(s))}</b>${thumbnailOf(s)}</button>`

  let items: CardShown[] = []
  let titleOf = shownTitles(items)
  const draw = () => {
    if (!laidOut) return
    items = shownOnce(card.shown)
    titleOf = shownTitles(items)
    if (!items.length) return morphPanel(el, `<p class="empty">${esc(card.callsign)} hasn't shown anything yet. What it shows with <code>tower show</code> lands here.</p>`)
    const images = items.filter(isImage).length
    const what = [items.length - images && `${items.length - images} document${items.length - images === 1 ? '' : 's'}`, images && `${images} image${images === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
    const tools = `<div class="tools"><span class="what">${what}</span><span class="as" role="group" aria-label="Show as"><button type="button" data-as="list" aria-pressed="${as === 'list'}" aria-label="List">${LIST_ICON}</button><button type="button" data-as="grid" aria-pressed="${as === 'grid'}" aria-label="Grid">${GRID_ICON}</button></span></div>`
    let day = ''
    const body =
      as === 'grid'
        ? `<div class="grid">${items.map(tileHtml).join('')}</div>`
        : items
            .map((s, i) => {
              const d = dayOf(s.at)
              const head = d === day ? '' : `<h3 class="day">${esc((day = d))}</h3>`
              return head + rowHtml(s, i)
            })
            .join('')
    morphPanel(el, tools + body)
    if (restoring) {
      el.scrollTop = restoring.top
      restoring = undefined
    }
  }

  let settle: ReturnType<typeof setTimeout> | undefined
  el.addEventListener('scroll', () => {
    clearTimeout(settle)
    settle = setTimeout(() => host.dispatchEvent(new Event('kept', { bubbles: true })), 200)
  })
  el.addEventListener('error', dropFailed, true)
  el.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const pick = target.closest<HTMLElement>('[data-as]')
    if (pick) {
      as = pick.dataset.as as As
      tower.store.set(AS_KEY, as)
      return draw()
    }
    const at = target.closest<HTMLElement>('[data-at]')
    if (at) kit.display(shownSubject(card, items[Number(at.dataset.at)]))
  })
  const off = tower.store.on((key) => {
    if (key !== AS_KEY) return
    void tower.store.get(AS_KEY).then((v) => {
      if (v === 'list' || v === 'grid') (as = v), draw()
    })
  })
  void tower.store.get(AS_KEY).then((v) => {
    if (v === 'list' || v === 'grid') as = v
    laidOut = true
    draw()
  })
  readHeadlines()
  return {
    update(_board, next) {
      card = next.value as Card
      readHeadlines()
      draw()
    },
    kept: (): ShownKept => ({ top: el.scrollTop }),
    close: () => {
      clearTimeout(settle)
      off()
    },
  }
}
