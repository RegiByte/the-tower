/**
 * The Library: what workers showed the user, each floor's shelf and its collections, each a row leading to its list or
 * its document; and the rows of one list, which give a document opened from it its neighbours in the list. Pure.
 */
import { shelfKind, shelfSource, shownTitles } from '/lib/cards.js'
import { dateInName } from '/lib/view.js'
import { domId } from '/lib/morph.js'
import { base, esc, tagOf, when } from '/lib/words.js'
import { ago } from './inbox.js'

/**
 * @import { Board, Card, Floor, FloorCollection, ShelfEntry } from '/lib/board.js'
 * @import { ListRow } from '/lib/view.js'
 */

/**
 * A file of a list as the titles reads answer it (`titles/collection/...`, `titles/shelf/...`): its id, title, first line and when it last changed.
 * @typedef {{ id: string, title: string, line: string, modifiedAt: number }} Headline
 */

export const ICON = {
  shown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 20h18M5 20V5h3v15M10 20V8h3v12M15 20l2.5-13 3 .6L18 20"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
}

/**
 * A location's args as a route writes them after `~`, each encoded and joined by `/`: none, one (the file of a shelf
 * entry, an image of a document by its read), or several (a Messages thread and the message in it). Undefined for none.
 * @param {(string | undefined)[]} args
 */
export const argsPart = (args) => {
  const given = args.filter((a) => a !== undefined)
  return given.length ? given.map(encodeURIComponent).join('/') : undefined
}

/** A route's args read back from what `argsPart` wrote. @param {string | undefined} part @returns {string[]} */
export const argsOf = (part) => (part === undefined ? [] : part.split('/').map(decodeURIComponent))

/** @param {string | undefined} part */
const tail = (part) => (part === undefined ? '' : `~${part}`)

/** A document's route: its subject, and the args of the view it is drawn in. @param {string} key @param {(string | undefined)[]} args */
export const docHash = (key, ...args) => `#d/${encodeURIComponent(key)}${tail(argsPart(args))}`

/** A subject's route in a view the location names, with its args. @param {string} view @param {string} key @param {(string | undefined)[]} args */
export const viewHash = (view, key, ...args) => `#v/${view}/${encodeURIComponent(key)}${tail(argsPart(args))}`

/** A list's route: a collection's (`collection:<project>/<id>`) or a markdown shelf entry's (`shelf:<project>/<n>`). @param {string} key */
export const listHash = (key) => `#l/${encodeURIComponent(key)}`

/** Every file a worker on the board showed, newest first. @param {Card[]} cards */
export const shownAll = (cards) =>
  cards
    .flatMap((c) => c.shown.filter((s) => s.kind === 'file').map((s) => ({ c, s, key: `shown:${c.id}/${s.at}` })))
    .sort((a, b) => b.s.at - a.s.at)

/** @param {string} id @param {string} href @param {string} icon @param {string} title @param {string} line @param {string} [right] @param {string} [attrs] */
const linkRow = (id, href, icon, title, line, right = '', attrs = '') =>
  `<a class="row" id="${domId('lib', id)}" href="${esc(href)}"${attrs}><span class="icon">${icon}</span><span class="main"><span class="top"><span class="call">${esc(title)}</span>${right}</span><span class="gist">${line}</span></span><span class="chev" aria-hidden="true">›</span></a>`

/**
 * Where a shelf entry's row leads: a markdown entry to its list, a `link` entry to its page in a new tab, as it refuses
 * to be framed; any other to the entry drawn by `tower/shelf`.
 * @param {string} project @param {number} n @param {ShelfEntry} entry
 */
const shelfRow = (project, n, entry) => {
  const kind = shelfKind(entry)
  const key = `shelf:${project}/${n}`
  if (kind === 'link') return linkRow(key, /** @type {{ link: string }} */ (entry).link, ICON.shelf, entry.label, esc(shelfSource(entry)), '', ' target="_blank" rel="noreferrer"')
  return linkRow(key, kind === 'md' ? listHash(key) : docHash(key), kind === 'md' ? ICON.folder : ICON.shelf, entry.label, esc(shelfSource(entry)))
}

