/**
 * A subject's menu as data every renderer draws alike: what a floor, a worker or something a worker showed offers now,
 * then what it holds, each line saying what picking it does and, for what can be open, whether the renderer has it
 * open. A renderer draws it in its own menu and runs a line's `does` through the same handlers as its buttons; nothing
 * here runs anything.
 */
import type { Call } from './api.ts'
import type { Board, Card, CardShown, Floor, FloorCollection, FloorItem } from '../bridge/board.ts'
import { actionId, heldActions, actionWords, addedActions } from './adds.ts'
import { shownTabHref } from './shown-tab.ts'
import { deletable, itemPath, keptFile, keptFolder } from './items.ts'
import { base } from './format.ts'
import { can } from './offered.ts'
import { pastCount } from './past.ts'
import { listedCardActions, reapLine } from './tidy.ts'
import { shownTitle, shownTitles } from './worker-details.ts'
import { PANES } from './keymap.ts'
import { documentReference } from './document-key.ts'
import { mediaTypeOf } from './media.ts'
import { projectDirs, repoName, worktreePath } from './repos.ts'
import { hashOf, openWithChoices, viewsOf } from './views.ts'
import { originIconName, SHELF_ICON_NAME, type IconName } from './icons.ts'
import { shelfKind } from './shelf-words.ts'
import type { ActionPick, AddedPick, GoTarget, OpenPick } from './palette.ts'
import type { Hold } from './regions.ts'
import { type CheckoutFile, type Subject, cardSubject, collectionSubject, floorSubject, itemSubject, shownSubject, subjectAt } from './subjects.ts'
import { earlierLabel, UNLISTED_VERBS, VERB_WORDS, verbHint, verbId, type VerbId } from './verb-words.ts'

/** Showing the subject a key names, in the view the renderer picks for it. */
export type DisplayPick = { t: 'display'; subject: string }

/** A floor's `shell` or `editor` on one of its dirs, the hub or a repo. */
export type DirPick = { t: 'dir'; verb: 'shell' | 'editor'; project: string; dir: string }

/** A file a worker showed, revealed in Finder or opened in the user's editor: the `reveal` or `edit` call on its path. @since 2.24 */
export type FilePick = { t: 'file'; verb: 'reveal' | 'edit'; path: string }

/** A kept item deleted for good, once the user agrees: the `collection/delete` call on it. @since 2.188 */
export type UnkeepPick = { t: 'unkeep'; project: string; collection: string; id: string }

/**
 * Words put on the clipboard: a message's markdown as written, a file's full path; `what` names them for the toast that
 * says they were copied, `the path` (@since 2.203). @since 2.190
 */
export type CopyPick = { t: 'copy'; text: string; what: string }

/**
 * Files of `type` opened in `view` from now on, on every renderer: the config's `openWith.<type>` written; `view`
 * undefined removes the user's pick, leaving the tower's. @since 2.209
 */
export type OpenWithPick = { t: 'open-with'; type: string; view: string | undefined }

/** A page of the web, opened beside the renderer. */
export type LinkPick = { t: 'link'; href: string }

/** Going where the palette goes: a worker, a floor, a shelf page or a draft. */
export type GoPick = { t: 'go'; target: GoTarget }

/**
 * What picking a line of a subject's menu does, tagged by `t`: a verb the board offers, an extension's action, a view
 * opened or a place gone to, as the palette's entries do; or one of the menu's own.
 */
export type MenuPick = ActionPick | AddedPick | OpenPick | GoPick | DisplayPick | DirPick | FilePick | LinkPick | UnkeepPick | CopyPick | OpenWithPick

/**
 * One line: its `id`, unique in the menu; `open`, on what can be open, whether the renderer has it open (a tick),
 * absent on a line that does something; `icon`, the face it is drawn with where it is pinned beside its subject, its
 * label when it has none (`icon` @since 2.20).
 */
export type MenuLine = { id: string; label: string; hint?: string; destructive?: true; open?: boolean; icon?: IconName; does: MenuPick }

/** Lines under one name, drawn as a submenu. */
export type MenuSub = { id: string; label: string; lines: MenuLine[] }

/** A run of lines, named by `label`: the subject's verbs first, then what it holds. */
export type MenuGroup = { label: string; lines: (MenuLine | MenuSub)[] }

