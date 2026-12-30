import type { Board, CardShown, Floor, FloorCollection, FloorItem } from '../bridge/board.ts'
import { type CheckoutFile, itemSubject, type Subject } from './subjects.ts'
import { shownHref, shownTitle } from './worker-details.ts'
import type { Tower } from './shelf-page.ts'
import { documentCss, frameLook } from './design.ts'
import { type Kit, type Mount, type ViewCtx, viewsOf } from './views.ts'
import { closeHtml, paintOnce, viewCss } from './view-parts.ts'
import { deletable, deleteAsk, itemPath, itemsCss, keptFile, keptTitles } from './items.ts'
import { failedHtml } from './panel-html.ts'
import { goneFoot, sourceOf } from './view-marks.ts'
import { fileButtonsHtml, fileCall } from './file-acts.ts'
import { ICON } from './icons.ts'
import { copyTelling } from './clipboard.ts'
import { esc, span } from './format.ts'

/**
 * A view by type: one body per media type, drawn in a frame by the kind of its subject. A kept item's frame is a head
 * naming it (its collection, tag, file, who kept it, what extensions add to `item.head`, a new tab, Delete where the
 * user may delete it (`deletable`), and the close) over its body, drawn again when the item changes; an item whose collection an extension declares leads back
 * to that extension's view of the floor, when it has one. Any other subject's, a showing's, is its body alone, filling
 * its tab, whose head is the tab strip's. At `glance` scale every subject's is its glance alone (`TypeViewSpec.glance`).
 */

/**
 * What a body is drawn from: `subject`, the subject drawn; `url`, where its content is served; `body`, its text itself, where its subject carries it
 * (an address); `title`, what it is called; `name`, its file's name; `file`, its path on disk; `version`, its
 * content's, where it has one; `docCss`, a document frame's styles beside the design's; `scroll`, where the draw it
 * replaces was scrolled to, kept by a body drawn again; `stale`, whether a newer draw has begun since.
 */
export type Body = { tower: Tower; kit: Kit; subject: Subject; url: string; body?: string; title: string; name: string; file?: string; version?: number; docCss: string; scroll?: number; stale: () => boolean }

/**
 * A body drawn, where it keeps more than its element: handed each board while it is drawn (`update`), a subject below
 * the one drawn (`show`, true when it took it), whether it is seen (`visible`), where it is scrolled to (`scroll`, undefined
 * until it has drawn), and closed as it is drawn again or its view closes.
 */
export type Drawn = { update?(): void; show?(subject: Subject): boolean; visible?(on: boolean): void; scroll?(): number | undefined; close(): void }

/** A body drawn into `el` from `at`, what it keeps returned. */
export type DrawBody = (el: HTMLElement, at: Body) => void | Drawn | Promise<void | Drawn>

/**
 * A view by type: `rules`, its own look; `draw`, its body into `el`, what it keeps returned; `glance`, its body at
 * `glance` scale, the top of it cut to the height its region gives it, with nothing in it to press, pick or read about
 * (no head, toolbar, contents, notes or regions of its own); `restyled`, drawn again as the viewer's scheme or
 * appearance changes (a document drawn from the design's tokens). `glance` @since 2.%NEXT:tower%
 */
export type TypeViewSpec = { id: string; rules: string; draw: DrawBody; glance: DrawBody; restyled: boolean }

const HEAD_RULES = `& .shelf-head .by { min-height: 0; padding: 0; border: 0; background: none; font: inherit; color: var(--accent); text-decoration: underline; cursor: pointer; }
  & .shelf-head :is(.lead, .adds, .own) { display: contents; }`

/** The view of the floor that the extension declaring collection `c` gives, where it is on: the way back from its items. */
const backOf = (board: Board, project: string, c: FloorCollection) =>
  c.by === undefined ? undefined : viewsOf(board).find((v) => v.cap === c.by && v.on.includes('floor') && !v.off?.includes(project))
/** What the tower says of a file it draws nothing of. */
const unshownWords = (name: string) => `the tower shows no ${esc(name.split('.').pop()!)} file`
/** The empty body of a file the tower draws nothing of, left to Finder and the editor. */
export const unshownHtml = ({ name, file }: Body) =>
  `<div class="shelf-empty">${unshownWords(name)}<br><br>${file ? `reveal it in Finder or open it in your editor ${fileButtonsHtml(file)}` : ''}</div>`
/** The glance of a file the tower draws nothing of: what it says of it, alone. */
export const unshownGlanceHtml = ({ name }: Body) => `<div class="shelf-empty">${unshownWords(name)}</div>`

