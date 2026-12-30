/**
 * Write <tower-composer data-owned="children"> with optional children slot="head" (the addressee),
 * slot="items" (one row of removable items) and slot="hint" (the audience beside the send key).
 * Set held="<why>" to hold sending: the reason is said beside Send, in place of the send key, and describes Send. @since 2.180
 * Set allow-empty to let Send go with no words and no items, as a form whose prompt is optional does. @since 2.193
 * The host renders the items, sets .items to the corresponding values and clears the draft on success.
 * A button in the items slot with data-preview-src and a title opens that image under that title. @since 2.176
 * Its host mounts its tools with `composerTools` once its draft is restored: what extensions put in the `composer.tools`
 * region, beside Attach, each handing back what it writes with `insertText`. @since 2.%NEXT:tower%
 */
import './dialog.ts'
import { zoomImage } from './zoom.ts'
import './trigger-menu.ts'
import type { ElementContract } from './contract.d.ts'
import type { Draft, Subject } from '/lib/board.js'
import type { Tower } from '/lib/client.js'
import { ICON, insertPlace, inTurns, keptWith, wordsAt } from '/lib/view.js'

export { composerTools } from '/lib/view.js'

export const elements = {
  'tower-composer': {
    attributes: {
      placeholder: 'The prompt and accessible name of the text box.',
      label: 'The action button label, by default Send. The send key beside it names the action in its words: `⌘↩ to send`.',
      'allow-empty': 'Sending with no words and no items is allowed too, as in a form whose prompt is optional. @since 2.193',
      chars: 'Space-separated triggers for a tower-trigger-menu around the text box. Set at mount.',
      disabled: 'Prevent sending while the host is busy.',
      held: 'Why sending is held, said beside Send in place of the send key and naming why Send does nothing. Remove it to allow sending.',
    },
    properties: {
      items: 'The values drawn by the host in slot="items", in order. A button there with data-preview-src opens that image in a dialog named by its title.',
      box: 'The textarea, for focus, input and draft restoration.',
      tools: 'Where `composerTools` mounts the `composer.tools` region, beside Attach. @since 2.%NEXT:tower%',
      draft: 'The draft its tools write, set by `composerTools`, which `insertText` finds it by. @since 2.%NEXT:tower%',
    },
    events: {
      attach: 'detail is the File[] picked, pasted or dropped for the host to accept and draw.',
      send: 'detail is {text, items}, the words and a snapshot of the items. The host decides how to send them.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

export type ComposerSend<T> = { text: string; items: T[] }

declare global {
  interface HTMLElementTagNameMap {
    'tower-composer': TowerComposer
  }
}

const preference = 'composer.enterSends'
let heldIds = 0
const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
const towerOf = () => (globalThis as unknown as { tower?: Tower }).tower

/** The composers on the page, in the order they were connected: those with a `draft` take what tools hand back. */
const connected = new Set<TowerComposer>()

/** Inserts into one draft, one after another. */
const turn = inTurns()

/** `text` put at the caret of `composer`'s box, its own edit; reached from `insertText`. */
let insertInto: (composer: TowerComposer, text: string) => void

/** Resolves once `composer` holds no text being composed: true when it had to wait. */
let composedIn: (composer: TowerComposer) => Promise<boolean>

class TowerComposer extends HTMLElement {
  static observedAttributes = ['placeholder', 'label', 'disabled', 'held', 'allow-empty']
  items: readonly unknown[] = []
  readonly box = document.createElement('textarea')
  readonly tools = document.createElement('span')
  draft: Draft | undefined
  #preview?: HTMLElementTagNameMap['tower-dialog']
  #send = document.createElement('button')
  #key = document.createElement('button')
  #held = document.createElement('span')
  #off?: () => void
  #enter = false
  #composing = false
  /** What waits for the text being composed to end: told on its end, the box's blur or the composer leaving the page. */
  #composed: (() => void)[] = []
  #touch = matchMedia('(hover: none) and (pointer: coarse)')

  static {
    insertInto = (composer, text) => composer.#insert(text)
    composedIn = (composer) => (composer.#composing ? new Promise((done) => composer.#composed.push(() => done(true))) : Promise.resolve(false))
  }

  connectedCallback() {
    if (!this.contains(this.box)) this.#build()
    connected.add(this)
    const store = towerOf()?.store
    const showShortcut = () => this.#showHeld()
    showShortcut()
    this.#touch.addEventListener('change', showShortcut)
    let revision = 0
    const read = async () => {
      const current = ++revision
      const enter = await store?.get(preference)
      if (current === revision) this.#showKey(enter === true)
    }
    const unsubscribe = store?.on((key) => key === preference && void read())
    this.#off = () => {
      revision++
      this.#touch.removeEventListener('change', showShortcut)
      unsubscribe?.()
    }
    this.#key.onclick = () => {
      revision++
      this.#showKey(!this.#enter)
      store?.set(preference, this.#enter)
    }
    void read()
  }

  disconnectedCallback() {
    connected.delete(this)
    this.#endComposing()
    this.#preview?.remove()
    this.#preview = undefined
    this.#off?.()
  }

  attributeChangedCallback() {
    const placeholder = this.getAttribute('placeholder') ?? 'Message'
    this.box.placeholder = this.box.ariaLabel = placeholder
    this.#send.textContent = this.getAttribute('label') ?? 'Send'
    this.#send.disabled = this.hasAttribute('disabled')
    this.#showHeld()
    this.#showKey(this.#enter)
  }

  #showHeld() {
    const held = this.getAttribute('held')
    this.#held.textContent = held ?? ''
    this.#held.hidden = held === null
    this.#key.hidden = held !== null || this.#touch.matches
    if (held === null) (this.#send.removeAttribute('aria-disabled'), this.#send.removeAttribute('aria-describedby'))
    else (this.#send.setAttribute('aria-disabled', 'true'), this.#send.setAttribute('aria-describedby', this.#held.id))
  }

  #showKey(enter: boolean) {
    this.#enter = enter
    const action = (this.getAttribute('label') ?? 'Send').toLowerCase()
    this.#key.textContent = enter ? `Enter to ${action}` : `⌘↩\uFE0E to ${action}`
    this.#key.ariaLabel = enter ? `Enter to ${action}. Switch to Command or Control plus Enter` : `Command or Control plus Enter to ${action}. Switch to Enter`
    this.#key.dataset.tip = enter ? `Switch to ⌘↩\uFE0E to ${action} · Shift+Enter for a new line` : `Switch to Enter to ${action}`
  }

  /**
   * `text` put in the box where its caret is, set apart from the words beside it (`wordsAt`), once no text is being
   * composed (`insertNow` waits for that, then places the text again). The browser's own edit, which Undo takes back, where the box has the focus, or takes it without taking it
   * from anything else (nothing focused, or a control of this composer, on a fine pointer, the box shown); else written
   * over the selection with the focus left where it is. Either way an `input` event tells the host, which keeps the draft.
   */
  #insert(text: string) {
    const box = this.box
    const words = wordsAt(box.value, box.selectionStart, box.selectionEnd, text)
    const active = document.activeElement
    const free = active === null || active === document.body || this.contains(active)
    if (active !== box && free && !this.#touch.matches && box.checkVisibility()) box.focus({ preventScroll: true })
    if (document.activeElement === box) {
      if (!document.execCommand('insertText', false, words)) throw new Error('the browser refused to insert text into the composer')
      return
    }
    box.setRangeText(words, box.selectionStart, box.selectionEnd, 'end')
    box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: words }))
  }

  #endComposing() {
    this.#composing = false
    for (const told of this.#composed.splice(0)) told()
  }

  #submit() {
    const text = this.box.value
    if (this.#send.disabled || this.hasAttribute('held') || (!text.trim() && !this.items.length && !this.hasAttribute('allow-empty'))) return
    this.dispatchEvent(new CustomEvent('send', { bubbles: true, detail: { text, items: [...this.items] } }))
  }

  #build() {
    const chars = this.getAttribute('chars')
    const head = this.querySelector(':scope > [slot="head"]')
    if (head && head !== this.firstElementChild) this.prepend(head)
    const hint = this.querySelector(':scope > [slot="hint"]')
    const foot = document.createElement('div')
    foot.className = 'composer-foot'
    foot.innerHTML = `<button type="button" class="icon-btn" aria-label="Attach files" data-tip="Attach files, or paste or drop them here">${ICON.attach}</button><input type="file" multiple hidden>`
    const picker = foot.querySelector('input')!
    foot.querySelector('button')!.onclick = () => picker.click()
    this.tools.className = 'composer-tools'
    foot.querySelector('button')!.after(this.tools)
    this.#send.type = this.#key.type = 'button'
    this.#send.className = 'primary'
    this.#send.onclick = () => this.#submit()
    this.#key.className = 'composer-key'
    this.#held.className = 'composer-held'
    this.#held.id = `composer-held-${++heldIds}`
    this.#showKey(this.#enter)
    if (hint) foot.append(hint)
    foot.append(this.#held, this.#key, this.#send)
    this.box.rows = 2
    this.box.className = 'composer-text'
    this.attributeChangedCallback()
    if (chars) {
      const menu = document.createElement('tower-trigger-menu')
      menu.setAttribute('chars', chars)
      menu.setAttribute('side', 'top')
      menu.append(this.box)
      this.append(menu)
    } else this.append(this.box)
    this.append(foot)
    this.box.addEventListener('compositionstart', () => void (this.#composing = true))
    this.box.addEventListener('compositionend', () => this.#endComposing())
    this.box.addEventListener('blur', () => this.#endComposing())
    this.addEventListener('keydown', (e) => {
      if (e.target !== this.box || e.key !== 'Enter' || e.isComposing || e.defaultPrevented || e.shiftKey || e.altKey) return
      if (!(e.metaKey || e.ctrlKey || (this.#enter && !this.#touch.matches))) return
      e.preventDefault()
      if (!e.repeat) this.#submit()
    })
    this.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>('[slot="items"] button[data-preview-src]')
      if (!button) return
      const dialog = document.createElement('tower-dialog')
      this.#preview = dialog
      dialog.className = 'image-preview'
      dialog.setAttribute('label', button.title)
      document.body.append(dialog)
      const zoom = zoomImage(button.dataset.previewSrc!, button.title)
      zoom.querySelector('img')!.onerror = () => { dialog.body.textContent = 'Cannot open this image. Attach it again.' }
      dialog.body.append(zoom)
      dialog.addEventListener('openchange', (event) => {
        if (event.target !== dialog || (event as CustomEvent).detail.value) return
        dialog.remove()
        this.#preview = undefined
      })
      dialog.open = true
    })
    const attach = (files: File[]) => {
      if (files.length) this.dispatchEvent(new CustomEvent('attach', { bubbles: true, detail: files }))
    }
    picker.onchange = () => {
      attach([...(picker.files ?? [])])
      picker.value = ''
    }
    this.box.onpaste = (e) => {
      if (!e.clipboardData?.files.length || e.clipboardData.types.includes('text/plain')) return
      e.preventDefault()
      attach([...e.clipboardData.files])
    }
    this.ondragover = (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      this.classList.add('dropping')
    }
    this.ondragleave = (e) => {
      if (!this.contains(e.relatedTarget as Node | null)) this.classList.remove('dropping')
    }
    this.ondrop = (e) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      this.classList.remove('dropping')
      attach([...e.dataTransfer!.files])
    }
  }
}

customElements.define('tower-composer', TowerComposer)

/**
 * `text` handed to the draft of `on`, the composer subject a tool was started on (decision `composer-tools`): at the
 * caret of a composer open on that draft (`caret`), as the user's own edit; else at the end of its kept text in
 * `tower.store` (`kept`), set apart from the words before it, unless a composer opens on it as that text is read. Never
 * into another draft, whichever has the focus. Rejects with `code` `draft_closed` when an `open` draft's composer is
 * gone, which keeps nothing. @since 2.%NEXT:tower%
 */
export async function insertText(on: Subject, text: string): Promise<'caret' | 'kept'> {
  if (on.kind !== 'composer') throw new Error(`insertText writes to a composer subject, not ${on.key}`)
  const { draft } = on.value as { draft: Draft }
  return turn(draft.key, () => insertNow(draft, text))
}

/** `text` handed to `draft` now, wherever it is: at the caret of a composer open on it, else into what keeps it. */
async function insertNow(draft: Draft, text: string): Promise<'caret' | 'kept'> {
  const placed = () => {
    const open = [...connected].filter((c) => c.draft !== undefined)
    const active = document.activeElement
    const place = insertPlace(draft, open.map((c) => ({ draft: c.draft!.key, focused: active !== null && c.contains(active) })))
    return place.t === 'caret' ? { ...place, composer: open[place.at]! } : place
  }
  const place = placed()
  if (place.t === 'caret') {
    if (await composedIn(place.composer)) return insertNow(draft, text)
    return (insertInto(place.composer, text), 'caret')
  }
  if (place.t === 'closed') throw Object.assign(new Error('The composer this was written for is closed, and it keeps nothing once closed: open it again and write it there.'), { code: 'draft_closed' })
  const store = towerOf()!.store
  const kept = await store.get(place.key)
  const now = placed()
  if (now.t === 'caret') return insertNow(draft, text)
  store.set(place.key, keptWith(kept, text))
  return 'kept'
}
