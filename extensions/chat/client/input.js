import { callOf, cardSubject } from '/lib/board.js'
import { stoppedTurnLine, verbLabel } from '/lib/cards.js'
import { mediaTypeOf } from '/lib/files.js'
import { offerMentions } from '/lib/mentions.js'
import { composerTools } from '/lib-ui/composer.js'
import { ICON, typeAtCaret, uploadAll, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'

const ID = 'chat/input'

const STYLE = `:where([data-view="${ID}"]) {
  & .say { color: var(--muted); font: var(--fs-s)/1.45 var(--ui); overflow-wrap: anywhere; }
  & .say:not(:empty) { margin-top: var(--sp-xs); }
  & .say.refused { color: var(--ink); }
  & .say button { margin-left: var(--sp-s); padding: 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; cursor: pointer; }
  & .queued { margin: 0 0 var(--sp-xs); padding: 0; list-style: none; font: var(--fs-s)/1.45 var(--ui); }
  & .queued li { display: flex; gap: var(--sp-s); min-width: 0; }
  & .queued .word { flex: none; color: var(--muted); }
  & .queued .text { min-width: 0; color: var(--ink); overflow-wrap: anywhere; white-space: pre-line; }
  & .file { display: flex; align-items: center; gap: var(--sp-s); max-width: min(100%, 260px); padding-left: var(--sp-s);
    border: 1px solid var(--line); border-radius: var(--radius-control); }
  & .file span { min-width: 0; }
  & .file strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); }
  & .file [data-remove] { flex: none; }
  @media (pointer: coarse) {
    & tower-composer .composer-text { font-size: max(16px, var(--fs-l)); min-height: 1.5lh; }
    & .say button { min-height: 44px; }
  }
}`

/** How long typing rests before the draft is kept. */
const KEEP_MS = 400

/**
 * What a prompt sent while the worker works does, by its runtime's `midTurn`: waits in the runtime's queue until the
 * turn's next step, or goes into the running turn at once. A runtime declaring `none` takes none (`NOT_NOW.working`).
 */
const FOLLOW_UP = {
  queue: { placeholder: (who) => `A follow-up for ${who}: it reads it at its next step`, sent: '' },
  steer: { placeholder: (who) => `A follow-up for ${who}: it goes into its running turn now`, sent: 'sent into its running turn' },
}

/** Why a worker that is not at its prompt takes none now, by its status, and whether its terminal is where to act. */
const NOT_NOW = {
  booting: { why: 'starting up: it takes a prompt once it waits at its prompt' },
  working: { why: 'working on it: it takes a prompt when it is done' },
  needs_input: { why: 'asking you something: answer it in its terminal', there: true },
  blocked: { why: "waiting on one of Claude's screens: answer it in its terminal", there: true },
  exited: { why: 'not running' },
  lost: { why: 'not running' },
}

/**
 * Claude runs a prompt that starts with `/` as a slash command, whose menus take the keys of whatever is sent next,
 * and one that starts with `!` as a shell command. Images attached first are no command: the composer holds them as
 * attachments, ahead of the text.
 */
const NOT_PLAIN = /^[/!]/
const LEADING_IMAGES = /^(?:\s*\/\S+?\.(?:png|jpe?g|gif|webp)(?![\w/-]))+/i
const firstText = (value) => value.replace(LEADING_IMAGES, '').trimStart()
const SLASH = 'Plain text only: run slash and shell commands in its terminal.'

const TERMINAL = '<button data-chat-terminal>Open its terminal</button>'
const CLEAR = '<button data-chat-clear>Clear it and send</button>'
const STOP = `<button data-chat-stop>${verbLabel('card', 'interrupt')}</button>`
const TO_TERMINAL = { view: 'tower/terminal' }

/**
 * The prompts the user gave the worker, newest first, read from its conversations: those another worker sent (`from`)
 * or something else prompted (`origin`) left out, a prompt given twice in a row once.
 */
const ownPrompts = (briefs) => briefs
  .flatMap((b) => b.turns)
  .filter((t) => !t.from && !t.origin && t.prompt.trim())
  .sort((a, b) => b.startedAt - a.startedAt)
  .map((t) => t.prompt)
  .filter((prompt, i, all) => prompt !== all[i - 1])

/** An arrow key pressed alone, outside a text composition. */
const bare = (e) => !e.isComposing && e.keyCode !== 229 && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && !e.defaultPrevented

/** Keep an attachment where it was placed, even when the words on either side change. */
const promptOf = (text, items) => items.reduce((value, item) => value.replaceAll(item.marker, () => item.path), text)

export function mount(host, { tower, board: first, subject, kit, state }) {
  let board = first
  let card = subject.value
  /**
   * What the line under the box says: a refusal until the text changes or is sent again, `sent` while the worker
   * stays in the status it was sent in, or `stopped` once its turn was stopped from here, through the status it moved to
   * (`at`, taken once the card moves past `from`, the status it was working in).
   */
  let said = { t: 'none' }
  let sending = false
  let stopping = false
  let keepTimer
  /** The line under the box as last drawn: drawn again only when it changes, so its link survives a click. */
  let drawn = ''

  host.innerHTML = `<style>${viewLayer(STYLE)}</style>
    <ul class="queued" hidden></ul>
    <tower-composer data-owned="children" chars="@ #"><div slot="items"></div></tower-composer>
    <div class="say" aria-live="polite"></div>`
  const composer = host.querySelector('tower-composer')
  const text = composer.box
  const say = host.querySelector('.say')
  const queuedList = host.querySelector('.queued')
  /** The queued prompts as last drawn: drawn again only when they change. */
  let queuedDrawn = ''
  const row = composer.querySelector('[slot="items"]')
  /** The workers and channels `@` and `#` suggest, ranked from the worker's floor: what a prompt names, the worker reads as written. */
  const mentions = offerMentions(composer.querySelector('tower-trigger-menu'), {
    tower,
    board: () => board,
    place: () => ({ floor: card.project, followers: new Set(), history: [], thread: [] }),
    failed: (err) => kit.toast(err.message),
  })
  let uploading = 0
  /**
   * The past prompt the box shows, while ↑ and ↓ step through them: the prompts as read when ↑ started, which one,
   * and its text, which an edit departs from, leaving the words as a draft.
   */
  let recalled
  /** How many times ↑ started a recall: a read answered after a newer one began, or after typing, is let go. */
  let recalls = 0
  /** What extensions put beside Attach (`composer.tools`), mounted once the kept draft is back in the box. */
  let tools
  let closed = false

  const draftKey = () => `draft.${card.id}`
  const save = () => {
    clearTimeout(keepTimer)
    keepTimer = undefined
    const draft = composer.items.length ? { text: text.value, items: composer.items } : text.value
    state.set(draftKey(), text.value.trim() ? draft : null)
  }

  function showFiles(items) {
    composer.items = items
    row.innerHTML = items.map(({ name, marker, path }, i) => {
      const label = esc(name)
      const content = `${ICON.doc}<span><strong title="${label}">${label}</strong>${marker} · Temporary upload</span>`
      const item = mediaTypeOf(path).startsWith('image/')
        ? `<button type="button" data-preview-src="/upload/${esc(path.split('/').pop())}" title="${label}" aria-label="Preview ${label}" aria-haspopup="dialog">${content}</button>`
        : content
      return `<span class="file">${item}<button type="button" class="icon-btn" data-remove="${i}" aria-label="Remove ${label}" data-tip="Remove">${ICON.close}</button></span>`
    }).join('')
  }

  /** The verb a prompt is sent by now: `prompt` at its prompt, `follow-up` while it works, none when it takes neither. */
  const via = () => (callOf(card, 'prompt') ? 'prompt' : callOf(card, 'follow-up') ? 'follow-up' : undefined)

  /** What a follow-up does on the worker's runtime, while the card offers one in place of `prompt`. */
  const followUp = () => (via() === 'follow-up' ? FOLLOW_UP[board.runtimes[card.runtime]?.capabilities.midTurn] : undefined)

  /** Why the worker takes no prompt now, or undefined while its card offers `prompt` or `follow-up`. */
  const notNow = () => (via() ? undefined : NOT_NOW[card.status])

  /** The prompts the worker's runtime holds in its queue, above the box, each in its own words. */
  function drawQueued() {
    const queued = card.queued ?? []
    const html = queued.map((q) => `<li><span class="word">${q.by === 'worker' ? 'Queued by a worker' : 'Queued'}</span><span class="text">${esc(q.text)}</span></li>`).join('')
    if (html === queuedDrawn) return
    queuedList.innerHTML = queuedDrawn = html
    queuedList.hidden = !queued.length
    queuedList.setAttribute('aria-label', `Queued for ${card.callsign}`)
  }

  function draw() {
    const not = notNow()
    const terminal = (kit.displays?.(cardSubject(card), TO_TERMINAL) ?? true) ? TERMINAL : ''
    const clear = said.t === 'refused' && said.code === 'composer_holds' && callOf(card, 'clear-and-prompt') ? CLEAR : ''
    const sent = said.t === 'sent' && card.status === said.status && card.enteredAt === said.enteredAt
    if (said.t === 'stopped' && said.at === undefined && card.enteredAt !== said.from) said.at = card.enteredAt
    const stopped = said.t === 'stopped' && (said.at ?? card.enteredAt) === card.enteredAt
    const stop = callOf(card, 'interrupt') && !stopping ? STOP : ''
    const start = firstText(promptOf(text.value, composer.items))
    const slash = NOT_PLAIN.test(start)
    const file = slash && composer.items.find(item => start.startsWith(item.path))
    const follow = followUp()
    composer.setAttribute('placeholder', follow ? follow.placeholder(card.callsign) : `A prompt for ${card.callsign}`)
    drawQueued()
    composer.toggleAttribute('disabled', sending || uploading > 0 || !!not || slash || !text.value.trim())
    say.className = `say${said.t === 'refused' ? ' refused' : ''}`
    const html =
      said.t === 'refused' ? `${esc(said.message)}${clear}${terminal}${stop}`
      : uploading ? `Uploading ${uploading === 1 ? 'a file' : uploading + ' files'}…`
      : file ? `Type a few words before ${file.marker}. Its file path starts with /.`
      : slash ? `${SLASH}${terminal}`
      : stopping ? 'stopping its turn…'
      : stopped ? esc(stoppedTurnLine(card))
      : sending ? 'sending…'
      : sent ? `${said.follow?.sent ?? 'sent'}${stop}`
      : not ? `${esc(card.callsign)} is ${esc(not.why)}.${not.there ? terminal : ''}${stop}`
      : stop
    if (html !== drawn) say.innerHTML = drawn = html
  }

  /** Sends the prompt through the card's verb `by`: `prompt` or `follow-up`, or `clear-and-prompt` once a refusal offered it. */
  async function submit({ text: value, items }, by) {
    const prompt = promptOf(value, items)
    const call = by && callOf(card, by)
    const follow = by === 'follow-up' ? followUp() : undefined
    if (sending || !value.trim() || NOT_PLAIN.test(firstText(prompt)) || !call) return
    sending = true
    said = { t: 'none' }
    draw()
    const [verb, input] = call
    const reply = await tower.call(verb, { ...input, text: prompt }).catch((err) => ({ t: 'error', message: err.message, code: err.code }))
    sending = false
    if (reply?.t === 'error') said = { t: 'refused', message: reply.message, code: reply.code }
    else {
      said = { t: 'sent', status: card.status, enteredAt: card.enteredAt, follow }
      const sameFiles = composer.items.length === items.length && items.every((item, i) => item === composer.items[i])
      if (text.value === value && sameFiles) {
        text.value = ''
        showFiles([])
      }
      save()
    }
    draw()
  }

  /** Stops the worker's running turn through the card's `interrupt`, said once its log shows the turn ended. */
  async function stopTurn() {
    const call = callOf(card, 'interrupt')
    if (stopping || !call) return
    const from = card.enteredAt
    stopping = true
    said = { t: 'none' }
    draw()
    const reply = await tower.call(...call).catch((err) => ({ t: 'error', message: err.message, code: err.code }))
    stopping = false
    said = reply?.t === 'error' ? { t: 'refused', message: reply.message, code: reply.code } : { t: 'stopped', from }
    draw()
  }

  async function attach(files) {
    uploading += files.length
    said = { t: 'none' }
    draw()
    try {
      const paths = await uploadAll(files, (name, data) => tower.call('upload', { name, data }).then(reply => reply.path))
      const added = files.map((file, i) => ({ name: file.name, path: paths[i] }))
      let n = 0
      for (const item of added) {
        do item.marker = `[File ${++n}]`
        while (text.value.includes(item.marker))
      }
      typeAtCaret(text, added.map(item => item.marker).join(' '))
      showFiles([...composer.items, ...added])
      changed()
    } catch (error) {
      said = { t: 'refused', message: error.message }
    } finally {
      uploading -= files.length
      draw()
    }
  }

  function changed() {
    if (said.t === 'refused') said = { t: 'none' }
    const kept = composer.items.filter(item => text.value.includes(item.marker))
    if (kept.length !== composer.items.length) showFiles(kept)
    clearTimeout(keepTimer)
    keepTimer = setTimeout(save, KEEP_MS)
    draw()
  }

  /** Shows past prompt `at` of those `recalled` holds, the caret at its start (`up`) or its end. */
  function recall(prompts, at, up) {
    recalled = { prompts, at, shown: prompts[at] }
    text.value = recalled.shown
    const caret = up ? 0 : text.value.length
    text.setSelectionRange(caret, caret)
    changed()
  }

  /**
   * ↑ in an empty box shows the latest prompt the user gave the worker, read from its log; ↑ with the caret at the start
   * of a prompt shown so steps back to the one before, and ↓ with the caret at its end forward, past the latest to the
   * empty box. Anywhere else, in words typed or a shown prompt edited, the keys move the caret as the box does.
   */
  function step(e) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    if (!bare(e) || text.selectionStart !== text.selectionEnd) return
    const showing = recalled !== undefined && text.value === recalled.shown
    if (e.key === 'ArrowUp' && !text.value && !composer.items.length) {
      e.preventDefault()
      const asked = ++recalls
      void tower.conversations(card.id).then((briefs) => {
        const prompts = ownPrompts(briefs)
        if (asked === recalls && !text.value && prompts.length) recall(prompts, 0, true)
      }, (err) => kit.toast(err.message))
    } else if (e.key === 'ArrowUp' && showing && text.selectionStart === 0) {
      e.preventDefault()
      if (recalled.at + 1 < recalled.prompts.length) recall(recalled.prompts, recalled.at + 1, true)
    } else if (e.key === 'ArrowDown' && showing && text.selectionStart === text.value.length) {
      e.preventDefault()
      if (recalled.at > 0) return recall(recalled.prompts, recalled.at - 1, false)
      recalled = undefined
      text.value = ''
      changed()
    }
  }

  /**
   * A passage quoted to this worker (`chat:quote`, from the Brief's passage toolbar): put at the caret as a block of its
   * own, the caret under it for the words about it, and the box focused. Answered in the event, for the box that took it.
   */
  function quoted(e) {
    if (e.detail.card !== card.id || e.detail.taken) return
    e.detail.taken = true
    const { selectionStart: at, selectionEnd: end, value } = text
    const before = value.slice(0, at)
    const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    text.focus()
    text.setRangeText(`${lead}${e.detail.text}\n\n`, at, end, 'end')
    changed()
  }

  text.addEventListener('keydown', step)
  document.addEventListener('chat:quote', quoted)
  text.addEventListener('input', () => {
    if (recalled && text.value !== recalled.shown) recalled = undefined
    recalls++
    changed()
  })
  composer.addEventListener('attach', e => void attach(e.detail))
  composer.addEventListener('send', e => void submit(e.detail, via()))
  row.addEventListener('click', e => {
    const button = e.target.closest('[data-remove]')
    if (!button) return
    text.value = text.value.replaceAll(composer.items[button.dataset.remove].marker, '')
    if (!text.value.trim()) text.value = ''
    text.focus()
    changed()
  })
  host.addEventListener('click', (e) => {
    if (e.target.closest('[data-chat-terminal]')) kit.display(cardSubject(card), TO_TERMINAL)
    if (e.target.closest('[data-chat-stop]')) void stopTurn()
    if (e.target.closest('[data-chat-clear]')) void submit({ text: text.value, items: composer.items }, 'clear-and-prompt')
  })

  void state.get(draftKey()).then((draft) => {
    if (closed) return
    if (draft && !text.value) {
      if (typeof draft === 'string') text.value = draft
      else {
        text.value = draft.text
        showFiles(draft.items)
      }
      draw()
    }
    tools = composerTools(composer, kit, { t: 'kept', key: `view.${ID}.${draftKey()}` }, cardSubject(card).key)
  })
  draw()
  return {
    update(next, now) {
      board = next
      card = now.value
      mentions.refresh()
      draw()
    },
    close() {
      closed = true
      tools?.close()
      document.removeEventListener('chat:quote', quoted)
      if (keepTimer !== undefined) save()
    },
  }
}