/** A body's text, its own where it carries it, else read where it is served. */
export const readBody = async ({ tower, url, body }: Pick<Body, 'tower' | 'url' | 'body'>) => body ?? (await tower.text(url.slice(1)))

/** A body's text, as `readBody` reads it; a read that fails is said in `el`. */
export const bodyText = async (el: HTMLElement, at: Body) =>
  readBody(at).catch((err: Error) => {
    if (!at.stale()) el.innerHTML = failedHtml(at.title, err.message, 'data-read-again')
    return undefined
  })

/**
 * A document's text, as `bodyText` reads it, but a file that is gone (deleted or moved) is said plainly, its name
 * first and its path beneath, with `document.foot` drawn under it (`goneFoot`), so what gathers about the document
 * stays reachable: what it keeps is returned in place of the text.
 */
export const documentText = async (el: HTMLElement, at: Body): Promise<string | Drawn | undefined> => {
  const source = sourceOf(at)
  const read = await readBody(at).catch((err: Error & { code?: string }) => err)
  if (at.stale()) return undefined
  if (typeof read === 'string') return read
  if (read.code !== 'not_found' || source === undefined) return void (el.innerHTML = failedHtml(at.title, read.message, 'data-read-again'))
  el.innerHTML = `<div class="read-gone" role="status"><p><b>${esc(at.title)} is gone</b></p>${source.startsWith('/') ? `<p class="path">${esc(source)}</p>` : ''}<button data-read-again>${ICON.resume} Read again</button></div>`
  return goneFoot(at.kit, el, at.subject, source)
}

/** A document frame's document, from the design's tokens and `docCss`, holding `html`. */
export const frameDoc = (tower: Tower, docCss: string, html: string) => {
  const { root, links } = frameLook(tower)
  return `<!doctype html><html ${root}><meta charset="utf-8">${links}<style>${documentCss}${docCss}</style>${html}`
}

/** A body's file as served, as of its version when it has one: a frame or an element loading it gets the newest. */
export const versioned = ({ url, version }: Body) => (version === undefined ? esc(url) : `${esc(url)}?v=${version}`)

/**
 * A frame's draws of its body: each `draw` begins a newer one, so an older read lands nowhere and what an older one
 * kept is closed, where it was scrolled to handed to the newer; the one drawn is handed the board, a subject below, and whether it
 * is seen; `close` ends them all.
 */
const draws = (drawBody: DrawBody, el: HTMLElement, from: number | undefined) => {
  let n = 0
  let closed = false
  let seen = true
  let drawn: Drawn | undefined
  /** Where the last body drawn was scrolled to, carried past draws that drew nothing: one still reading, or one that failed. */
  let scroll = from
  const end = () => {
    drawn?.close()
    drawn = undefined
  }
  return {
    draw: (at: Omit<Body, 'stale' | 'scroll'>) => {
      const mine = ++n
      scroll = drawn?.scroll?.() ?? scroll
      end()
      const stale = () => closed || mine !== n
      void Promise.resolve(drawBody(el, { ...at, ...(scroll !== undefined && { scroll }), stale })).then((kept) => {
        if (!kept) return
        if (stale()) return kept.close()
        drawn = kept
        if (!seen) kept.visible?.(false)
      })
    },
    update: () => drawn?.update?.(),
    show: (subject: Subject) => drawn?.show?.(subject) ?? false,
    /** What the frame keeps of itself: where its body is scrolled to, once it is known. */
    kept: () => {
      const at = drawn?.scroll?.() ?? scroll
      return at === undefined ? undefined : { scroll: at }
    },
    visible: (on: boolean) => {
      seen = on
      drawn?.visible?.(on)
    },
    close: () => {
      closed = true
      end()
    },
  }
}

/** Where a frame's body was scrolled to, as its `kept` said it. */
const keptScroll = (kept: unknown) => {
  const at = (kept as { scroll?: unknown } | undefined)?.scroll
  return typeof at === 'number' ? at : undefined
}

