import { type Board, type Card, cardsOf, type Lines, linesAt, linesSubject, workerKeyOf } from '/lib/board.js'
import { changedFiles, type ChangesEvent, changesFailure, changesHandlers, changesOf, changesPath, type ChangesScope, type DiffFile, type DiffLayout, fileKey, isFolded, keepingFileTop, keepingViewedFileTop, type LinePick, livePick, marksToggled, noChanges, picked, readChanges, type RepoChanges, scopeOf, spanned, spotSelector, watchPickDrag } from '/lib/changes.js'
import { addedActions, marksOf, viewsOf } from '/lib/layout.js'
import { loop, reading, timers } from '/lib/machine.js'
import { fileCall, morphPanel, type Mount, panelsCss, type RegionHandle, type Tab, componentsLayer, viewLayer } from '/lib/view.js'
import { VIEWER_KEYS } from '/lib/viewer.js'
import { repoName } from '/lib/files.js'
import type { Mark } from '/lib/extension.js'
import { changedIn } from '../shared/checkouts.ts'
import { linesSpot, markedChangesHtml, type NamedLines, pickedLines, viewedCount } from '../shared/panels.ts'

/**
 * What a worker changed in its repos, as git reads it (`/lib/changes.js`): read while the view is seen, files viewed (marks
 * every renderer in this browser shares through `tower.store`) and folded, lines marked by what extensions add to its
 * card (`marks`) and by every message that quotes them (`messaging/refs`), and lines picked with the mouse, a `lines` subject, under which the renderer draws what acts on them
 * (`lines.acts`). Handed lines (`show`), it unfolds their file and scrolls to them.
 */

const ID = 'tower/changes'

/** Lines of a worker's changes, any: what is offered on lines is offered on these. */
const anyLines = (c: Card) => linesSubject({ card: c.id, project: c.project, repo: '', path: '', from: 1, to: 1 })

/**
 * Whether anything acts on lines a worker's Changes pick: a view on them at `row` scale, `lines.acts`', on a floor its
 * extension is on, or a command offered on them. The renderer's layout and kit are its own, so a view they leave out
 * still counts here, and the region under the pick is then drawn hidden.
 */
const actsOnLines = (board: Board, c: Card) =>
  viewsOf(board).some((v) => v.on.includes('lines') && v.scales.includes('row') && !v.off?.includes(c.project)) || addedActions(board, anyLines(c)).length > 0

/** A mark on a worker's changed lines, by who put it there. */
type AddedMark = Mark & { cap: string }

/** A row of `messaging/refs`, cut to what marks read: a message and the ways it points. */
type NotedRow = { m: number; author: { name: string }; ways: { how: string; key: string }[] }

/** The most a `messaging/refs` call's keys may hold, in characters. */
const KEYS_MAX = 12000

/** The workers whose lines a message on the checkout of `c` quotes: every worker that worked in it, by worker key. */
const checkoutWorkers = (board: Board, c: Card): string[] => [...new Set([workerKeyOf(c), ...cardsOf(board).filter((o) => o.project === c.project && o.checkout === c.checkout).map(workerKeyOf)])]

/** The keys messages quoting a checkout's changed lines are found under: each changed file, by each of its workers, in calls that fit. */
const notedKeys = (workers: string[], repos: RepoChanges[]): string[][] => {
  const keys = workers.flatMap((w) => changedFiles(repos).map(([repo, f]) => `file:${w}/${repoName(repo.dir)}/${f.path}`))
  const calls: string[][] = []
  let size = KEYS_MAX
  for (const key of keys) {
    if (size + key.length + 1 > KEYS_MAX) (calls.push([]), (size = 0))
    calls.at(-1)!.push(key)
    size += key.length + 1
  }
  return calls
}

const LINES_KEY = /^lines:([^/]+)\/([^/]+)\/(.+)#(\d+)-(\d+)$/

/**
 * The marks messages put on the lines of `workers` they quote, as a source or an inline link: one per message and lines,
 * `m412`, said "noted in m412 by <author>". A review note's anchor is such a source.
 */
const notedMarks = (rows: NotedRow[], workers: string[]): AddedMark[] => {
  const seen = new Set<string>()
  return rows.flatMap((row) =>
    row.ways.flatMap((way): AddedMark[] => {
      const lines = way.how === 'source' || way.how === 'inline' ? LINES_KEY.exec(way.key) : null
      if (!lines || !workers.includes(lines[1]) || seen.has(`${row.m}|${way.key}`)) return []
      seen.add(`${row.m}|${way.key}`)
      const [, , repo, path, from, to] = lines
      return [{ cap: 'messaging', repo, path, line: Number(from), ...(to !== from && { to: Number(to) }), label: `m${row.m}`, hint: `noted in m${row.m} by ${row.author.name}` }]
    }),
  )
}

