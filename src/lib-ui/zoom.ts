/**
 * The tower's zoom, served as `/lib-ui/zoom.js`. Importing it defines `<tower-zoom>`, a frame its content is panned and
 * zoomed in, the page never zooming: a drag pans; two fingers, a trackpad's pinch, or the wheel (a mouse's or a
 * trackpad's scroll alike) zoom at the point they hold; `+`, `-` and `0` (100%) zoom from the keyboard while it has the
 * focus, and `r` and `R` turn the content right and left; a double tap or double click zooms in at that point, or back
 * to fit. The viewport and its gestures are the SDK's (`createViewport`).
 *
 * Under the frame, a bar shows the zoom and offers every gesture as a control: zoom out, a slider of the zoom with its
 * level, zoom in, and a toolbar (fit, 100%, turn left, turn right, reset). Turning is the view's alone, a quarter turn at
 * a time: the content itself never changes. Fit shows the content whole as it is turned; reset turns it back and fits. The bar, the plain wheel zooming and the turns @since 2.132.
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
import './toolbar.ts'

/** An image in the pan and zoom frame used by attachment dialogs. @since 2.176 */
export function zoomImage(src: string, name: string) {
  const zoom = document.createElement('tower-zoom')
  zoom.setAttribute('label', name)
  const image = new Image()
  image.alt = name
  image.src = src
  zoom.append(image)
  return zoom
}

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
/** Quarter turns clockwise, 0 to 3. */
type Turns = number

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
/** How much a press of zoom in or out, or a step of the slider, changes the zoom. */
const STEP = 1.25
/** How far one pixel of a plain wheel's scroll zooms, and the most one event counts. */
const WHEEL_RATE = 0.002
const WHEEL_MOST = 100

/** `size` as it stands turned by `turns`. */
const turned = (size: Size, turns: Turns): Size => (turns % 2 ? { width: size.height, height: size.width } : size)

/** Where content of `size`, turned by `turns` about its corner, is moved back to, so the turned box starts at the origin. */
const turnOffset = (size: Size, turns: Turns) =>
  [{ x: 0, y: 0 }, { x: size.height, y: 0 }, { x: size.width, y: size.height }, { x: 0, y: size.width }][turns]

/** The transform that places content of its own `size` at `view`, turned by `turns`. */
const placement = (view: View, size: Size, turns: Turns) => {
  const at = turnOffset(size, turns)
  return `translate(${view.x}px, ${view.y}px) scale(${view.zoom}) translate(${at.x}px, ${at.y}px) rotate(${turns * 90}deg)`
}

/** A wheel event's distance in pixels, whatever unit it counts in. */
const wheelPixels = (event: WheelEvent, frameHeight: number) =>
  event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? frameHeight : 1)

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
type ZoomState = { viewport: View; turns: Turns }

