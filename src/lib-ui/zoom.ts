/**
 * The tower's zoom, served as `/lib-ui/zoom.js`. Importing it defines `<tower-zoom>`, a frame its content is panned and
 * zoomed in, the page never zooming: a drag pans; two fingers, a trackpad's pinch, or the wheel with Ctrl or ⌘ zoom at
 * the point they hold; the wheel pans; `+`, `-` and `0` (100%) zoom from the keyboard while it has the focus; a double
 * tap or double click zooms in at that point, or back to fit. The viewport and its gestures are the SDK's
 * (`createViewport`).
 *
 * It opens fitted: its content whole and centred inside the frame's padding (`--zoom-padding` on the element, 0 when unset), enlarged at most `upscale` times. It never
 * zooms out past the fit (or the content's own size, for content it enlarged) nor in past eight times the fit (four at
 * least), and its content never leaves the frame: it stays
 * centred on an axis it fits, and covers the frame on one it overflows. While fitted, it fits again as the frame or the
 * content changes size.
 *
 * A page writes the tag around its content, one element sized by itself (an `<img>` at its natural size), and marks it
 * `data-owned="children"`, since it moves its children into the SDK's frame and a world it transforms at connect. Its
 * `label` names the frame, which takes the focus.
 */
import { createParts, createViewport, definePrimitive } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What the element takes, fires and shows. */
export const elements = {
  'tower-zoom': {
    attributes: {
      label: 'What the frame is called, read as it takes the focus (an image\'s title).',
      upscale: 'The most a fit enlarges content smaller than the frame, a number of times (8 when left out; 1 to never enlarge it).',
    },
    properties: {},
    events: {},
    states: {},
  },
} satisfies Record<string, ElementContract>

/** Where the content's origin sits in the frame and its scale. */
type View = { x: number; y: number; zoom: number }
/** A width and a height, in CSS pixels. */
type Size = { width: number; height: number }
/** A frame: its size and the padding a fit keeps clear on each axis. */
type Frame = Size & { padX: number; padY: number }

const UPSCALE = 8
/** How far in past the fit it zooms, at least to `MAX_ZOOM`. */
const DEEPEST = 8
const MAX_ZOOM = 4
/** Within this of the fit, the view counts as fitted. */
const FITTED = 1.001
/** A double tap: two taps this close in time (ms) and place (px), each moving less than `STILL` px. */
const DOUBLE_MS = 300
const DOUBLE_PX = 30
const STILL = 10

/** The scale that shows `content` whole inside `frame`'s padding, no larger than `upscale`. */
const fitScale = (frame: Frame, content: Size, upscale: number) =>
  Math.min((frame.width - 2 * frame.padX) / content.width, (frame.height - 2 * frame.padY) / content.height, upscale)

/** The zoom a double tap goes to from the fit: 2.5 times it, or the content's own size where that is further in. */
const deeperOf = (fit: number) => Math.min(Math.max(fit * DEEPEST, MAX_ZOOM), Math.max(fit * 2.5, 1))

/**
 * `view` kept on the content: on an axis where the content fits inside the padding it is centred, on one it overflows it
 * covers the frame up to the padding, never pulled further in.
 */
const clampView = (view: View, frame: Frame, content: Size): View => {
  const axis = (at: number, size: number, span: number, pad: number) =>
    size <= span - 2 * pad ? (span - size) / 2 : Math.min(pad, Math.max(span - pad - size, at))
  return {
    x: axis(view.x, content.width * view.zoom, frame.width, frame.padX),
    y: axis(view.y, content.height * view.zoom, frame.height, frame.padY),
    zoom: view.zoom,
  }
}

type ZoomOptions = { upscale?: number; label?: string }
type ZoomState = { viewport: View }