/** A subject's menu: what it is called, and its groups, each with something in it. */
export type SubjectMenu = { title: string; groups: MenuGroup[] }

/** A view the renderer has open on a subject, by the view's id and the subject's key: its main view and its tab. */
export type Opened = { view: string; subject: string }

/**
 * What the renderer adds to the board: what it has open, the web page of each dir's origin (`GET /origins`), and the
 * viewer subjects its views hold by key (the page's bus, `held` @since 2.190), for a subject never on the board.
 */
export type MenuContext = { open: readonly Opened[]; origins: Readonly<Record<string, string>>; held?: (key: string) => Subject | undefined }

/** A floor's verbs the menu leaves out: those no list offers, and the floor's shell and editor, which are each dir's. */
const UNLISTED_FLOOR: ReadonlySet<VerbId> = new Set([...UNLISTED_VERBS, 'floor/shell', 'floor/editor'])

/** The tab each of a card's verbs opens, a tick where the renderer has it open. */
const PANE_OF: Partial<Record<VerbId, string>> = Object.fromEntries(
  Object.entries(VERB_WORDS).flatMap(([id, words]) => PANES.filter((p) => p.command === words.command).map((p) => [id, p.view])),
)

/** The view a collection's line opens: every item it keeps, whichever view the collection's own kind prefers. */
const COLLECTION_VIEW = 'tower/collection'

/** The host a web page is on, as a line names it: `github.com`. */
const hostOf = (href: string) => new URL(href).host

const isOpen = (ctx: MenuContext, subject: string, view?: string) => ctx.open.some((o) => o.subject === subject && (view === undefined || o.view === view))

/** What extensions offer on `subject`, each a line. */
const addedLines = (board: Board, subject: Subject): MenuLine[] =>
  addedActions(board, subject).map((action, n) => {
    const words = actionWords(board, action)
    const name = 'verb' in action ? action.verb : `${action.cap}/${action.command}`
    return { id: `added:${name}#${n}`, label: words.label, ...(words.hint && { hint: words.hint }), ...(words.destructive && { destructive: true as const }), does: { t: 'added', subject: subject.key, action } }
  })

/** The groups that have lines. */
const groups = (...all: MenuGroup[]): MenuGroup[] => all.filter((g) => g.lines.length)

/**
 * "Open with": "As the tower picks", ticked while the user has picked no view for the subject's type, whose pick
 * removes theirs; then a line for each view that draws the type (`openWithChoices`), ticked on the user's pick, whose
 * pick writes that view. What the tower picks depends on the place (a region's order, a renderer's kit, a scale), so
 * no line names it. Empty with fewer than two views to choose between.
 */
const openWithGroup = (board: Board, subject: Subject): MenuGroup => {
  const choices = openWithChoices(board, viewsOf(board), subject)
  if (!choices.length) return { label: 'Open with', lines: [] }
  const type = (subject.value as { type?: string }).type as string
  return {
    label: 'Open with',
    lines: [
      { id: 'open-with', label: 'As the tower picks', hint: `Each place opens ${type} in the view it picks`, open: !choices.some((c) => c.picked), does: { t: 'open-with', type, view: undefined } },
      ...choices.map(({ view, picked }) => ({
        id: `open-with:${view.id}`,
        label: view.words.label,
        hint: view.words.hint ?? view.id,
        open: picked,
        does: { t: 'open-with' as const, type, view: view.id },
      })),
    ],
  }
}

/**
 * The config write an "Open with" pick makes, against the board it was picked on: `config/add` of the first pick for
 * its type, `config/set` of another while the key still holds the one read, `config/remove` of the user's pick to
 * leave the tower's; none when there is nothing to change. A key changed since (`changed`, `exists`) is refused by
 * the tower and nothing is written. @since 2.209
 */
export const openWithCall = (board: Board, does: OpenWithPick): Call<'config/add' | 'config/set' | 'config/remove'> | undefined => {
  const key = ['openWith', does.type]
  const was = board.openWith[does.type]
  if (does.view === undefined) return was === undefined ? undefined : ['config/remove', { key, was }]
  if (was === does.view) return undefined
  return was === undefined ? ['config/add', { key, value: does.view }] : ['config/set', { key, value: does.view, was }]
}

/** How many items a collection keeps, as its line's hint says it: `none kept yet`, `1 kept`, `3 kept`. */
const keptCount = (n: number) => (n ? `${n} kept` : 'none kept yet')

