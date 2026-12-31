import type { Board } from '../bridge/board.ts'
import { actionId, actionWords, addedActions, commandUrl, glyphHtml, glyphOf, heldActions, isCommand, rankedActions, runVerb, viewGlyphOf } from './adds.ts'
import { esc } from './format.ts'
import { domId } from './dom-id.ts'
import { toolbarButtonHtml, toolbarHtml } from './elements.ts'
import type { Action, Added } from './extensions.ts'
import { importServed } from './import-served.ts'
import { frameCommandOf, keysHint, keyshortcuts, type KeyPress } from './keymap.ts'
import { loop, timers, type Handlers, type StateEffect, type TimerEffect } from './loop.ts'
import { morph } from './morph.ts'
import type { KitMember, Layout, Region, Scale } from './regions.ts'
import { NO_KIT } from './run-command.ts'
import type { Tower } from './shelf-page.ts'
import type { Subject } from './subjects.ts'
import type { TermViewHandle } from './term-view.ts'
import { unlent } from './unlent.ts'
import { offeredIn, ordered, pickView, type Kit, type Mount, type Mounted, type RegionHandle, type RegionOptions, type Tab, type TabWords, type View } from './views.ts'

type PassageKey = { press: KeyPress & { repeat: boolean }; editable: boolean }

/**
 * Offers a key from the focused frame to its open passage toolbar. Plain Tab focuses the toolbar and the
 * note-passage chord opens its first view. Returns whether the toolbar took the key. A renderer forwarding
 * script-frame keys checks the sender and focus first. @since 2.178
 */
export function passageKey(frame: HTMLElement, press: KeyPress & { repeat: boolean }, editable: boolean): boolean {
  const id = frame.getAttribute('aria-details')
  if (!id || frame.ownerDocument.querySelector(':modal, ui-dialog-content:not([hidden])')) return false
  const bar = frame.ownerDocument.getElementById(id)?.querySelector('tower-toolbar')
  return !!bar && !bar.dispatchEvent(new CustomEvent<PassageKey>('passage-key', { cancelable: true, detail: { press, editable } }))
}

/** What takes the focus in a view: its fields and controls, less those turned off. */
const FOCUSABLE = 'textarea:not([disabled]), input:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href]'

/** How long a view's mount may take before its region says it failed. */
const MOUNT_MS = 10_000

/** How many views were mounted on this page: each mount's scope is its own. */
let mounts = 0

/**
 * What a renderer lends the views it hosts, of the kit `renderer.json` names: a member left out throws naming itself
 * if a view calls it. `spawn` is told `open`, whether the view that asked still stands. The host makes `region` and
 * `showing`, and keeps `terminal` and `bus` to close what a view opened with them.
 */
export type Lent = Partial<Pick<Kit, 'terminal' | 'display' | 'displays' | 'toast' | 'notice' | 'confirm' | 'run' | 'go' | 'bus' | 'href' | 'location' | 'now' | 'menuArea' | 'menuButton'>> & {
  spawn?(on: Subject, open: () => boolean): Promise<string | undefined>
}

/**
 * A region the renderer draws its own way, in `host` on `subject`. `host` is the element the view gave, and may hold the
 * view's own parts: the places the view marked for the region are found by `heldIn` (`/lib/layout.js`), and `close`
 * removes what the fill drew and nothing else.
 */
export type Fill = (host: HTMLElement, id: string, subject: Subject, options: RegionOptions) => RegionHandle

/**
 * The regions a renderer draws its own way, by what they are: `contributions`, every region holding no views; `tabs`,
 * a region of views of arity `tabs`, which a renderer with none leaves out, and a view asking for one fails naming it.
 */
export type Fills = { contributions: Fill; tabs?: Fill }

/**
 * What a view host reads from its renderer. `declared`: every region views may ask it for, its own and the started
 * extensions' (`regionsOf` of `/lib/layout.js`): one left out draws nothing. `kit`: the members its `renderer.json`
 * names, which pick what a region offers.
 */
export type HostDeps = {
  tower: Tower
  board: () => Board
  views: () => View[]
  layout: () => Layout
  declared: () => Region[]
  kit: readonly KitMember[]
  lent: Lent
  fills: Fills
}

/**
 * Where a view is mounted: its region's scale, its options, `showing` (`kit.showing`), its location's `args`, and
 * `kept`, what it kept of itself when the viewer last left it there (`Mounted.kept`), handed as `ctx.kept`.
 */
export type Placed = { scale: Scale | undefined; options: Record<string, unknown>; showing?: (subject: Subject) => void; close?: () => void; args?: string[]; kept?: unknown }

/** What a hosted view was asked while it isn't mounted, handed to it once it is: `seen` only once told, `pending` the subjects `show` was handed. */
type Asked = { subject: Subject; options: Record<string, unknown>; seen: boolean | undefined; pending: Subject[] }

/**
 * A hosted view's lifecycle: its module importing, its mount called and timed (`with`: the options it was handed),
 * mounted (`done`, the view's own handle, held and never called by a step), failed and saying so where it would draw
 * (`drawn`, the line it drew), or closed by the renderer that mounted it.
 */