const zoom = definePrimitive({
  name: 'zoom',
  options: { upscale: 'number', label: 'string' },
  state: (_options: ZoomOptions) => ({ viewport: { x: 0, y: 0, zoom: 1 } }) as ZoomState,
  live: ['viewport'],
  api: (context) => {
    const surface = () => context.element('root') as HTMLElement | undefined
    const world = () => surface()?.firstElementChild as HTMLElement | null | undefined
    const frame = (): Frame => {
      const el = surface()
      if (!el) return { width: 0, height: 0, padX: 0, padY: 0 }
      const style = getComputedStyle(el)
      return { width: el.clientWidth, height: el.clientHeight, padX: parseFloat(style.paddingLeft) || 0, padY: parseFloat(style.paddingTop) || 0 }
    }
    const content = (): Size => ({ width: world()?.offsetWidth ?? 0, height: world()?.offsetHeight ?? 0 })
    const measured = () => content().width > 0 && content().height > 0 && frame().width > 0 && frame().height > 0
    const fit = () => (measured() ? fitScale(frame(), content(), context.options().upscale ?? UPSCALE) : 1)
    const viewport = createViewport(context, {
      key: 'viewport',
      surface,
      minZoom: () => Math.min(fit(), 1),
      maxZoom: () => Math.max(fit() * DEEPEST, MAX_ZOOM),
      set: (value) => {
        context.store.set({ viewport: measured() ? clampView(value, frame(), content()) : value })
        return true
      },
    })
    const fitted = () => viewport.get().zoom <= fit() * FITTED
    /** Shows the content whole, centred. */
    const fitAll = () => {
      if (!measured()) return
      const scale = fit()
      const { width, height } = frame()
      const size = content()
      viewport.setViewport({ x: (width - size.width * scale) / 2, y: (height - size.height * scale) / 2, zoom: scale })
    }
    return {
      viewport,
      fitAll,
      label: () => context.options().label,
      fitted,
      /** A double tap at a point on screen: in to `deeperOf` the fit there, or back to fit. */
      toggle(at: { x: number; y: number }) {
        if (fitted()) viewport.zoomTo(deeperOf(fit()), at)
        else fitAll()
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: 'group',
      attrs: (_state, { api }) => ({ tabindex: '0', 'aria-label': api.label(), 'aria-roledescription': 'zoomable' }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event as WheelEvent),
        pointerdown: (event, { api }) => api.viewport.pointerdown(event as PointerEvent),
        keydown: (event, { api }) => void api.viewport.keydown(event as KeyboardEvent),
      },
      bind: (el, part) => {
        const api = part.api
        const world = document.createElement('div')
        world.setAttribute('data-zoom-world', '')
        world.append(...el.childNodes)
        el.append(world)
        const place = () => {
          const { x, y, zoom } = part.store.get().viewport
          world.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`
        }
        const offStore = part.store.subscribe(place)
        place()
        let wasFitted = true
        const refit = () => {
          if (wasFitted) api.fitAll()
        }
        const offFitted = part.store.subscribe(() => void (wasFitted = api.fitted()))
        const sized = new ResizeObserver(refit)
        sized.observe(el)
        sized.observe(world)
        const taps = tapsOn(el, (at) => api.toggle(at))
        return () => {
          offStore()
          offFitted()
          sized.disconnect()
          taps()
          el.append(...world.childNodes)
          world.remove()
        }
      },
    }),
  }),
})

/**
 * Calls `double` with the point of each second tap close enough after a first, a tap being one pointer pressed and
 * released within `STILL` px while no other is down. Returns what stops it.
 */
function tapsOn(el: HTMLElement, double: (at: { x: number; y: number }) => void) {
  const down = new Map<number, { x: number; y: number }>()
  let alone = false
  let last: { x: number; y: number; t: number } | undefined
  const press = (e: PointerEvent) => {
    down.set(e.pointerId, { x: e.clientX, y: e.clientY })
    alone = down.size === 1
  }
  const release = (e: PointerEvent) => {
    const from = down.get(e.pointerId)
    down.delete(e.pointerId)
    if (!from || !alone || Math.hypot(e.clientX - from.x, e.clientY - from.y) > STILL) return void (alone = false)
    const tap = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    if (last && tap.t - last.t < DOUBLE_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_PX) {
      last = undefined
      double(tap)
    } else last = tap
  }
  const cancel = (e: PointerEvent) => void down.delete(e.pointerId)
  el.addEventListener('pointerdown', press, true)
  el.addEventListener('pointerup', release)
  el.addEventListener('pointercancel', cancel)
  return () => {
    el.removeEventListener('pointerdown', press, true)
    el.removeEventListener('pointerup', release)
    el.removeEventListener('pointercancel', cancel)
  }
}

const OBSERVED = ['label', 'upscale']

declare global {
  interface HTMLElementTagNameMap {
    'tower-zoom': HTMLElement
  }
}

class TowerZoom extends HTMLElement {
  static observedAttributes = OBSERVED
  #inner?: HTMLElement

  connectedCallback() {
    if (this.#inner) return
    const inner = document.createElement('tower-zoom-frame')
    for (const name of OBSERVED) {
      const value = this.getAttribute(name)
      if (value !== null) inner.setAttribute(name, value)
    }
    inner.append(...this.childNodes)
    this.append(inner)
    this.#inner = inner
  }

  attributeChangedCallback(name: string, _was: string | null, value: string | null) {
    if (!this.#inner) return
    if (value === null) this.#inner.removeAttribute(name)
    else this.#inner.setAttribute(name, value)
  }
}

customElements.define('tower-zoom', TowerZoom)

/** The SDK's root of the primitive: the frame inside `<tower-zoom>` that takes the gestures and the focus. */
createParts(zoom, { root: { tag: 'tower-zoom-frame', display: 'block' } })