/** A kept item's frame: its head over its body, drawn again when the item changes. */
const itemFrame = (spec: TypeViewSpec): Mount => (host, { tower, board: first, subject, kit, kept }) => {
  let board = first
  const { project, collection, id: itemId } = subject.value as FloorItem & { project: string; collection: string }
  const floor = () => board.floors.find((f) => f.id === project) as Floor
  const c = () => floor().collections.find((c) => c.id === collection) as FloorCollection
  const item = () => c().items.find((i) => i.id === itemId) as FloorItem
  /** The version of the item its body was drawn from. */
  let drawn: number | undefined

  host.innerHTML = `<style>${viewCss(spec.id, `${HEAD_RULES}\n${spec.rules}`)}</style><div class="shelf-head"><span class="lead"></span><span class="actions"><span class="adds"></span><span class="own"></span></span></div><div class="shelf-body"></div>`
  const [lead, own, body] = [host.querySelector('.lead')!, host.querySelector('.own')!, host.querySelector<HTMLElement>('.shelf-body')!]
  const addsEl = host.querySelector<HTMLElement>('.adds')!
  const adds = kit.region(addsEl, 'item.head', subject)
  const bodies = draws(spec.draw, body, keptScroll(kept))

  const { title } = keptTitles((project, collection, id) => tower.text(itemPath(project, collection, id)), () => drawHead())

  function drawHead() {
    const [f, col, it] = [floor(), c(), item()]
    const file = keptFile(col, it)
    const back = backOf(board, project, col)
    const name = back?.words.label.toLowerCase()
    const by = it.keptBy ? ` · kept by <button class="by" data-card="${esc(it.keptBy.session)}" data-tip="go to the worker that kept it">${esc(it.keptBy.callsign)}</button>` : ''
    paintOnce(
      lead,
      `${back ? `<button class="icon-btn" data-back="${esc(back.id)}" aria-label="back to the ${esc(name!)}" data-tip="back to the floor's ${esc(name!)}">${ICON.back}</button>` : ''}<span class="label">${esc(col.label)}</span><button class="tag" data-copy="${esc(it.tag)}" data-tip="${file ? `${esc(file)} · ` : ''}click to copy the tag">${esc(it.tag)}</button>${file ? fileButtonsHtml(file) : ''}
    <span class="dim">${esc(f.name)} · ${esc(title(f.id, col.id, it))}${by} · changed ${span(Date.now() - it.modifiedAt)} ago</span>`,
    )
    paintOnce(
      own,
      `<a href="/${esc(itemPath(f.id, col.id, it.id))}" target="_blank" rel="noreferrer" data-tip="open it on its own">${ICON.remote} new tab</a>
      ${deletable(col, it) ? '<button class="danger" data-delete>Delete</button>' : ''}
      ${closeHtml(board.keys)}`,
    )
  }

  const drawBody = () => {
    const it = item()
    drawn = it.modifiedAt
    bodies.draw({ tower, kit, subject: itemSubject(project, collection, it), ...itemBody(project, collection, it), file: keptFile(c(), it), docCss: itemsCss })
  }

  /** Deleting is the user's: asked first, and the view closes before the file goes. */
  async function remove() {
    const [col, it] = [c(), item()]
    if (!(await kit.confirm(deleteAsk(col, it, title(project, collection, it)), 'Delete'))) return
    kit.display('board')
    const done = await tower.call('collection/delete', { project, collection, id: it.id }).then(() => true, (err: Error) => (kit.toast(err.message), false))
    if (done) kit.toast(`Deleted ${it.tag} from ${col.label}`)
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (addsEl.contains(target)) return
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    if (target.closest('[data-home]')) return kit.display('board')
    if (target.closest('[data-delete]')) return void remove()
    if (target.closest('[data-read-again]')) return drawBody()
    const back = target.closest<HTMLElement>('[data-back]')?.dataset.back
    if (back) return kit.display(`floor:${project}`, { view: back })
    const card = target.closest<HTMLElement>('[data-card]')?.dataset.card
    if (card) return kit.display(`card:${card}`)
    const copy = target.closest<HTMLElement>('[data-copy]')?.dataset.copy
    if (copy) void copyTelling(copy, copy, kit.toast)
  })

  const offs = spec.restyled ? [tower.prefs.on(drawBody), tower.onScheme(drawBody), tower.onThemes(drawBody)] : []

  drawHead()
  drawBody()

  return {
    update(next: Board, now: Subject) {
      board = next
      adds.update(now)
      drawHead()
      if (drawn !== item().modifiedAt) drawBody()
      else bodies.update()
    },
    show: (s) => bodies.show(s),
    visible: (on) => bodies.visible(on),
    kept: () => bodies.kept(),
    close() {
      bodies.close()
      adds.close()
      offs.forEach((off) => off())
    },
  }
}

/** What a kept item's body is drawn from, as far as the item itself says. */
const itemBody = (project: string, collection: string, it: FloorItem) => ({ url: `/${itemPath(project, collection, it.id)}`, title: it.tag, name: it.id, version: it.modifiedAt })