const floorMenu = (board: Board, f: Floor, ctx: MenuContext): SubjectMenu => {
  const key = `floor:${f.id}`
  const verbs = f.actions.filter((a) => !UNLISTED_FLOOR.has(verbId('floor', a.verb))).map((a): MenuLine => {
    const words = VERB_WORDS[verbId('floor', a.verb)]
    return { id: verbId('floor', a.verb), label: words.label, hint: words.hint, ...(words.destructive && { destructive: true as const }), ...iconOfVerb(verbId('floor', a.verb)), does: { t: 'action', subject: 'floor', verb: a.verb, project: f.id } }
  })
  const past = pastCount(f)
  const archive: MenuLine[] = past ? [{ id: 'archive', label: 'Past workers', hint: past === 1 ? '1 worker and its conversations' : `${past} workers and their conversations`, icon: 'archive', open: isOpen(ctx, key, 'tower/archive'), does: { t: 'open', subject: key, view: 'tower/archive' } }] : []
  const kept = f.collections.map((c): MenuLine => {
    const subject = `collection:${f.id}/${c.id}`
    return { id: subject, label: c.label, hint: `${keptCount(c.items.length)}${c.description ? `: ${c.description}` : ''}`, icon: 'collection', open: isOpen(ctx, subject, COLLECTION_VIEW), does: { t: 'open', subject, view: COLLECTION_VIEW } }
  })
  const shelf = (f.shelf ?? []).map((entry, n): MenuLine => {
    const subject = `shelf:${f.id}/${n}`
    const link = 'link' in entry
    return { id: subject, label: entry.label, icon: SHELF_ICON_NAME[shelfKind(entry)], ...(link && { hint: entry.link }), ...(!link && { open: isOpen(ctx, subject) }), does: { t: 'go', target: { t: 'shelf', project: f.id, n } } }
  })
  const repos = [f.hub, ...f.repos].map((dir): MenuSub => ({
    id: `dir:${dir}`,
    label: base(dir),
    lines: [
      ...(can(f, 'shell') ? [{ id: `shell:${dir}`, label: VERB_WORDS['floor/shell'].label, hint: `A login shell in ${dir}.`, icon: 'shell', does: { t: 'dir', verb: 'shell', project: f.id, dir } } as const] : []),
      ...(can(f, 'editor') ? [{ id: `editor:${dir}`, label: VERB_WORDS['floor/editor'].label, hint: `${dir} in a new window of your editor.`, icon: 'editor', does: { t: 'dir', verb: 'editor', project: f.id, dir } } as const] : []),
      ...(ctx.origins[dir] ? [{ id: `origin:${dir}`, label: `Open on ${hostOf(ctx.origins[dir])}`, hint: ctx.origins[dir], icon: originIconName(ctx.origins[dir]), does: { t: 'link', href: ctx.origins[dir] } } as const] : []),
    ],
  }))
  return {
    title: f.name,
    groups: groups(
      { label: f.name, lines: [...verbs, ...archive] },
      { label: 'Kept', lines: kept },
      { label: 'Shelf', lines: shelf },
      { label: 'Repos', lines: repos.filter((r) => r.lines.length) },
      { label: 'Extensions', lines: addedLines(board, floorSubject(f)) },
    ),
  }
}

/** A showing as a line of its worker's menu, ticked while open. */
const shownLine = (c: Card, s: CardShown, ctx: MenuContext): MenuLine => {
  const subject = shownSubject(c, s).key
  return { id: subject, label: shownTitles(c.shown)(s), hint: s.target, open: isOpen(ctx, subject), does: { t: 'display', subject } }
}

/** A verb's icon as a line carries it, where its words name one. */
const iconOfVerb = (id: VerbId): { icon?: IconName } => (VERB_WORDS[id].icon ? { icon: VERB_WORDS[id].icon } : {})

/**
 * A worker's menu: its verbs, its branch and its id to copy, then its showings, earlier conversations and extensions'
 * actions. Its processes are one line, `End 3 processes…`, which asks with them listed; none while it works (`listedCardActions`).
 */
