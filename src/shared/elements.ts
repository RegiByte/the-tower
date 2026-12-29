/**
 * The html of the tower's elements (`/lib-ui/`), for views that draw as strings: each builder writes a `tower-*` tag
 * with its attributes, marked as the morph must leave it. Drawing the tag defines nothing: a library module that draws it
 * defines it as served (`LIB_DEFINES` of `served.ts`); otherwise the page, or the extension
 * client that draws it, imports the element's module (`/lib-ui/combobox.js`, `/lib-ui/menu.js`) once.
 */
import { esc } from './format.ts'
import { domId } from './dom-id.ts'

/** An option of a `<tower-combobox>`: one to choose, a named group of them, or a line between them. */
export type ComboboxOption =
  | { value: string; label: string; keywords?: string[]; disabled?: boolean }
  | { type: 'group'; label: string; items: ComboboxOption[] }
  | { type: 'separator' }

/**
 * What a `<tower-combobox>` draws: its options, the value chosen (none when absent) and its words. Its id is
 * `domId(place, name)`, `name` the field it submits. It is named by its own `label`, or by the element drawn apart
 * whose id is `labelledby`, when the label around it holds more than words. `custom`: text typed that matches no
 * option is chosen by Enter too.
 */
export type Combobox = {
  place: string
  name: string
  placeholder?: string
  empty?: string
  value?: string | null
  options: ComboboxOption[]
  disabled?: boolean
  required?: boolean
  custom?: boolean
} & ({ label: string; labelledby?: never } | { labelledby: string; label?: never })

/** One attribute, or nothing for an absent value; `true` writes a bare one. */
const attribute = (name: string, value: string | boolean | null | undefined) =>
  value === undefined || value === null || value === false ? '' : value === true ? ` ${name}` : ` ${name}="${esc(value)}"`

/** A `<tower-combobox>`: a text box filtering `options` to choose one, the value kept by its `valuechange` written back as `value`. */
export const comboboxHtml = (c: Combobox): string =>
  `<tower-combobox${attribute('id', domId(c.place, c.name))}${attribute('name', c.name)}${attribute('label', c.label)}${attribute('labelledby', c.labelledby)}${attribute('placeholder', c.placeholder)}` +
  `${attribute('empty', c.empty)}${attribute('value', c.value)}${attribute('options', JSON.stringify(c.options))}` +
  `${attribute('disabled', c.disabled)}${attribute('required', c.required)}${attribute('custom', c.custom)} data-owned="children"></tower-combobox>`

/** The id of the one subject menu a page holds: every subject's area and button open it. */
export const SUBJECT_MENU = 'subject-menu'

/** The page's subject menu, drawn once: its owner fills it for the subject it opens for, on `payloadchange`. */
export const subjectMenuHtml = (): string => `<tower-menu id="${SUBJECT_MENU}" data-owned="children"></tower-menu>`

/**
 * A subject's own markup, `html`, made the place its menu opens: a right-click, the context-menu key on what is focused
 * in it, or a long press opens the subject menu for `key` (a subject key, `card:<id>`) at the pointer. Its id is
 * `domId(place, key)`, `place` naming where it is drawn (`row`), so a redraw finds it again.
 */
export const subjectAreaHtml = (place: string, key: string, html: string): string =>
  `<tower-menu-area id="${esc(domId(place, key))}" for="${SUBJECT_MENU}" payload="${esc(key)}">${html}</tower-menu-area>`

/** The ⋯ button that opens the subject menu for `key` from a press or the keyboard, named `label`; its id is `domId(<place>/menu, key)`. */
export const subjectButtonHtml = (place: string, key: string, label: string): string =>
  `<tower-menu-button id="${esc(domId(`${place}/menu`, key))}" for="${SUBJECT_MENU}" payload="${esc(key)}" label="${esc(label)}" data-owned="children"></tower-menu-button>`

/** A subject's markup, `row`, as an area at `place` with its ⋯ button, named `label`, drawn at its end. */
export const subjectHtml = (place: string, key: string, label: string, row: string): string =>
  subjectAreaHtml(place, key, row + subjectButtonHtml(place, key, label))

/** Where a `<tower-popover>` opens beside its button: the side, then how it lines up along it. */
export type PopoverPlace = {
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  /** `auto`: a sheet from the bottom of a small touch screen, beside its button elsewhere; `sheet`: a sheet everywhere. @since 2.%NEXT:tower% */
  presentation?: 'auto' | 'sheet'
}

/**
 * A `<tower-popover>` with the id `id`, named `label`, opening beside its button at `place`; fill its `body` once it is
 * in the page. `cls` is a class for the page's own selectors.
 */
export const popoverHtml = (id: string, label: string, place: PopoverPlace = {}, cls?: string): string =>
  `<tower-popover${attribute('id', id)}${attribute('class', cls)}${attribute('label', label)}${attribute('side', place.side)}${attribute('align', place.align)}${attribute('presentation', place.presentation)} data-owned="children"></tower-popover>`