export type HostedView =
  | ({ t: 'importing' } & Asked)
  | ({ t: 'mounting'; with: Record<string, unknown> } & Asked)
  | ({ t: 'mounted'; done: Mounted } & Asked)
  | { t: 'failed'; drawn: Drawn }
  | { t: 'closed' }

/** The one line a view that failed draws where it would: why it failed, or that it is `stale` and the page needs a reload. */
export type Drawn = { type: 'failed' | 'stale'; why: string }

/** A call into a mounted view: `show` toasts the subject when the view doesn't take it. */
export type ViewCall =
  | { t: 'update'; subject: Subject }
  | { t: 'options'; options: Record<string, unknown> }
  | { t: 'visible'; on: boolean }
  | { t: 'show'; subject: Subject }

/**
 * `open`: the view was mounted, its module yet to import; `imported`: its module arrived; `unlinked`: the module doesn't
 * link against the modules this page holds; `broke`: its import, mount or a call into it threw `err`; `settled`: its mount
 * resolved; `late`: its mount hadn't settled in `MOUNT_MS`. The rest are what the renderer asks of it.
 */
export type HostedEvent =
  | { type: 'open' }
  | { type: 'imported'; module: Record<string, unknown> }
  | { type: 'unlinked'; err: Error }
  | { type: 'broke'; err: Error }
  | { type: 'settled'; done: Mounted }
  | { type: 'late' }
  | { type: 'update'; subject: Subject }
  | { type: 'options'; options: Record<string, unknown> }
  | { type: 'visible'; on: boolean }
  | { type: 'show'; subject: Subject }
  | { type: 'close' }

/**
 * `import` the view's module; `mount` it in its element; `call` makes `calls` into the mounted view in order, the first
 * that throws ending the rest; `close` ends it; `release` closes what its kit opened (terminals, inner regions, what it
 * published on the bus); `failed` and `stale` draw the one line saying why it isn't there, and `report` hands what it
 * threw to the page's error handling, its stack in the console.
 */
export type HostedEffect =
  | StateEffect<HostedView>
  | TimerEffect<HostedEvent>
  | { type: 'import' }
  | { type: 'mount'; mount: Mount; subject: Subject; options: Record<string, unknown> }
  | { type: 'call'; done: Mounted; calls: ViewCall[] }
  | { type: 'close'; done: Mounted }
  | { type: 'release' }
  | { type: 'report'; err: Error }
  | Drawn

export const hostedImporting = (subject: Subject, options: Record<string, unknown>): HostedView => ({ t: 'importing', subject, options, seen: undefined, pending: [] })

const state = (s: HostedView): StateEffect<HostedView> => ({ type: 'state', state: s })

const asked = ({ subject, options, seen, pending }: Asked): Asked => ({ subject, options, seen, pending })

const live = (s: HostedView): s is Extract<HostedView, Asked> => s.t === 'importing' || s.t === 'mounting' || s.t === 'mounted'

/** What mounting afresh calls for once the state is `importing`: what was mounted closed, what its kit opened released, its module imported again. */
const remount = (done: Mounted): HostedEffect[] => [{ type: 'close', done }, { type: 'release' }, { type: 'import' }]

/** Failed: the mount's timer stopped, what was mounted closed and what its kit opened released, then the failure drawn. */
const fails = (s: HostedView, drawn: Drawn): HostedEffect[] => [
  state({ t: 'failed', drawn }),
  ...(s.t === 'mounting' ? [{ type: 'timer/cancel' as const, id: 'mount' }] : []),
  ...(s.t === 'mounted' ? [{ type: 'close' as const, done: s.done }] : []),
  { type: 'release' },
  drawn,
]

/**
 * The steps of a hosted view, `view`'s. A mount that settles once its view failed or closed is closed at once, and a
 * failed view's line drawn again over what the view drew. One that breaks after it failed is still reported: a mount too
 * late to settle says then why it was. A view that failed stays failed until closed: it takes no
 * subject, options or `show`.
 */