const cardMenu = (board: Board, c: Card, ctx: MenuContext): SubjectMenu => {
  const key = `card:${c.id}`
  const verbs = listedCardActions(c).map((a): MenuLine => {
    const id = verbId('card', a.verb)
    const words = VERB_WORDS[id]
    const pane = PANE_OF[id]
    return { id, label: a.verb === 'reap' ? reapLine(c) : words.label, hint: verbHint('card', a.verb, c), ...(words.destructive && { destructive: true as const }), ...iconOfVerb(id), ...(pane && { open: isOpen(ctx, key, pane) }), does: { t: 'action', subject: 'card', verb: a.verb, id: c.id } }
  })
  const latest = c.conversations.at(-1)
  const earlier = c.conversations.filter((v) => v !== latest).flatMap((v) => v.actions.map((a): MenuLine => ({
    id: `${verbId('conversation', a.verb)}@${v.id}`,
    label: earlierLabel(a.verb, v),
    hint: verbHint('conversation', a.verb, c),
    ...iconOfVerb(verbId('conversation', a.verb)),
    does: { t: 'action', subject: 'conversation', verb: a.verb, id: c.id, conversation: v.id },
  })))
  const copies: MenuLine[] = [
    ...(c.worktree?.branch ? [{ id: 'copy-branch', label: 'Copy its branch', hint: c.worktree.branch, icon: 'branch' as const, does: { t: 'copy' as const, text: c.worktree.branch, what: 'its branch' } }] : []),
    { id: 'copy-id', label: 'Copy its id', hint: c.id, icon: 'copy', does: { t: 'copy', text: c.id, what: 'its id' } },
  ]
  return {
    title: c.callsign,
    groups: groups(
      { label: c.callsign, lines: [...verbs, ...copies] },
      { label: 'Shown', lines: c.shown.map((s) => shownLine(c, s, ctx)).reverse() },
      { label: 'Earlier conversations', lines: earlier },
      { label: 'Extensions', lines: addedLines(board, cardSubject(c)) },
    ),
  }
}

/** The worker's tab a showing's menu goes to: its terminal while it drives, else its brief; none when it offers neither. */
const workerLine = (c: Card): MenuLine[] => {
  const verb = can(c, 'drive') ? 'drive' : can(c, 'brief') ? 'brief' : undefined
  if (!verb) return []
  return [{ id: 'worker', label: `Show ${c.callsign}'s ${verb === 'drive' ? 'terminal' : 'brief'}`, hint: verbHint('card', verb, c), icon: verb === 'drive' ? 'shell' : 'thread', does: { t: 'action', subject: 'card', verb, id: c.id } }]
}

/** A file's full path onto the clipboard, a line of every menu on a file. */
const copyPathLine = (path: string): MenuLine => ({ id: 'copy-path', label: 'Copy path', hint: path, icon: 'copy', does: { t: 'copy', text: path, what: 'the path' } })

/** A file on disk revealed in Finder. */
const revealLine = (path: string): MenuLine => ({ id: 'reveal', label: 'Reveal in Finder', hint: path, icon: 'finder', does: { t: 'file', verb: 'reveal', path } })

/** A file on disk opened in the user's editor. */
const editLine = (path: string): MenuLine => ({ id: 'edit', label: 'Open in your editor', hint: path, icon: 'editor', does: { t: 'file', verb: 'edit', path } })

/** A showing's own lines, by id: a browser tab, a file's Finder, editor and path, and its worker's tab. */
const SHOWN_LINES = {
  out: (c: Card, s: CardShown): MenuLine[] => [{ id: 'out', label: 'Open in a browser tab', hint: s.target, icon: 'remote', does: { t: 'link', href: shownTabHref(c, s) } }],
  reveal: (_: Card, s: CardShown): MenuLine[] => (s.kind === 'file' ? [revealLine(s.target)] : []),
  edit: (_: Card, s: CardShown): MenuLine[] => (s.kind === 'file' ? [editLine(s.target)] : []),
  'copy-path': (_: Card, s: CardShown): MenuLine[] => (s.kind === 'file' ? [copyPathLine(s.target)] : []),
  worker: (c: Card): MenuLine[] => workerLine(c),
} satisfies Record<string, (c: Card, s: CardShown) => MenuLine[]>

/**
 * The ids of a subject's own menu lines, the same on every subject of its kind, by kind: what a region beside the
 * subject can pin of its menu besides extensions' actions. @since 2.20
 */