/**
 * The page's own `button` html made the button that opens the `<tower-popover>` with the id `id`. Mark the button
 * `data-owned="attributes"`, so a redraw keeps the ARIA and the anchor the popover writes on it.
 */
export const popoverButtonHtml = (id: string, button: string): string => `<tower-popover-button${attribute('for', id)}>${button}</tower-popover-button>`

/** The edge a `<tower-drawer>` comes from. */
export type DrawerSide = 'bottom' | 'top' | 'left' | 'right'

/** A `<tower-drawer>` titled `label`, coming from `side`; fill its `body` once it is in the page. `cls` is a class for the page's own selectors. */
export const drawerHtml = (label: string, side: DrawerSide, cls?: string): string =>
  `<tower-drawer${attribute('class', cls)}${attribute('label', label)}${attribute('side', side)} data-owned="children"></tower-drawer>`

/** A `<tower-toolbar>` named `label`: put its buttons in its `body` once it is in the page, each through `toolbarButtonHtml`. */
export const toolbarHtml = (label: string, cls?: string): string => `<tower-toolbar${attribute('class', cls)}${attribute('label', label)} data-owned="children"></tower-toolbar>`

/**
 * The page's own `button` html made a button of a `<tower-toolbar>`. Mark the button `data-owned="attributes"`, so a
 * redraw keeps the `tabindex` the toolbar writes on it.
 */
export const toolbarButtonHtml = (button: string): string => `<tower-toolbar-button>${button}</tower-toolbar-button>`

/** A `<tower-menu>` of its own, with the id `id`, which its owner fills and opens with `openAt`. */
export const menuHtml = (id: string, cls?: string): string => `<tower-menu${attribute('id', id)}${attribute('class', cls)} data-owned="children"></tower-menu>`

/**
 * An option of a `<tower-choice>`: its value, its words, a mark drawn before them (`icon`, an svg's html), its tip, and
 * `data`, each key written on its item as a `data-<key>` attribute for a page whose wiring reads a pressed item.
 */
export type ChoiceOption = { value: string; label: string; tip?: string; icon?: string; disabled?: boolean; data?: Record<string, string> }

/**
 * What a `<tower-choice>` draws: its options, the value chosen, its accessible name, and `attrs`, more attributes of the
 * page's own (a `data-` mark its wiring finds it by) written as given, already escaped.
 */
export type Choice = { label: string; value: string | null; options: ChoiceOption[]; name?: string; disabled?: boolean; attrs?: string }

/** A `<tower-choice>`: one value among a few, the value kept by its `valuechange` written back as `value`. */
export const choiceHtml = (c: Choice): string =>
  `<tower-choice${attribute('label', c.label)}${attribute('value', c.value)}${attribute('name', c.name)}${attribute('options', JSON.stringify(c.options))}` +
  `${attribute('disabled', c.disabled)}${c.attrs ? ` ${c.attrs}` : ''} data-owned="children"></tower-choice>`

/**
 * An entry of a `<tower-listbox>`: an option, its words (what typing finds, and what it shows without `html`) and the
 * markup it shows instead, written as given; or a heading naming the options after it, up to the next.
 */
export type ListboxEntry = { value: string; label: string; html?: string; disabled?: boolean } | { heading: string }

/**
 * What a `<tower-listbox>` draws: its entries, the values chosen, its accessible name, whether several can be chosen,
 * and `attrs`, more attributes of the page's own written as given, already escaped.
 */
export type Listbox = { label: string; value: string[]; options: ListboxEntry[]; multiple?: boolean; disabled?: boolean; attrs?: string }

/** A `<tower-listbox>`: options that stay in view, the values kept by its `valuechange` written back as `value`. */
export const listboxHtml = (l: Listbox): string =>
  `<tower-listbox${attribute('label', l.label)}${attribute('multiple', l.multiple)}${attribute('value', JSON.stringify(l.value))}${attribute('options', JSON.stringify(l.options))}` +
  `${attribute('disabled', l.disabled)}${l.attrs ? ` ${l.attrs}` : ''} data-owned="children"></tower-listbox>`

/** A tab of a `<tower-tabs>`. */
export type TabsTab = { value: string; label: string; disabled?: boolean }

/**
 * A `<tower-tabs>` with the id `id`, named `label`, showing the tab `value` (the first when null); fill each panel by
 * `panel(value)` once it is in the page.
 */
export const tabsHtml = (id: string, label: string, tabs: TabsTab[], value: string | null, orientation: 'horizontal' | 'vertical' = 'horizontal'): string =>
  `<tower-tabs${attribute('id', id)}${attribute('label', label)}${attribute('orientation', orientation)}${attribute('value', value)}${attribute('tabs', JSON.stringify(tabs))} data-owned="children"></tower-tabs>`
