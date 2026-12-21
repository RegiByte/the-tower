/**
 * The tower's worker card, served as `/lib-ui/worker-card.js`. Importing it defines two elements: `<tower-worker-card>`,
 * a card about one worker that opens beside a worker's name as the viewer rests the pointer on it or keeps the focus on
 * it, and `<tower-worker-card-trigger>`, around the page's own button that names a worker. One card serves every name on
 * a page: each trigger says the worker it names by its key, and the card draws whichever opened it.
 *
 * The card says what the worker's head says: its callsign, its status, the badges extensions give it (its role, whose
 * work it reviews), where it works, who hired it, what it is on or waits on, and how full its context is. While the worker waits on a permission, the card holds the form that answers it
 * (`/lib/answer.js`), saying what it asks; any other ask is answered where the worker is. Under that, the actions its
 * `acts` names, each fired as `act` for the page to do, since where a worker opens is the renderer's.
 *
 * It reads the board and answers through `window.tower`, so a page writes the tags and nothing else. Opening on hover
 * and focus, the delays, Escape, Tab into the card and out, and placement beside the name are the SDK's hover card's. A
 * touch screen has no hover: there a tap on a name opens the card in place of the press, whose own action the card's
 * `open` offers.
 */
import { type Board, type Card, cardSubject, workerCardOf } from '/lib/board.js'
import { answerCss, answerIn, answerKind, type AnswerForm } from '/lib/answer.js'
import { gistLineHtml, gistOf, lampOf, pairLineOf, placeParts, statusName } from '/lib/cards.js'
import { badgeHtml, rankedBadges } from '/lib/layout.js'
import type { Tower } from '/lib/client.js'
import { morph } from '/lib/morph.js'
import { badgeCss, componentsLayer, copyText, GIST_ICON, withIcons } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { createParts, hoverCard, wrappedButton } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What each element takes, fires and shows. */
export const elements = {
  'tower-worker-card': {
    attributes: {
      id: 'Required: the name its triggers give in `for`.',
      acts: 'The actions it offers, space-separated, in order: `open` (go to the worker) and `message` (write to it). Absent, it offers none.',
    },
    properties: {
      worker: 'The key of the worker it shows (`workerKeyOf`), as the trigger that opened it last named it; undefined before it first opens.',
    },
    events: {
      act: '`detail.act`: the action pressed (`open` or `message`), `detail.worker`: the key of the worker it shows. Bubbles. The card closes as it fires.',
      openchange: '`detail.value`: whether it opens or closes, `detail.reason` why (`trigger-hover`, `trigger-focus`, `trigger-press` for a tap on a touch screen, `escape-key`, `focus-out`, `outside-press`). `preventDefault()` keeps it as it is.',
    },
    states: {},
  },
  'tower-worker-card-trigger': {
    attributes: {
      for: 'The id of the `<tower-worker-card>` it opens. Its button, the first inside it, is marked `data-owned="attributes"`: the card writes its ARIA and `data-open` on it.',
      payload: 'The key of the worker it names (`workerKeyOf` of its card). The name is the SDK’s: the card reads it again as it changes.',
    },
    properties: {},
    events: {},
    states: {},
  },
} satisfies Record<string, ElementContract>

/** An action a card offers. */
export type WorkerAct = 'open' | 'message'

const ACT_LABEL: Record<WorkerAct, string> = { open: 'Open', message: 'Message' }

/** A `<tower-worker-card>` as a script uses it. */
export type TowerWorkerCardElement = HTMLElement & { readonly worker: string | undefined }

declare global {
  interface HTMLElementTagNameMap {
    'tower-worker-card': TowerWorkerCardElement
    'tower-worker-card-trigger': HTMLElement
  }
}

/** The SDK's hover card inside, as far as the card drives it. */
type Inner = HTMLElement & {
  open: boolean
  api: { open(options: { payload?: string; anchor?: Element; reason?: 'trigger-press'; event?: Event }): Promise<unknown>; close(): boolean; getPayload(): string | undefined }
  register(part: Part): void
  unregister(part: Part): void
  update(part: Part, rebind: boolean): void
}

/** A part of the SDK's hover card, as its trigger registers with the card that owns it: the element it binds. */
type Part = { el: Element }

const OWNED = 'attributes'

/** How long after a finger lifts its click may still come. */
const TAP_CLICK_MS = 800

/** `window.tower`, from `/tower.js`, when the page loaded it. */
const towerOf = () => (globalThis as unknown as { tower?: Tower }).tower

const floorOf = (board: Board, card: Card) => board.floors.find((f) => f.cards.includes(card))

/**
 * What the card says of the worker above the form: its head, the badges extensions give it (its role, whose work it
 * reviews), where it works, who hired it, what it is on, its context. While the form says what it asks, `asking`, the
 * gist, which would say it again, is left out.
 */
