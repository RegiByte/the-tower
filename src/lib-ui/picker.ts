/** A host frames <tower-picker data-owned="children"> and renders the choices its pick event reports. */
import './sdk.ts'
import type { ElementContract } from './contract.d.ts'
import type { PickOption, PickResults } from '/lib/elements.js'
import { ICON, runtimeIcon } from '/lib/view.js'
import { esc } from '/lib/words.js'

export const elements = {
  'tower-picker': {
    attributes: {
      label: 'Accessible name of the search box.',
      placeholder: 'Prompt when empty.',
      chosen: 'JSON array of chosen option keys. Write it back after pick.',
    },
    properties: {
      search: 'Assign an async function of query returning PickResults from pickable in /lib/elements.js. Include all matches for Show all.',
      box: 'The input, for focus.',
      open: 'Whether the results are open.',
    },
    events: {
      pick: 'Bubbles with detail {add, remove}, arrays of PickOption. A paste adds exact IDs once, never private conversations.',
      boundary: 'Bubbles with detail {key} for Backspace or ArrowLeft in the empty box, for a host with tokens.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

declare global {
  interface HTMLElementTagNameMap {
    'tower-picker': TowerPicker
  }
}

const LIMIT = 3
const faces = { user: ICON.person, channel: '', document: ICON.doc, direct: ICON.lock, thread: ICON.thread }
const face = (o: PickOption) => o.kind === 'worker' ? runtimeIcon(o.runtime) : faces[o.kind]

const nameOf = (o: PickOption) => [o.kind === 'thread' && o.key, o.label, o.hint, o.kind === 'worker' && o.state.word].filter(Boolean).join(', ')

const optionHtml = (o: PickOption) => {
  const state = o.kind === 'worker' ? `<small><span class="lamp ${esc(o.state.lamp)}"></span><span>${esc(o.state.word)}</span></small>` : ''
  const id = o.kind === 'thread' ? `<code>${esc(o.key)}</code> ` : ''
  return `<ui-combobox-item value="${esc(o.key)}" label="${esc(o.label)}" title="${esc(nameOf(o))}">
    ${face(o)}<span>${id}${esc(o.label)}<small>${esc(o.hint)}</small></span>${state}<ui-combobox-item-indicator></ui-combobox-item-indicator>
  </ui-combobox-item>`
}

const isId = (s: string) => /^(?:m\d+|@?[a-z][a-z0-9]*-\d+|@user|#[^\s,]+)$/i.test(s)
const exact = (o: PickOption, token: string) => {
  if (o.kind === 'user') return token === '@user'
  if (o.kind === 'worker') return token.replace(/^@/, '') === o.label.toLowerCase()
  if (o.kind === 'thread') return token === o.key
  return o.kind === 'channel' && token === o.label.toLowerCase()
}

function pasteQueries(text: string) {
  const queries: string[] = []
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const last = queries.at(-1)
    if (last && !isId(last) && !isId(token)) queries[queries.length - 1] += ' ' + token
    else queries.push(token)
  }
  return [...new Set(queries)]
}

const pasted = (tokens: string[], results: PickResults[]) => {
  const added = new Map<string, PickOption>()
  const rest: string[] = []
  const notices: string[] = []
  const byLabel = new Map<string, PickOption[]>()
  const seen = new Set<string>()
  results.forEach(({ groups: matches, notice }, i) => {
    const token = tokens[i]
    const id = isId(token)
    const rows = id ? matches.flatMap(g => g.items).filter(o => exact(o, token.toLowerCase())) : []
    if (rows.length === 1) added.set(rows[0].key, rows[0])
    else {
      rest.push(token)
      if (rows.length) notices.push(`Choose which ${token}.`)
      else if (notice.toLowerCase().includes(token.toLowerCase()) || (!id && matches.length)) {
        if (notice) notices.push(notice)
      } else notices.push(`No match for ${token}. ${notice}`.trim())
      for (const { label, items } of matches) {
        for (const item of items) {
          if (seen.has(item.key)) continue
          seen.add(item.key)
          if (!byLabel.has(label)) byLabel.set(label, [])
          byLabel.get(label)!.push(item)
        }
      }
    }
  })
  const groups = [...byLabel].map(([label, items]) => ({ label, items }))
  return { added, rest, groups, notice: notices.join(' ') }
}

class TowerPicker extends HTMLElement {
  static observedAttributes = Object.keys(elements['tower-picker'].attributes)
  readonly box = document.createElement('input')
  search!: (query: string) => Promise<PickResults>
  #inner = document.createElement('ui-combobox')
  #list = document.createElement('ui-combobox-list')
  #notice = document.createElement('div')
  #live = document.createElement('span')
  #results: PickResults = { groups: [], notice: '' }
  #expanded = new Set<number>()
  #revision = 0

  get open() { return this.#inner.open }
  get #chosen(): string[] { return JSON.parse(this.getAttribute('chosen') ?? '[]') }
  get #options() { return this.#results.groups.flatMap(g => g.items) }

  connectedCallback() {
    if (this.contains(this.#inner)) return
    const inner = this.#inner
    inner.setAttribute('multiple', '')
    inner.setAttribute('auto-highlight', 'always')
    inner.setAttribute('filter', 'false')
    inner.innerHTML = '<ui-combobox-input></ui-combobox-input><ui-combobox-content hidden></ui-combobox-content>'
    inner.querySelector('ui-combobox-input')!.append(this.box)
    this.#notice.className = 'picker-notice'
    this.#live.setAttribute('role', 'status')
    inner.querySelector('ui-combobox-content')!.append(this.#notice, this.#list)
    this.append(inner, this.#live)
    this.#sync()
    inner.addEventListener('openchange', () => {
      const revision = ++this.#revision
      queueMicrotask(() => {
        if (revision === this.#revision) void this.#load()
      })
    })
    inner.addEventListener('querychange', e => {
      const { event, composing } = (e as CustomEvent).detail
      if (this.open && event && !composing) queueMicrotask(() => this.#load())
    })
    inner.addEventListener('valuechange', e => {
      const { value, reason } = (e as CustomEvent<{ value: string[]; reason: string }>).detail
      if (reason === 'remove-press') e.preventDefault()
      if (reason !== 'item-press') return
      const chosen = this.#chosen
      const more = value.find(k => k.startsWith('more:'))
      if (more) {
        e.preventDefault()
        this.#expanded.add(Number(more.slice(5)))
        this.#draw()
        return
      }
      const add = this.#options.filter(o => value.includes(o.key) && !chosen.includes(o.key))
      const remove = this.#options.filter(o => chosen.includes(o.key) && !value.includes(o.key))
      this.#pick(add, remove)
      queueMicrotask(() => { inner.value = this.#chosen })
    })
    this.box.addEventListener('keydown', e => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (!this.box.value && (e.key === 'Backspace' || e.key === 'ArrowLeft')) {
        e.preventDefault()
        e.stopImmediatePropagation()
        this.dispatchEvent(new CustomEvent('boundary', { bubbles: true, detail: { key: e.key } }))
      }
    }, true)
    this.addEventListener('keydown', e => {
      if (this.open && e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
      }
    })
    this.box.addEventListener('paste', e => {
      const tokens = pasteQueries(e.clipboardData!.getData('text/plain'))
      if (!tokens.some(isId) || this.box.selectionStart !== 0 || this.box.selectionEnd !== this.box.value.length) return
      e.preventDefault()
      inner.api.setOpen(true)
      void this.#paste(tokens)
    })
  }

  attributeChangedCallback() { this.#sync() }

  #sync() {
    this.box.placeholder = this.getAttribute('placeholder') ?? ''
    this.box.ariaLabel = this.getAttribute('label')
    if (!this.contains(this.#inner)) return
    this.#inner.value = this.#chosen
    this.#names()
  }

  #names() {
    const chosen = this.#chosen
    for (const row of this.#list.querySelectorAll<HTMLElement>('ui-combobox-item[title]')) {
      row.ariaLabel = row.title + (chosen.includes(row.getAttribute('value')!) ? ', added' : '')
    }
  }

  #pick(add: PickOption[], remove: PickOption[]) {
    if (!add.length && !remove.length) return
    this.dispatchEvent(new CustomEvent('pick', { bubbles: true, detail: { add, remove } }))
    const chosen = this.#chosen
    const accepted = add.length ? add.filter(o => chosen.includes(o.key)) : remove.filter(o => !chosen.includes(o.key))
    if (accepted.length) this.#live.textContent = (add.length ? 'Added ' : 'Removed ') + accepted.map(o => o.label).join(', ')
  }

  #draw() {
    const { groups, notice } = this.#results
    this.#notice.textContent = notice
    this.#list.innerHTML = groups.map(({ label, items, hint }, i) => {
      const count = items.length
      const more = count > LIMIT + 1 && !this.#expanded.has(i)
      const heading = `${esc(label)} · ${count}`
      const help = hint ? `<div class="picker-notice">${esc(hint)}</div>` : ''
      if (!count) return `<div data-slot="combobox-group-label">${esc(label)}</div>${help}`
      return `<ui-combobox-group><ui-combobox-group-label>${heading}</ui-combobox-group-label>${help}
        ${(more ? items.slice(0, LIMIT) : items).map(optionHtml).join('')}
        ${more ? `<ui-combobox-item value="more:${i}">Show all ${count}</ui-combobox-item>` : ''}</ui-combobox-group>`
    }).join('')
    this.#names()
  }

  #start() {
    this.#expanded.clear()
    this.#results = { groups: [], notice: 'Searching…' }
    this.#draw()
    return ++this.#revision
  }

  async #read(q: string): Promise<PickResults> {
    try {
      return await this.search(q)
    } catch (error) {
      return { groups: [], notice: `Search failed. Try again. ${String(error)}` }
    }
  }

  async #load() {
    if (!this.open) return
    const revision = this.#start()
    const result = await this.#read(this.box.value)
    if (revision !== this.#revision) return
    this.#results = result
    this.#draw()
    if (result.notice) this.#live.textContent = result.notice
  }

  async #paste(tokens: string[]) {
    const revision = this.#start()
    const results = await Promise.all(tokens.map(t => this.#read(t)))
    if (revision !== this.#revision) return
    const { added, rest, groups, notice } = pasted(tokens, results)
    const chosen = this.#chosen
    this.#pick([...added.values()].filter(o => !chosen.includes(o.key)), [])
    this.#inner.api.setQuery(rest.join(' '))
    if (!rest.length) this.#inner.api.setOpen(false)
    else {
      this.#results = { groups, notice }
      this.#live.textContent = notice
      this.#draw()
    }
  }
}

customElements.define('tower-picker', TowerPicker)
