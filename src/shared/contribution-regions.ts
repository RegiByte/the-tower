import type { Board, Card } from '../bridge/board.ts'
import { actionId, actionWords, addedActions, badgeHtml, badgeHtmlWith, exemptionsOf, headRanked, heldActions, isCommand, isFresh, lineId, offeredIds, optedBadges, rankedActions, rankedBadges, rankedLines, type HeadItem, type Ranked } from './adds.ts'
import { addedButtonHtml, addedIconButtonHtml, heldIn } from './action-region.ts'
import { domId } from './dom-id.ts'
import { subjectButtonHtml } from './elements.ts'
import type { Action, Added, AddedLine, Badge } from './extensions.ts'
import { fill } from './fill.ts'
import { gapBeside, isCut, lineWidth, roomOf } from './fit.ts'
import { esc, plural } from './format.ts'
import { morphPanel } from './panel-kit.ts'
import { drawnEntry, isOnScreen, overflowOf, type Layout, type Overflow, type Region } from './regions.ts'
import { subjectMenu as menuOf, type MenuLine, type SubjectMenu } from './subject-menu.ts'
import { placedKey, type AsideLine, type Beside, type Pinning } from './subject-menus.ts'
import type { Subject } from './subjects.ts'
import type { RegionHandle } from './views.ts'

/** The rules for a contributions fill and its overflow menu. @since 2.184 */
export const contributionsCss = `
.region-keep { display: contents; }
[data-region] .added.fresh { position: relative; }
[data-region] .added.fresh::after { content: ''; position: absolute; top: -3px; right: -3px; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--panel); }
[data-tucked] { display: none !important; }
.region-items { display: contents; }
.region-more { display: inline-flex; align-items: center; gap: var(--sp-xs); }
.region-more[hidden] { display: none; }
.region-more .n { min-width: 2ch; color: var(--muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
.region-more::before { content: ''; width: 7px; height: 7px; border-radius: 50%; }
.region-more[data-dot]::before { background: var(--accent); }
.region-more[data-dot="severe"]::before { background: var(--broken); }
`

/**
 * Draws a region's ranked items in the `count` form: the pinned and the first `k` of the rest, in rank, and the others
 * counted. Pinned items are not counted against `k`, `k` of `0` draws the pinned alone, and nothing left out is "+0".
 * `what` names the items (`noun`) and says each in words (`say`), so the ones left out can be listed; `pinned` says
 * which ones the layout pins. A region holding several kinds of item draws each through its own call and shows the
 * results together with `moreOf`.
 * @since 2.184
 */
export const drawCount = <T>(items: T[], k: number, what: { noun: string; say: (item: T) => string; pinned: (item: T) => boolean }) => {
  const room = items.filter((item) => !what.pinned(item)).slice(0, k)
  const drawn = items.filter((item) => what.pinned(item) || room.includes(item))
  const left = items.filter((item) => !drawn.includes(item))
  return { drawn, left: left.length, rest: left.length ? `${plural(left.length, what.noun)}: ${left.map(what.say).join(', ')}` : '' }
}

/** One badge of a region that tucks what doesn't fit: `data-tucked` while it is behind ⋯. */
const tuckableBadgeHtml = (b: Added<Badge>, tucked: boolean) => badgeHtmlWith(b, tucked ? ' data-tucked' : '')
/**
 * One action as a region of contributions draws it, on the subject of key `key`: its id `domId(<place>/act, <key>/<item>)`,
 * `place` where the region is drawn (`v7/card.head`, `card.row`) and `item` its action id numbered among those of the same
 * id (`reviews/hire#0`); `fresh`, a dot and the description "new", while it is new to the viewer; `data-tucked` while it
 * is behind ⋯. `icons`: drawn as its glyph alone, its label when it names none (`addedIconButtonHtml`), where the view
 * marked the slot holding its actions `data-draw="icons"`, as a toolbar does; else as its label.
 */
const regionActionHtml = (board: Board, place: string, item: string, key: string, action: Added<Action>, state: { fresh: boolean, tucked: boolean, icons: boolean }) =>
  (state.icons ? addedIconButtonHtml : addedButtonHtml)(board, key, action, state.fresh ? ' fresh' : '', ` id="${esc(domId(`${place}/act`, `${key}/${item}`))}"${state.fresh ? ' aria-description="new"' : ''}${state.tucked ? ' data-tucked' : ''}`)

