/**
 * frame-picks.js: a framed page's selection, sent to the tower framing it, so text picked in a shown html page can be
 * a passage (decision `passage-picks`). The tower adds it to every html file it serves sandboxed, first after the
 * page's doctype, so it loads before any policy the page declares in a `<meta>`. It calls no verb. What it sends is the
 * page's word, since any script in the page can send the same: the tower takes it only from a frame it drew a page
 * with a source in (a worker's shown file, a document by its home), with the token it gives the document that frame holds at its first load
 * (`{t: 'picks', token}`, kept from the first one heard and sent with every pick), and a new selection only while the
 * frame holds the focus. Until the token comes, nothing is sent.
 *
 * Each change of the selection, and each scroll or resize while one stands, sends `{t: 'pick'}`: with `sig`, the
 * selection's ends, `quote` its words, `rect` where it is in the frame (its box, and where its first line starts and
 * ends: `first`) and `place`, the words of the nearest heading at or above its first picked character, when there is one; without,
 * when it is collapsed or holds only white space. The token's arrival sends it once more: the tower gives it once the frame has loaded, and a selection
 * made before would otherwise go unheard until it changes. `{t: 'unpick'}` from the framing page clears it.
 *
 * `{t: 'marks'}` from the framing page lights passages marked on the page, each where its words are first drawn, and
 * is answered with `{t: 'marked'}`: how many times each is drawn and where each one lit stands, said again as the page
 * scrolls or resizes. `{t: 'reveal'}` scrolls one into sight. `{t: 'ground'}` is answered with the page's own background
 * (`{t: 'ground', colour}`), for the band the framing page draws under it, and said again whenever the colour scheme
 * changes, since a page may follow it.
 */
