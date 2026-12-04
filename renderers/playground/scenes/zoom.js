import { fail } from '../checks.js'

/**
 * `<tower-zoom>` around an image smaller than its frame: opened fitted, the image enlarged to fill the frame inside its
 * padding and centred; zoomed by the keys and by a double tap at a point, panned by a drag, never past its edges, and
 * back to fit by a second double tap. The frame sits where `FRAME` says, so a driver's pointer lands on it without
 * reading the page first.
 */

/** Where the frame is drawn, and the image's own size. */
const FRAME = { left: 16, top: 16, width: 360, height: 240, padding: 12 }
const IMAGE = { width: 120, height: 60 }

/** A drawing of `IMAGE`'s size, as an image a worker shows: a grid of cells, one corner marked. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE.width}" height="${IMAGE.height}" viewBox="0 0 12 6"><rect width="12" height="6" fill="#2f647c"/><path d="M0 0h1v1H0zM2 0h1v1H2zM4 0h1v1H4zM1 1h1v1H1zM3 1h1v1H3z" fill="#e0921a"/><circle cx="9" cy="3.5" r="1.5" fill="#e9e2cc"/></svg>`)}`

/** The points a driver presses, in CSS pixels: the frame's centre. @type {Record<'centre', [number, number]>} */
export const POINTS = { centre: [FRAME.left + FRAME.width / 2, FRAME.top + FRAME.height / 2] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'zoom',
  title: '<tower-zoom>',
  about: 'The image opens fitted to the frame. Pinch, Ctrl or ⌘ and the wheel, or + and − zoom; a drag pans; a double tap zooms in at its point and back to fit; 0 is the image\'s own size.',
  size: [392, 272],
  css: `body { padding: 0; }
  #zoom { position: absolute; left: ${FRAME.left}px; top: ${FRAME.top}px; width: ${FRAME.width}px; height: ${FRAME.height}px; --zoom-padding: ${FRAME.padding}px; background: var(--sunk); }`,
  html: () => `<tower-zoom id="zoom" data-owned="children" label="A grid, zoomable" upscale="8"><img src="${PICTURE}" alt="A grid" draggable="false"></tower-zoom>`,
  async wire(doc, win) {
    await import('/lib-ui/zoom.js')
    await customElements.whenDefined('tower-zoom')
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    const zoom = /** @type {HTMLElement} */ (doc.getElementById('zoom'))
    const frame = () => /** @type {HTMLElement} */ (zoom.querySelector('tower-zoom-frame'))
    const img = () => /** @type {HTMLImageElement} */ (zoom.querySelector('img'))
    await img().decode()
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

    /** The image's box on screen, rounded, against the frame's. */
    const seen = () => {
      const f = zoom.getBoundingClientRect()
      const i = img().getBoundingClientRect()
      return { left: Math.round(i.left - f.left), top: Math.round(i.top - f.top), width: Math.round(i.width), height: Math.round(i.height), frame: [Math.round(f.width), Math.round(f.height)] }
    }
    /** The scale that fits the image inside the frame's padding. */
    const fitScale = Math.min((FRAME.width - 2 * FRAME.padding) / IMAGE.width, (FRAME.height - 2 * FRAME.padding) / IMAGE.height)
    const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 1
    /** One pointer pressed and released at `x, y` (frame coordinates), as a tap. */
    const tap = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ id) => {
      const at = { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 1 }
      frame().dispatchEvent(new PointerEvent('pointerdown', at))
      frame().dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }))
    }
    const key = (/** @type {string} */ k) => frame().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

    return {
      /** Fitted: the image enlarged to the fit and centred in the frame. */
      fitted: () => {
        const s = seen()
        const want = { width: IMAGE.width * fitScale, height: IMAGE.height * fitScale }
        if (!near(s.width, want.width) || !near(s.height, want.height)) fail('the image should open fitted to the frame', { seen: s, want })
        if (!near(s.left, (FRAME.width - s.width) / 2) || !near(s.top, (FRAME.height - s.height) / 2)) fail('a fitted image should be centred', s)
        return s
      },
      /** A double tap at the frame's centre: zoomed in past the fit, the point under it kept. */
      doubleTap: () => {
        const [x, y] = POINTS.centre
        tap(x, y, 1)
        tap(x, y, 2)
        return seen()
      },
      /** Zoomed in, the image larger than the frame and covering it. */
      zoomedIn: () => {
        const s = seen()
        if (s.width <= FRAME.width) fail('the image should be zoomed in past the frame', s)
        if (s.left > FRAME.padding || s.left + s.width < FRAME.width - FRAME.padding) fail('a zoomed-in image should cover the frame up to its padding', s)
        return s
      },
      /** A drag far to the right: the image's left edge stops at the padding. */
      dragFar: () => {
        const [x, y] = POINTS.centre
        const at = { pointerId: 9, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 1 }
        frame().dispatchEvent(new PointerEvent('pointerdown', { ...at, clientX: x, clientY: y }))
        frame().dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: x + 2000, clientY: y }))
        frame().dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: x + 2000, clientY: y, buttons: 0 }))
        const s = seen()
        if (!near(s.left, FRAME.padding)) fail('a drag should stop at the image\'s edge', s)
        return s
      },
      /** `-` many times: never smaller than the fit. */
      zoomOutFar: () => {
        for (let i = 0; i < 20; i++) key('-')
        const s = seen()
        if (!near(s.width, IMAGE.width * fitScale)) fail('zooming out should stop at the fit', s)
        return s
      },
      plus: () => (key('+'), seen()),
      /** `0`: the image at its own size. */
      ownSize: () => {
        key('0')
        const s = seen()
        if (!near(s.width, IMAGE.width)) fail('0 should show the image at its own size', s)
        return s
      },
      /** The frame named, focusable, and nothing written on `<tower-zoom>` itself. */
      marks: () => {
        const own = [...zoom.attributes].map((a) => a.name).filter((n) => !['id', 'data-owned', 'label', 'upscale'].includes(n))
        if (own.length) fail('<tower-zoom> wrote an attribute on itself', own)
        const f = frame()
        const marks = { label: f.getAttribute('aria-label'), tabindex: f.getAttribute('tabindex'), role: f.getAttribute('role') }
        if (marks.label !== 'A grid, zoomable' || marks.tabindex !== '0') fail('the frame should be named and take the focus', marks)
        return marks
      },
      errors: () => errors,
    }
  },
}