/** The first of `all` of each id. */
const firstOfEach = <T>(all: T[], idOf: (item: T) => string) => all.filter((item, n) => all.findIndex((other) => idOf(other) === idOf(item)) === n)

/** The lines a worker's row or head can pin, one per contributing capability. @since 2.184 */
export const pinsForLines = (lines: AddedLine[]) => firstOfEach(lines, lineId).map((l) => ({ pin: lineId(l), label: `${l.text} · ${l.cap}` }))

/** Every line of a subject's menu, its submenus' included. */
const menuLines = (m: SubjectMenu): MenuLine[] => m.groups.flatMap((g) => g.lines.flatMap((l) => ('lines' in l ? l.lines : [l])))

/** A badge as a menu says it: its label, its hint beside it. */
const badgeLabel = (b: Added<Badge>) => (b.hint ? `${b.label} (${b.hint})` : b.label)

type RegionParts = { badges: (tucked: (key: string) => boolean) => string, lines: AddedLine[], actions: (tucked: (key: string) => boolean) => string }

/** What a region draws among its badges and never tucks, marked so: a worker's Dismiss and its exemptions. */
const keptHtml = (dismiss: string, exemptions: Added<Badge>[]) => (dismiss || exemptions.length ? `<span class="region-keep" data-keep>${dismiss}${exemptions.map(badgeHtml).join('')}</span>` : '')

/** An extension's line on a worker. */
const lineHtml = (line: AddedLine) => `<span class="adds-line" data-tip="${esc(line.text)}">${esc(line.text)}</span>`

/** Whether `el` can be seen now, or the nearest element holding it that has a box can: a `display: contents` slot has none. @since 2.184 */
export const isDrawn = (el: Element): boolean => (getComputedStyle(el).display === 'contents' && el.parentElement ? isDrawn(el.parentElement) : el.checkVisibility({ visibilityProperty: true }))

/**
 * A region of contributions as each frame reads it: `prepare` writes what must be drawn before it is measured, `read`
 * reads it and answers the write that follows, which answers the actions new to the viewer it drew in place while the
 * window has focus; `remeasure` forgets what it measured, its room or the type having changed, and reads it next frame. @since 2.184
 */
export type PlacedRegion = { prepare(): void, read(): (focused: boolean) => string[], remeasure(): void }

/**
 * The region of the page's own buttons that names a view's own controls (`data-tuck`) where the region `id` is drawn:
 * a worker's Resume, Let go, Send home and details, kept on screen or in the menu only apart from what extensions add.
 */
const OWN_BUTTONS = { 'card.head': 'card.head-verbs' }

/** The px a region must have to spare before it draws one more item in place, so a region at its edge doesn't flicker. @since 2.184 */
export const FIT_MARGIN = 24

/** A subject by the name the page shows it by: a worker's callsign. */
const subjectName = (s: Subject) => (s.kind === 'card' ? (s.value as Card).callsign : s.key)

/** Whether a badge is one that asks for attention. */
const isSevere = (b: Added<Badge>) => b.tone === 'broken' || b.tone === 'needs'

/** `label` with its first letter up, as a menu lists it. */
const capitalized = (label: string) => label.replace(/^./, (l) => l.toUpperCase())

/**
 * A form a region of contributions is drawn in (decision `region-overflow`): `actionsAt`, where its action buttons are;
 * `paint`, each hold's html morphed into its place (`morphPanel`), only where it changed, what is fresh and what is
 * tucked drawn in it; the frame's `prepare` and `read`, as for a `PlacedRegion`, `read`'s write answering the action
 * buttons drawn in place; `remeasure`; `close`, the form undone.
 */
type RegionForm = { name: Overflow, actionsAt: HTMLElement, paint(parts: RegionParts): void, prepare(): void, read(): () => HTMLElement[], remeasure(): void, close(): void }


/** What the renderer supplies to draw and run contributions. @since 2.184 */
export type ContributionsDeps = {
  board: () => Board
  layout: () => Layout
  declared: () => Region[]
  seenAmong: (offered: string[]) => string[]
  markSeen: (ids: string[]) => void
  dismissHtml: (key: string) => string
  pinChecks: (id: string, items: {pin: string; label: string}[]) => {pin: string; label: string; checked: boolean; by?: string}[]
  screensOf: (ids: string[]) => Pinning['screens']
  runAddedAt: (el: HTMLElement, added: { subject: string; action: Added<Action> }) => void
}

