import { type Board, type Floor, type FloorCollection, itemKey, itemSubject } from '/lib/board.js'
import { viewsOf } from '/lib/layout.js'
import { closeHtml, fileButtonsHtml, fileCall, ICON, itemListCss, keptFolder, type ListRow, type Mount, mountItemList, paintOnce, viewCss, componentsLayer } from '/lib/view.js'
import type { Headline } from '../shared/titles.ts'
import { esc, plural } from '/lib/words.js'

/**
 * `tower/collection`, a collection's view: every item it keeps as a list to search (`mountItemList`), newest first and
 * grouped by month, each titled and summed up by its first line as the tower reads them
 * (`titles/collection/<project>/<collection>`), read again when the items change, opened where the renderer displays it.
 * Its head reveals its folder in Finder and opens it in the editor, once it has one (`keptFolder`). A view on that one collection (`collection.<id>`),
 * such as the drafts editor's new draft, is its `+`. A row opens its
 * item's menu where the renderer lends `kit.menuArea`.
 */

const ID = 'tower/collection'

const STYLE = `${componentsLayer(itemListCss)}
${viewCss(
  ID,
  `& .collection-about { margin: 0; padding: 0 var(--sp-xl); color: var(--faint); font-size: var(--fs-s); line-height: 1.4; }
  & .collection-list { flex: 1; background: var(--panel); border: var(--fit-hair) solid var(--line); border-radius: var(--fit-inner); overflow: hidden; }`,
)}`

export const mount: Mount = (host, { tower, board: first, subject, kit }) => {
  let board = first
  const menuArea = kit.menuArea
  const { project, id } = subject.value as FloorCollection & { project: string }
  const floor = () => board.floors.find((f) => f.id === project) as Floor
  const collection = () => floor().collections.find((c) => c.id === id) as FloorCollection
  /** The view that makes a new item of this collection: one on it alone, `collection.<id>`, on this floor. */
  const maker = () => viewsOf(board).find((v) => v.on.includes(`collection.${id}`) && !v.off?.includes(project))

  host.innerHTML = `<style>${STYLE}</style><div class="shelf-head"></div>${collection().description ? `<p class="collection-about">${esc(collection().description!)}</p>` : ''}<div class="collection-list"></div>`
  const [head, listEl] = [host.querySelector('.shelf-head')!, host.querySelector<HTMLElement>('.collection-list')!]
  const list = mountItemList(listEl, collection().label, 'none kept', (key) => {
    const item = collection().items.find((i) => i.id === key)
    if (item) kit.display(itemSubject(project, id, item))
  })

  /** The headlines as last read, and the items they were read for: read again when an item comes, goes or changes. */
  let titles: Headline[] = []
  let readFor = ''
  const versionOf = (c: FloorCollection) => c.items.map((i) => `${i.id}@${i.modifiedAt}`).join('\n')
  const readTitles = () => {
    const version = versionOf(collection())
    if (version === readFor) return
    readFor = version
    tower.get(`titles/collection/${project}/${id}` as 'titles/collection/<project>/<collection>').then(
      (read) => readFor === version && ((titles = read), draw()),
      (err: Error) => kit.toast(err.message),
    )
  }

  /** Each item as a row, newest first: its title and first line once read, its tag until then. */
  const rows = (c: FloorCollection): ListRow[] => {
    const read = new Map(titles.map((t) => [t.id, t]))
    return c.items
      .toSorted((a, b) => b.modifiedAt - a.modifiedAt || b.id.localeCompare(a.id))
      .map((item) => ({
        key: item.id,
        title: read.get(item.id)?.title ?? item.tag,
        line: read.get(item.id)?.line ?? '',
        meta: [item.tag, item.keptBy?.callsign].filter(Boolean).join(' · '),
        at: item.modifiedAt,
        ...(menuArea && { area: (html: string) => menuArea('collection', itemKey(project, id, item.id), html) }),
      }))
  }

  const draw = () => {
    const [f, c] = [floor(), collection()]
    const make = maker()
    const label = make && `new ${make.words.label.toLowerCase()}`
    const folder = keptFolder(c)
    const plus = make ? `<button data-make aria-label="${esc(label!)}" data-tip="${esc(label!)}">${ICON.plus}</button>` : ''
    paintOnce(head, `<span class="label">${esc(c.label)}</span>${folder ? fileButtonsHtml(folder) : ''}<span class="dim">${esc(f.name)}</span><span class="actions"><small class="dim">${plural(c.items.length, 'item')}</small>${plus}${closeHtml(board.keys)}</span>`)
    list.draw(rows(c))
    readTitles()
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (target.closest('[data-home]')) return kit.display('board')
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    const make = target.closest('[data-make]') && maker()
    if (make) return kit.display(subject.key, { view: make.id })
  })

  draw()

  return {
    update(next: Board) {
      board = next
      draw()
    },
    close() {},
  }
}
