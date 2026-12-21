import { fail } from '../checks.js'

/**
 * `<tower-zoom>` around an image smaller than its frame: opened fitted, the image enlarged to fill the frame inside its
 * padding and centred; zoomed by the keys, the wheel, the bar and a double tap at a point, panned by a drag, never past
 * its edges, turned a quarter at a time, and back to fit by a second double tap or the bar's reset; its bar still
 * driving it once it is taken out of the page and put back, and its range following the frame's size. The frame sits where
 * `FRAME` says, its bar of controls under it, so a driver's pointer lands on it without reading the page first.
 */

/** Where the frame is drawn, the room its bar takes under it, and the image's own size. */
const FRAME = { left: 16, top: 16, width: 360, height: 240, padding: 12 }
const BAR = 44
const IMAGE = { width: 120, height: 60 }

/** A drawing of `IMAGE`'s size, as an image a worker shows: a grid of cells, one corner marked. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE.width}" height="${IMAGE.height}" viewBox="0 0 12 6"><rect width="12" height="6" fill="#2f647c"/><path d="M0 0h1v1H0zM2 0h1v1H2zM4 0h1v1H4zM1 1h1v1H1zM3 1h1v1H3z" fill="#e0921a"/><circle cx="9" cy="3.5" r="1.5" fill="#e9e2cc"/></svg>`)}`

/** The points a driver presses, in CSS pixels: the frame's centre. @type {Record<'centre', [number, number]>} */
export const POINTS = { centre: [FRAME.left + FRAME.width / 2, FRAME.top + FRAME.height / 2] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'zoom',
  title: '<tower-zoom>',
  about: 'The image opens fitted to the frame. The wheel, a pinch, + and −, or the bar\'s slider zoom at their point; a drag pans; a double tap zooms in at its point and back to fit; 0 is the image\'s own size; r and R, or the bar, turn it right and left.',
  size: [392, 272 + BAR],
  css: `body { padding: 0; }
  #zoom { position: absolute; left: ${FRAME.left}px; top: ${FRAME.top}px; width: ${FRAME.width}px; height: ${FRAME.height + BAR}px; --zoom-padding: ${FRAME.padding}px; background: var(--sunk); }`,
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
      const f = frame().getBoundingClientRect()
      const i = img().getBoundingClientRect()
      return { left: Math.round(i.left - f.left), top: Math.round(i.top - f.top), width: Math.round(i.width), height: Math.round(i.height), frame: [Math.round(f.width), Math.round(f.height)] }
    }
    /** The frame as drawn: the element's room less its bar's. */
    const box = (({ width, height }) => ({ width: Math.round(width), height: Math.round(height) }))(frame().getBoundingClientRect())
    /** The scale that fits the image inside the frame's padding. */
    const fitScale = Math.min((box.width - 2 * FRAME.padding) / IMAGE.width, (box.height - 2 * FRAME.padding) / IMAGE.height)
    const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 1
    /** One pointer pressed and released at `x, y` (frame coordinates), as a tap. */
    const tap = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ id) => {
      const at = { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 1 }
      frame().dispatchEvent(new PointerEvent('pointerdown', at))
      frame().dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }))
    }
    const key = (/** @type {string} */ k) => frame().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
    /** A press of the bar's control named `label`. */
    const press = (/** @type {string} */ label) => /** @type {HTMLElement} */ (zoom.querySelector(`[data-zoom-bar] button[aria-label="${label}"]`)).click()
    /** The level the bar shows, as its words. */
    const level = () => zoom.querySelector('[data-slot="slider-value"]')?.textContent
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    /** @type {ReturnType<typeof seen> | undefined} */
    let marked

    return {
      /** Fitted: the image enlarged to the fit and centred in the frame. */
      fitted: () => {
        const s = seen()
        const want = { width: IMAGE.width * fitScale, height: IMAGE.height * fitScale }
        if (!near(s.width, want.width) || !near(s.height, want.height)) fail('the image should open fitted to the frame', { seen: s, want })
        if (!near(s.left, (box.width - s.width) / 2) || !near(s.top, (box.height - s.height) / 2)) fail('a fitted image should be centred', s)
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
        if (s.width <= box.width) fail('the image should be zoomed in past the frame', s)
        if (s.left > FRAME.padding || s.left + s.width < box.width - FRAME.padding) fail('a zoomed-in image should cover the frame up to its padding', s)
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
      /** Notes the image's box, for `changed` to compare with. */
      mark: () => (marked = seen()),
      /** The image larger, smaller or the same as when marked, then marked again. */
      changed: (/** @type {'larger' | 'smaller' | 'same'} */ want) => {
        const s = seen()
        const was = marked ?? fail('changed: mark first', marked)
        const got = near(s.width, was.width) ? 'same' : s.width > was.width ? 'larger' : 'smaller'
        if (got !== want) fail(`the image should be ${want} than before`, { before: was, after: s })
        marked = s
        return { ...s, level: level() }
      },
      /** Turned a quarter, and fitted as it stands: taller than wide, centred. */
      turnedFit: () => {
        const s = seen()
        const scale = Math.min((box.width - 2 * FRAME.padding) / IMAGE.height, (box.height - 2 * FRAME.padding) / IMAGE.width)
        if (!near(s.width, IMAGE.height * scale) || !near(s.height, IMAGE.width * scale)) fail('a turned image should fit as it stands', { seen: s, scale })
        if (!near(s.left, (box.width - s.width) / 2) || !near(s.top, (box.height - s.height) / 2)) fail('a turned image should be centred', s)
        return s
      },
      /** The focus on the frame, for keys. */
      focusFrame: () => (frame().focus(), doc.activeElement === frame()),
      /** The focus on the slider's thumb, for its keys. */
      focusSlider: () => {
        const thumb = /** @type {HTMLInputElement} */ (zoom.querySelector('[data-slot="slider-thumb"] input'))
        thumb.focus()
        return { focused: doc.activeElement === thumb, valuetext: thumb.getAttribute('aria-valuetext') }
      },
      /** What has the focus: the frame, or a control of the bar by its name. */
      focused: (/** @type {string} */ want) => {
        const el = doc.activeElement
        const got = el === frame() ? 'frame' : el?.getAttribute('aria-label') ?? el?.closest('[aria-label]')?.getAttribute('aria-label') ?? el?.tagName
        if (got !== want) fail(`the focus should be on ${want}`, { got })
        return got
      },
      /** The bar's zoom in, then its 100%, then its reset, pressed from code: unturned and fitted, the level back at the fit. */
      bar: () => {
        press('Zoom in')
        const zoomed = level()
        press('Actual size')
        const own = seen()
        if (!near(own.width, IMAGE.width) && !near(own.width, IMAGE.height)) fail('Actual size should show the image at its own size', own)
        press('Reset')
        const s = seen()
        if (!near(s.width, IMAGE.width * fitScale) || !near(s.height, IMAGE.height * fitScale)) fail('Reset should turn the image back and fit it', s)
        if (level() !== `${Math.round(fitScale * 100)}%`) fail("the bar should show the fit's level", { level: level(), fit: fitScale })
        const out = zoom.querySelector('[data-zoom-bar] button[aria-label="Zoom out"]')?.getAttribute('aria-disabled')
        if (out !== String(fitScale <= 1)) fail('Zoom out should be off at the least zoom alone: the fit, or the image\'s own size where the fit enlarged it', { out, fit: fitScale })
        for (let i = 0; i < 10; i++) press('Zoom out')
        const least = zoom.querySelector('[data-zoom-bar] button[aria-label="Zoom out"]')?.getAttribute('aria-disabled')
        if (least !== 'true' || level() !== `${Math.round(Math.min(fitScale, 1) * 100)}%`) fail('Zoom out should stop at the least zoom and turn off there', { least, level: level() })
        press('Fit')
        return { zoomed, own: own.width, level: level() }
      },
      /**
       * The viewer taken out of the page and put back, as a host moving it would: the bar still drives the view and
       * follows it, a press of Zoom in and the `-` key each moving the image and the level it shows alike.
       */
      reattach: async () => {
        const parent = /** @type {HTMLElement} */ (zoom.parentElement)
        zoom.remove()
        await new Promise((resolve) => setTimeout(resolve, 50))
        parent.append(zoom)
        await frames()
        const shownAs = () => {
          const s = seen()
          const want = (s.width / IMAGE.width) * 100
          if (Math.abs(parseFloat(level() ?? '') - want) > 1) fail('the bar should show the zoom the image is drawn at', { level: level(), want, seen: s })
          return s
        }
        const back = shownAs()
        press('Zoom in')
        const zoomed = shownAs()
        if (zoomed.width <= back.width) fail("the bar's Zoom in should zoom the image back in the page", { back, zoomed })
        key('-')
        const out = shownAs()
        if (out.width >= zoomed.width) fail('- should zoom out the image back in the page', { zoomed, out })
        return { back: back.width, zoomed: zoomed.width, out: out.width, level: level() }
      },
      /** Zoomed in, then the frame grown: the slider's range follows the larger fit, no pan or zoom needed. */
      grown: async () => {
        press('Zoom in')
        const slider = /** @type {HTMLElement} */ (zoom.querySelector('ui-slider'))
        const before = Number(slider.getAttribute('max'))
        zoom.style.width = `${FRAME.width * 2}px`
        zoom.style.height = `${(box.height + BAR) * 2}px`
        await frames()
        const after = Number(slider.getAttribute('max'))
        zoom.style.width = ''
        zoom.style.height = ''
        await frames()
        if (!(after > before)) fail("the slider's range should follow the frame's size", { before, after })
        return { before, after }
      },
      errors: () => errors,
    }
  },
}