export const MENU_LINE_IDS: Readonly<Record<string, readonly string[]>> = { shown: Object.keys(SHOWN_LINES) }

/** A showing's menu, which a click on the showing opens already: so it offers a browser tab and its worker, not itself. */
const shownMenu = (board: Board, c: Card, s: CardShown): SubjectMenu => ({
  title: shownTitle(s),
  groups: groups(
    { label: shownTitle(s), lines: Object.values(SHOWN_LINES).flatMap((line) => line(c, s)) },
    openWithGroup(board, shownSubject(c, s)),
    { label: 'Extensions', lines: addedLines(board, shownSubject(c, s)) },
  ),
})

/**
 * A kept item's menu, which a click on its row opens already: its file in Finder and the editor, unless an extension
 * contributes it; the item on its own in a browser tab; deleting it, unless an extension contributes it or owns its
 * collection; and extensions' actions on its collection's items.
 */
const itemMenu = (board: Board, project: string, c: FloorCollection, item: FloorItem): SubjectMenu => {
  const file = keptFile(c, item)
  return {
    title: item.tag,
    groups: groups(
      {
        label: item.tag,
        lines: [
          ...(file
            ? ([
                { id: 'reveal', label: 'Reveal in Finder', hint: file, icon: 'finder', does: { t: 'file', verb: 'reveal', path: file } },
                { id: 'edit', label: 'Open in your editor', icon: 'editor', does: { t: 'file', verb: 'edit', path: file } },
                copyPathLine(file),
              ] as const)
            : []),
          { id: 'out', label: 'Open in a browser tab', hint: item.id, icon: 'remote', does: { t: 'link', href: `/${itemPath(project, c.id, item.id)}` } },
          ...(deletable(c, item) ? [{ id: 'unkeep', label: 'Delete…', hint: `The file is deleted for good from ${c.label}.`, destructive: true, does: { t: 'unkeep', project, collection: c.id, id: item.id } } as const] : []),
        ],
      },
      openWithGroup(board, itemSubject(project, c.id, item)),
      { label: 'Extensions', lines: addedLines(board, itemSubject(project, c.id, item)) },
    ),
  }
}

/**
 * A collection's menu, which a press on its tray unfolds already: every item it keeps, its folder in Finder and the
 * editor once it has one (`keptFolder`), and extensions' actions on it.
 */
const collectionMenu = (board: Board, project: string, c: FloorCollection, ctx: MenuContext): SubjectMenu => {
  const key = `collection:${project}/${c.id}`
  const folder = keptFolder(c)
  return {
    title: c.label,
    groups: groups(
      {
        label: c.label,
        lines: [
          { id: 'all', label: 'Every item', hint: keptCount(c.items.length), open: isOpen(ctx, key, COLLECTION_VIEW), does: { t: 'open', subject: key, view: COLLECTION_VIEW } },
          ...(folder
            ? ([
                { id: 'reveal', label: 'Reveal in Finder', hint: folder, icon: 'finder', does: { t: 'file', verb: 'reveal', path: folder } },
                { id: 'edit', label: 'Open in your editor', icon: 'editor', does: { t: 'file', verb: 'edit', path: folder } },
              ] as const)
            : []),
        ],
      },
      { label: 'Extensions', lines: addedLines(board, collectionSubject(project, c)) },
    ),
  }
}

/**
 * Where a document is on disk: in its repo's main checkout, or in the worktree its key names (`doc-copy:`). Undefined
 * when the board holds no floor or repo of that name.
 */
const documentFile = (board: Board, project: string, repo: string, path: string, checkout: string | undefined): string | undefined => {
  const floor = board.floors.find((f) => f.id === project)
  const dir = floor && projectDirs(floor).find((d) => repoName(d) === repo)
  return dir && `${checkout ? worktreePath(dir, checkout) : dir}/${path}`
}

/**
 * Where a document opens in a browser tab of its own: markdown in the doc renderer, drawn by `tower/document` with its
 * read the location's one arg, as a showing's tab is (`shownTabHref`); anything else at its read.
 */
const documentTabHref = (key: string, text: string, path: string): string =>
  mediaTypeOf(path) === 'text/markdown' ? `/r/doc/${hashOf({ view: 'tower/document', subject: key, args: [text] })}` : `/${text}`