const aboutHtml = (board: Board, worker: string, card: Card | undefined, asking: boolean) => {
  if (!card) return `<p class="wc-none">${esc(worker)} is not on the board.</p>`
  const gist = asking ? undefined : gistOf(card)
  const ctx = card.context
  const badges = rankedBadges(board, cardSubject(card))
  const pair = pairLineOf(card, undefined)
  return `<div class="wc-head"><span class="wc-name"><button type="button" class="wc-call" aria-label="Copy callsign ${esc(card.callsign)}">${esc(card.callsign)}</button><span class="wc-copy-tip" role="status" data-owned="children"></span></span><span class="wc-state ${lampOf(card)}"><span class="lamp"></span>${esc(statusName(card))}</span></div>
${badges.length ? `<div class="badges">${badges.map(badgeHtml).join('')}</div>` : ''}
<p class="wc-where">${withIcons(esc(placeParts(card, floorOf(board, card)).map((part) => part.text).join(' · ')))}</p>
${pair ? `<p class="wc-pair">${esc(pair)}</p>` : ''}
${gist ? `<p class="wc-gist">${GIST_ICON[gist.kind]}<span>${gistLineHtml(card)}</span></p>` : ''}
${ctx === undefined ? '' : `<p class="wc-ctx"><span class="wc-meter" aria-hidden="true"><i style="width:${ctx}%"></i></span>${ctx}% of its context</p>`}`
}

/** Where an ask the card can't answer is answered. */
const elsewhereHtml = (acts: WorkerAct[]) => `<p class="wc-note">Answer it where it waits${acts.includes('open') ? ': open it' : ''}.</p>`

const actsHtml = (acts: WorkerAct[]) => acts.map((act) => `<button type="button" class="wc-act" data-wc-act="${act}">${ACT_LABEL[act]}</button>`).join('')

const parts = (id: string) =>
  `<ui-hover-card id="${id}--ui"><ui-hover-card-content id="${id}--content" side="bottom" align="start" side-offset="6" collision-padding="8" hidden>` +
  '<div data-tower-worker-card="body"><div class="wc-about"></div><div class="wc-ask"></div><div class="wc-acts"></div></div></ui-hover-card-content></ui-hover-card>'

/** The look of the answer form the card holds, once on the page. */
let styled = false

class TowerWorkerCard extends HTMLElement implements TowerWorkerCardElement {
  static observedAttributes = ['acts']
  #inner?: Inner
  #about?: HTMLElement
  #acts?: HTMLElement
  #copyTimer?: ReturnType<typeof setTimeout>
  #form?: AnswerForm
  /** Whether it is open, as its last `openchange` that went through said. */
  #open = false
  /**
   * The card the form last followed. A worker shown that the board doesn't hold has no card to follow, so the form is
   * told of this one with no wait, and empties.
   */
  #followed?: Card
  #board?: Board
  #worker?: string
  /** Its triggers' parts that registered before it built its SDK root. */
  #early = new Set<Part>()
  #offs: (() => void)[] = []
  /** The name a finger lifted from as the card opened there, whose click, if one follows, is the tap's and does nothing. */
  #tapped?: Element

