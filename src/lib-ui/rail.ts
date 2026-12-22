/**
 * The tower's rail, served as `/lib-ui/rail.js`. Importing it defines `<tower-rail>`: the column that picks what the
 * tower's host renderer (the one declaring `board.rail`) shows, drawn by any renderer that puts the tag on its side.
 * It draws itself from `window.tower` alone, the board, `GET /renderers` and `tower.store`, so a renderer writes the
 * tag and nothing else: Floors, each surface and each renderer listed (`railEntries` of `/lib/layout.js`), each a link
 * with its mark, its label under it and its tally (a count past 99 says "99+"), the open one filled.
 *
 * Its host is the renderer drawing it when that renderer declares `board.rail`, else the default or the first that does
 * (`railHost`). In the host, each link goes to the place its entry was left at (kept in `tower.store` as the location changes), else
 * its home, and the entry open is the one the location names; pressing it again fires `reselect` instead of going
 * anywhere. In any other renderer each link opens the host there, and the entry open is that renderer's. Framed by the
 * tower, it draws nothing: the page framing it has its own.
 */
import { boardSubject, type Board, type Renderer } from '/lib/board.js'
import type { Tower } from '/lib/client.js'
import {
  declaredLayout,
  glyphHtml,
  layoutKey,
  layoutOf,
  locationOf,
  railCurrent,
  railEntries,
  railHome,
  railHost,
  railPlacesKey,
  type RailEntry,
  type RailPlaces,
  usableConfigLayout,
  rendererGlyphOf,
  viewGlyphOf,
} from '/lib/layout.js'
import { ICON, type TabWords, type View } from '/lib/view.js'
import { domId, morph } from '/lib/morph.js'
import { esc } from '/lib/words.js'
import './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What the element takes, fires and shows. */
export const elements = {
  'tower-rail': {
    attributes: {
      label: 'Its accessible name, "the rail" unless set.',
    },
    properties: {
      foot: "The element at its foot that the renderer's own controls go in (a sidebar toggle, settings), stacked under the entries.",
      tell: "`tell(id, words)`: what the surface `id`'s view, mounted by the renderer, says its tally is (`TabWords`, or `undefined` for none): drawn over what the view's `tab` export says from the board, which the renderer can't know past the board (a count it reads elsewhere). A renderer that mounts no surface never calls it.",
      located: '`located()`: the host moved its location without a `hashchange` (`history.replaceState`); the rail keeps the place and marks the entry open again.',
    },
    events: {
      reselect: '`detail.id`: the entry open was pressed again, in the host. The renderer decides what that does (the tower page shows or hides its sidebar).',
    },
    states: {
      empty: 'It draws no entry: the tower serves no host, or it is framed.',
    },
  },
} satisfies Record<string, ElementContract>

/** A `<tower-rail>` as a script uses it. */
export type TowerRailElement = HTMLElement & { readonly foot: HTMLElement; located(): void; tell(id: string, words: TabWords | undefined): void }

declare global {
  interface HTMLElementTagNameMap {
    'tower-rail': TowerRailElement
  }
}

/** An entry's mark: Floors the tower; a surface its view's icon; a renderer the icon its `renderer.json` names, served below its root; else a plain page. */
const markHtml = (e: RailEntry) => {
  if (e.t === 'floors') return ICON.tower
  if (e.t === 'surface') {
    const glyph = viewGlyphOf(e.view)
    return glyph ? glyphHtml(glyph) : ICON.page
  }
  const glyph = rendererGlyphOf(e.renderer)
  return glyph ? glyphHtml(glyph) : ICON.page
}

/** What a badge says: a count past 99 as "99+", so the badge stays the size of the mark it sits on. */
const badgeText = (text: string) => (/^\d+$/.test(text) && Number(text) > 99 ? '99+' : text)

/** The viewer's layout of a renderer, as `tower.store` keeps it. */
type Stored = Parameters<typeof layoutOf>[2]

