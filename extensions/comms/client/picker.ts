/**
 * The reaction picker's body inside its `<tower-popover>`: a row of the user's recent emoji and the fixed picks, and
 * behind its More button every emoji, searched by name. The search box keeps the focus while the arrow keys move
 * through the grid and Enter reacts with the emoji they reached; a press on an emoji reacts with it.
 */
import { toolbarButtonHtml, toolbarHtml } from '/lib/elements.js'
import { ICON } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { type EmojiGroup, type Move, COLUMNS, movedTo, rowsOf, sectionsOf } from './emoji.ts'

/** What the picker always offers to react with, each with the name a screen reader and a tip say. */
export const PICKS = [
  ['👍', 'Thumbs up'],
  ['✅', 'Done'],
  ['👀', 'Looking'],
  ['🎉', 'Party'],
  ['❤️', 'Heart'],
  ['😄', 'Smile'],
  ['🙏', 'Thanks'],
  ['🚀', 'Rocket'],
] as const

/** The emoji of the fixed picks, which the recent ones leave out. */
export const FIXED: ReadonlySet<string> = new Set(PICKS.map(([emoji]) => emoji))

/** The size of an emoji's square in the row and the grid, in pixels. */
const CELL = 34
/** The room the grid leaves beside its columns for a scrollbar that takes space, in pixels. */
const SCROLLBAR = 16

export const PICKER_CSS = `
  & .picker [data-tower-popover="body"] { padding: var(--sp-2xs); }
  & .picker :is(button, [role="option"]) { width: ${CELL}px; height: ${CELL}px; padding: 0; border: 0; border-radius: var(--radius-control); background: none; font-size: 19px; line-height: 1; cursor: pointer; }
  & .picker button:hover, & .picker [role="option"].active { background: var(--hover); }
  & .picker :is(button[aria-pressed="true"], [role="option"][aria-selected="true"]) { background: var(--selected-fill); }
  & .picker button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .picker button[data-emoji-more] { color: var(--muted); }
  & .picker button[data-emoji-more] svg { width: var(--icon-m); height: var(--icon-m); }
  & .picker .recent { margin-inline-end: var(--sp-s); }
  & .picker .all { display: flex; flex-direction: column; gap: var(--sp-xs); width: ${COLUMNS * CELL + SCROLLBAR}px; max-width: 100%; }
  & .picker :is(.all, .quick)[hidden] { display: none; }
  & .picker .search { min-width: 0; padding: var(--sp-s) var(--sp-m); font: var(--fs-m)/1.3 var(--ui); color: var(--ink);
    background: var(--panel-2); border: 1px solid var(--line-strong); border-radius: var(--radius-control); }
  & .picker .search:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  & .picker .grid { height: min(${CELL * 8}px, 45dvh); overflow: hidden auto; overscroll-behavior: contain; outline: none; }
  & .picker .cells { display: grid; grid-template-columns: repeat(${COLUMNS}, ${CELL}px); }
  & .picker [role="option"] { display: grid; place-items: center; font-size: 22px; user-select: none; }
  & .picker .grid:focus-within [role="option"].active, & .picker .all:has(.search:focus) [role="option"].active { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .picker .heading { position: sticky; top: 0; z-index: 1; margin: 0; padding: var(--sp-xs) var(--sp-xs) var(--sp-2xs); background: var(--panel);
    font-size: var(--fs-s); color: var(--muted); }
  & .picker .none { margin: 0; padding: var(--sp-l) var(--sp-xs); color: var(--muted); font-size: var(--fs-m); }
  & .picker .named { min-height: 1.4em; margin: 0; padding-inline: var(--sp-xs); color: var(--muted); font-size: var(--fs-s);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`

/** An emoji's name, by the emoji, once every emoji is read. */
let names: ReadonlyMap<string, string> = new Map()

/** Every emoji past the fixed picks, read once on the page from the file beside this module; a read that fails is tried again. */
let groups: Promise<EmojiGroup[]> | undefined
export const emojiGroups = () =>
  (groups ??= fetch(new URL('emoji.json', import.meta.url))
    .then((res) => (res.ok ? (res.json() as Promise<EmojiGroup[]>) : Promise.reject(new Error(`The emoji list didn't load (${res.status}): reload the page.`))))
    .then((read) => {
      names = new Map(read.flatMap(([, emoji]) => emoji.map(([e, name]) => [e, name] as const)))
      return read
    })
    .catch((err: Error) => {
      groups = undefined
      throw err
    }))

const ARROWS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export type Picker = {
  /** Draws the row for the message the picker opens for: `recent` first, each emoji pressed when the user gave it. */
  offer(recent: readonly string[], mine: (emoji: string) => boolean): void
}

/**
 * Fills the picker `pop`, whose id is `id`: `react` reacts with an emoji Enter reached in the grid, as a press on any
 * of its emoji does through the page's own click handler, by its `data-emoji-pick`.
 */