/** @param {Floor} f @param {FloorCollection} c */
const collectionRow = (f, c) => {
  const latest = c.items.toSorted((a, b) => b.modifiedAt - a.modifiedAt)[0]
  return linkRow(`collection:${f.id}/${c.id}`, listHash(`collection:${f.id}/${c.id}`), ICON.folder, c.label, latest ? esc(`latest ${latest.tag} · ${when(latest.modifiedAt)}`) : 'none kept', `<span class="age">${c.items.length}</span>`)
}

/** The Library screen. @param {Board} board @param {(project: string) => string} floorHtml */
export const libraryHtml = (board, floorHtml) => {
  const shown = shownAll(board.floors.flatMap((f) => f.cards))
  const titleOf = shownTitles(shown.map(({ s }) => s))
  const many = board.floors.length > 1
  const head = (/** @type {Floor} */ f, /** @type {string} */ what) => `<h2 class="group-h">${esc(what)}${many ? ` · ${esc(f.name)}` : ''}</h2>`
  const floors = board.floors
    .map((f) => {
      const shelf = (f.shelf ?? []).map((e, n) => shelfRow(f.id, n, e)).join('')
      const kept = f.collections.filter((c) => c.items.length).map((c) => collectionRow(f, c)).join('')
      return `${shelf ? `${head(f, 'Shelf')}<div>${shelf}</div>` : ''}${kept ? `${head(f, 'Collections')}<div>${kept}</div>` : ''}`
    })
    .join('')
  return `<div class="scroll" data-scroller>${
    shown.length
      ? `<h2 class="group-h">Shown to you <span class="count">${shown.length}</span></h2><div>${shown
          .map(({ c, s, key }) => linkRow(key, docHash(key), ICON.shown, titleOf(s), `shown by ${esc(c.callsign)} ${floorHtml(c.project)}`, `<span class="age">${esc(ago(s.at))}</span>`))
          .join('')}</div>`
      : ''
  }${floors || (shown.length ? '' : '<p class="empty">Nothing is shown, shelved or kept yet.</p>')}</div>`
}

/** A kept item by its tag, as every renderer calls it; any other file by its name. @param {ShelfEntry} entry @param {string} file */
const fileName = (entry, file) => ('item' in entry ? tagOf(file) : base(file).replace(/\.md$/, ''))

/** A collection's items as rows, newest first, titled by their headlines once read. @param {FloorCollection} c @param {Headline[]} titles @returns {ListRow[]} */
export const collectionRows = (c, titles) => {
  const read = new Map(titles.map((t) => [t.id, t]))
  return c.items
    .toSorted((a, b) => b.modifiedAt - a.modifiedAt || b.id.localeCompare(a.id))
    .map((item) => ({ key: item.id, title: read.get(item.id)?.title ?? item.tag, line: read.get(item.id)?.line ?? '', meta: [item.tag, item.keptBy?.callsign].filter(Boolean).join(' · '), at: item.modifiedAt }))
}

/** A markdown shelf entry's files as rows, in the order read. @param {ShelfEntry} entry @param {Headline[]} titles @returns {ListRow[]} */
export const shelfRows = (entry, titles) => titles.map((h) => ({ key: h.id, title: h.title, line: h.line, meta: fileName(entry, h.id), at: dateInName(h.id) }))

/**
 * A list's subject key, and the key of its row, for a document opened from it: a collection's item, or a file of a
 * markdown shelf entry. Undefined for a document of no list.
 * @param {string} key @param {string | undefined} arg @returns {{ list: string, row: string } | undefined}
 */
export const listOfDoc = (key, arg) => {
  const item = /^item\.([^:]+):([^/]+)\/(.+)$/.exec(key)
  if (item) return { list: `collection:${item[2]}/${item[1]}`, row: item[3] }
  return /^shelf:[^/]+\/\d+$/.test(key) && arg !== undefined ? { list: key, row: arg } : undefined
}

/** The route of a list's row: the item's document, or the entry's file. @param {string} list @param {string} row */
export const rowHash = (list, row) => {
  const coll = /^collection:([^/]+)\/(.+)$/.exec(list)
  return coll ? docHash(`item.${coll[2]}:${coll[1]}/${row}`) : docHash(list, row)
}

/** The rows either side of `row` in `rows`, in the list's order. @param {ListRow[]} rows @param {string} row */
export const neighbours = (rows, row) => {
  const at = rows.findIndex((r) => r.key === row)
  return at < 0 ? { previous: undefined, next: undefined } : { previous: rows[at - 1], next: rows[at + 1] }
}
