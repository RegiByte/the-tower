import type { Passage, Subject } from '/lib/board.js'
import { commandOf } from '/lib/keys.js'
import { type Mount, viewCss } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { aboutMessage, addNote, docOf, MAX_QUOTE, noteOf, sendNotes } from './notes.js'

/**
 * `quote/composer`: a note on a passage picked in a document, added to the document's notes with ⌘↩ and sent with
 * nothing: the notes wait in the document's foot (`quote/notes`) until the user sends them, as one message in the
 * document's discussion. ⇧⌘↩ adds the note and sends them all. On a passage of a message (`message:<n>`) the note is a
 * reply in the message's thread, sent with ⌘↩, the passage quoted at its top. On a passage of a prompt or an answer in
 * a worker's Brief (`said:<key>`), the note is the worker's own chat box: the passage goes into it as a quote at its
 * caret (`quoteToWorker`), and the box takes the words. Once added, sent, quoted or cancelled, the view says it is
 * `done` (a bubbling event on its host), and the page lets the pick go.
 */

const ID = 'quote/composer'

/** The most lines the note grows to before it scrolls. */
const MAX_ROWS = 8

export { MAX_QUOTE }

const STYLE = viewCss(
  ID,
  `box-sizing: border-box; max-width: 100%; padding: var(--sp-m) var(--sp-l); font: var(--fs-m)/1.4 var(--ui);
  & textarea { display: block; box-sizing: border-box; width: 100%; resize: none; overflow-y: auto; padding: var(--sp-s) var(--sp-m);
    max-height: calc(${MAX_ROWS} * 1.45em + 2 * var(--sp-s) + 2px);
    border: 1px solid var(--line-strong); border-radius: var(--radius-control); background: var(--panel-2); color: var(--ink); font: var(--fs-m)/1.45 var(--ui); }
  & textarea::placeholder { color: var(--faint); }
  & textarea:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
  & .actions { display: flex; align-items: center; gap: var(--sp-s); margin-top: var(--sp-s); }
  & .actions button { flex: none; white-space: nowrap; }
  & .actions button:not(.primary) { border-color: transparent; background: none; }
  & .actions .key { color: var(--muted); font-size: var(--fs-xs); }
  @media (hover: none) and (pointer: coarse) {
    & .actions .key { display: none; }
    & .actions button { min-height: 44px; min-width: 44px; }
    & textarea { font-size: max(16px, 1em); }
  }
  & .actions .hint { margin-left: auto; color: var(--muted); font-size: var(--fs-xs); text-align: end; }
  & .why { color: var(--muted); font-size: var(--fs-s); }
`,
)

/** The heading a passage is under, as the document's view published its parts: the deepest sub-section holding its first line, else its section. */
const placeOf = (parts: Subject[], from: number | undefined): string | undefined => {
  if (from === undefined) return undefined
  type Part = { heading?: string; title?: string; depth?: number; from?: number; to?: number; body?: string; n?: number }
  const subs = parts.filter((s) => s.kind === 'subsection').map((s) => s.value as Part)
  const sub = subs.filter((s) => s.from! <= from && from <= s.to!).sort((a, b) => b.depth! - a.depth!)[0]
  if (sub) return sub.heading
  let line = 1
  for (const s of parts.filter((p) => p.kind === 'section').map((p) => p.value as Part).sort((a, b) => a.n! - b.n!)) {
    const lines = s.body!.split('\n').length
    if (from < line + lines) return s.heading ?? s.title
    line += lines
  }
  return undefined
}

/** What is typed about each document, by its key: this page's, kept while its passages are picked again. */
const drafts = new Map<string, string>()

/** The note box's adding chords: ⌘↩ adds, ⇧⌘↩ adds and sends. */
const adds = (e: KeyboardEvent) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.isComposing

/** Whether a passage is of a prompt or an answer drawn in a worker's Brief. */
const inBrief = (of: string) => of.startsWith('said:')

/** A passage as a markdown quote, each line of it under `>`. */
const quoteOf = (words: string) => words.split('\n').map((line) => `> ${line}`.trimEnd()).join('\n')

/**
 * Asks the chat box of worker `card` drawn on this page to take `text` at its caret (`chat:quote`, answered in the
 * event as it is dispatched): whether one took it.
 */
const quoteToWorker = (card: string, text: string): boolean => {
  const ask = new CustomEvent<{ card: string; text: string; taken?: boolean }>('chat:quote', { detail: { card, text } })
  document.dispatchEvent(ask)
  return ask.detail.taken === true
}

/** The message a passage is in, by its number, for a passage of a message. */
const messageIn = (of: string): number | undefined => (of.startsWith('message:') ? Number(of.slice('message:'.length)) : undefined)

