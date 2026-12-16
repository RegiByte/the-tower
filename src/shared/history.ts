/**
 * A renderer's place in the browser's history: each entry's `history.state` holds what the screen it stands for kept of
 * itself (a scroll, a selection, the folds open), whether the renderer added it, and the sheet open over it, so Back,
 * the OS back gesture and a reload each find the screen as the viewer left it. What is per tab and per device lives
 * here, never in `tower.store`. The record sits under its own key of the state, so a page's other uses of it are kept.
 * The entry is the state: nothing here holds a copy of it.
 */

/**
 * One entry as the tower keeps it. `own`: the renderer added it (a push, or a link the viewer followed); the entry it
 * opened on is not its own, so Back there leaves for the renderer's home, never for the page before it. `view`: what
 * each part of the screen kept of itself when the viewer left it, by the renderer's name for the part. `sheet`: the
 * sheet open over the screen, by the renderer's name for it, an entry of its own so a back gesture closes it first.
 * @since 2.70
 */
export type HistoryEntry = { own: boolean; view: Record<string, unknown>; sheet?: string }

const KEY = 'tower'

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** The tower's record in a history entry's `state`, undefined in an entry nothing has marked yet. @since 2.70 */
export const entryOf = (state: unknown): HistoryEntry | undefined => {
  const held = isRecord(state) ? state[KEY] : undefined
  return isRecord(held) ? (held as HistoryEntry) : undefined
}

/** `state` holding `entry` as the tower's record, every other key of it kept. @since 2.70 */
export const stateWith = (state: unknown, entry: HistoryEntry): Record<string, unknown> => ({ ...(isRecord(state) ? state : {}), [KEY]: entry })

/** The entry a renderer opened on, as it marks it: not its own. @since 2.70 */
export const OPENED: HistoryEntry = { own: false, view: {} }

/** An entry the renderer added, before the screen it stands for keeps anything. @since 2.70 */
export const ADDED: HistoryEntry = { own: true, view: {} }

/** `entry` with `kept`, what its screen's parts keep of themselves, over what they kept before. @since 2.70 */
export const keeping = (entry: HistoryEntry, kept: Record<string, unknown>): HistoryEntry => ({ ...entry, view: { ...entry.view, ...kept } })

/**
 * What Back does from `entry`: steps back to the entry before it while the renderer added this one (a sheet's
 * entry among them, so the sheet closes), and leaves for the renderer's home on the entry it opened on. @since 2.70
 */
export const backFrom = (entry: HistoryEntry | undefined): 'back' | 'home' => (entry?.own ? 'back' : 'home')

/**
 * What closing the sheet open over `entry` does: steps back off the sheet's own entry, or, where the sheet's entry
 * isn't the renderer's own, writes it without the sheet. Nothing when no sheet is open. @since 2.70
 */
export const closingSheet = (entry: HistoryEntry | undefined): 'back' | 'drop' | undefined => (entry?.sheet === undefined ? undefined : entry.own ? 'back' : 'drop')

/** The window parts a place stands on: `globalThis` in a page, a fake in a test. */
export type HistoryWindow = {
  history: Pick<History, 'state' | 'pushState' | 'replaceState' | 'back'> & { scrollRestoration?: ScrollRestoration }
  location: Pick<Location, 'pathname' | 'search' | 'hash'>
  addEventListener: (type: 'popstate' | 'pagehide', fn: () => void) => void
  removeEventListener: (type: 'popstate' | 'pagehide', fn: () => void) => void
  document: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>
}

/**
 * A renderer's place in history, over the window `win`. `capture`: what the screen shown now keeps of itself, by part,
 * read as the viewer leaves it (a push, Back, the page hidden or left), so the entry left holds it. `moved`: the viewer
 * stands on another entry (pushed, or reached by Back, a back or forward gesture, or a hash typed), which the renderer
 * draws and then restores from `view`, heard once per move as `popstate`, which a browser fires on a hash change too.
 * The entry the renderer opened on is marked not its own; one a hash change adds unmarked, its own. Scroll restoration is the renderer's: the browser's is turned off. `close` stops listening.
 * @since 2.70
 */