/**
 * A document's menu (`doc:` by its home, `doc-copy:` in a checkout), which a click on it opens already: the document in a
 * browser tab, its file in Finder and the editor and its path onto the clipboard where the board holds its floor's dir,
 * and extensions' actions on it.
 */
const documentMenu = (board: Board, key: string, subject: Subject, checkout: string | undefined): SubjectMenu => {
  const { project, repo, path, text } = subject.value as { project: string; repo: string; path: string; text: string }
  const name = base(path)
  const file = documentFile(board, project, repo, path, checkout)
  return {
    title: name,
    groups: groups(
      {
        label: name,
        lines: [
          { id: 'out', label: 'Open in a browser tab', hint: path, icon: 'remote', does: { t: 'link', href: documentTabHref(key, text, path) } },
          ...(file
            ? ([
                { id: 'reveal', label: 'Reveal in Finder', hint: file, icon: 'finder', does: { t: 'file', verb: 'reveal', path: file } },
                { id: 'edit', label: 'Open in your editor', icon: 'editor', does: { t: 'file', verb: 'edit', path: file } },
                copyPathLine(file),
              ] as const)
            : []),
        ],
      },
      openWithGroup(board, subject),
      { label: 'Extensions', lines: addedLines(board, subject) },
    ),
  }
}

/**
 * A message's menu: its markdown as written onto the clipboard, then extensions' actions on it. A message is a viewer
 * subject, so the menu is drawn from what the view that draws it holds.
 */
const messageMenu = (board: Board, subject: Subject): SubjectMenu => {
  const { n, body } = subject.value as { n: number; body: string }
  return {
    title: `m${n}`,
    groups: groups(
      { label: `m${n}`, lines: [{ id: 'copy', label: 'Copy as Markdown', hint: 'The message as written', icon: 'copy', does: { t: 'copy', text: body, what: 'the message as Markdown' } }] },
      { label: 'Extensions', lines: addedLines(board, subject) },
    ),
  }
}

/**
 * A checkout file's menu, which the view that holds it draws already: its file in Finder and the editor and its path
 * onto the clipboard where it has one (`file`), the views that can open its type ("Open with"), then extensions' actions
 * on it. A file is a viewer subject, so the menu is drawn from what the view that draws it holds.
 */
const fileMenu = (board: Board, subject: Subject): SubjectMenu => {
  const { path, file } = subject.value as CheckoutFile
  const name = base(path)
  return {
    title: name,
    groups: groups(
      { label: name, lines: file ? [revealLine(file), editLine(file), copyPathLine(file)] : [] },
      openWithGroup(board, subject),
      { label: 'Extensions', lines: addedLines(board, subject) },
    ),
  }
}

/** Every line of `m`, its submenus' included. */
const linesOf = (m: SubjectMenu): MenuLine[] => m.groups.flatMap((g) => g.lines.flatMap((l) => ('lines' in l ? l.lines : [l])))

/** The id the layout pins a line of a subject's menu by: an extension's action by its own id (`actionId`), any other line by the line's. @since 2.204 */
export const linePin = (l: MenuLine) => (l.does.t === 'added' ? actionId(l.does.action) : l.id)

/** A line a region can draw beside the menu's subject, by the id the layout pins it by. @since 2.20 */
export type MenuPin = { pin: string; line: MenuLine }

/**
 * The lines of `m` a region holding `holds` can draw, each once, by the id its layout pins it by: an extension's action
 * by its own id (`actionId`) where the region holds its kind, any other line by the line's id. Submenus are left out.
 * @since 2.20
 */
export const menuPins = (m: SubjectMenu, holds: readonly Hold[]): MenuPin[] => {
  const pins = m.groups
    .flatMap((g) => g.lines.flatMap((l) => ('lines' in l ? [] : [l])))
    .flatMap((line): MenuPin[] => {
      if (line.does.t === 'added' && !heldActions(holds, [line.does.action]).length) return []
      return [{ pin: linePin(line), line }]
    })
  return pins.filter((p, n) => pins.findIndex((q) => q.pin === p.pin) === n)
}

/** `m`, its line ids each once: a renderer finds a picked line by its id, so two alike would run one for the other. */
const unique = (key: string, m: SubjectMenu): SubjectMenu => {
  const ids = linesOf(m).map((l) => l.id)
  const twice = ids.find((id, n) => ids.indexOf(id) !== n)
  if (twice !== undefined) throw new Error(`subjectMenu: ${key}'s menu has two lines with the id ${twice}: each line's id must be its own`)
  return m
}