;(() => {
  const SENDING = Symbol.for('tower.frame-picks')
  if (window.parent === window || SENDING in window) return
  Object.defineProperty(window, SENDING, { value: true })

  /** Each node a selection's ends are in, by a number of this page's: a signature is a string. */
  const ids = new WeakMap()
  let last = 0
  /** @param {Node} node */
  const id = (node) => ids.get(node) ?? (ids.set(node, ++last), last)

  const HEADING = 'h1, h2, h3, h4, h5, h6, [role="heading"]'
  /**
   * The words of the heading `node` is under: the one holding it, else the last one before it in the page's order.
   * @param {Node} node
   */
  const placeOf = (node) => {
    const el = node.nodeType === Node.ELEMENT_NODE ? /** @type {Element} */ (node) : node.parentElement
    let heading = el?.closest(HEADING) ?? undefined
    if (!heading)
      for (const h of document.body.querySelectorAll(HEADING)) {
        if (!(h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) break
        heading = h
      }
    return heading?.textContent?.replace(/\s+/g, ' ').trim() || undefined
  }

  /**
   * The first text node holding a picked character that isn't white space: a drag started in the gap above a heading
   * starts its range at the end of the text before it, which holds nothing picked.
   * @param {Range} range
   */
  const firstPicked = (range) => {
    const root = range.commonAncestorContainer
    if (root.nodeType === Node.TEXT_NODE) return root
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = /** @type {Text | null} */ (walker.nextNode()); node; node = /** @type {Text | null} */ (walker.nextNode())) {
      if (!range.intersectsNode(node)) continue
      const from = node === range.startContainer ? range.startOffset : 0
      const to = node === range.endContainer ? range.endOffset : node.data.length
      if (node.data.slice(from, to).trim()) return node
    }
    return range.startContainer
  }

  /** The token the framing page gave, which every pick carries; none until it comes. @type {string | undefined} */
  let token
  /** Whether the last message sent named a selection. */
  let sent = false
  let queued = false

  const send = () => {
    queued = false
    if (token === undefined) return
    const selection = getSelection()
    const words = selection && !selection.isCollapsed && selection.rangeCount ? selection.toString() : ''
    if (!selection || !words.trim()) {
      if (sent) window.parent.postMessage({ t: 'pick', token }, '*')
      sent = false
      return
    }
    const range = selection.getRangeAt(0)
    /* A range that starts at the end of a line holds a rect of no width there, on a line with nothing picked. */
    const lines = [...range.getClientRects()].filter((line) => line.width > 0)
    const all = lines.length ? lines : [range.getBoundingClientRect()]
    const first = all[0]
    const r = all.reduce((b, l) => ({ top: Math.min(b.top, l.top), bottom: Math.max(b.bottom, l.bottom), left: Math.min(b.left, l.left), right: Math.max(b.right, l.right) }), { top: first.top, bottom: first.bottom, left: first.left, right: first.right })
    window.parent.postMessage(
      {
        t: 'pick',
        token,
        sig: `${id(/** @type {Node} */ (selection.anchorNode))}:${selection.anchorOffset}:${id(/** @type {Node} */ (selection.focusNode))}:${selection.focusOffset}`,
        quote: words.replace(/^\n+|\s+$/g, ''),
        rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, first: { left: first.left, right: first.right } },
        place: placeOf(firstPicked(range)),
      },
      '*',
    )
    sent = true
  }
  const queue = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(send)
  }

  /**
   * Marked passages (`{t: 'marks'}`), each lit where its words are first drawn, read across text nodes with white space
   * squeezed as a selection's words are; answered with `marked`, and again on each scroll or resize while any is lit.
   * @type {Map<string, Range>}
   */
  let lit = new Map()
  let asked = 0
  /** @type {Record<string, { times: number }>} */
  let found = {}
  let marksQueued = false
  /** @type {HTMLStyleElement | undefined} */
  let marksStyle
  /** What the page draws, read across its text nodes once, white space squeezed as a selection's words are. */
  const drawnText = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest('style, script, noscript, template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    })
    let text = ''
    /** @type {[Text, number][]} */
    const at = []
    let space = true
    for (let node = /** @type {Text | null} */ (walker.nextNode()); node; node = /** @type {Text | null} */ (walker.nextNode())) {
      for (let i = 0; i < node.data.length; i++) {
        const white = /\s/.test(node.data[i])
        if (white && space) continue
        text += white ? ' ' : node.data[i]
        at.push([node, i])
        space = white
      }
    }
    return { text, at }
  }
  /** @param {{ text: string, at: [Text, number][] }} drawn @param {string} quote */
  const rangesOf = ({ text, at }, quote) => {
    const needle = quote.replace(/\s+/g, ' ').trim()
    if (!needle) return []
    const ranges = []
    for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
      const range = document.createRange()
      range.setStart(at[i][0], at[i][1])
      const [end, endAt] = at[i + needle.length - 1]
      range.setEnd(end, endAt + 1)
      ranges.push(range)
    }
    return ranges
  }
  const sendMarked = () => {
    marksQueued = false
    const spots = [...lit].flatMap(([key, range]) => {
      const first = [...range.getClientRects()].find((r) => r.width > 0)
      const column = (range.startContainer.parentElement?.closest('main, article, section') ?? document.body).getBoundingClientRect().left
      return first ? [{ key, top: first.top, bottom: first.bottom, left: column }] : []
    })
    window.parent.postMessage({ t: 'marked', asked, found, spots }, '*')
  }
  const queueMarked = () => {
    if (marksQueued || !lit.size) return
    marksQueued = true
    requestAnimationFrame(sendMarked)
  }
  /** The page's own ground: the first opaque background of its body or root, as computed, and its channels; none when neither paints one. */
  const ground = () => {
    for (const el of [document.body, document.documentElement]) {
      const colour = getComputedStyle(el).backgroundColor
      const rgb = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(colour)
      if (rgb && rgb[4] !== '0') return { colour, rgb }
    }
    return undefined
  }
  /** Whether the framing page has asked for the ground: from then on it is said again as the colour scheme changes, which a page may follow. */
  let groundAsked = false
  const sayGround = () => window.parent.postMessage({ t: 'ground', colour: ground()?.colour ?? null }, '*')
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => groundAsked && sayGround())
  /** Whether the page draws on a dark ground: its own (`ground`), else the canvas its colour scheme gives. */
  const darkGround = () => {
    const rgb = ground()?.rgb
    if (rgb) return 0.2126 * +rgb[1] + 0.7152 * +rgb[2] + 0.0722 * +rgb[3] < 128
    const scheme = getComputedStyle(document.documentElement).colorScheme
    return scheme.includes('dark') && (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches)
  }
  /** @param {{ asked: number, css: { light: string, dark: string }, marks: { key: string, quote: string, hot: boolean }[] }} msg */
  const mark = ({ asked: ask, css, marks }) => {
    if (!('highlights' in CSS)) return
    marksStyle ??= document.head.appendChild(document.createElement('style'))
    marksStyle.textContent = darkGround() ? css.dark : css.light
    const [cool, hot] = [new Highlight(), new Highlight()]
    lit = new Map()
    found = {}
    const drawn = drawnText()
    for (const m of marks) {
      const ranges = rangesOf(drawn, m.quote)
      found[m.key] = { times: ranges.length }
      if (!ranges[0]) continue
      lit.set(m.key, ranges[0])
      ;(m.hot ? hot : cool).add(ranges[0])
    }
    CSS.highlights.set('tower-noted', cool)
    CSS.highlights.set('tower-noted-hot', hot)
    asked = ask
    sendMarked()
  }

  document.addEventListener('selectionchange', queue)
  addEventListener('scroll', () => (sent && queue(), queueMarked()), true)
  addEventListener('resize', () => (sent && queue(), queueMarked()))
  addEventListener('message', (e) => {
    if (e.source !== window.parent) return
    if (e.data?.t === 'unpick') getSelection()?.removeAllRanges()
    if (e.data?.t === 'marks') mark(e.data)
    if (e.data?.t === 'reveal') lit.get(e.data.key)?.startContainer.parentElement?.scrollIntoView({ block: 'center' })
    if (e.data?.t === 'ground') ((groundAsked = true), sayGround())
    if (e.data?.t === 'picks' && token === undefined && typeof e.data.token === 'string') ((token = e.data.token), queue())
  })
})()
