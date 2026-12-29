import type { Layout } from './regions.ts'
import type { Subject } from './subjects.ts'
import type { Hosted, ViewHost } from './view-host.ts'
import { dialogLabel, type View } from './views.ts'

/**
 * The region over the page (`board.dialog`), drawn in the `<tower-dialog>` that names it: one view at a time, the one
 * display asked for, mounted as it opens, updated with each board and closed with the dialog, however it closes, or
 * once its subject leaves the board.
 * `beside` (the toasts) goes inside the dialog while it is open and back after: what stands outside a modal is inert,
 * so it could be seen but neither pressed nor heard by a screen reader.
 * @since 2.184
 */
export function viewDialog(id: string, beside: HTMLElement, { hosting, layout, subjectOf }: {
  hosting: () => ViewHost
  layout: () => Layout
  subjectOf: (key: string) => Subject | undefined
}) {
  const el = document.querySelector<HTMLElement & { open: boolean; body: HTMLElement }>(`tower-dialog[data-region="${CSS.escape(id)}"]`)!
  const home = { parent: beside.parentElement!, next: beside.nextSibling }
  let held: { key: string; view: string; root: HTMLElement; hosted: Hosted } | undefined

  const drop = () => {
    const was = held
    held = undefined
    if (!was) return
    was.hosted.close()
    was.root.remove()
    home.parent.insertBefore(beside, home.next)
    delete el.dataset.subject
  }

  /** Its own closing, not a list or a menu inside its view closing, whose `openchange` bubbles through it. */
  el.addEventListener('openchange', (e) => {
    if (e.target === el && !(e as CustomEvent<{ value: boolean }>).detail.value) drop()
  })

  /** Closes it from code, which fires no `openchange`, and closes its view. */
  const shut = () => {
    el.open = false
    drop()
  }

  return {
    /** Whether the dialog holds a view. */
    isOpen: () => held !== undefined,
    /**
     * Opens it on `view` drawing `subject` with `options` over the layout's, the view already there kept when it is
     * the same and handed `options` when given.
     */
    open(view: View, subject: Subject, options?: Record<string, unknown>) {
      const laid = layout()[id]?.options?.[view.id] ?? {}
      if (held?.view === view.id && held.key === subject.key) return void (options && held.hosted.options({ ...laid, ...options }))
      drop()
      const root = Object.assign(document.createElement('div'), { className: 'view-root' })
      el.body.append(root)
      el.setAttribute('label', dialogLabel(view, subject))
      if (view.size) el.setAttribute('size', view.size)
      else el.removeAttribute('size')
      el.dataset.subject = subject.key
      const hosted = hosting().mountView(view, root, subject, { scale: 'dialog', options: { ...laid, ...options }, close: () => held?.root === root && shut() })
      held = { key: subject.key, view: view.id, root, hosted }
      el.body.append(beside)
      el.open = true
    },
    /** Closes it, focus going back to where it was. */
    close: shut,
    /** The view it holds gets the board; one whose subject left it closes the dialog. */
    update() {
      if (!held) return
      const at = subjectOf(held.key)
      if (at) held.hosted.update(at)
      else shut()
    },
  }
}