export const pickerOf = (pop: HTMLElementTagNameMap['tower-popover'], id: string, react: (emoji: string) => void, failed: (err: Error) => void): Picker => {
  const gridId = `${id}-grid`
  pop.body.innerHTML = `<div class="quick">${toolbarHtml('React with')}</div><div class="all" hidden>
    <input class="search" type="text" role="combobox" aria-label="Search emoji" placeholder="Search emoji" aria-expanded="true" aria-controls="${gridId}" aria-autocomplete="list" autocomplete="off" spellcheck="false">
    <div class="grid" id="${gridId}" role="listbox" aria-label="Emoji" tabindex="-1"></div>
    <p class="named" aria-hidden="true"></p></div>`
  const quick = pop.body.querySelector<HTMLElement>('.quick')!
  const all = pop.body.querySelector<HTMLElement>('.all')!
  const toolbar = quick.querySelector('tower-toolbar')!
  const search = all.querySelector<HTMLInputElement>('.search')!
  const grid = all.querySelector<HTMLElement>('.grid')!
  const named = all.querySelector<HTMLElement>('.named')!
  let mine: (emoji: string) => boolean = () => false
  let drawnRecent: string | undefined
  let every: EmojiGroup[] = []
  let shown: { emoji: string; name: string }[] = []
  let rows: number[][] = []
  let active = 0

  const cellOf = (i: number) => grid.querySelector<HTMLElement>(`#${gridId}-${i}`)
  const activate = (i: number, scroll: boolean) => {
    cellOf(active)?.classList.remove('active')
    active = i
    const cell = cellOf(i)
    const e = shown[i]
    if (!cell || !e) {
      search.removeAttribute('aria-activedescendant')
      named.textContent = ''
      return
    }
    cell.classList.add('active')
    search.setAttribute('aria-activedescendant', cell.id)
    named.textContent = `${e.emoji} ${e.name}`
    if (scroll) cell.scrollIntoView({ block: 'nearest' })
  }

  const draw = () => {
    const sections = sectionsOf(every, search.value)
    shown = sections.flatMap((s) => s.emoji.map(([emoji, name]) => ({ emoji, name })))
    rows = rowsOf(sections)
    let at = 0
    grid.innerHTML = sections.length
      ? sections
          .map((s) => {
            const cells = s.emoji
              .map(([emoji, name]) => `<span role="option" id="${gridId}-${at++}" data-emoji-pick="${esc(emoji)}" aria-label="${esc(name)}" aria-selected="${mine(emoji)}">${esc(emoji)}</span>`)
              .join('')
            return `${s.heading ? `<p class="heading" aria-hidden="true">${esc(s.heading)}</p>` : ''}<div class="cells" role="group"${s.heading ? ` aria-label="${esc(s.heading)}"` : ''}>${cells}</div>`
          })
          .join('')
      : `<p class="none">No emoji named “${esc(search.value.trim())}”. Try another word.</p>`
    grid.scrollTop = 0
    activate(0, false)
  }

  const openAll = async () => {
    every = await emojiGroups()
    quick.hidden = true
    all.hidden = false
    draw()
    if (matchMedia('(pointer: coarse)').matches) grid.focus({ preventScroll: true })
    else search.focus()
  }

  quick.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-emoji-more]')) void openAll().catch(failed)
  })
  search.addEventListener('input', draw)
  search.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    if (ARROWS.has(e.key) || ((e.key === 'Home' || e.key === 'End') && !search.value)) {
      e.preventDefault()
      activate(movedTo(rows, active, e.key as Move), true)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const picked = shown[active]
      if (picked) react(picked.emoji)
    }
  })
  /** A press in the grid keeps the focus in the search box, or the popover would see it leave. */
  grid.addEventListener('mousedown', (e) => {
    if (document.activeElement === search) e.preventDefault()
  })
  grid.addEventListener('pointermove', (e) => {
    const cell = (e.target as Element).closest<HTMLElement>('[role="option"]')
    if (cell && e.pointerType === 'mouse') activate(Number(cell.id.slice(gridId.length + 1)), false)
  })
  /** Back to the row, as the picker opens again: closed by the page's `open`, it hears no `openchange`. */
  const toRow = () => {
    quick.hidden = false
    all.hidden = true
    search.value = ''
    grid.replaceChildren()
    shown = []
  }
  pop.addEventListener('openchange', (e) => {
    if (e.target === pop && !(e as CustomEvent<{ value: boolean }>).detail.value) toRow()
  })

  /** Names each recent emoji drawn before every emoji's name was read, in place, so an open row keeps its focus. */
  const nameRecent = () => {
    for (const b of toolbar.querySelectorAll<HTMLElement>('[data-emoji-pick]:not([aria-label])')) {
      const name = names.get(b.dataset.emojiPick!)
      if (name) b.ariaLabel = b.dataset.tip = name
    }
  }

  return {
    offer(recent, isMine) {
      mine = isMine
      if (quick.hidden) toRow()
      const key = recent.join(' ')
      if (key !== drawnRecent) {
        drawnRecent = key
        const button = (emoji: string, name: string | undefined, cls = '') =>
          toolbarButtonHtml(
            `<button type="button" data-owned="attributes"${cls && ` class="${cls}"`} data-emoji-pick="${esc(emoji)}"${name ? ` aria-label="${esc(name)}" data-tip="${esc(name)}"` : ''} aria-pressed="false">${esc(emoji)}</button>`,
          )
        toolbar.body.innerHTML = [
          ...recent.map((emoji, i) => button(emoji, names.get(emoji), i === recent.length - 1 ? 'recent' : '')),
          ...PICKS.map(([emoji, name]) => button(emoji, name)),
          toolbarButtonHtml(`<button type="button" data-owned="attributes" data-emoji-more aria-label="More emoji" data-tip="More emoji">${ICON.more}</button>`),
        ].join('')
      }
      for (const b of toolbar.querySelectorAll<HTMLElement>('[data-emoji-pick]')) b.ariaPressed = String(mine(b.dataset.emojiPick!))
      if (recent.some((emoji) => !names.has(emoji))) void emojiGroups().then(nameRecent, failed)
    },
  }
}