  connectedCallback() {
    if (this.#inner) return
    if (!this.id) throw new Error('<tower-worker-card> needs an id: its triggers name it with for="<id>"')
    if (!styled) {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(componentsLayer(answerCss + badgeCss))
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
      styled = true
    }
    this.innerHTML = parts(this.id)
    const inner = this.querySelector<Inner>('ui-hover-card')!
    this.#inner = inner
    this.#about = this.querySelector<HTMLElement>('.wc-about')!
    this.#acts = this.querySelector<HTMLElement>('.wc-acts')!
    for (const part of this.#early) inner.register(part)
    this.#early.clear()
    inner.addEventListener('payloadchange', (e) => this.#show((e as CustomEvent<{ value?: string }>).detail.value))
    inner.addEventListener('openchange', (e) => {
      const { detail, cancelable } = e as CustomEvent<{ value: boolean; reason: string }>
      if (e.target !== inner || e.defaultPrevented) return
      if (!this.dispatchEvent(new CustomEvent('openchange', { detail, cancelable, bubbles: true }))) return e.preventDefault()
      this.#clearCopyTip()
      this.#open = detail.value
      if (detail.value) {
        this.#worker = inner.api.getPayload()
        this.#draw()
      }
    })
    this.#about.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>('.wc-call')
      if (!button) return
      const callsign = button.textContent!
      const worker = this.#worker
      const tip = button.parentElement!.querySelector<HTMLElement>('.wc-copy-tip')!
      const tell = (text: string) => {
        if (!this.#open || worker !== this.#worker || !tip.isConnected) return
        this.#clearCopyTip()
        tip.textContent = text
        this.#copyTimer = setTimeout(() => { tip.textContent = '' }, 1400)
      }
      void copyText(callsign).then(() => tell('Copied'), () => tell('Could not copy'))
    })
    this.#acts.addEventListener('click', (e) => {
      const act = (e.target as Element).closest<HTMLElement>('[data-wc-act]')?.dataset.wcAct
      if (!act || !this.#worker) return
      inner.api.close()
      this.dispatchEvent(new CustomEvent('act', { detail: { act, worker: this.#worker }, bubbles: true }))
    })
    const root = this.getRootNode() as Document | ShadowRoot
    const lifted = (e: Event) => this.#lifted(e as PointerEvent)
    const pressed = (e: Event) => this.#pressed(e as MouseEvent)
    root.addEventListener('pointerup', lifted, true)
    root.addEventListener('click', pressed, true)
    this.#offs.push(() => root.removeEventListener('pointerup', lifted, true), () => root.removeEventListener('click', pressed, true))
    const tower = towerOf()
    if (!tower) throw new Error('<tower-worker-card> reads the board from window.tower: load /tower.js first')
    this.#form = answerIn(this.querySelector<HTMLElement>('.wc-ask')!, { tower, terminal: 'its terminal' })
    this.#offs.push(
      tower.subscribe((board) => {
        this.#board = board
        if (this.#open) this.#draw()
      }),
    )
  }

  disconnectedCallback() {
    this.#clearCopyTip()
    for (const off of this.#offs.splice(0)) off()
    this.#inner = undefined
  }

  attributeChangedCallback() {
    if (this.#open) this.#draw()
  }

  /**
   * A finger lifted from one of its names: the card opens there. It opens as the finger lifts, not on the click after
   * it, since iOS Safari sends no click for a first tap on an element whose look changes on hover.
   */
  #lifted(e: PointerEvent) {
    if (e.pointerType !== 'touch') return
    const trigger = (e.target as Element).closest?.(`tower-worker-card-trigger[for="${CSS.escape(this.id)}"]`)
    const button = trigger && wrappedButton(trigger as HTMLElement)
    const payload = trigger?.getAttribute('payload')
    if (!button || !payload || !button.contains(e.target as Node)) return
    this.#tapped = button
    setTimeout(() => this.#tapped === button && (this.#tapped = undefined), TAP_CLICK_MS)
    void this.#inner!.api.open({ payload, anchor: button, reason: 'trigger-press', event: e })
  }

  /** The click a tap that opened the card sends after it: the name's own action is the card's `open`, so it does nothing. */
  #pressed(e: MouseEvent) {
    if (!this.#tapped?.contains(e.target as Node)) return
    this.#tapped = undefined
    e.preventDefault()
    e.stopPropagation()
  }

  /** A `<tower-worker-card-trigger>` naming it registers its button here, as the SDK's trigger does with the card that owns it. */
  register(part: Part) {
    if (part.el.getAttribute('data-owned') !== OWNED) {
      throw new Error(`<tower-worker-card-trigger for="${this.id}">: its button is redrawn by its page and written on by the card, so mark it data-owned="${OWNED}"`)
    }
    if (this.#inner) this.#inner.register(part)
    else this.#early.add(part)
  }

  unregister(part: Part) {
    if (this.#early.delete(part)) return
    this.#inner?.unregister(part)
  }

  /** A trigger's attributes changed (its `payload`): the SDK root reads its part again. One not yet handed over is read as it is. */
  update(part: Part, rebind: boolean) {
    if (!this.#early.has(part)) this.#inner?.update(part, rebind)
  }

  get worker() {
    return this.#worker
  }

  #clearCopyTip() {
    clearTimeout(this.#copyTimer)
    const tip = this.#about?.querySelector('.wc-copy-tip')
    if (tip) tip.textContent = ''
  }

  #show(worker: string | undefined) {
    if (worker === this.#worker) return
    this.#clearCopyTip()
    this.#worker = worker
    this.#draw()
  }

  #actsNamed(): WorkerAct[] {
    return (this.getAttribute('acts') ?? '').split(/\s+/).filter((a): a is WorkerAct => a in ACT_LABEL)
  }

  /**
   * Draws the worker it shows as the board has it, the form following its wait. Only while it is open, and as it opens:
   * a board changing under a closed card costs nothing.
   */
  #draw() {
    const board = this.#board
    const worker = this.#worker
    if (!board || !worker) return
    const card = workerCardOf(board, worker)
    const wait = card && (card.status === 'needs_input' || card.status === 'blocked') ? board.waiting.find((w) => w.id === card.id) : undefined
    const permission = card && wait && answerKind(card, wait) === 'permission'
    const acts = card ? this.#actsNamed() : []
    morph(this.#about!, aboutHtml(board, worker, card, !!permission) + (wait && !permission ? elsewhereHtml(acts) : ''))
    const followed = card ?? this.#followed
    if (followed) this.#form!.follow(followed, permission ? wait : undefined)
    this.#followed = followed
    morph(this.#acts!, actsHtml(acts))
  }
}

customElements.define('tower-worker-card', TowerWorkerCard)

/** The SDK's hover card is the root its trigger looks for by `for`; `<tower-worker-card>`, holding one, is an owner too. */
createParts(hoverCard, {
  root: 'ui-hover-card',
  trigger: { tag: 'tower-worker-card-trigger', target: wrappedButton, display: 'contents', owners: ['tower-worker-card'] },
})