export const mount: Mount = (host, { tower, board: first, subject, kit }) => {
  let board = first
  let passage = subject.value as Passage
  const message = messageIn(passage.of)
  const brief = inBrief(passage.of)

  host.innerHTML = `<style>${STYLE}</style><div class="body"></div>`
  const body = host.querySelector<HTMLElement>('.body')!

  const done = () => host.dispatchEvent(new Event('done', { bubbles: true }))
  const cancel = () => (drafts.delete(passage.of), done())

  /** Why the passage can't be noted here, or none. */
  const whyNot = () => {
    if (message === undefined && !brief && !docOf(passage.of)) return 'Notes are kept for a document drawn with its foot: open it in the tower page to note it.'
    if (passage.quote.length > MAX_QUOTE) return `The passage is ${passage.quote.length} characters, past ${MAX_QUOTE}: pick less, or note a shorter part of it.`
    return undefined
  }

  /** What the hint says: how many notes wait with this one, and that nothing is sent. */
  const hintOf = () => {
    if (message !== undefined) return `Replies in m${message}’s thread`
    const others = docOf(passage.of)?.count ?? 0
    return others ? `Waits with ${others} ${others === 1 ? 'other' : 'others'} · nothing is sent yet` : 'Waits on this document · nothing is sent yet'
  }

  /**
   * The box: the note, its hint, or why there is none. It never takes the focus on a pick, so the passage can be
   * copied; the user clicks into it, or opens it by the keymap's note command, which focuses it.
   */
  function draw() {
    const why = whyNot() ?? (brief ? 'No chat box here takes a quote: turn the chat extension on to write to the worker from its Brief.' : undefined)
    if (why) {
      body.innerHTML = `<div class="why">${esc(why)}</div><div class="actions"><button data-note-cancel>Close</button></div>`
      return
    }
    if (!body.querySelector('textarea')) {
      const [label, act] = message === undefined ? ['Note on this passage', 'Add note'] : ['Reply about this passage', 'Reply']
      body.innerHTML = `<textarea data-note-text rows="2" aria-label="${label}" placeholder="${label}"></textarea>
        <div class="actions"><button class="primary" data-note-add>${act}</button><span class="key" aria-hidden="true">⌘↩\uFE0E</span><button data-note-cancel>Cancel</button><span class="hint"></span></div>`
      const text = body.querySelector<HTMLTextAreaElement>('[data-note-text]')!
      text.value = drafts.get(passage.of) ?? ''
      text.addEventListener('input', () => drafts.set(passage.of, text.value))
      text.addEventListener('keydown', (e) => {
        if (adds(e)) return (e.preventDefault(), void add(e.shiftKey))
        if (commandOf(board.keys, e, 'field') === 'cancel-pick') (e.preventDefault(), cancel())
      })
    }
    body.querySelector('.hint')!.textContent = hintOf()
  }

  async function add(send: boolean) {
    const text = body.querySelector<HTMLTextAreaElement>('[data-note-text]')!
    if (!text.value.trim()) return void kit.toast('Write the note first')
    if (message !== undefined) return reply(message, text.value)
    const doc = docOf(passage.of)!
    await addNote(tower.store, noteOf(passage, doc.home, text.value, passage.place ?? placeOf(kit.bus.under(passage.of), passage.from)))
    drafts.delete(passage.of)
    done()
    if (send) sendNotes(doc.home)
  }

  /**
   * The note sent as a reply in the thread of message `n`: it answers the message quoted, so its author hears back, and
   * clears every one of the user's pending messages in the thread, as a reply from Messages does. A note on the user's
   * own message, whose author a reply never reaches, answers the latest of those pending, else the message quoted.
   */
  let sending = false
  async function reply(n: number, words: string) {
    if (sending) return
    sending = true
    const { root, author } = kit.bus.at(passage.of)!.value as { root: number; author: string }
    const sent = await tower
      .get('messaging/pending?worker=@user' as 'messaging/pending')
      .then(({ messages }) => {
        const ack = messages.filter((m) => m.root === root).map((m) => m.n)
        return tower.call('messaging/reply', { re: author === 'user' ? (ack.at(-1) ?? n) : n, text: aboutMessage(n, passage, words), ...(ack.length && { ack }) })
      })
      .then(
        () => true,
        (err: Error) => (kit.toast(`Nothing was sent: ${err.message}`), false),
      )
    sending = false
    if (!sent) return
    drafts.delete(passage.of)
    done()
  }

  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (target.closest('[data-note-add]')) return void add(false)
    if (target.closest('[data-note-cancel]')) cancel()
  })

  if (brief && !whyNot() && quoteToWorker(passage.card!, quoteOf(passage.quote))) queueMicrotask(done)
  else draw()

  return {
    update(next, now) {
      board = next
      passage = now.value as Passage
      if (!brief) draw()
    },
    close() {},
  }
}