/** A showing's document frame: its article from the tab's left edge. */
const SHOWN_DOC_CSS = `${itemsCss}article { margin: 0; padding: var(--sp-xl) var(--sp-3xl) 48px; }`

/** A body drawn alone fills its tab: a frame edge to edge, a video whole within it over the enamel, an image as its view draws it. */
const SHOWN_RULES = `& > .shown-body { flex: 1; min-height: 0; position: relative; display: flex; }
  & > .shown-body > :not(.shelf-empty) { flex: 1; min-width: 0; }
  & > .shown-body iframe { border: 0; background: var(--panel); }
  & > .shown-body iframe.page { background: #fff; }
  & > .shown-body .item-video { position: relative; padding: 0; background: var(--enamel); }
  & > .doc-head { flex: none; display: flex; align-items: center; gap: var(--sp-s); min-height: var(--control); padding: var(--sp-2xs) var(--sp-s) var(--sp-2xs) var(--sp-l); border-block-end: 1px solid var(--line); }
  & > .doc-head .doc-name { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  & > .shown-body .item-video video { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; object-fit: contain; }`

/** What a body is drawn from, for a subject drawn alone, by its kind: a showing's, a file served or an address its own text. */
const bodyOf = (subject: Subject): Omit<Body, 'tower' | 'kit' | 'subject' | 'stale'> => {
  switch (subject.kind) {
    case 'shown': {
      const s = subject.value as CardShown
      return { url: shownHref(s), ...(s.kind !== 'file' && { body: s.target }), title: shownTitle(s), name: s.target, file: s.target, docCss: SHOWN_DOC_CSS }
    }
    case 'doc': {
      const { path, text } = subject.value as { path: string; text: string }
      const name = path.split('/').pop()!
      return { url: `/${text}`, title: name, name, docCss: SHOWN_DOC_CSS }
    }
    case 'file': {
      const f = subject.value as CheckoutFile
      const name = f.path.split('/').pop()!
      return { url: `/${f.text}`, title: name, name, file: f.file, docCss: SHOWN_DOC_CSS }
    }
    default:
      throw new Error(`A view by type draws no ${subject.kind} alone: give bodyOf in src/shared/view-item.ts a case for it`)
  }
}

/** The read serving a subject's file, whose versions a frame drawing it alone follows: a shown file's. */
const versionedRead = (subject: Subject) => {
  if (subject.kind !== 'shown') return undefined
  const s = subject.value as CardShown
  return s.kind === 'file' ? shownHref(s).slice(1) : undefined
}

/**
 * A document's head, over its body drawn alone: its name, its path in its repo as the name's tip, and the ⋯ of its
 * subject menu where the renderer lends one (`kit.menuButton`). A showing's head is its tab, so it has none.
 */
const docHeadHtml = (subject: Subject, kit: Kit, scope: string): string => {
  if (subject.kind !== 'doc') return ''
  const { path } = subject.value as { path: string }
  const name = path.split('/').pop()!
  return `<div class="doc-head"><span class="doc-name" title="${esc(path)}">${esc(name)}</span>${kit.menuButton?.(`${scope}/head`, subject.key, `${name}: menu`) ?? ''}</div>`
}

/**
 * What a frame drawing its subject alone is made of: `rules`, its look beside the view's; `head`, what it draws over
 * the body; `draw`, the body; `bodyOf`, what the body is drawn from; `drawn`, told the body's element after each draw.
 */
type Alone = { rules: string; head: (ctx: ViewCtx) => string; draw: DrawBody; bodyOf: (subject: Subject) => Omit<Body, 'tower' | 'kit' | 'subject' | 'stale'>; drawn: (body: HTMLElement) => void }

/**
 * A frame drawing its subject alone: its head over its body, drawn again, where it was scrolled to, each time a shown
 * file changes on disk or the subject it is handed is of another version (a kept item edited), and as the viewer
 * restyles a body drawn from the design's tokens. A video it shows pauses while hidden.
 */