/** `window.tower`, from `/tower.js`, when the page loaded it. */
const towerOf = () => (globalThis as unknown as { tower?: Tower }).tower

/** The renderer this page is, from the path it is served at: `/r/<name>/`, else the default, which `/` serves. */
const hereName = (fallback: string) => /^\/r\/([^/]+)\//.exec(location.pathname)?.[1] ?? fallback

class TowerRail extends HTMLElement implements TowerRailElement {
  static observedAttributes = ['label']
  #nav?: HTMLElement
  #foot?: HTMLElement
  #offs: (() => void)[] = []
  #board?: Board
  #renderers: { default: string; renderers: Renderer[] } | undefined
  #places: RailPlaces = {}
  #layout: Stored
  /** Each tally view's module, once imported, by the view's id: `null` while it arrives, `'broken'` once it failed. */
  #modules = new Map<string, Record<string, unknown> | null | 'broken'>()
  /** The views whose `tab` threw, reported once each. */
  #threw = new Set<string>()
  /** What each surface the renderer mounted says its tally is, by entry id (`tell`). */
  #told = new Map<string, TabWords | undefined>()
  /** The html last drawn, so a board that changes nothing the rail shows leaves its links as they are. */
  #drawn = ''

  connectedCallback() {
    if (this.#nav) return
    this.innerHTML = '<nav class="rail-entries"></nav><div class="rail-foot"></div>'
    this.#nav = this.querySelector<HTMLElement>('.rail-entries')!
    this.#foot = this.querySelector<HTMLElement>('.rail-foot')!
    this.#label()
    const tower = towerOf()
    if (!tower || tower.framed) return this.#internals.states.add('empty')
    this.#nav.addEventListener('click', (e) => this.#pressed(e))
    this.#offs.push(
      tower.subscribe((board) => ((this.#board = board), this.#draw())),
      tower.store.on((key) => void this.#read(key)),
    )
    const onHash = () => (this.#keep(), this.#draw())
    addEventListener('hashchange', onHash)
    this.#offs.push(() => removeEventListener('hashchange', onHash))
    void tower.get('renderers').then((r) => ((this.#renderers = r), this.#read(), this.#draw()))
  }

  disconnectedCallback() {
    for (const off of this.#offs.splice(0)) off()
    this.#nav = undefined
  }

  attributeChangedCallback() {
    if (this.#nav) this.#label()
  }

  get foot(): HTMLElement {
    if (!this.#foot) throw new Error('<tower-rail> has a foot only once it is in the page')
    return this.#foot
  }

  tell(id: string, words: TabWords | undefined) {
    this.#told.set(id, words)
    this.#draw()
  }

  located() {
    this.#keep()
    this.#draw()
  }

  #internals = this.attachInternals()

  #label() {
    this.#nav!.setAttribute('aria-label', this.getAttribute('label') ?? 'the rail')
  }

  get #here() {
    return hereName(this.#renderers!.default)
  }

  get #host() {
    return this.#renderers && railHost(this.#renderers, this.#here)
  }

  /** Whether this page is the host: a renderer that declares the rail's region hosts the rail it draws. */
  get #inHost() {
    return this.#host?.name === this.#here
  }

  /** The places kept and the viewer's layout of the host, read again when `key` (or, with none, every key) changes. */
  async #read(key?: string) {
    const host = this.#host
    if (!host) return
    if (key === undefined || key === railPlacesKey(host.name)) this.#places = ((await towerOf()!.store.get(railPlacesKey(host.name))) as RailPlaces | undefined) ?? {}
    if (key === undefined || key === layoutKey(host.name)) this.#layout = (await towerOf()!.store.get(layoutKey(host.name))) as Stored
    if (key !== undefined) this.#draw()
  }

  #entries(): RailEntry[] {
    const host = this.#host
    if (!host || !this.#board) return []
    const layout = layoutOf(declaredLayout(this.#board, host.layout ?? {}), usableConfigLayout(host), this.#layout)
    return railEntries(this.#board, this.#renderers!.renderers, host, layout)
  }

  /** The entry open: in the host, the one its location names; elsewhere, this renderer's own. */
  #current(entries: RailEntry[]) {
    if (this.#inHost) return railCurrent(entries, locationOf(location.hash, this.#board!))
    return `renderer:${this.#here}`
  }

  /** In the host, the place the location is at, kept as its entry's. */
  #keep() {
    if (!this.#inHost || !this.#board) return
    const id = this.#current(this.#entries())
    const hash = location.hash.slice(1) ? location.hash : ''
    if (this.#places[id] === hash) return
    this.#places = { ...this.#places, [id]: hash }
    towerOf()!.store.set(railPlacesKey(this.#host!.name), this.#places)
  }

  /** Where an entry's link goes: the place kept, else its home; elsewhere, the host at it. */
  #href(e: RailEntry) {
    const hash = this.#places[e.id] ?? railHome(e)
    if (this.#inHost) return hash || '#'
    return `/r/${encodeURIComponent(this.#host!.name)}/${hash}`
  }

  /**
   * What an entry's badge says: its tally view's `tab` export, named by the view, on the board, as a tabs region reads
   * it. A module that fails to import, or a `tab` that throws, is reported once and draws no badge: one view's break
   * costs its badge alone.
   */
  #tally(e: RailEntry): TabWords | undefined {
    if (this.#told.has(e.id)) return this.#told.get(e.id)
    const view = 'tally' in e ? e.tally : undefined
    if (!view?.module || !view.tab || !this.#board) return undefined
    const mod = this.#modules.get(view.id)
    if (mod === undefined) return void this.#import(view)
    if (!mod || mod === 'broken') return undefined
    try {
      return (mod[view.tab] as (board: Board, subject: ReturnType<typeof boardSubject>) => TabWords | undefined)(this.#board, boardSubject(this.#board))
    } catch (err) {
      if (!this.#threw.has(view.id)) (this.#threw.add(view.id), reportError(err))
      return undefined
    }
  }

  #import(view: View) {
    this.#modules.set(view.id, null)
    import(`/x/${view.cap}/${view.module}`).then(
      (mod) => (this.#modules.set(view.id, mod), this.#draw()),
      (err) => (this.#modules.set(view.id, 'broken'), reportError(err)),
    )
  }

  #draw() {
    if (!this.#nav || !this.#board || !this.#renderers) return
    const entries = this.#entries()
    if (entries.length) this.#internals.states.delete('empty')
    else this.#internals.states.add('empty')
    const current = this.#current(entries)
    const html = entries
      .map((e) => {
        const words = this.#tally(e)
        const on = e.id === current
        const tally = words?.text ? `<b class="rail-tally${words.tone === 'unseen' ? ' loud' : ''}">${esc(badgeText(words.text))}</b>` : ''
        const tip = [e.hint, words?.tip].filter(Boolean).join(' · ')
        return `<a class="rail-entry" id="${esc(domId('rail', e.id))}" href="${esc(this.#href(e))}" data-rail-entry="${esc(e.id)}"${on ? ' aria-current="page"' : ''} data-tip="${esc(tip)}"><span class="rail-mark">${markHtml(e)}${tally}</span><span class="rail-label">${esc(e.label)}</span></a>`
      })
      .join('')
    if (html === this.#drawn) return
    this.#drawn = html
    morph(this.#nav, html)
  }

  #pressed(e: MouseEvent) {
    const link = (e.target as Element).closest<HTMLAnchorElement>('[data-rail-entry]')
    if (!link || !this.#inHost || link.getAttribute('aria-current') !== 'page') return
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    this.dispatchEvent(new CustomEvent('reselect', { detail: { id: link.dataset.railEntry }, bubbles: true }))
  }
}

customElements.define('tower-rail', TowerRail)