/** How long messages settle before the marks are read again. */
const NOTED_SETTLE_MS = 300

const CSS = `:where([data-view="${ID}"]) {
  position: absolute; inset: 0; container-type: size;
  & > .changes { position: absolute; inset: 0; overflow: auto; padding: 0 var(--sp-xl) 48px; background: var(--panel); color: var(--ink); scrollbar-gutter: stable; }
  @container (max-width: 560px) { & > .changes { padding-inline: var(--sp-m); } }
}`

/** The files a worker's checkout changed, as the board counts them, until its Changes are read and tally files viewed of them. */
export const tab: Tab = (board, subject) => {
  const card = subject.value as Card
  const floor = board.floors.find((f) => f.id === card.project)
  const changed = floor && changedIn(floor, card.checkout)
  return changed ? { text: String(changed) } : {}
}

/** Files the viewer folded or unfolded against what their viewed mark says, and the file tree's folded folders: this page's, every worker's. */
const folds = new Set<string>()
const treeFolds = new Set<string>()

export const mount: Mount = (host, { tower, board: first, subject, kit, scope: mountScope }) => {
  let board = first
  let card = subject.value as Card
  host.innerHTML = `<style>${viewLayer(CSS)}${componentsLayer(panelsCss)}</style><div class="changes"></div>`
  const el = host.querySelector<HTMLElement>('.changes')!
  let seen = true
  let layout: DiffLayout = 'unified'
  let tree = false

  const changeReads = loop({
    state: noChanges(),
    handlers: changesHandlers,
    execute: {
      ...timers<ChangesEvent>(),
      read: reading(
        readChanges({
          repos: (id, scope) => tower.get(changesPath(id, scope) as 'changes/<id>'),
          viewed: (key) => tower.store.get(key) as Promise<Record<string, string> | undefined>,
          now: kit.now ?? Date.now,
        }),
      ),
      draw: () => draw(),
      toast: ({ message }) => kit.toast(message),
      keep: ({ key, marks }) => tower.store.set(key, marks),
    },
  })

  /**
   * The marks messages put on the worker's changed lines, read while the view is seen: again when the changed files or
   * the checkout's workers change, and when a message that may quote them is written.
   */
  const noted: { asked: string; marks: AddedMark[] } = { asked: '', marks: [] }
  let notedSoon: ReturnType<typeof setTimeout> | undefined
  function readNoted(force = false) {
    const shown = read()
    if (!seen || !shown) {
      if (force) noted.asked = ''
      return
    }
    const workers = checkoutWorkers(board, card)
    const calls = notedKeys(workers, shown.repos)
    const asked = JSON.stringify(calls)
    if (!force && asked === noted.asked) return
    noted.asked = asked
    void Promise.all(calls.map((keys) => tower.get(`messaging/refs?keys=${encodeURIComponent(keys.join('\n'))}` as 'messaging/refs') as Promise<{ refs: { rows: NotedRow[] }[] }>)).then(
      (answers) => {
        if (noted.asked !== asked) return
        noted.marks = notedMarks(answers.flatMap((a) => a.refs.flatMap((r) => r.rows)), workers)
        draw()
      },
      (err: Error) => kit.toast(`The lines messages quote aren't marked: ${err.message}`),
    )
  }
  const notedChanged = () => {
    if (notedSoon !== undefined) clearTimeout(notedSoon)
    notedSoon = setTimeout(() => ((notedSoon = undefined), readNoted(true)), NOTED_SETTLE_MS)
  }
  /** Whether a messaging fact may quote the checkout's lines: a message naming a `lines:` key of one of its workers. */
  const quotesHere = (fact: unknown) => {
    const text = JSON.stringify(fact)
    return text.includes('lines:') && checkoutWorkers(board, card).some((w) => text.includes(`lines:${w}/`))
  }
  let unwatchNoted = () => {}
  let closed = false
  void tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts').then(({ last }) => {
    if (closed) return
    unwatchNoted = tower.messaging(last, (msg) => void (msg.t === 'fact' && quotesHere(msg.fact) && notedChanged()))
  }, (err: Error) => kit.toast(err.message))

  const scope = () => scopeOf(changeReads.state(), card.id)
  const read = () => changesOf(changeReads.state(), card.id)

  /** The lines picked (`picking` while they are dragged across), and lines to scroll to once the Changes draw them, their file unfolded. */
  const desk: { pick: LinePick | undefined; picking: boolean; jump: Pick<NamedLines, 'repo' | 'path' | 'from' | 'to'> | undefined } = { pick: undefined, picking: false, jump: undefined }

  /**
   * What acts on the picked lines (`lines.acts`), mounted in the box drawn under them (`at`), which the morph keeps
   * while the pick stays or moves by a click, so what is written there stays. A drag draws no box until the drop, which
   * mounts it anew: what it holds keeps only what it keeps itself (the reviews composer, its draft). Something there that
   * is `done` with the lines lets the pick go.
   */
  let picks: { region: RegionHandle; at: HTMLElement } | undefined
  el.addEventListener('done', (e) => {
    if (!(e.target as Element).closest('[data-pick-acts]')) return
    e.stopPropagation()
    dropPick()
    draw()
  })

  const dropPick = () => {
    desk.pick = undefined
    picks?.region.close()
    picks = undefined
  }

  /** The picked lines as a subject of the worker's card, for what acts on them. */
  const pickedSubject = () => {
    const lines: Lines = { card: card.id, project: card.project, ...pickedLines(read()!.repos, desk.pick!) }
    return linesSubject(lines)
  }

  /** The region under the pick on the lines picked now, mounted again when the box under them is new: what it holds takes focus in the document. */
  function placeActs() {
    const at = el.querySelector<HTMLElement>('[data-pick-acts]')
    if (!desk.pick || !at) return
    const subject = pickedSubject()
    if (picks?.at === at) return picks.region.update(subject)
    picks?.region.close()
    picks = { region: kit.region(at, 'lines.acts', subject), at }
  }

  /** Follows the worker while the view is seen. */
  function follow() {
    changeReads.dispatch({ type: 'follow', card: seen ? card : undefined })
  }

  function draw() {
    const shown = read()
    const live = shown && livePick(shown, desk.pick)
    if (shown && desk.pick && !live) (kit.toast('The file changed under your pick: pick its lines again'), dropPick())
    const failed = shown ? undefined : changesFailure(changeReads.state(), card.id)
    morphPanel(
      el,
      markedChangesHtml({
        mount: mountScope, card: card.id, read: shown, failed, folds, pick: desk.pick, picking: desk.picking, marks: [...marksOf(board, card.id), ...noted.marks], checkout: card.checkout,
        state: card.checkoutState, pickable: card.checkoutState.is === 'live' && actsOnLines(board, card), layout, scope: scope(), tree, treeFolds,
      }),
    )
    placeActs()
    fitHead()
    retally()
    readNoted()
    if (desk.jump && shown) jump()
  }

  /**
   * The head wraps where the pane is too narrow for it in one row: its height, read after each draw and whenever it
   * resizes (a pane narrowing, a since filled in later), is what the files' headers and the tree stick below.
   */
  function fitHead() {
    const head = el.querySelector<HTMLElement>('.changes-head')
    if (head !== watched) (watched && resized.unobserve(watched), head && resized.observe(head), (watched = head))
    const fit = head ? `${head.getBoundingClientRect().height}px` : ''
    if (el.style.getPropertyValue('--changes-head-fit') !== fit) el.style.setProperty('--changes-head-fit', fit)
  }
  const resized = new ResizeObserver(fitHead)
  let watched: HTMLElement | null = null

  /**
   * Files viewed of files changed, once read and while seen: the tab's tally. Unseen, its read is no longer kept up, and
   * the board's count (`tab`) speaks for the tab.
   */
  const tally = () => {
    const shown = seen ? read() : undefined
    if (!shown) return undefined
    const { viewed, files } = viewedCount(shown)
    return files ? { text: `${viewed}/${files}` } : undefined
  }
  let tallied: string | undefined
  /** Tells the region to draw the tab again once its tally changed. */
  function retally() {
    const counted = tally()?.text
    if (counted !== tallied) (tallied = counted), host.dispatchEvent(new Event('tab', { bubbles: true }))
  }

  function compare(to: ChangesScope) {
    dropPick()
    changeReads.dispatch({ type: 'compare', id: card.id, scope: to })
    draw()
  }

  const fileAt = (key: string) => changedFiles(read()!.repos).find(([repo, f]) => fileKey(repo, f) === key) as readonly [RepoChanges, DiffFile]

  function toggleViewed(key: string) {
    const [repo, f] = fileAt(key)
    changeReads.dispatch({ type: 'mark', id: card.id, repo, marks: marksToggled(read()!.viewed, repo, f) })
    folds.delete(key)
    keepingViewedFileTop(el, key, draw)
  }

  function toggleFold(key: string) {
    if (!folds.delete(key)) folds.add(key)
    keepingFileTop(el, key, draw)
  }

  function jump() {
    const a = desk.jump!
    desk.jump = undefined
    const spot = linesSpot(read()!.repos, a)
    if (!spot) return kit.toast(`${a.repo}:${a.path} has no changes now`)
    if (isFolded(read()!, folds, spot.repo, spot.file)) toggleFold(spot.key)
    el.querySelector(spotSelector(spot))?.scrollIntoView({ block: spot.row === -1 ? 'start' : 'center' })
  }

  /** Lines to show: their file unfolded and scrolled to once the Changes against the default branch draw them. */
  function goTo(lines: Pick<NamedLines, 'repo' | 'path' | 'from' | 'to'>) {
    desk.jump = lines
    if (scope() !== 'all') compare('all')
    else if (read()) jump()
  }

  /** Lines picked, or none: a click on the one line picked lets it go. */
  function pickLines(pick: LinePick | undefined) {
    if (pick) desk.pick = pick
    else dropPick()
    draw()
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    const pick = target.closest<HTMLElement>('[data-pick]')?.dataset.pick
    if (pick) return pickLines(picked(read()!, desk.pick, pick, (e as MouseEvent).shiftKey))
    const viewed = target.closest<HTMLElement>('[data-viewed]')?.dataset.viewed
    if (viewed) return toggleViewed(viewed)
    const fold = target.closest<HTMLElement>('[data-fold]')?.dataset.fold
    if (fold) return toggleFold(fold)
    if (target.closest('[data-changes-tree]')) return (tower.store.set(VIEWER_KEYS.changesTree, !tree), (tree = !tree), draw())
    const treeFold = target.closest<HTMLElement>('[data-tree-fold]')?.dataset.treeFold
    if (treeFold) return (treeFolds.delete(treeFold) || treeFolds.add(treeFold), draw())
    const goto = target.closest<HTMLElement>('[data-goto-file]')?.dataset.gotoFile
    if (goto) return el.querySelector(spotSelector({ key: goto, row: -1 }))?.scrollIntoView({ block: 'start' })
    if (target.closest('[data-changes-read]')) return (changeReads.dispatch({ type: 'retry', id: card.id }), draw())
  })

  host.addEventListener('valuechange', (e) => {
    const to = (e as CustomEvent<{ value: string | null }>).detail.value
    if (to && (e.target as Element).matches('tower-choice[data-changes-layout]')) return (tower.store.set(VIEWER_KEYS.diffLayout, to as DiffLayout), (layout = to as DiffLayout), draw())
    if (to && (e.target as Element).closest('[data-changes-scope]')) compare(to as ChangesScope)
  })

  watchPickDrag(el, {
    drag: (from, to) => ((desk.pick = spanned(read()!, from, to)), (desk.picking = true), draw()),
    drop: () => ((desk.picking = false), draw()),
  })

  /** The viewer's diff layout and file tree, as `tower.store` keeps them for every renderer of theirs. */
  async function readPrefs() {
    const [l, t] = await Promise.all([tower.store.get(VIEWER_KEYS.diffLayout), tower.store.get(VIEWER_KEYS.changesTree)])
    const next = { layout: (l as DiffLayout | undefined) ?? 'unified', tree: (t as boolean | undefined) ?? false }
    if (next.layout === layout && next.tree === tree) return
    ;({ layout, tree } = next)
    draw()
  }
  const offStore = tower.store.on(() => void readPrefs())
  void readPrefs()
  draw()
  follow()

  return {
    update(next, now) {
      board = next
      card = now.value as Card
      follow()
      draw()
    },
    show(s) {
      const lines = linesAt(s.key)
      if (!lines) return false
      goTo(lines)
      return true
    },
    visible(on) {
      seen = on
      follow()
      retally()
      readNoted()
    },
    tab: tally,
    close() {
      closed = true
      unwatchNoted()
      if (notedSoon !== undefined) clearTimeout(notedSoon)
      resized.disconnect()
      offStore()
      picks?.region.close()
      changeReads.dispatch({ type: 'follow', card: undefined })
    },
  }
}
