/**
 * Values a document's theme gives, read from the page once per theme. Reading a token computed on the page forces a
 * style recalculation of everything changed since the last one, so a value read on every draw or every terminal costs
 * a document's worth of styling each time; the theme changes only when what it is computed from does.
 */

const sheetIds = new WeakMap<CSSStyleSheet, number>()
let sheetsSeen = 0
const sheetId = (sheet: CSSStyleSheet) => {
  if (!sheetIds.has(sheet)) sheetIds.set(sheet, ++sheetsSeen)
  return sheetIds.get(sheet)!
}

/** The system settings the design's and the themes' tokens follow when the viewer leaves them to the system. */
const SYSTEM_MEDIA = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)']

/** The system settings' media queries, one list each per window, so a read asks the lists it already holds. */
const systemMedia = new WeakMap<Window, MediaQueryList[]>()
const systemIn = (view: Window) => {
  let lists = systemMedia.get(view)
  if (!lists) systemMedia.set(view, (lists = SYSTEM_MEDIA.map((query) => view.matchMedia(query))))
  return lists.map((list) => (list.matches ? 1 : 0)).join('')
}

/**
 * What a document's theme is computed from, read without styling the page: the root's attributes (the scheme, the
 * contrast, the faces); the stylesheets of the head, where the design, the renderer's own sheet and the themes are
 * linked, and the document's adopted ones, each by identity (a `<style>` whose text changes and a theme's link once its
 * sheet has loaded are new sheets); and whether each system setting the tokens follow matches, which a list says before
 * any `change` listener runs, so a renderer redrawing in its own listener reads the new theme. A sheet in the body (a
 * view's, a terminal's) styles its own elements, not the root's tokens. The same key, the same theme.
 */
const themeKeyOf = (doc: Document): string => {
  const root = doc.documentElement
  const attributes = [...root.attributes].map((a) => `${a.name}=${a.value}`).join(' ')
  const linked = [...doc.head.querySelectorAll<HTMLStyleElement | HTMLLinkElement>(':scope > style, :scope > link')].flatMap((el) => (el.sheet ? [el.sheet] : []))
  const sheets = [...linked, ...doc.adoptedStyleSheets].map((s) => `${sheetId(s)}${s.disabled ? '-' : ''}`).join(',')
  const view = doc.defaultView
  return `${attributes}|${sheets}|${view ? systemIn(view) : ''}`
}

/** `read` of a document, read again only once the document's theme has changed since its last read. */
export const perTheme = <T>(read: (doc: Document) => T): ((doc: Document) => T) => {
  const last = new WeakMap<Document, { key: string; value: T }>()
  return (doc) => {
    const key = themeKeyOf(doc)
    const kept = last.get(doc)
    if (kept?.key === key) return kept.value
    const value = read(doc)
    last.set(doc, { key, value })
    return value
  }
}