export function placeIn(win: HistoryWindow, capture: () => Record<string, unknown>, moved: (entry: HistoryEntry) => void) {
  const { history: h } = win
  h.scrollRestoration = 'manual'
  const entry = () => entryOf(h.state)
  const write = (e: HistoryEntry, url?: string) => h.replaceState(stateWith(h.state, e), '', url)
  if (!entry()) write(OPENED)
  /** The entry stood on now with what its screen keeps of itself. */
  const save = () => write(keeping(entry() ?? ADDED, capture()))
  const arrived = () => {
    if (!entry()) write(ADDED)
    moved(entry() as HistoryEntry)
  }
  const hidden = () => win.document.visibilityState === 'hidden' && save()
  win.addEventListener('popstate', arrived)
  win.addEventListener('pagehide', save)
  win.document.addEventListener('visibilitychange', hidden)
  const push = (url: string, e: HistoryEntry) => {
    save()
    h.pushState(stateWith(null, e), '', url)
    moved(e)
  }
  /** The page's URL at the hash `hash`, with no hash when it is empty. */
  const here = () => `${win.location.pathname}${win.location.search}${win.location.hash}`
  const urlOf = (hash: string) => `${win.location.pathname}${win.location.search}${hash.replace(/^#/, '') ? hash : ''}`
  return {
    /** The entry stood on now. */
    entry: () => entry() ?? OPENED,
    /**
     * Writes what the screen keeps of itself onto the entry stood on now, for a part that can be left without a word: a
     * link pressed in a frame where nothing runs moves the page before anything hears it. @since 2.77
     */
    keep: save,
    /** What the part `part` of the screen kept of itself on the entry stood on now. */
    view: (part: string): unknown => entry()?.view[part],
    /**
     * Goes to the screen of `hash` as an entry of its own, what the screen left keeps saved on its entry; nothing when it
     * is the screen stood on, as a hash set to the one shown adds no entry.
     */
    push: (hash: string) => (urlOf(hash) === here() ? undefined : push(urlOf(hash), ADDED)),
    /**
     * Names the entry stood on `hash` in place, as a view does naming the file it picked to show first: an entry added
     * for it would lead Back to the same screen unnamed.
     */
    replace: (hash: string) => write(entry() ?? ADDED, urlOf(hash)),
    /** Back: the entry before this one when the renderer added this one, else `home`, the renderer's own way there. */
    back: (home: () => void) => (backFrom(entry()) === 'back' ? (save(), h.back()) : home()),
    /** Opens the sheet `name` over the screen as an entry of its own. */
    openSheet: (name: string) => push(urlOf(win.location.hash), { ...ADDED, sheet: name }),
    /** Closes the sheet open over the screen: off its entry, or the entry written without it. */
    closeSheet: () => {
      const e = entry()
      const how = closingSheet(e)
      if (how === 'back') h.back()
      else if (how === 'drop' && e) {
        const { sheet: _, ...rest } = e
        write(rest)
        moved(rest)
      }
    },
    close: () => {
      win.removeEventListener('popstate', arrived)
      win.removeEventListener('pagehide', save)
      win.document.removeEventListener('visibilitychange', hidden)
    },
  }
}

/** A renderer's place in the tab's history, as `placeIn` makes it. */
export type Place = ReturnType<typeof placeIn>

/**
 * Turns a press on a link to a hash of this page under `root` into `place.push`, so the screen left is saved before the
 * viewer moves: a link the browser followed itself would change the entry before anything could be saved on it. A press
 * with a modifier, or on a link with a target, is left to the browser. Answers the function that stops. @since 2.70
 */
export function pushOnLinks(root: Pick<Document, 'addEventListener' | 'removeEventListener'>, place: Pick<Place, 'push'>): () => void {
  const pressed = (e: Event) => {
    const m = e as MouseEvent
    if (m.defaultPrevented || m.button !== 0 || m.metaKey || m.ctrlKey || m.shiftKey || m.altKey) return
    const a = (m.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null
    if (!a || a.target) return
    m.preventDefault()
    place.push(a.getAttribute('href') as string)
  }
  root.addEventListener('click', pressed)
  return () => root.removeEventListener('click', pressed)
}