const aloneFrame = (spec: TypeViewSpec, alone: Alone): Mount => (host, ctx) => {
  const { tower, kit, kept } = ctx
  let subject = ctx.subject
  host.innerHTML = `<style>${viewCss(spec.id, `${spec.rules}\n${alone.rules}`)}</style>${alone.head(ctx)}<div class="shown-body"></div>`
  const body = host.querySelector<HTMLElement>('.shown-body')!
  const bodies = draws(alone.draw, body, keptScroll(kept))
  /** The file's version as last said, undefined until the watch says one: the body drawn as the view opens is of it. */
  let version: number | null | undefined
  const drawBody = () => {
    bodies.draw({ tower, kit, subject, ...alone.bodyOf(subject), ...(typeof version === 'number' && { version }) })
    alone.drawn(body)
  }
  const read = versionedRead(subject)
  const unwatch = read === undefined ? undefined : tower.versions(read, (msg) => {
    if (msg.t === 'error') return kit.toast(msg.message)
    const first = version === undefined
    version = msg.modifiedAt
    if (!first) drawBody()
  })

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    if (target.closest('[data-read-again]')) drawBody()
  })

  const offs = spec.restyled ? [tower.prefs.on(drawBody), tower.onScheme(drawBody), tower.onThemes(drawBody)] : []
  drawBody()

  return {
    update(_, now) {
      const redraw = alone.bodyOf(now).version !== alone.bodyOf(subject).version
      subject = now
      if (redraw) drawBody()
      else bodies.update()
    },
    show: (s) => bodies.show(s),
    kept: () => bodies.kept(),
    visible(on) {
      bodies.visible(on)
      if (!on) for (const video of body.querySelectorAll('video')) video.pause()
    },
    close() {
      bodies.close()
      unwatch?.()
      offs.forEach((off) => off())
    },
  }
}

/** Plays each video in a body as it opens. */
const playVideos = (body: HTMLElement) => {
  for (const video of body.querySelectorAll('video')) video.autoplay = true
}

/**
 * The frame of a subject drawn alone, a showing among them: its body alone, filling its tab, whose head is the tab
 * strip's, under a document's own head (`docHeadHtml`), a video in it playing as it opens.
 */
const bareFrame = (spec: TypeViewSpec): Mount => aloneFrame(spec, { rules: SHOWN_RULES, head: ({ subject, kit, scope }) => docHeadHtml(subject, kit, scope), draw: spec.draw, bodyOf, drawn: playVideos })

/**
 * A glance's frame: the body fills the region's element, whose height it takes, and shows its top; what doesn't fit
 * is cut, and a body that reads on into the ground (a markdown document) fades into it at the cut (`.glance-cut`).
 */
const GLANCE_RULES = `& > .shown-body { position: relative; height: 100%; min-height: 0; display: flex; overflow: hidden; }
  & > .shown-body > :not(.glance-cut) { flex: 1; min-width: 0; }
  & > .shown-body iframe { border: 0; background: var(--panel); }
  & > .shown-body iframe.page { background: #fff; }
  & > .shown-body .glance-cut { position: absolute; inset: auto 0 0 0; height: 48px; background: linear-gradient(to bottom, transparent, var(--panel)); pointer-events: none; }`

/** A glance's document frame: the article as a showing's reads, and a frame that never scrolls. */
const GLANCE_DOC_CSS = `${SHOWN_DOC_CSS}html, body { overflow: hidden; }`

/** What a glance is drawn from: a kept item's as the item says it, any other subject's as it is drawn alone. */
const glanceBodyOf = (subject: Subject): Omit<Body, 'tower' | 'kit' | 'subject' | 'stale'> => {
  if (!subject.kind.startsWith('item.')) return { ...bodyOf(subject), docCss: GLANCE_DOC_CSS }
  const { project, collection, ...it } = subject.value as FloorItem & { project: string; collection: string }
  return { ...itemBody(project, collection, it), docCss: `${itemsCss}html, body { overflow: hidden; }` }
}

/**
 * The frame of a view by type at `glance` scale: its glance alone, with no head, inert, so nothing in it takes a press,
 * the focus or a reader's turn, whatever its body draws (a page's links).
 */
const glanceFrame = (spec: TypeViewSpec): Mount => {
  const alone = aloneFrame(spec, { rules: GLANCE_RULES, head: () => '', draw: spec.glance, bodyOf: glanceBodyOf, drawn: () => {} })
  return (host, ctx) => {
    const mounted = alone(host, ctx)
    host.querySelector<HTMLElement>('.shown-body')!.inert = true
    return mounted
  }
}

/** A view by type, drawn in its subject's frame: at `glance` scale its glance, else a kept item's under its head, any other alone. */
export const typeView = (spec: TypeViewSpec): Mount => {
  const [item, bare, glance] = [itemFrame(spec), bareFrame(spec), glanceFrame(spec)]
  return (host, ctx) => (ctx.scale === 'glance' ? glance : ctx.subject.kind.startsWith('item.') ? item : bare)(host, ctx)
}
