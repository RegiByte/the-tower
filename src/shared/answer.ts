import type { Card, Wait } from '../bridge/board.ts'
import { answerHandlers, answerHtml, questionHtml, tabbed, type AnswerEvent, type Answering, type Press } from './answer-form.ts'
import { loop, type Loop } from './loop.ts'
import { morph } from './morph.ts'
import type { Tower } from './shelf-page.ts'

/**
 * Runs the form that answers a waiting worker (`answer-form.ts`) in an element.
 */

/**
 * What the form needs of its renderer: the tower it reads calls from and answers through, and `terminal`, the worker's
 * terminal as it is named where the viewer is ("its terminal"), said wherever only it can answer. @since 2.90
 */
export type AnswerIo = { tower: Pick<Tower, 'call' | 'toolCall'>; terminal: string }

/**
 * The form, running: `follow` it the worker and its entry of `board.waiting` on every board, whether the form shows or
 * not; `focus` its start, as a viewer opens it; `state` is what it is on, `none` once nothing is left to answer here.
 * @since 2.90
 */
export type AnswerForm = { follow(card: Card, wait: Wait | undefined): void; focus(): void; state(): Answering }

/** A `<tower-tabs>` (`/lib-ui/tabs.js`), as the form fills it. */
type Tabs = HTMLElement & { panel(value: string): HTMLElement }

/** How many forms run on this page: each one's parts get ids of their own. */
let forms = 0

/**
 * Runs the form in `root`, whose children are the form's alone. It draws what the worker followed waits on, empty while
 * that is nothing it can answer (`answerKind`), keeps what was picked and typed as boards come, and starts anew on
 * another ask. Focus inside it goes to the new ask's own start, so a key held down answers nothing and a screen reader
 * says what is asked now. Styled by `answerCss` and `markdownCss`. @since 2.90
 */
export function answerIn(root: HTMLElement, { tower, terminal }: AnswerIo): AnswerForm {
  const place = `form-${++forms}`
  const focus = () => root.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true })
  /** Marks the plan while some of it is below what shows (`data-more`), which its look says. */
  const markMore = () => {
    const plan = root.querySelector<HTMLElement>('.plan')
    plan?.toggleAttribute('data-more', plan.scrollHeight - plan.scrollTop - plan.clientHeight > 8)
  }
  root.addEventListener('scroll', markMore, { capture: true, passive: true })
  new ResizeObserver(markMore).observe(root)
  let shown = ''
  let key: string | undefined
  const machine: Loop<Answering, AnswerEvent> = loop({
    state: { t: 'none' } as Answering,
    handlers: answerHandlers(terminal),
    execute: {
      draw: () => {
        const s = machine.state()
        const html = answerHtml(s, place, terminal)
        const next = s.t === 'asking' ? s.key : undefined
        const questions = tabbed(s) ? s.picks.map((_, q) => questionHtml(s, q)) : []
        const all = html + questions.join('')
        if (all === shown) return
        const held = root.contains(root.ownerDocument.activeElement)
        morph(root, html)
        const tabs = root.querySelector<Tabs>('tower-tabs')
        questions.forEach((question, q) => morph(tabs!.panel(String(q)), question))
        if (held && key !== next) focus()
        if (s.t === 'asking') for (const field of root.querySelectorAll<HTMLInputElement>('input')) if (field.value !== (s.typed[field.name] ?? '')) field.value = s.typed[field.name] ?? ''
        shown = all
        markMore()
        key = next
      },
      read: ({ key, id, call }, dispatch) =>
        void tower.toolCall(id, call).then(
          ({ ask }) =>
            dispatch(ask?.t === 'permission' && ask.writes ? { type: 'read', key, writes: ask.writes } : { type: 'unread', key, why: `its call doesn't say what it writes: answer it in ${terminal}` }),
          (err: Error) => dispatch({ type: 'unread', key, why: err.message }),
        ),
      answer: ({ key, id, call, answer }, dispatch) => void settle(tower.call('ask/answer', { id, call, answer }), key, dispatch),
      trust: ({ key, id }, dispatch) => void settle(tower.call('ask/trust', { id }), key, dispatch),
      ask: ({ q }) => root.querySelector<HTMLElement>(`[data-question="${q}"]`)?.focus({ preventScroll: true }),
      focus: ({ field }) => root.querySelector<HTMLElement>(`[name="${field}"]`)?.focus(),
    },
  })
  const settle = (sent: Promise<unknown>, key: string, dispatch: (event: AnswerEvent) => void) =>
    sent.then(
      () => dispatch({ type: 'taken', key }),
      (err: Error & { code?: string }) => dispatch({ type: 'refused', key, code: err.code, message: err.message }),
    )
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('button')
    if (!button) return
    const { pick, label, own, answer } = button.dataset
    const at = Date.now()
    if (pick !== undefined) machine.dispatch({ type: 'pick', q: Number(pick), label: label!, at })
    else if (own !== undefined) machine.dispatch({ type: 'own', q: Number(own), at })
    else if (answer !== undefined) machine.dispatch({ type: 'press', press: answer as Press, at })
    else if (button.matches('[data-next]')) machine.dispatch({ type: 'next', at })
    else if (button.matches('[data-revising]')) machine.dispatch({ type: 'revise', at })
    else if (button.matches('[data-whole]')) machine.dispatch({ type: 'whole', at })
    else if (button.matches('[data-reread]')) machine.dispatch({ type: 'reread', at })
  })
  root.addEventListener('input', (e) => {
    const field = e.target as HTMLInputElement
    machine.dispatch({ type: 'type', field: field.name, text: field.value })
  })
  root.addEventListener('valuechange', (e) => {
    if (!(e.target as Element).matches('tower-tabs')) return
    e.stopPropagation()
    const q = Number((e as CustomEvent<{ value: string }>).detail.value)
    machine.dispatch({ type: 'show', q, at: Date.now() })
    const s = machine.state()
    if (s.t === 'asking' && s.at !== q) e.preventDefault()
  })
  return { follow: (card, wait) => machine.dispatch({ type: 'follow', card, wait, at: Date.now() }), focus, state: machine.state }
}