export const hostedHandlers = (view: View): Handlers<HostedView, HostedEvent, HostedEffect> => ({
  open: (s) => (s.t === 'importing' ? [{ type: 'import' }] : []),
  imported: (s, { module }) => {
    if (s.t !== 'importing') return []
    const mount = module[view.export as string]
    if (typeof mount !== 'function') return fails(s, { type: 'failed', why: `${commandUrl(view.cap, view.module as string)} exports no function ${view.export}` })
    return [
      state({ t: 'mounting', with: s.options, ...asked(s) }),
      { type: 'timer/start', id: 'mount', ms: MOUNT_MS, fire: { type: 'late' } },
      { type: 'mount', mount: mount as Mount, subject: s.subject, options: s.options },
    ]
  },
  unlinked: (s, { err }) => (live(s) ? [...fails(s, { type: 'stale', why: err.message }), { type: 'report', err }] : []),
  broke: (s, { err }) => (live(s) ? [...fails(s, { type: 'failed', why: err.message }), { type: 'report', err }] : s.t === 'failed' ? [{ type: 'report', err }] : []),
  late: (s) => (s.t === 'mounting' ? fails(s, { type: 'failed', why: `its mount hadn't settled in ${MOUNT_MS / 1000} s` }) : []),
  settled: (s, { done }) => {
    if (s.t !== 'mounting') return [{ type: 'close', done }, { type: 'release' }, ...(s.t === 'failed' ? [s.drawn] : [])]
    const stopped = { type: 'timer/cancel' as const, id: 'mount' }
    if (s.options !== s.with && !done.options) return [state({ t: 'importing', ...asked(s) }), stopped, ...remount(done)]
    const calls: ViewCall[] = [
      ...(s.options !== s.with ? [{ t: 'options' as const, options: s.options }] : []),
      ...(s.seen !== undefined ? [{ t: 'visible' as const, on: s.seen }] : []),
      ...s.pending.map((subject) => ({ t: 'show' as const, subject })),
    ]
    return [state({ t: 'mounted', done, ...asked(s), pending: [] }), stopped, ...(calls.length ? [{ type: 'call' as const, done, calls }] : [])]
  },
  update: (s, { subject }) => {
    if (!live(s)) return []
    const next = { ...s, subject }
    return s.t === 'mounted' ? [state(next), { type: 'call', done: s.done, calls: [{ t: 'update', subject }] }] : [state(next)]
  },
  options: (s, { options }) => {
    if (!live(s)) return []
    const next = { ...s, options }
    if (s.t !== 'mounted') return [state(next)]
    if (s.done.options) return [state(next), { type: 'call', done: s.done, calls: [{ t: 'options', options }] }]
    return [state({ t: 'importing', ...asked(next) }), ...remount(s.done)]
  },
  visible: (s, { on }) => {
    if (!live(s)) return []
    const next = { ...s, seen: on }
    return s.t === 'mounted' ? [state(next), { type: 'call', done: s.done, calls: [{ t: 'visible', on }] }] : [state(next)]
  },
  show: (s, { subject }) => (s.t === 'importing' || s.t === 'mounting' ? [state({ ...s, pending: [...s.pending, subject] })] : []),
  close: (s) => [
    state({ t: 'closed' }),
    ...(s.t === 'mounting' ? [{ type: 'timer/cancel' as const, id: 'mount' }] : []),
    ...(s.t === 'mounted' ? [{ type: 'close' as const, done: s.done }] : []),
    ...(live(s) ? [{ type: 'release' as const }] : []),
  ],
})

/** A view as `mountView` mounted it, for its renderer to update, hide and close. */
export type Hosted = ReturnType<ViewHost['mountView']>

/** What `viewHost` makes: views mounted, regions filled, and what tabs say. */
export type ViewHost = ReturnType<typeof viewHost>

/**
 * A view host (decision `ui-model`): what mounts views for a renderer, the page's and any sibling's. It imports a view's
 * module from `/x/<cap>/` by its whole address, lends it the kit, and fills the regions it asks for by what they hold
 * (`Region`): views, by the region's `arity`, are its own to draw, the one the layout picks (`one`), that one beside
 * contributions, every one offered, stacked (`all`), or a toolbar; `tabs`, and a region of contributions alone, are drawn
 * by `fills`. Of a stack it draws the views alone: headings, folding and tallies (`tabWords`) are a renderer's that
 * places each itself, over `sectionViews` and `mountView`. One that fails says so in one line where it would draw.
 *
 * The host follows nothing. The renderer that mounts hands each board to `update`, tells `visible(false)` a view it
 * hides and keeps (a view starts seen; a renderer that closes what it hides never calls it), and closes what it mounted:
 * `close` ends the view, its terminals, its inner regions and what it published on the bus. The element stays the
 * renderer's, to empty or remove, with `.view-failed`'s look and the layout a view wants of it: a flex column with
 * `min-height: 0`, its parent positioned, since a terminal fills the nearest positioned parent.
 */