/**
 * The worker `id` names: the board's, else one the renderer holds (`ctx.held`), a worker the board left out that its
 * floor's archive still has, whose card and showings the renderer draws.
 */
const cardAt = (board: Board, id: string, ctx: MenuContext): Card | undefined => {
  const onBoard = board.floors.flatMap((f) => f.cards).find((c) => c.id === id)
  if (onBoard) return onBoard
  const held = ctx.held?.(`card:${id}`)
  return held?.kind === 'card' ? (held.value as Card) : undefined
}

/**
 * The menu of the subject `key` names (`floor:<project>`, `card:<id>`, `shown:<card>/<at>`, a kept item's
 * `item.<collection>:<project>/<id>`, a floor's collection's `collection:<project>/<id>`, @since 2.188, a document's
 * `doc:<project>/<repo>/<path>` or its copy's `doc-copy:<checkout>/<project>/<repo>/<path>`, @since 2.190) as the board holds it now:
 * its verbs, each run with the call the board offers; then what it holds: a floor its archive, collections, shelf,
 * repos (a shell, the editor and the web page of each) and what extensions offer on it; a worker its branch and id to copy (@since 2.%NEXT:tower%), its showings, earlier
 * conversations and extensions' actions, its processes one verb; a showing a browser tab, its worker's tab and extensions'
 * actions; a kept item its file, a browser tab, deleting it and extensions' actions; a collection every item, its
 * folder and extensions' actions; a document a browser tab, its file and extensions' actions; a message the renderer
 * holds (`message:<n>`, `ctx.held`, @since 2.190) its markdown copied and extensions' actions; a checkout file the
 * renderer holds (`file:<card>/<repo>/<path>`, `ctx.held`, @since 2.209) its file in Finder and the editor, its
 * path copied, "Open with" and extensions' actions. A worker the board left out, and its showings, are found among
 * what the renderer holds (`card:<id>` through `ctx.held`, @since 2.211). A menu never offers what a click
 * on its subject does already. Ticks (`open`) for what `ctx.open` holds.
 * Each line's id is its own in the menu, and a menu that would hold two alike throws. Undefined for a key the board
 * doesn't hold, or of another kind, and for a held file with nothing to offer.
 */
export const subjectMenu = (board: Board, key: string, ctx: MenuContext): SubjectMenu | undefined => {
  const at = key.indexOf(':')
  if (at < 0) return undefined
  const kind = key.slice(0, at)
  const rest = key.slice(at + 1)
  if (kind === 'floor') {
    const f = board.floors.find((g) => g.id === rest)
    return f && unique(key, floorMenu(board, f, ctx))
  }
  if (kind === 'collection') {
    const slash = rest.indexOf('/')
    const c = board.floors.find((f) => f.id === rest.slice(0, slash))?.collections.find((d) => d.id === rest.slice(slash + 1))
    return c && unique(key, collectionMenu(board, rest.slice(0, slash), c, ctx))
  }
  if (kind.startsWith('item.')) {
    const slash = rest.indexOf('/')
    const c = board.floors.find((f) => f.id === rest.slice(0, slash))?.collections.find((d) => d.id === kind.slice('item.'.length))
    const item = c?.items.find((i) => i.id === rest.slice(slash + 1))
    return c && item && unique(key, itemMenu(board, rest.slice(0, slash), c, item))
  }
  const ref = documentReference(key)
  if (ref) {
    const subject = subjectAt(board, key)
    return subject && unique(key, documentMenu(board, key, subject, ref.checkout))
  }
  if (kind === 'card') {
    const c = cardAt(board, rest, ctx)
    return c && unique(key, cardMenu(board, c, ctx))
  }
  if (kind === 'shown') {
    const slash = rest.lastIndexOf('/')
    const c = cardAt(board, rest.slice(0, slash), ctx)
    const s = c?.shown.find((t) => String(t.at) === rest.slice(slash + 1))
    return c && s && unique(key, shownMenu(board, c, s))
  }
  const held = ctx.held?.(key)
  if (held?.kind === 'message') return unique(key, messageMenu(board, held))
  if (held?.kind !== 'file') return undefined
  const m = fileMenu(board, held)
  return m.groups.length ? unique(key, m) : undefined
}