/**
 * Create one contributions fill per renderer. Pass `contributions` as `fills.contributions` to the view host
 * and include `componentsLayer(contributionsCss)` in the page. Call `beside(place, menu)` to add the region's
 * groups and pins to its subject menu. In `runAddedAt`, resolve a key absent from the board with
 * `viewerSubjectAt(el, key)`: only the region knows viewer subjects such as picked lines.
 * Call `refocus` on window focus and `remeasure` when fonts or the theme change. For a permanent row of the
 * renderer's own, `watch(row, placed)` registers its resize observer and includes it in those updates.
 * Call `readNext(placed)` after drawing it to share the next measurement frame with all mounts. @since 2.184
 */
export function contributionRegions({ board, layout, declared, seenAmong, markSeen, dismissHtml, pinChecks, screensOf, runAddedAt }: ContributionsDeps) {
  const besides = new Map<string, (menu: SubjectMenu) => Beside>()
  /** The regions of contributions mounted now. */
  const placedRegions: Set<PlacedRegion> = new Set()
  /** The regions drawn since the last frame. */
  const unread: Set<PlacedRegion> = new Set()
  let reading = 0

  /** Reads `region` in the next frame, with every other region drawn meanwhile. */
  const readNext = (region: PlacedRegion) => {
    unread.add(region)
    reading ||= requestAnimationFrame(readAll)
  }

  /**
   * One frame's pass over the regions drawn since the last: every region prepared, then read, then written, so many
   * regions cost two layouts at most. An action new to the viewer that a region draws in place while the window has focus
   * is seen (decision `region-overflow`).
   */
  function readAll() {
    reading = 0
    const regions = [...unread]
    unread.clear()
    regions.forEach((r) => r.prepare())
    const writes = regions.map((r) => r.read())
    const focused = document.hasFocus()
    markSeen(writes.flatMap((write) => write(focused)))
  }

  /** The inline size each measured row was last seen at, so its own height changing as it tucks is no reason to fit again. */
  const widthSeen: WeakMap<Element, number> = new WeakMap()
  /** The region each measured row is the row of. */
  const rowOf: WeakMap<Element, PlacedRegion> = new WeakMap()
  /** A region measured by its row's width fits again in the next frame once that width changes: the room it has did. */
  const resized = new ResizeObserver((entries) => {
    for (const { target, contentBoxSize } of entries) {
      const width = contentBoxSize[0].inlineSize
      if (widthSeen.get(target) === width) continue
      widthSeen.set(target, width)
      rowOf.get(target)?.remeasure()
    }
  })

  /**
   * One of the page's regions inside a view that holds what extensions add, on `subject`: drawn the page's way, its
   * badges, lines and actions as its holds say, each in the element marked to hold it (`data-holds="badges"`, `lines`,
   * `actions`) when `el` has one, else together in `el`; their presses run by the page's own clicks. Its badges come by
   * severity and its actions and lines in the layout's order (`rankedBadges`, `rankedActions`, `rankedLines`), less the
   * commands its options `omit` (`<cap>/<name>`). A worker's head holds the page's own Dismiss beside its badges, with
   * its exemptions, both kept (`data-keep`). An action new to the viewer carries a dot; once it has been drawn in place in
   * a focused window it is seen, and the region keeps its dot until its view is hidden or it closes. It is drawn in the
   * form its layout picks among those the region offers: `wrap` (`drawWrap`), else `menu` (`drawMenu`).
   */
  function kitRegion(el: HTMLElement, id: string, subject: Subject, options: { omit?: string[] }): RegionHandle {
    let at = subject
    let omit = options.omit ?? []
    const declaredRegion = () => declared().find((r) => r.id === id)
    /** Whether the view's own controls here (`data-tuck`) are on screen: the region naming them, where there is one (`OWN_BUTTONS`). */
    const ownOnScreen = () => !(id in OWN_BUTTONS) || isOnScreen(layout()[OWN_BUTTONS[(id as keyof typeof OWN_BUTTONS)]])
    const holds = declaredRegion()?.holds ?? []
    const slots = { badges: heldIn(el, 'badges'), lines: heldIn(el, 'lines'), actions: heldIn(el, 'actions') }
    /** Where the region is drawn, its actions' ids' place: inside a mounted view, its mount's scope first (`data-scope`), since a view can be mounted twice at once. */
    const scope = (el.closest('[data-scope]') as HTMLElement | null)?.dataset.scope
    const place = scope ? `${scope}/${id}` : id
    const marked = Object.values(slots).filter((s) => s !== undefined)
    /** Whether the view draws the actions here as icons: the slot holding them marked `data-draw="icons"`. */
    const icons = slots.actions?.dataset.draw === 'icons'
    /** The actions as the last draw ranked them, one button each in the form's `actionsAt`. */
    let ranked: Ranked[] = []
    /** The badges as the last draw ranked them. */
    let badges: Added<Badge>[] = []
    /** The actions this region drew with a dot that the viewer has seen since: their dot stays until the region is hidden. */
    const dotted: Set<string> = new Set()
    const mark = (at: HTMLElement, s: Subject) => ((at.dataset.region = id), (at.dataset.subject = s.key), regionSubjects.set(at, s))
    /** The actions the region draws on `s`: those its holds take, as `landing` places them, less what its options omit. */
    const shownActions = (s: Subject) => heldActions(holds, addedActions(board(), s)).filter((a) => !(isCommand(a) && omit.includes(`${a.cap}/${a.command}`)))
    /** The form the layout picks: the region's default when the viewer's pick is one it no longer offers, `wrap` where it offers none. */
    const formName = (): Overflow => {
      const r = declaredRegion()
      return r?.overflows?.length ? overflowOf((r as Region & { overflows: Overflow[] }), layout()[id]) : 'wrap'
    }
    /** The buttons of the ranked actions, in their order. */
    const actionEls = () => ([...form.actionsAt.querySelectorAll(':scope > [data-added]')] as HTMLElement[])
    /** Whether the action ranked `r` carries the dot. */
    const dotOn = (r: Ranked, offered: readonly string[], had: readonly string[]) => dotted.has(r.id) || isFresh(offered, had, r.id)
    /** Each ranked action by its id, numbered among the actions of the same id: `reviews/hire#0`. */
    const actionItems = () => {
      const seen = new Map<string, number>()
      return ranked.map((r) => {
        const n = seen.get(r.id) ?? 0
        seen.set(r.id, n + 1)
        return `${r.id}#${n}`
      })
    }
    /** Each ranked action's key in the menu. */
    const actionKeys = () => actionItems().map((item) => `${at.key} ${item}`)
    /** The key in the menu of the badge ranked `n`th. */
    const badgeKey = (n: number) => `${at.key} badge:${n}`
    /** What the last draw drew: the region's kept html (Dismiss and the exemptions), then its badges, lines and actions as ranked. */
    let kept = ''
    let parts: RegionParts = { badges: () => '', lines: [], actions: () => '' }
    /** The parts as drawn now, each action with its dot while it is new to the viewer or the region keeps it. */
    const partsNow = (lines: AddedLine[]): RegionParts => ({
      badges: (tucked) => kept + badges.map((b, n) => tuckableBadgeHtml(b, tucked(badgeKey(n)))).join(''),
      lines,
      actions: (tucked) => {
        const offered = offeredIds(board())
        const had = seenAmong(offered)
        const items = actionItems()
        return ranked.map((r, n) => regionActionHtml(board(), place, items[n], at.key, r.action, { fresh: dotOn(r, offered, had), tucked: tucked(`${at.key} ${items[n]}`), icons })).join('')
      },
    })
    const hide = () => (dotted.clear(), form.paint(parts))
    /** Each hold's html written in its place: `into` names the element a slot's html goes in. */
    const paintParts = (into: (html: string, slot: HTMLElement, name: string) => void, parts: { badges: string, lines: string, actions: string }) => {
      if (!marked.length) return into(`${parts.badges}${parts.actions}`, el, 'actions')
      for (const [name, slot] of Object.entries(slots)) if (slot) into(parts[(name as keyof typeof parts)], slot, name)
    }

    /** The `wrap` form: every item drawn in place, the region growing as they wrap. */
    function drawWrap(): RegionForm {
      const none = () => false
      return {
        name: 'wrap',
        actionsAt: slots.actions ?? el,
        paint: (parts) => paintParts((html, slot) => morphPanel(slot, html), { badges: parts.badges(none), lines: parts.lines.map(lineHtml).join(''), actions: parts.actions(none) }),
        prepare: () => {},
        read: () => {
          const shown = actionEls().filter((b) => b.checkVisibility({ visibilityProperty: true }))
          return () => shown
        },
        remeasure: () => {},
        close: () => {},
      }
    }
    /**
     * The `menu` form: the ranked items that fit drawn in place on one row, the rest tucked behind ⋯, which opens the
     * subject's menu (`subjectMenus`): what it offers already lists every verb and action on the subject, and the region
     * adds, from its place (`placedKey`, `besides`), what only it held: the actions new to the viewer as the menu opened,
     * under New, this once; the view's tucked controls the menu doesn't list by name; the tucked badges, the lines past
     * the budget and the text the view lets go, said, not picked; and "Pin to the head", what can be pinned in the region.
     * ⋯ is drawn whenever the region holds an action or a line to pin, tucked or not, so its pins are always reachable and
     * ⋯ keeps its place, and whenever something is tucked; its width is then taken from the room before the fill, and it
     * shows a count only of what it hides. The row is the one the region's badges and actions share; everything on it the
     * region didn't draw is protected, and so is what it draws marked `data-keep`. The view's own controls marked
     * `data-tuck` rank ahead of every contribution, the highest rank first, so they leave last. Each item's width is read
     * while it is drawn and remembered while tucked; the region forgets them all when its room or the type changes, draws
     * everything once more and measures it again.
     */
    function drawMenu(): RegionForm {
      const host = slots.actions ?? el
      const items = document.createElement('span')
      items.className = 'region-items'
      const more = document.createElement('span')
      more.className = 'region-more'
      more.hidden = true
      more.innerHTML = `${subjectButtonHtml(place, at.key, `More on ${subjectName(at)}`)}<span class="n" aria-hidden="true"></span>`
      const button = (more.querySelector('tower-menu-button') as HTMLElement)
      button.setAttribute('payload', placedKey(at.key, place))
      const count = (more.querySelector('.n') as HTMLElement)
      host.replaceChildren(items, more)
      /** The last fit's fill order and what it tucked, the text it found cut, and the lines past the budget. */
      let tuckedNow: ReturnType<typeof fillOrder> = []
      let textsNow: string[] = []
      let linesLeft: AddedLine[] = []
      /** Whether the region holds anything to pin: ⋯ is drawn while it does, in a place that doesn't move. */
      let holding = false
      besides.set(place, (m) => beside(m))
      const held = [slots.badges, slots.actions].filter((s) => s !== undefined)
      /** The row the region's items share: the nearest element holding both its badges and its actions, else the region. */
      let row = held[0]?.parentElement ?? el
      while (row !== el && !held.every((s) => row.contains(s))) row = (row.parentElement as HTMLElement)
      /** Each item's width on the row, its gap beside it included, read while it was drawn. */
      let widths: WeakMap<Element, number> = new WeakMap()
      let stale = true
      /** How many items the last fit drew in place, and of which list. */
      let was = 0
      let sig = ''
      rowOf.set(row, placed)
      resized.observe(row)
      /** ⋯ is busy while something tucked is. */
      const showBusy = () => {
        if (el.querySelector('[data-tucked][aria-busy="true"]')) more.setAttribute('aria-busy', 'true')
        else more.removeAttribute('aria-busy')
      }
      /** A control busy or done: ⋯ says so at once. A control marked busy again while it already is changes nothing. */
      const busy = new MutationObserver((records) => {
        if (records.every((r) => r.target === more || r.oldValue === (r.target as Element).getAttribute('aria-busy'))) return
        showBusy()
      })
      busy.observe(el, { subtree: true, attributeFilter: ['aria-busy'], attributeOldValue: true })
      const badgesAt = () => slots.badges ?? items
      /** The view's controls the region may tuck, the highest rank first. */
      const tuckable = () => ([...row.querySelectorAll('[data-tuck]')] as HTMLElement[]).sort((a, b) => Number(b.dataset.tuck) - Number(a.dataset.tuck))
      /**
       * What the region fills the row with, in rank order: the view's tuckable controls, then the badges and actions in
       * the head's order (`headRanked`), each with its element and the key it is known by while tucked.
       */
      const fillOrder = (): ({ el: HTMLElement, key: string } & ({ t: 'core' } | HeadItem))[] => {
        const actionButtons = actionEls()
        const badgeEls = ([...badgesAt().children].filter((c) => !c.matches('[data-keep], [data-added]')) as HTMLElement[])
        const keys = actionKeys()
        return [
          ...tuckable().map((c) => ({ t: 'core' as const, el: c, key: `${at.key} tuck:${c.dataset.tuck}` })),
          ...headRanked(badges, ranked).map((item) =>
            item.t === 'badge'
              ? { ...item, el: badgeEls[badges.indexOf(item.badge)], key: badgeKey(badges.indexOf(item.badge)) }
              : { ...item, el: actionButtons[ranked.indexOf(item.ranked)], key: keys[ranked.indexOf(item.ranked)] },
          ),
        ]
      }
      /**
       * The items the layout's budgets let be drawn in place, in rank order: the view's controls while the viewer keeps
       * them on screen and the pinned actions always, then at most `badges` badges and `actions` actions; `0` leaves only
       * the pinned, as the menu only does (`drawnEntry`, decision `region-overflow`).
       */
      const budgeted = (order: ReturnType<typeof fillOrder>) => {
        const entry = drawnEntry(layout()[id])
        const drawn = { badge: 0, action: 0 }
        return order.filter((i) => {
          if (i.t === 'core') return ownOnScreen()
          if (i.t === 'action' && i.ranked.pinned) return true
          const budget = i.t === 'badge' ? entry?.badges : entry?.actions
          return budget === undefined || drawn[i.t]++ < budget
        })
      }
      /**
       * What the region adds to its subject's menu as it opens from its ⋯: the tucked actions new to the viewer, seen as
       * they are listed, under New; the view's tucked controls under the subject's name, pressing the original, less those
       * the menu lists by the same name, the dangerous last; then what is tucked that can't be pressed; and its pins.
       */
      const beside = (m: SubjectMenu): Beside => {
        const offered = offeredIds(board())
        const had = seenAmong(offered)
        const news = tuckedNow.flatMap((i) => (i.t === 'action' && isFresh(offered, had, i.ranked.id) ? [i.ranked] : []))
        markSeen(news.map((r) => r.id))
        const listed = new Set(menuLines(m).map((l) => l.label.toLowerCase()))
        const core = tuckedNow
          .flatMap((t) => (t.t === 'core' ? [t.el] : []))
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
          .filter((c) => !listed.has((c.getAttribute('aria-label') ?? c.textContent ?? '').trim().toLowerCase()))
          .sort((a, b) => Number(a.classList.contains('danger')) - Number(b.classList.contains('danger')))
        const actionLine = (r: Ranked): AsideLine => ({ label: actionWords(board(), r.action).label, destructive: actionWords(board(), r.action).destructive, run: () => void runAddedAt(button, { subject: at.key, action: r.action }), pin: r.id })
        const proxy = (c: HTMLElement): AsideLine => ({ label: capitalized(c.getAttribute('aria-label') ?? c.textContent ?? ''), destructive: c.classList.contains('danger'), ...(c.getAttribute('aria-disabled') !== 'true' && { run: () => c.click() }) })
        const said = [
          ...tuckedNow.flatMap((t) => (t.t === 'badge' ? [badgeLabel(t.badge)] : [])),
          ...linesLeft.map((l) => l.text),
          ...textsNow,
        ].map((label) => ({ label }))
        return {
          first: [
            ...(news.length ? [{ label: 'New', lines: news.map(actionLine) }] : []),
            ...(core.length + said.length ? [{ label: `On ${subjectName(at)}'s head`, lines: [...core.map(proxy), ...said] }] : []),
          ],
          omit: (line) => {
            const does = line.does
            return does.t === 'added' && news.some((r) => r.id === actionId(does.action))
          },
          pinning: headPinning(),
        }
      }
      /**
       * What can be pinned in the region: every action drawn, one per id, from a pin on its row of the menu; under Lines
       * each extension's lines, one per capability, named by the line's text with its extension beside it, so a line
       * never reads as that extension's action. The region's own buttons are drawn already and have no pin.
       */
      const headPinning = (): Pinning => {
        const lines = holds.includes('lines') && at.kind === 'card' ? rankedLines(board(), (at.value as Card).id, undefined) : []
        const drawn = new Set(ranked.map((r) => r.id))
        const actionPins = firstOfEach(shownActions(at).filter((a) => drawn.has(actionId(a))), actionId).map((a) => ({ pin: actionId(a), label: actionWords(board(), a).label }))
        const linePins = pinsForLines(lines)
        return {
          region: id,
          label: 'Pin to the head',
          groups: linePins.length ? [{ label: 'Lines', pins: pinChecks(id, linePins) }] : [],
          rows: { to: 'the head', pins: pinChecks(id, actionPins).map(({ pin, checked, by }) => ({ pin, checked, ...(by && { by }) })) },
          screens: screensOf([id, ...(id in OWN_BUTTONS ? [OWN_BUTTONS[(id as keyof typeof OWN_BUTTONS)]] : [])]),
        }
      }
      /** ⋯ for what `tucked` holds: its name says how much, its count what it hides, its dot what is severe or new. */
      const summarize = (tucked: ReturnType<typeof fillOrder>) => {
        const offered = offeredIds(board())
        const had = seenAmong(offered)
        const actionCount = tucked.filter((t) => t.t !== 'badge').length
        const tuckedBadges = tucked.flatMap((t) => (t.t === 'badge' ? [t.badge] : []))
        const severe = tuckedBadges.filter(isSevere).length
        const said = [
          actionCount ? plural(actionCount, 'action') : '',
          tuckedBadges.length ? plural(tuckedBadges.length, 'badge') : '',
          linesLeft.length ? plural(linesLeft.length, 'line') : '',
          severe ? `${severe} ${severe === 1 ? 'needs' : 'need'} attention` : '',
        ].filter(Boolean)
        const label = `More on ${subjectName(at)}${said.length ? `: ${said.join(', ')}` : ''}`
        button.setAttribute('label', label)
        button.setAttribute('payload', placedKey(at.key, place))
        more.dataset.tip = label
        count.textContent = tucked.length + linesLeft.length ? String(tucked.length + linesLeft.length) : ''
        const fresh = tucked.some((t) => t.t === 'action' && dotOn(t.ranked, offered, had))
        if (severe || fresh) more.dataset.dot = severe ? 'severe' : 'new'
        else delete more.dataset.dot
        showBusy()
      }
      return {
        name: 'menu',
        actionsAt: items,
        paint: (parts) => {
          const pins = layout()[id]?.pinned ?? []
          const budget = drawnEntry(layout()[id])?.lines ?? parts.lines.length
          const { drawn } = drawCount(parts.lines, budget, { noun: 'line', say: (l) => l.text, pinned: (l) => pins.includes(lineId(l)) })
          linesLeft = parts.lines.filter((l) => !drawn.includes(l))
          holding = parts.lines.length > 0 || ranked.length > 0
          const tucked = new Set(tuckedNow.map((i) => i.key))
          const isTucked = (key: string) => tucked.has(key)
          paintParts((html, slot, name) => morphPanel(name === 'actions' ? items : slot, html), { badges: parts.badges(isTucked), lines: drawn.map(lineHtml).join(''), actions: parts.actions(isTucked) })
        },
        prepare: () => {
          if (!stale) return
          for (const t of row.querySelectorAll('[data-tucked]')) t.removeAttribute('data-tucked')
          more.hidden = false
        },
        read: () => {
          const order = fillOrder()
          const allowed = budgeted(order)
          for (const item of order) if (!item.el.hasAttribute('data-tucked')) widths.set(item.el, lineWidth(item.el) + gapBeside(item.el))
          if (!more.hidden) widths.set(more, lineWidth(more) + gapBeside(more))
          const drawn = new Set((order.map((i) => i.el) as Element[]))
          const kept = lineWidth(row, (e) => drawn.has(e) || e === more)
          const room = roomOf(row) - kept - 1
          const texts = ([...el.querySelectorAll('[data-tuck-text]')] as HTMLElement[]).filter(isCut).map((t) => (t.textContent ?? '').trim())
          stale = false
          return () => {
            const keys = allowed.map((i) => i.key).join('\n')
            if (keys !== sig) was = allowed.length
            const always = holding || texts.length > 0
            const menuWidth = (widths.get(more) as number)
            const fits = fill(allowed.map((i) => (widths.get(i.el) as number)), always ? room - menuWidth : room, always ? 0 : menuWidth, was, FIT_MARGIN)
            was = fits
            sig = keys
            const inPlace = new Set(allowed.slice(0, fits))
            const tucked = order.filter((i) => !inPlace.has(i))
            const focused = document.activeElement
            order.forEach((item) => item.el.toggleAttribute('data-tucked', !inPlace.has(item)))
            more.hidden = !tucked.length && !always
            if (focused && tucked.some((i) => i.el.contains(focused))) button.querySelector('button')?.focus({ preventScroll: true })
            tuckedNow = tucked
            textsNow = texts
            summarize(tucked)
            return [...inPlace].flatMap((i) => (i.t === 'action' ? [i.el] : []))
          }
        },
        remeasure: () => ((widths = new WeakMap()), (stale = true)),
        close: () => {
          besides.delete(place)
          resized.unobserve(row)
          rowOf.delete(row)
          widthSeen.delete(row)
          busy.disconnect()
          for (const t of row.querySelectorAll('[data-tucked]')) t.removeAttribute('data-tucked')
          host.replaceChildren()
        },
      }
    }

    const placed: PlacedRegion = {
      prepare: () => form.prepare(),
      read: () => {
        if (!isDrawn(el)) return () => (hide(), [])
        const placing = form.read()
        return (focused) => {
          const shown = placing()
          if (!focused) return []
          const offered = offeredIds(board())
          const had = seenAmong(offered)
          const buttons = actionEls()
          const seen = shown.flatMap((b) => {
            const r = ranked[buttons.indexOf(b)]
            return r && isFresh(offered, had, r.id) ? [r.id] : []
          })
          seen.forEach((i) => dotted.add(i))
          return seen
        }
      },
      remeasure: () => (form.remeasure(), readNext(placed)),
    }
    const FORMS = ({ wrap: drawWrap, menu: drawMenu } as Partial<Record<Overflow, () => RegionForm>>)
    const formOf = (name: Overflow) => {
      const make = FORMS[name]
      if (!make) throw new Error(`the page draws ${id} as wrap or menu, not ${name}: its renderer.json offers a form the page doesn't draw`)
      return make()
    }
    let form = formOf(formName())
    const draw = (s: Subject) => {
      at = s
      const entry = layout()[id]
      const name = formName()
      /** In the menu only, the `wrap` form draws the pins alone: the `menu` form's budgets do so already. */
      const pinsOnly = name === 'wrap' && !isOnScreen(entry)
      ranked = rankedActions(shownActions(s), entry).filter((r) => !pinsOnly || r.pinned)
      badges = !holds.includes('badges') ? [] : declaredRegion()?.optIn ? optedBadges(board(), s, id) : rankedBadges(board(), s)
      kept = holds.includes('badges') ? keptHtml(id === 'card.head' ? dismissHtml(s.key) : '', exemptionsOf(board(), s)) : ''
      const lines = holds.includes('lines') && s.kind === 'card' ? rankedLines(board(), (s.value as Card).id, entry) : []
      parts = partsNow(pinsOnly ? lines.filter((l) => entry?.pinned?.includes(lineId(l))) : lines)
      if (form.name !== name) (form.close(), (form = formOf(name)))
      el.dataset.overflow = form.name
      for (const slot of marked.length ? marked : [el]) mark(slot, s)
      form.paint(parts)
      if (form.name === 'wrap') tuckOwn(s)
      readNext(placed)
    }
    /**
     * In the `wrap` form, which has no ⋯ of its own, the view's controls leave the screen while the viewer keeps them in
     * the menu only, but only those the subject's menu lists by the same name: one it doesn't, a worker's details, stays.
     */
    function tuckOwn(s: Subject) {
      const m = menuOf(board(), s.key, { open: [], origins: {} })
      const listed = new Set(m ? menuLines(m).map((l) => l.label.toLowerCase()) : [])
      for (const c of (el.querySelectorAll('[data-tuck]') as NodeListOf<HTMLElement>)) c.toggleAttribute('data-tucked', !ownOnScreen() && listed.has((c.getAttribute('aria-label') ?? c.textContent ?? '').trim().toLowerCase()))
    }
    placedRegions.add(placed)
    draw(subject)
    const clear = (at: HTMLElement) => (at.replaceChildren(), delete at.dataset.region, delete at.dataset.subject)
    return {
      update: draw,
      options: (next) => ((omit = (next as { omit?: string[] }).omit ?? []), draw(at)),
      visible: (on) => (on ? readNext(placed) : hide()),
      close: () => (form.close(), placedRegions.delete(placed), unread.delete(placed), delete el.dataset.overflow, (marked.length ? marked : [el]).forEach(clear)),
    }
  }

  /** The subject each region of contributions is drawn on: a viewer subject (picked lines) is in no read but its region's. */
  const regionSubjects: WeakMap<HTMLElement, Subject> = new WeakMap()

  /** The viewer subject `key` names, as the region holding `el` was drawn on it. */
  const viewerSubjectAt = (el: HTMLElement, key: string) => {
    const at = regionSubjects.get((el.closest('[data-region]') as HTMLElement))
    return at?.key === key ? at : undefined
  }

  return {
    contributions: kitRegion,
    viewerSubjectAt,
    beside: (place: string, menu: SubjectMenu) => besides.get(place)?.(menu) ?? {},
    refocus: () => placedRegions.forEach(readNext),
    remeasure: () => placedRegions.forEach((r) => r.remeasure()),
    readNext,
    watch(row: HTMLElement, placed: PlacedRegion) {
      placedRegions.add(placed)
      rowOf.set(row, placed)
      resized.observe(row)
    },
  }
}
