/**
 * The tower's fields, served as `/lib-ui/fields.js`. Importing it defines `<tower-fields>`: the fields the running
 * extensions publish about one subject (`fieldsAt`, `/lib/board.js`), each as its column names it, `Priority · triage`,
 * with its value and who wrote it and when, or "writer unknown" where its contributor recorded none. It draws nothing
 * at all while no extension publishes a field about its subject, so a host mounts it wherever a subject's detail is
 * drawn and shows no empty section.
 *
 * It reads the board through `window.tower`, and the shapes that type and label the fields through one loader per page
 * (`shapesLoader`), which refetches only the capability whose fingerprint moved: every `<tower-fields>` of a page, and
 * every surface, reads them the same way.
 */
import { type Board, type Field, fieldColumn, fieldsAt, shapesLoader } from '/lib/board.js'
import type { Tower } from '/lib/client.js'
import { componentsLayer } from '/lib/view.js'
import { esc, when } from '/lib/words.js'
import type { ElementContract } from './contract.d.ts'

/** What the element takes, fires and shows. */
export const elements = {
  'tower-fields': {
    attributes: {
      subject: 'Required: the key of the subject whose fields it draws (`card:<id>`, `floor:<project>`, `tasks.task:floor:lab/T-12`). Live.',
    },
    properties: {
      fields: 'The fields it drew last, as `fieldsAt` reads them: empty while no extension publishes one about its subject.',
    },
    events: {},
    states: {
      empty: 'While no extension publishes a field about its subject: it draws nothing and takes no room.',
    },
  },
} satisfies Record<string, ElementContract>

/** A `<tower-fields>` as a script uses it. */
export type TowerFieldsElement = HTMLElement & { readonly fields: readonly Field[] }

declare global {
  interface HTMLElementTagNameMap {
    'tower-fields': TowerFieldsElement
  }
}

/** `window.tower`, from `/tower.js`, when the page loaded it. */
const towerOf = () => (globalThis as unknown as { tower?: Tower }).tower

const CSS = `
tower-fields { display: block; min-width: 0; }
tower-fields:state(empty) { display: none; }
tower-fields dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--sp-xs) var(--sp-xl); margin: 0; font-size: var(--fs-s); }
tower-fields dt { color: var(--faint); }
tower-fields dd { display: flex; flex-direction: column; gap: 2px; margin: 0; min-width: 0; overflow-wrap: anywhere; }
tower-fields .tf-by { color: var(--faint); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
tower-fields code { font-family: var(--mono); white-space: pre-wrap; }
`

let styled = false

/** One loader per page: every element's shapes come from it. */
let loader: ReturnType<typeof shapesLoader> | undefined

/** An open enum's known value's title, when the member's schema names one for `value`. */
const knownTitle = (schema: Field['schema'], value: unknown): string | undefined => {
  const known = (schema.anyOf ?? schema.oneOf) as { const?: unknown; title?: unknown }[] | undefined
  const hit = Array.isArray(known) ? known.find((k) => k && 'const' in k && k.const === value && typeof k.title === 'string') : undefined
  return hit?.title as string | undefined
}

/** A field's value as text, or as data where it is no single word or number. */
const valueHtml = (f: Field): string => {
  const title = knownTitle(f.schema, f.value)
  if (title !== undefined) return esc(title)
  if (typeof f.value === 'string' || typeof f.value === 'number') return esc(String(f.value))
  if (typeof f.value === 'boolean') return f.value ? 'yes' : 'no'
  return `<code>${esc(JSON.stringify(f.value))}</code>`
}

/** Who wrote a field and when, as its contributor recorded it: `triage-pro 1.2 · Jan 3, 14:02`. */
const byLine = (f: Field): string => (f.writer === undefined ? 'writer unknown' : [f.writer.replace('@', ' '), f.at === undefined ? '' : when(f.at)].filter(Boolean).join(' · '))

const fieldsHtml = (fields: readonly Field[]) =>
  `<dl>${fields.map((f) => `<dt>${esc(fieldColumn(f))}</dt><dd><span class="tf-value">${valueHtml(f)}</span><span class="tf-by">${esc(byLine(f))}</span></dd>`).join('')}</dl>`

class TowerFields extends HTMLElement implements TowerFieldsElement {
  static observedAttributes = ['subject']
  #internals = this.attachInternals()
  #fields: readonly Field[] = []
  #board?: Board
  #drawn = 0
  /** What it drew last, so a board that changes none of its fields leaves its DOM, and a selection in it, alone. */
  #html = ''
  #off?: () => void

  get fields() {
    return this.#fields
  }

  connectedCallback() {
    if (!this.getAttribute('subject')) throw new Error('<tower-fields> needs a subject: the key of the subject whose fields it draws')
    const tower = towerOf()
    if (!tower) throw new Error('<tower-fields> reads the board from window.tower: load /tower.js first')
    if (!styled) {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(componentsLayer(CSS))
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
      styled = true
    }
    loader ??= shapesLoader((path) => tower.get(path as 'schema/shapes/<cap>'))
    this.#internals.states.add('empty')
    this.#off = tower.subscribe((board) => {
      this.#board = board
      void this.#draw()
    })
  }

  disconnectedCallback() {
    this.#off?.()
    this.#off = undefined
  }

  attributeChangedCallback() {
    if (this.#board) void this.#draw()
  }

  /** Draws the subject's fields on the board held, once its shapes are loaded; a later board's draw outruns this one. */
  async #draw() {
    const board = this.#board!
    const drawing = ++this.#drawn
    const shapes = await loader!(board)
    if (drawing !== this.#drawn) return
    const fields = fieldsAt(board, shapes, this.getAttribute('subject')!)
    this.#fields = fields
    if (fields.length) this.#internals.states.delete('empty')
    else this.#internals.states.add('empty')
    const html = fields.length ? fieldsHtml(fields) : ''
    if (html !== this.#html) this.innerHTML = this.#html = html
  }
}

customElements.define('tower-fields', TowerFields)