export function viewHost(deps: HostDeps) {
  const { tower, board, views, layout, declared, lent, fills } = deps
  const lentBus = lent.bus ?? NO_KIT.bus

  /** Each view module, by its URL, once imported. */
  const modules = new Map<string, Record<string, unknown>>()
  const importing = new Map<string, Promise<Record<string, unknown>>>()
  /** Each view module that broke importing, by its URL. */
  const unloadable = new Set<string>()
  /** The views, by id, whose tab's words threw: each reported once, however many boards ask again. */
  const mute = new Set<string>()
  const arrivals = new Set<() => void>()
  const arrived = () => arrivals.forEach((fn) => fn())
  /** Each view it mounted, inner regions' included, still on its way: what `settled` waits on. */
  const arriving = new Set<Promise<void>>()

  const urlOf = (view: View) => commandUrl(view.cap, view.module as string)

  /** A view's module, imported once. */
  const moduleOf = (view: View) => {
    const url = urlOf(view)
    if (!importing.has(url))
      importing.set(url, importServed(url).then((m) => (modules.set(url, m), arrived(), m)))
    return importing.get(url) as Promise<Record<string, unknown>>
  }

  /** What a view says of its tab, by `read`: one that throws says nothing (`{}`), what it threw reported once. */
  const saidBy = (view: View, read: () => TabWords | undefined): TabWords | undefined => {
    try {
      return read()
    } catch (err) {
      if (!mute.has(view.id)) (mute.add(view.id), reportError(err))
      return {}
    }
  }

  /**
   * What the tab of `view` says on `subject` while the view isn't mounted there (a mounted one says it itself,
   * `Hosted.tab`), by its module's `tab` export:
   *
   * - `TabWords`: it has a tab, with these words. `{}` is a tab with nothing to say beside its label: the view exports no
   *   `tab`, or can't say, as its module broke importing or its `tab` threw. Opened, a broken one draws why.
   * - `undefined`: it has no tab on `subject` now.
   * - `'waiting'`: its module hasn't arrived, so it can't be told yet. Asking asks for the module, and `onArrival` tells
   *   when to ask again.
   *
   * What a view threw is reported once. @since 2.88
   */
  function tabWords(view: View, subject: Subject): TabWords | undefined | 'waiting' {
    const url = urlOf(view)
    if (!view.tab || unloadable.has(url)) return {}
    const module = modules.get(url)
    if (module) return saidBy(view, () => (module[view.tab!] as Tab)(board(), subject))
    moduleOf(view).catch((err) => {
      if (unloadable.has(url)) return
      unloadable.add(url)
      reportError(err)
      arrived()
    })
    return 'waiting'
  }

  const failed = (el: HTMLElement, id: string, why: string) => {
    el.innerHTML = `<p class="view-failed">${esc(id)} couldn't draw: ${esc(why)}</p>`
  }

  /**
   * A view whose module no longer links against the modules this page loaded: the page holds one version of each
   * shared module, so a client the tower changed since the page loaded needs the page reloaded.
   */
  const stale = (el: HTMLElement, id: string, why: string) => {
    el.innerHTML = `<p class="view-failed">${esc(id)} couldn't draw: the tower's code changed since this page loaded (${esc(why)}) <button data-reload-page>Reload</button></p>`
    el.querySelector('[data-reload-page]')?.addEventListener('click', () => location.reload())
  }

  /** `tower.store` under `view.<id>.<key>`: the view's own. */
  const stateOf = (id: string) => ({
    get: (key: string) => tower.store.get(`view.${id}.${key}`),
    set: (key: string, value: unknown) => tower.store.set(`view.${id}.${key}`, value),
  })

  /**
   * A view mounted into `el` on `subject`, `el` fitting the pane it sits in (`.tower-fit`): its kit lends the renderer's terminals and regions, each closed with it,
   * `showing`, and `close` where the region holding it closes it; `show` handed before the mount settles waits for it; new options are handed to its `options`, else it is
   * mounted afresh.
   */
  function mountView(view: View, el: HTMLElement, subject: Subject, { scale, options, showing, close, args, kept }: Placed) {
    el.dataset.view = view.id
    el.classList.add('tower-fit')
    const scope = `v${++mounts}`
    el.dataset.scope = scope
    const own = new Set<TermViewHandle>()
    const inner = new Set<RegionHandle>()
    /** The keys it published on the bus, once per publish: cleared with it. */
    const published: string[] = []
    const opened = lent.terminal
    const askedSpawn = lent.spawn

    const kit: Kit = {
      ...NO_KIT,
      go: unlent('go'),
      ...lent,
      spawn: askedSpawn && ((on) => askedSpawn(on, () => machine.state().t !== 'closed')),
      showing,
      ...(close && { close }),
      terminal: opened
        ? (host, path) => {
            const handle = opened(host, path)
            own.add(handle)
            return { ...handle, close: () => (own.delete(handle), handle.close()) }
          }
        : unlent('terminal'),
      region: (host, id, at, opts) => {
        const handle = regionIn(host, id, at, opts ?? {})
        inner.add(handle)
        return { ...handle, close: () => (inner.delete(handle), handle.close()) }
      },
      bus: {
        ...lentBus,
        publish: (s, of) => (published.push(s.key), lentBus.publish(s, of)),
        clear(key) {
          const at = published.indexOf(key)
          if (at < 0) return
          published.splice(at, 1)
          lentBus.clear(key)
        },
      },
    }

    /** What its kit opened, closed: its terminals, its inner regions, what it published on the bus. */
    const release = () => {
      for (const t of own) t.close()
      own.clear()
      for (const r of inner) r.close()
      inner.clear()
      for (const key of published.splice(0)) lentBus.clear(key)
    }

    /** A call into the mounted view. */
    const callInto = (done: Mounted, call: ViewCall) => {
      if (call.t === 'update') return done.update(board(), call.subject)
      if (call.t === 'options') return done.options?.(call.options)
      if (call.t === 'visible') return done.visible?.(call.on)
      if (!done.show?.(call.subject)) kit.toast(`${call.subject.key} isn't there any more`)
    }

    const machine = loop({
      state: hostedImporting(subject, options),
      handlers: hostedHandlers(view),
      execute: {
        ...timers<HostedEvent>(),
        import: (_, dispatch) =>
          void moduleOf(view).then(
            (module) => dispatch({ type: 'imported', module }),
            // A module that doesn't link (a SyntaxError from its import) is newer than the modules the page holds.
            (err: Error) => dispatch({ type: err instanceof SyntaxError ? 'unlinked' : 'broke', err }),
          ),
        mount: ({ mount, subject, options }, dispatch) => {
          const broke = (err: Error) => dispatch({ type: 'broke', err })
          try {
            const ctx = { tower, board: board(), subject, kit, state: stateOf(view.id), options, scale, scope, ...(args && { args }), ...(kept !== undefined && { kept }) }
            Promise.resolve(mount(el, ctx)).then((done) => dispatch({ type: 'settled', done }), broke)
          } catch (err) {
            broke(err as Error)
          }
        },
        // A view that throws broke: none of the calls after it reach it.
        call: ({ done, calls }, dispatch) => {
          try {
            for (const call of calls) callInto(done, call)
          } catch (err) {
            dispatch({ type: 'broke', err: err as Error })
          }
        },
        // The page stays standing: a view that throws as it closes is said and reported, and what it opened is still released.
        close: ({ done }) => {
          try {
            done.close()
          } catch (err) {
            kit.toast(`${view.id} didn't close cleanly: ${(err as Error).message}`)
            reportError(err)
          }
        },
        release,
        report: ({ err }) => reportError(err),
        failed: ({ why }) => failed(el, view.id, why),
        stale: ({ why }) => stale(el, view.id, why),
      },
    })

    machine.dispatch({ type: 'open' })
    const onItsWay = machine.until((now) => now.t !== 'importing' && now.t !== 'mounting').then(() => {})
    arriving.add(onItsWay)
    void onItsWay.then(() => arriving.delete(onItsWay))

    return {
      view,
      el,
      update: (at: Subject) => machine.dispatch({ type: 'update', subject: at }),
      /** A subject below the one it is on; true when it took it, or will once mounted. */
      show(s: Subject): boolean {
        const now = machine.state()
        if (now.t === 'mounted') return now.done.show?.(s) ?? false
        if (now.t === 'failed' || now.t === 'closed') return false
        machine.dispatch({ type: 'show', subject: s })
        return true
      },
      visible: (on: boolean) => machine.dispatch({ type: 'visible', on }),
      options: (next: Record<string, unknown>) => machine.dispatch({ type: 'options', options: next }),
      /** What its tab says now, `undefined` while it isn't mounted or says nothing; `{}` when asking it threw. */
      tab: () => {
        const now = machine.state()
        return now.t === 'mounted' ? saidBy(view, () => now.done.tab?.()) : undefined
      },
      /** What it keeps of itself to be found as the viewer left it (`Mounted.kept`); what it was mounted with until it is mounted. */
      kept: (): unknown => {
        const now = machine.state()
        return now.t === 'mounted' ? now.done.kept?.() : now.t === 'closed' || now.t === 'failed' ? undefined : kept
      },
      /** Whether it is mounted and answers `tab()` itself, so `tab` says what the view read rather than nothing yet. */
      tallies: () => {
        const now = machine.state()
        return now.t === 'mounted' && typeof now.done.tab === 'function'
      },
      /** Where it stands: on its way (`importing`, `mounting`), `mounted`, `failed` or `closed`. @since 2.114 */
      stage: (): HostedView['t'] => machine.state().t,
      /** Resolves once it is no longer on its way: mounted, failed or closed, whichever comes first. @since 2.129 */
      settled: (): Promise<void> => onItsWay,
      /** The first terminal its kit opened, as a press of its tab's chord focuses it. */
      terminal: () => [...own][0]?.term(),
      close: () => machine.dispatch({ type: 'close' }),
    }
  }

  /**
   * A region a view asks for: one holding views mounts them by the layout; any other draws what extensions add to it,
   * the renderer's way (`fills`). One `declared` doesn't hold draws nothing: a renderer needs no place for every region
   * a view may ask for (since 2.89).
   */
  function regionIn(host: HTMLElement, id: string, subject: Subject, options: RegionOptions): RegionHandle {
    const region = declared().find((r) => r.id === id)
    if (!region) return { update: () => {}, close: () => {} }
    if (!region.holds.includes('views')) return fills.contributions(host, id, subject, options)
    const byView = options as Record<string, Record<string, unknown>>
    if (region.arity === 'toolbar') return toolbar(host, region, subject, byView)
    if (region.holds.some((h) => h !== 'views')) return beside(host, region, subject, byView)
    if (region.arity === 'all') return stack(host, region, subject, byView)
    if (region.arity !== 'tabs') return one(host, region, subject, byView)
    if (!fills.tabs) throw new Error(`this renderer draws no tabs region: ${id} needs fills.tabs`)
    return fills.tabs(host, id, subject, byView)
  }

  /**
   * A region holding one view on its subject, the one the layout picks among those it offers, picked again on every
   * update and mounted again when the pick changes. What `host` held when the region was asked for is its fallback when
   * it holds an element or text past whitespace: left as it is, at any scale, while no view is offered, set aside whole
   * from the moment one is picked, put back as it was when none is again, and left in the host as the region closes. A
   * view offered that fails says so in its place. Without a fallback, a row with none to draw is hidden, as a row beside
   * contributions is: a pane with none says so.
   */
  function one(host: HTMLElement, region: Region, subject: Subject, options: Record<string, Record<string, unknown>>): RegionHandle {
    host.dataset.region = region.id
    const own = [...host.childNodes]
    const fallback = own.some((n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()))
    /** The host's own nodes back in it, as it drew them, where a view or a line took their place. */
    const restore = () => void (own.some((n) => n.parentNode !== host) && host.replaceChildren(...own))
    let at = subject
    let asked = options
    let seen = true
    /** The view mounted, by id, and its host; `undefined` while none is. */
    let held: { id: string | undefined; hosted: Hosted | undefined } = { id: undefined, hosted: undefined }
    const optionsOf = (next: Record<string, Record<string, unknown>>, id: string) => ({ ...layout()[region.id]?.options?.[id], ...next[id] })
    const pick = () => pickView(board(), offeredIn(views(), region, layout(), deps.kit, at), layout()[region.id]?.order, at)

    const root = () => {
      const el = document.createElement('div')
      el.className = 'view-root'
      host.replaceChildren(el)
      return el
    }

    function none() {
      host.hidden = !fallback && region.scale === 'row'
      if (fallback) return restore()
      const el = root()
      if (!host.hidden) failed(el, region.id, `nothing here draws ${at.key}`)
    }

    function mount() {
      const view = pick()
      held.hosted?.close()
      held = { id: view?.id, hosted: undefined }
      if (!view?.module) return none()
      host.hidden = false
      const el = root()
      const hosted = mountView(view, el, at, { scale: region.scale, options: optionsOf(asked, view.id) })
      if (!seen) hosted.visible(false)
      held = { id: view.id, hosted }
    }

    host.dataset.subject = at.key
    mount()
    return {
      update: (next) => {
        at = next
        host.dataset.subject = next.key
        if (pick()?.id !== held.id) mount()
        else held.hosted?.update(next)
      },
      options: (next) => {
        asked = next as Record<string, Record<string, unknown>>
        if (held.id) held.hosted?.options(optionsOf(asked, held.id))
      },
      show: (s) => held.hosted?.show(s) ?? false,
      visible: (on) => ((seen = on), held.hosted?.visible(on)),
      close: () => (held.hosted?.close(), fallback ? restore() : host.replaceChildren(...own), (host.hidden = false), delete host.dataset.region, delete host.dataset.subject),
    }
  }

  /**
   * A region holding one view beside contributions (`lines.acts`: what acts on picked lines): the view the layout picks
   * among those it offers, then what extensions add, the host hidden while it holds neither.
   */
  function beside(host: HTMLElement, region: Region, subject: Subject, options: Record<string, Record<string, unknown>>): RegionHandle {
    const viewEl = document.createElement('div')
    const acts = document.createElement('div')
    acts.className = 'region-acts'
    host.replaceChildren(viewEl, acts)
    const held = offeredIn(views(), region, layout(), deps.kit, subject).length ? one(viewEl, region, subject, options) : undefined
    const added = fills.contributions(acts, region.id, subject, {})
    const fit = () => void (host.hidden = !held && !acts.childElementCount)
    fit()
    return {
      update: (at) => (held?.update(at), added.update(at), fit()),
      options: (next) => held?.options?.(next),
      show: (s) => held?.show?.(s) ?? false,
      visible: (on) => held?.visible?.(on),
      close: () => (held?.close(), added.close(), host.replaceChildren(), (host.hidden = false)),
    }
  }

  /**
   * Focuses the first element in `el` that takes the focus, now or once the view mounting in it draws one. Returns
   * what stops waiting, for a view that draws none.
   */
  function focusFirst(el: HTMLElement): () => void {
    const first = () => el.querySelector<HTMLElement>(FOCUSABLE)
    const now = first()
    if (now) return (now.focus(), () => {})
    const drawn = new MutationObserver(() => {
      const found = first()
      if (!found) return
      drawn.disconnect()
      found.focus()
    })
    drawn.observe(el, { childList: true, subtree: true })
    return () => drawn.disconnect()
  }

  /**
   * A region of arity `toolbar` a view asks for (`passage.acts`: what acts on picked text): a `<tower-toolbar>` holding
   * a button for every view it offers on its subject, in the layout's `order`, then one for every action it holds, as
   * the layout ranks them. Each button is its glyph, or its label where it names none, the label its tip. A press on
   * an action runs it, as the renderer runs one (`run`), and fires `done` on the host: a toolbar's action acts once,
   * and is let go of as it starts. A press on a view mounts that view in the toolbar's place, until the region closes,
   * and puts the focus on the first thing in it that takes the focus as it is drawn: the press asked for it.
   * The host is hidden while it has nothing to draw.
   */
  function toolbar(host: HTMLElement, region: Region, subject: Subject, options: Record<string, Record<string, unknown>>): RegionHandle {
    host.dataset.region = region.id
    let at = subject
    let seen = true
    let asked = options
    /** The view a press mounted in the toolbar's place, or none while the toolbar shows. */
    let opened: { view: View; hosted: Hosted; unfocus: () => void } | undefined
    const offered = () => ordered(offeredIn(views(), region, layout(), deps.kit, at), layout()[region.id]?.order)
    const actions = () => rankedActions(heldActions(region.holds, addedActions(board(), at)), layout()[region.id]).map((r) => r.action)
    const run = lent.run ?? unlent('run')

    host.innerHTML = toolbarHtml(`On the ${at.kind}`)
    const bar = host.querySelector<HTMLElement & { body: HTMLElement }>('tower-toolbar')!

    /** A button of the toolbar: what it opens or runs (`data-toolbar-view` or `data-toolbar-act`), its glyph or label, its label the tip. */
    const button = (attr: string, label: string, glyph: string | undefined, command: string) => {
      const keys = board().keys
      const hint = keysHint(keys, command)
      const tip = hint ? `${label} (${hint})` : label
      return toolbarButtonHtml(`<button type="button" class="icon-btn" data-owned="attributes" ${attr} aria-label="${esc(label)}" data-tip="${esc(tip)}" aria-keyshortcuts="${esc(keyshortcuts(keys, command))}">${glyph ?? `<small>${esc(label)}</small>`}</button>`)
    }

    const draw = () => {
      if (opened) return
      const shown = offered()
      const acts = actions()
      host.hidden = !shown.length && !acts.length
      morph(
        bar.body,
        [
          ...shown.map((v, i) => {
            const glyph = viewGlyphOf(v)
            const command = region.id === 'passage.acts' && i === 0 ? 'note-passage' : ''
            return button(`data-toolbar-view="${esc(v.id)}"`, v.words.label, glyph && glyphHtml(glyph), command)
          }),
          ...acts.map((a) => {
            const glyph = glyphOf(board(), a)
            return button(`data-toolbar-act="${esc(actionId(a))}"`, actionWords(board(), a).label, glyph && glyphHtml(glyph), '')
          }),
        ].join(''),
      )
    }

    const open = (view: View) => {
      const el = document.createElement('div')
      el.className = 'view-root'
      host.replaceChildren(el)
      host.hidden = false
      const hosted = mountView(view, el, at, { scale: region.scale, options: { ...layout()[region.id]?.options?.[view.id], ...asked[view.id] } })
      if (!seen) hosted.visible(false)
      opened = { view, hosted, unfocus: focusFirst(el) }
    }

    const act = (action: Added<Action>) => {
      if (isCommand(action)) void run(actionId(action), at)
      else void runVerb(action)
      host.dispatchEvent(new Event('done', { bubbles: true }))
    }

    if (region.id === 'passage.acts') {
      const note = (press: KeyPress & { repeat: boolean }, editable: boolean) => {
        if (frameCommandOf(board().keys, press, editable ? 'field' : 'page') !== 'note-passage') return false
        const first = offered()[0]
        if (!first) return false
        if (!press.repeat) open(first)
        return true
      }
      bar.addEventListener('keydown', (e) => {
        if (!e.defaultPrevented && note(e, false)) e.preventDefault()
      })
      bar.addEventListener('passage-key', (e) => {
        const { press, editable } = (e as CustomEvent<PassageKey>).detail
        if (note(press, editable)) return e.preventDefault()
        if (!editable && press.key === 'Tab' && !press.shiftKey && !press.altKey && !press.metaKey && !press.ctrlKey) {
          e.preventDefault()
          bar.focus()
        }
      })
    }

    bar.addEventListener('click', (e) => {
      const pressed = (e.target as Element).closest<HTMLElement>('[data-toolbar-view], [data-toolbar-act]')
      if (!pressed) return
      const viewId = pressed.dataset.toolbarView
      if (viewId !== undefined) {
        const view = offered().find((v) => v.id === viewId)
        if (!view) throw new Error(`${viewId} is no longer offered on ${at.key}`)
        return open(view)
      }
      const action = actions().find((a) => actionId(a) === pressed.dataset.toolbarAct)
      if (!action) throw new Error(`${pressed.dataset.toolbarAct} is no longer offered on ${at.key}`)
      act(action)
    })

    host.dataset.subject = at.key
    draw()
    return {
      update: (next) => {
        at = next
        host.dataset.subject = next.key
        if (opened) opened.hosted.update(next)
        else draw()
      },
      options: (next) => {
        asked = next as Record<string, Record<string, unknown>>
        if (opened) opened.hosted.options({ ...layout()[region.id]?.options?.[opened.view.id], ...asked[opened.view.id] })
      },
      show: (s) => opened?.hosted.show(s) ?? false,
      visible: (on) => ((seen = on), opened?.hosted.visible(on)),
      close: () => (opened?.unfocus(), opened?.hosted.close(), host.replaceChildren(), (host.hidden = false), delete host.dataset.region, delete host.dataset.subject),
    }
  }

  /**
   * A region of arity `all` a view asks for (`settings.alerts` in `tower/settings`): every view it offers on its subject,
   * each mounted in an element of its own, in the layout's `order`, the rest after in their own. Each update offers them
   * again: a view no longer offered is closed, a newly offered one mounted in its place, the rest updated.
   */
  function stack(host: HTMLElement, region: Region, subject: Subject, options: Record<string, Record<string, unknown>>): RegionHandle {
    host.dataset.region = region.id
    let at = subject
    let asked = options
    let seen = true
    const held = new Map<string, { el: HTMLElement; hosted: Hosted }>()
    const optionsOf = (id: string) => ({ ...layout()[region.id]?.options?.[id], ...asked[id] })
    const offered = () => ordered(offeredIn(views(), region, layout(), deps.kit, at), layout()[region.id]?.order).filter((v) => v.module)

    function place() {
      const now = offered()
      for (const [id, { hosted }] of held) if (!now.some((v) => v.id === id)) (hosted.close(), held.delete(id))
      const els = now.map((view) => {
        const kept = held.get(view.id)
        if (kept) return (kept.hosted.update(at), kept.el)
        const el = document.createElement('div')
        el.className = 'view-root'
        const hosted = mountView(view, el, at, { scale: region.scale, options: optionsOf(view.id) })
        if (!seen) hosted.visible(false)
        held.set(view.id, { el, hosted })
        return el
      })
      els.forEach((el, i) => host.children[i] !== el && host.insertBefore(el, host.children[i] ?? null))
    }

    host.dataset.subject = at.key
    place()
    return {
      update: (next) => {
        at = next
        host.dataset.subject = next.key
        place()
      },
      options: (next) => {
        asked = next as Record<string, Record<string, unknown>>
        for (const [id, { hosted }] of held) hosted.options(optionsOf(id))
      },
      show: (s) => [...held.values()].some(({ hosted }) => hosted.show(s)),
      visible: (on) => ((seen = on), held.forEach(({ hosted }) => hosted.visible(on))),
      close: () => (held.forEach(({ hosted }) => hosted.close()), held.clear(), host.replaceChildren(), delete host.dataset.region, delete host.dataset.subject),
    }
  }

  /**
   * The region `id` drawn inside html the renderer draws again and again with `morph`, once for each of many subjects
   * (`limits.foot`, under each command's limits). `slotHtml` goes where a subject's region goes: an owned slot, which a
   * morph leaves whole, or nothing while the region offers no view there. `place` then mounts each subject's region in the
   * slot the html holds for it, updates those already there, and closes those whose slot is gone.
   * @since 2.84
   */
  function slots(id: string) {
    const held = new Map<string, { el: HTMLElement; region: RegionHandle }>()
    const slotId = (subject: Subject) => domId(id.replaceAll('.', '-'), subject.key)
    const offers = (subject: Subject) => {
      const region = declared().find((r) => r.id === id)
      return region !== undefined && offeredIn(views(), region, layout(), deps.kit, subject).length > 0
    }

    const mount = (subject: Subject) => {
      const el = document.createElement('div')
      const made = { el, region: regionIn(el, id, subject, {}) }
      held.set(subject.key, made)
      return made
    }

    return {
      slotHtml: (subject: Subject) => (offers(subject) ? `<div id="${esc(slotId(subject))}" data-owned data-slot-of="${esc(id)}"></div>` : ''),
      place(root: HTMLElement, subjects: Subject[]) {
        const placed = subjects.flatMap((subject) => {
          const slot = root.querySelector(`[id="${CSS.escape(slotId(subject))}"]`)
          if (!slot) return []
          const was = held.get(subject.key)
          was?.region.update(subject)
          const { el } = was ?? mount(subject)
          if (el.parentElement !== slot) slot.replaceChildren(el)
          return [subject.key]
        })
        for (const [key, { region }] of held) if (!placed.includes(key)) (region.close(), held.delete(key))
      },
    }
  }

  return {
    mountView,
    region: regionIn,
    slots,
    moduleOf,
    tabWords,
    /** A view's module, when it has arrived. */
    loaded: (view: View) => modules.get(urlOf(view)),
    failed,
    /**
     * Resolves once no view it mounted is on its way: each mounted, failed or closed, those mounted inside a view's
     * regions on its way included. A view mounted after it resolved is waited on by the next call. @since 2.208
     */
    settled: async (): Promise<void> => {
      while (arriving.size) await Promise.all(arriving)
    },
    /**
     * `fn` told as each module arrives, and (since 2.88) as one that `tabWords` asked for breaks importing: for what
     * waits on one. Each listener is kept until the function it answers with is called (since 2.88; before, the last
     * given replaced the others).
     */
    onArrival: (fn: () => void): (() => void) => (arrivals.add(fn), () => void arrivals.delete(fn)),
  }
}