const zoom = definePrimitive({
  name: 'zoom',
  options: { upscale: 'number', label: 'string' },
  state: (_options: ZoomOptions) => ({ viewport: { x: 0, y: 0, zoom: 1 }, turns: 0 }) as ZoomState,
  live: ['viewport', 'turns'],
  api: (context) => {
    const surface = () => context.element('root') as HTMLElement | undefined
    const world = () => surface()?.firstElementChild as HTMLElement | null | undefined
    const frame = (): Frame => {
      const el = surface()
      if (!el) return { width: 0, height: 0, padX: 0, padY: 0 }
      const style = getComputedStyle(el)
      return { width: el.clientWidth, height: el.clientHeight, padX: parseFloat(style.paddingLeft) || 0, padY: parseFloat(style.paddingTop) || 0 }
    }
    /** The content at its own size, unturned. */
    const own = (): Size => ({ width: world()?.offsetWidth ?? 0, height: world()?.offsetHeight ?? 0 })
    /** The content as the frame shows it, turned. */
    const content = (): Size => turned(own(), context.store.get().turns)
    const measured = () => content().width > 0 && content().height > 0 && frame().width > 0 && frame().height > 0
    const fit = () => (measured() ? fitScale(frame(), content(), context.options().upscale ?? UPSCALE) : 1)
    const minZoom = () => Math.min(fit(), 1)
    const maxZoom = () => Math.max(fit() * DEEPEST, MAX_ZOOM)
    const viewport = createViewport(context, {
      key: 'viewport',
      surface,
      minZoom,
      maxZoom,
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
    /** Turns the content by `by` quarter turns: fitted again if it was, otherwise centred at the same zoom. */
    const turn = (by: number) => {
      const wasFitted = fitted()
      context.store.set({ turns: (((context.store.get().turns + by) % 4) + 4) % 4 })
      if (wasFitted) return fitAll()
      const { zoom } = viewport.get()
      const { width, height } = frame()
      const size = content()
      viewport.setViewport({ x: (width - size.width * zoom) / 2, y: (height - size.height * zoom) / 2, zoom })
    }
    return {
      viewport,
      fitAll,
      label: () => context.options().label,
      fitted,
      own,
      turn,
      /** Turned back and fitted. */
      reset() {
        context.store.set({ turns: 0 })
        fitAll()
      },
      /** The view as it stands. */
      view: () => viewport.get(),
      /** Zooms by `factor`, or to `zoom`, at the frame's centre. */
      zoomBy: (factor: number) => void viewport.zoomBy(factor),
      zoomTo: (to: number) => void viewport.zoomTo(to),
      /** The least and most the zoom may be now. */
      bounds: () => ({ min: minZoom(), max: maxZoom() }),
      /** Calls `listener` on each change of the view: a pan, a zoom or a turn. Returns what stops it. */
      subscribe: (listener: () => void) => context.store.subscribe(listener),
      /** Any wheel zooms at the pointer: a pinch, which browsers send with Ctrl, at the SDK's rate; a scroll at its own. */
      wheel(event: WheelEvent) {
        if (event.ctrlKey || event.metaKey) return viewport.wheel(event)
        event.preventDefault()
        const pixels = Math.max(-WHEEL_MOST, Math.min(WHEEL_MOST, wheelPixels(event, frame().height)))
        viewport.zoomBy(Math.exp(-pixels * WHEEL_RATE), { x: event.clientX, y: event.clientY }, { reason: 'wheel', event })
      },
      /** `r` turns right and `R` left; the rest are the viewport's. */
      keydown(event: KeyboardEvent) {
        if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault()
          return turn(event.shiftKey ? -1 : 1)
        }
        viewport.keydown(event)
      },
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
        wheel: (event, { api }) => api.wheel(event as WheelEvent),
        pointerdown: (event, { api }) => api.viewport.pointerdown(event as PointerEvent),
        keydown: (event, { api }) => api.keydown(event as KeyboardEvent),
      },
      bind: (el, part) => {
        const api = part.api
        const world = document.createElement('div')
        world.setAttribute('data-zoom-world', '')
        world.append(...el.childNodes)
        el.append(world)
        const place = () => {
          const { viewport, turns } = part.store.get()
          world.style.transform = placement(viewport, api.own(), turns)
        }
        const offStore = part.store.subscribe(place)
        place()
        let wasFitted = true
        const refit = () => {
          if (wasFitted) api.fitAll()
        }
        const offFitted = part.store.subscribe(() => void (wasFitted = api.fitted()))
        const bar = el.parentElement?.querySelector<HTMLElement>(':scope > [data-zoom-bar]')
        if (!bar) throw new Error('<tower-zoom-frame> is drawn by <tower-zoom>, beside its bar: write <tower-zoom>, not the frame')
        const controls = wireBar(bar, api)
        const sized = new ResizeObserver(() => (place(), refit(), controls.show()))
        sized.observe(el)
        sized.observe(world)
        const taps = tapsOn(el, (at) => api.toggle(at))
        return () => {
          offStore()
          offFitted()
          controls.stop()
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

/** An icon on a 16 unit grid in `currentColor`, as the tower's own are drawn. */
const icon = (body: string) =>
  `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

const ZOOM_OUT = icon('<circle cx="7" cy="7" r="4.6"/><path d="m10.4 10.4 3.6 3.6M5 7h4"/>')
const ZOOM_IN = icon('<circle cx="7" cy="7" r="4.6"/><path d="m10.4 10.4 3.6 3.6M5 7h4M7 5v4"/>')

/** The bar's toolbar, in order: what each button does to the frame, its name, the key that does it too, and its icon. */
const VIEW_BUTTONS: { act: (api: FrameApi) => void; label: string; key: string; icon: string }[] = [
  { act: (api) => api.fitAll(), label: 'Fit', key: '', icon: icon('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/><rect x="5.5" y="5.5" width="5" height="5" rx=".6"/>') },
  { act: (api) => api.zoomTo(1), label: 'Actual size', key: '0', icon: icon('<path d="M3.5 5.5 5 4.5v7M11 5.5l1.5-1v7"/><circle cx="8" cy="6.5" r=".5" fill="currentColor"/><circle cx="8" cy="9.5" r=".5" fill="currentColor"/>') },
  { act: (api) => api.turn(-1), label: 'Rotate left', key: 'Shift+R', icon: icon('<rect x="2.5" y="6.5" width="7.5" height="7" rx="1"/><path d="M13.5 9V6.5a4 4 0 0 0-4-4h-2"/><path d="M9.2 1 7.5 2.5 9.2 4"/>') },
  { act: (api) => api.turn(1), label: 'Rotate right', key: 'R', icon: icon('<rect x="6" y="6.5" width="7.5" height="7" rx="1"/><path d="M2.5 9V6.5a4 4 0 0 1 4-4h2"/><path d="M6.8 1 8.5 2.5 6.8 4"/>') },
  { act: (api) => api.reset(), label: 'Reset', key: '', icon: icon('<path d="M3 8a5 5 0 1 0 1.5-3.6"/><path d="M4 1.8v3h3"/>') },
]

/** What the bar calls on the frame's primitive. */
type FrameApi = {
  view(): View
  zoomBy(factor: number): void
  zoomTo(zoom: number): void
  fitAll(): void
  turn(by: number): void
  reset(): void
  bounds(): { min: number; max: number }
  subscribe(listener: () => void): () => void
}

const tipOf = (label: string, key: string) => (key ? `${label} (${key})` : label)

const barHtml = () =>
  `<button type="button" class="icon-btn" data-zoom-act="out" aria-label="Zoom out" aria-keyshortcuts="-" data-tip="${tipOf('Zoom out', '-')}">${ZOOM_OUT}</button>` +
  `<ui-slider data-zoom-level step="0.001" large-step="1"><ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator>` +
  `<ui-slider-thumb aria-label="Zoom"></ui-slider-thumb></ui-slider-track></ui-slider-control><ui-slider-value></ui-slider-value></ui-slider>` +
  `<button type="button" class="icon-btn" data-zoom-act="in" aria-label="Zoom in" aria-keyshortcuts="+" data-tip="${tipOf('Zoom in', '+')}">${ZOOM_IN}</button>` +
  `<tower-toolbar label="View"></tower-toolbar>`

const buttonsHtml = () =>
  VIEW_BUTTONS.map(
    (b, i) =>
      `<tower-toolbar-button><button type="button" class="icon-btn" data-owned="attributes" data-zoom-view="${i}" aria-label="${b.label}" data-tip="${tipOf(b.label, b.key)}"${b.key ? ` aria-keyshortcuts="${b.key}"` : ''}>${b.icon}</button></tower-toolbar-button>`,
  ).join('')

/** The slider's arrow keys, zooming as zoom in and out do; with Shift, Page Up and Page Down it doubles or halves. */
const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

/** The zoom as the slider holds it: its power of two, so each doubling is the same length of track. */
const levelOf = (zoom: number) => Math.log2(zoom)
const percent = (level: number) => `${Math.round(2 ** level * 100)}%`

/**
 * Wires `bar` to one instance of the frame's primitive: its buttons and slider act on the view, and `show` draws the view
 * and its bounds, on each change of the view and whenever the frame calls it (as it resizes, which moves the bounds).
 * `stop` unwires it, as that instance goes.
 */
function wireBar(bar: HTMLElement, api: FrameApi) {
  const wired = new AbortController()
  const { signal } = wired
  const slider = bar.querySelector<HTMLElementTagNameMap['ui-slider']>('ui-slider')!
  const out = bar.querySelector<HTMLButtonElement>('[data-zoom-act="out"]')!
  const into = bar.querySelector<HTMLButtonElement>('[data-zoom-act="in"]')!
  slider.format = percent
  bar.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button')
      if (!button || button.getAttribute('aria-disabled') === 'true') return
      const act = button.dataset.zoomAct
      const view = button.dataset.zoomView
      if (act) api.zoomBy(act === 'in' ? STEP : 1 / STEP)
      else if (view !== undefined) VIEW_BUTTONS[Number(view)].act(api)
    },
    { signal },
  )
  slider.addEventListener(
    'keydown',
    (event) => {
      const by = ARROW_STEPS[event.key]
      if (!by || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      api.zoomBy(by > 0 ? STEP : 1 / STEP)
    },
    { capture: true, signal },
  )
  slider.addEventListener('valuechange', (event) => api.zoomTo(2 ** (event as CustomEvent<{ value: number }>).detail.value), { signal })
  const show = () => {
    const { min, max } = api.bounds()
    const zoom = api.view().zoom
    slider.setAttribute('min', String(levelOf(min)))
    slider.setAttribute('max', String(levelOf(max)))
    slider.value = levelOf(zoom)
    out.setAttribute('aria-disabled', String(zoom <= min * FITTED))
    into.setAttribute('aria-disabled', String(zoom * FITTED >= max))
  }
  const off = api.subscribe(show)
  show()
  return {
    show,
    stop() {
      off()
      wired.abort()
    },
  }
}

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
    const bar = document.createElement('div')
    bar.setAttribute('data-zoom-bar', '')
    bar.innerHTML = barHtml()
    this.append(inner, bar)
    bar.querySelector<HTMLElementTagNameMap['tower-toolbar']>('tower-toolbar')!.body.innerHTML = buttonsHtml()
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
