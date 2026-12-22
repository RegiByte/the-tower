import '/lib-ui/drawer.js'
import '/lib-ui/markdown-editor.js'
import { type Card, can, type Floor, type FloorCollection, itemSubject, offeredCall } from '/lib/board.js'
import { gistOf, HOST_MEANS, statusName, whyNot } from '/lib/cards.js'
import { clientOf } from '/lib/client.js'
import { commandOf } from '/lib/keys.js'
import { closeHtml, copyTelling, fileButtonsHtml, fileCall, GIST_ICON, ICON, type Mount, type ViewCtx, viewCss } from '/lib/view.js'
import { esc } from '/lib/words.js'
import {
  AUTOSAVE_MS, DRAFT_STATE, DRAFTS, discard, draftItem, draftPath, draftsOf, draftState, edit, follow, keepsApart, leave, newDraft, openDraft, restore, save, sendable, settle, titleOf,
  type Draft, type DraftIo,
} from './drafts.ts'

/**
 * `drafts/editor`, the drafts extension's view: a draft open for editing, on its item, or on the drafts collection for
 * a new one, which takes its item once its first save is on the board. Its text is saved as it is typed and followed
 * as the board changes it; it starts a worker through the renderer's new-worker form (`spawn`), is typed into a
 * running worker, or is deleted with an undo.
 */

const attachments = await clientOf<{
  attachmentsDir(board: ViewCtx['board']): string | undefined
  keepAttachment(tower: ViewCtx['tower'], board: ViewCtx['board'], attachment: { file: File }): Promise<string>
}>('/x/comms/attachments.js', { attachmentsDir: () => undefined })

const ID = 'drafts/editor'

const STYLE = viewCss(
  ID,
  `& .shelf-head .by { padding: 0; border: 0; background: none; font: inherit; color: inherit; text-decoration: underline; cursor: pointer; }
  & .draft-note { display: flex; align-items: center; gap: var(--sp-l); padding: var(--sp-m) var(--sp-l) var(--sp-m) var(--sp-xl); border-radius: var(--radius-card);
    background: color-mix(in oklab, var(--broken) 11%, var(--panel)); border: 1px solid var(--broken); }
  & .draft-note:empty { display: none; }
  & .draft-note span { margin-right: auto; }
  & tower-markdown-editor { flex: 1; font-size: var(--fs-l); color: var(--ink); background: var(--panel); border: 1px solid var(--line-strong); border-radius: var(--radius-control); }
  & tower-markdown-editor:focus-within { outline: 2px solid var(--accent); outline-offset: -1px; }
  & dialog.sheet { box-sizing: border-box; background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--radius-card); padding: var(--sp-2xl);
    width: min(760px, calc(100vw - 2 * var(--sp-l))); box-shadow: var(--shadow-pop); }
  & dialog.sheet::backdrop { background: var(--backdrop); }
  & dialog.sheet h2 { margin: 0 0 var(--sp-l); color: var(--heading); font: var(--display-weight) var(--fs-xl)/1 var(--display); text-transform: var(--heading-case); letter-spacing: var(--heading-tracking); }
  & dialog.sheet .actions { display: flex; justify-content: flex-end; align-items: center; gap: var(--sp-m); margin-top: var(--sp-xl); color: var(--faint); font-size: var(--fs-s); }
  & dialog.sheet .actions small { margin-right: auto; }
  & .targets { display: grid; gap: var(--sp-s); max-height: 60vh; overflow-y: auto; scrollbar-gutter: stable; }
  & .targets button { min-width: 0; display: flex; align-items: center; gap: var(--sp-m); padding: var(--sp-m) var(--sp-l); text-align: left; font-weight: 400; }
  & .targets .call { font: var(--display-weight) var(--fs-m)/1 var(--display); letter-spacing: var(--name-tracking); }
  & .targets .where { color: var(--muted); font-size: var(--fs-s); white-space: nowrap; }
  & .targets .line { flex: 1; min-width: 0; color: var(--muted); font-size: var(--fs-s); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  & .targets .said { color: var(--faint); }
  & .shelf-head .more { display: none; }
  @media (pointer: coarse) {
    & .shelf-head small.dim { display: none; }
    & .shelf-head :is(.actions button, .tag), & .targets button, & .sheet .actions button { min-height: 44px; }
  }
  @media (pointer: coarse) and (max-width: 559px) {
    & .shelf-head { flex-wrap: nowrap; gap: var(--sp-m); padding: var(--sp-xs) var(--sp-xs) var(--sp-xs) var(--sp-l); }
    & .shelf-head :is(.actions, .file-acts) { display: none; }
    & .shelf-head .tag { min-height: 0; }
    & .shelf-head > .dim { flex: 1; min-width: 0; }
    & .shelf-head .more { display: inline-grid; flex: none; min-width: 44px; min-height: 44px; margin-left: auto; }
  }
  & .draft-acts .actions { display: grid; }
  & .draft-acts .actions button { justify-content: flex-start; width: 100%; min-height: 48px; padding: 0 var(--sp-l); border: 0; border-radius: 0; background: none; text-align: left; font-size: var(--fs-l); }
  & .draft-acts [data-draft-act="attach"] .icon { display: none; }
  & .draft-acts [data-draft-act="attach"]::after { content: attr(aria-label); }
  & .draft-acts .actions button.primary { color: var(--accent); }
  & .draft-acts .actions button.danger { color: var(--broken-text); }
  & .draft-acts .actions :is(small.dim, [data-home]) { display: none; }
  & .draft-acts [data-tower-drawer="body"] { padding: 0 0 calc(var(--sp-m) + env(safe-area-inset-bottom)); }
  & .draft-targets [data-tower-drawer="body"] { display: grid; gap: var(--sp-m); padding: 0 var(--sp-l) calc(var(--sp-m) + env(safe-area-inset-bottom)); }
  & .draft-targets .targets { max-height: none; overflow: visible; scrollbar-gutter: auto; }
  & .draft-targets .targets button { min-height: 52px; flex-wrap: wrap; row-gap: 2px; font: inherit; color: var(--ink); background: var(--panel-2); border: 1px solid var(--line); border-radius: var(--radius-control); }
  & .draft-targets .targets .line { flex-basis: 100%; }
  & .draft-targets small { color: var(--faint); font-size: var(--fs-s); }`,
)

/** Whether a choice opens in a sheet from the window's foot: the pointer is a finger, as a section's menu decides it. */
const coarse = () => matchMedia('(pointer: coarse)').matches

/** A worker's gist as html: a tool's name in bold, said words after their mark. */
const lineOf = (c: Card) => {
  const gist = gistOf(c)
  if (!gist) return '<i>no prompt yet</i>'
  if (gist.kind === 'asks' || gist.kind === 'runs') {
    const [name, ...target] = gist.text.split(' ')
    return `<span class="tool"><b>${esc(name)}</b> ${esc(target.join(' '))}</span>`
  }
  return `<span class="said">${GIST_ICON[gist.kind]}</span> ${esc(gist.text)}`
}

export const mount: Mount = async (host, { tower, board: first, subject, kit }) => {
  let board = first
  let lost = false
  const project = subject.project!
  const io: DraftIo = { call: tower.call, read: (project, id) => tower.text(draftPath(project, id)), failed: (err) => kit.toast(err.message) }
  const floor = () => board.floors.find((f) => f.id === project) as Floor
  /** The draft open; `done` once it was sent or deleted, when closing keeps nothing. */
  let d: Draft = newDraft(project)
  let done = false
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  /** The keys of the item the view is on once its first save is on the board, and of the subject it was mounted on. */
  let mountedOn = subject.key

  host.innerHTML = `<style>${STYLE}</style><div class="shelf-head"></div><div class="draft-note"></div><tower-drawer class="draft-acts" data-owned="children" label="Draft"></tower-drawer><tower-drawer class="draft-targets" data-owned="children" label="Send to a worker"></tower-drawer>
    <input type="file" multiple hidden>
    <tower-markdown-editor data-owned="children" label="Draft" placeholder="a prompt for later: the first line names it"></tower-markdown-editor>
    <dialog class="sheet" aria-label="Send to a worker"><form method="dialog"><header><h2>SEND TO A WORKER</h2></header><div class="targets"></div>
    <div class="actions"><small>the draft is typed into the worker's prompt and submitted</small><button value="">Cancel</button></div></form></dialog>`
  const head = host.querySelector<HTMLElement>('.shelf-head')!
  const note = host.querySelector<HTMLElement>('.draft-note')!
  const text = host.querySelector('tower-markdown-editor')!
  const picker = host.querySelector('input')!
  let uploading = 0
  const transfer = host.querySelector('dialog')!
  /** The sheet a narrow touch screen opens the head's actions in, from its ⋯. */
  const acts = host.querySelector<HTMLElement & { open: boolean; body: HTMLElement }>('.draft-acts')!
  /** The sheet a touch screen picks the worker to send to in, where a fine pointer has the dialog. */
  const picking = host.querySelector<HTMLElement & { open: boolean; body: HTMLElement }>('.draft-targets')!
  let region: ReturnType<typeof kit.region> | undefined

  const item = () => (d.id === undefined ? undefined : draftItem(board.floors, project, d.id))
  const targets = () => board.floors.flatMap((f) => f.cards).filter((c) => can(c, 'submit'))
  const heldWhy = () => (lost ? HOST_MEANS.unknown : whyNot(board, 'spawn'))

  /** The head: an item is listed in its floor's drafts, with what extensions add to it. */
  const drawHead = () => {
    const f = floor()
    const it = item()
    const dir = (draftsOf(f) as FloorCollection).dir
    const by = it?.keptBy ? ` · kept by <button class="by" data-card="${esc(it.keptBy.session)}" data-tip="go to the worker that kept it">${esc(it.keptBy.callsign)}</button>` : ''
    const tag = it ? `<button class="tag" data-copy="${esc(it.tag)}" data-tip="${esc(`${dir}/${it.id}`)} · click to copy the tag">${esc(it.tag)}</button>${fileButtonsHtml(`${dir}/${it.id}`)}` : ''
    const held = heldWhy()
    const start = held
      ? `<button class="held primary" aria-disabled="true" aria-label="Start session" data-tip="${esc(held)}">Start session</button>`
      : can(f, 'spawn') ? '<button class="primary" data-draft-act="send" data-tip="start a new session on this prompt">Start session</button>' : ''
    region?.close()
    head.innerHTML = `<span class="label">Draft</span>${tag}<span class="dim">${esc(f.name)} · ${uploading ? 'attaching…' : DRAFT_STATE[draftState(d)]}${by}</span>
    <span class="actions"><span class="adds"></span><small class="dim">⌘⏎ new session</small>
      ${attachments.attachmentsDir(board) ? `<button class="icon-btn" data-draft-act="attach" aria-label="Attach files" data-tip="Attach files, or paste or drop them here">${ICON.attach}</button>` : ''}
      ${start}
      ${targets().length ? '<button data-draft-act="transfer" data-tip="type this prompt into a running worker">Send to worker…</button>' : ''}
      <button class="danger" data-draft-act="delete">Delete</button>
      ${closeHtml(board.keys)}</span><button class="icon-btn more" data-draft-more aria-label="On the draft">${ICON.more}</button>`
    const adds = head.querySelector<HTMLElement>('.adds')!
    region = it ? kit.region(adds, 'item.head', itemSubject(project, DRAFTS, it)) : undefined
    if (!it) adds.remove()
    else adds.style.display = 'contents'
    if (acts.open) acts.body.replaceChildren(head.querySelector('.actions')!)
    note.innerHTML = d.conflict !== undefined
      ? `<span>Someone else changed this draft while you were editing it.</span>
      <button data-draft-act="reload">Take theirs</button><button data-draft-act="keep">Keep mine</button>`
      : ''
  }

  const hold = () => clearTimeout(timer)

  /** Resolves to whether the draft's text is on disk; a first save gives it an id, which its item then takes. */
  const saveNow = () => {
    hold()
    return save(io, d).then((ok) => (drawHead(), ok))
  }

  /** The draft saved for sending, held from autosave: `undefined` when it is empty or not on disk. */
  const saved = async () => {
    if (uploading) return void kit.toast('Wait for the attachments to finish')
    if (!d.text.trim()) return void kit.toast('The draft is empty')
    hold()
    const sent = await sendable(io, d)
    if (sent === undefined) return void (d.conflict !== undefined && kit.toast('Settle the change made on disk first'))
    return sent
  }

  /** The item the board carries for the draft, once a board carries its last save: what starts on it names the version it took. */
  let waiting: (() => void) | undefined
  const onBoard = async () => {
    while ((item()?.modifiedAt ?? -1) < d.modifiedAt! && !closed) await new Promise<void>((resolve) => (waiting = resolve))
    return item()
  }

  const send = async () => {
    if (!can(floor(), 'spawn') || (await saved()) === undefined) return
    const it = await onBoard()
    if (it) void kit.run('spawn', itemSubject(project, DRAFTS, it))
  }

  /** The workers the draft can be sent to, as buttons whose value is the worker's id: its own floor's first. */
  const targetsHtml = () => {
    const order = [...board.floors].reverse().map((f) => f.id)
    const rank = (c: Card) => (c.project === project ? -1 : order.indexOf(c.project))
    const floorOf = (id: string) => board.floors.find((f) => f.id === id)!
    return targets()
      .sort((a, b) => rank(a) - rank(b) || a.startedAt - b.startedAt)
      .map((c) => `<button value="${c.id}" style="${floorOf(c.project).color ? `--p:${esc(floorOf(c.project).color!)}` : ''}">
      <span class="call">${esc(c.callsign)}</span><span class="where">${esc(floorOf(c.project).name)} · ${statusName(c)}</span>
      <span class="line">${lineOf(c)}</span></button>`)
      .join('')
  }

  const openTransfer = () => {
    if (coarse()) {
      picking.body.innerHTML = `<div class="targets">${targetsHtml()}</div><small>the draft is typed into the worker's prompt and submitted</small>`
      picking.open = true
      return
    }
    transfer.querySelector('.targets')!.innerHTML = targetsHtml()
    transfer.returnValue = ''
    transfer.showModal()
    transfer.querySelector<HTMLElement>('.targets button')?.focus()
  }

  transfer.addEventListener('close', () => void sendTo(transfer.returnValue))

  /** Types the draft into the worker `id`'s prompt and submits it, the draft then gone and the worker shown. */
  const sendTo = async (id: string) => {
    if (!id) return
    const sent = await saved()
    const card = board.floors.flatMap((f) => f.cards).find((c) => c.id === id)
    if (sent === undefined || !card) return
    const reply = await tower.run(offeredCall(card, 'submit', card.callsign), { text: sent }).catch((err: Error) => void kit.toast(err.message))
    if (!reply) return
    done = true
    await discard(io, d)
    kit.display(`card:${id}`)
  }

  /** Deleting is the user's, and done at once: what was typed is saved first, and the toast's Undo puts the file back, under its id. */
  const remove = async () => {
    done = true
    hold()
    kit.display('board')
    void save(io, d)
    const gone = await discard(io, d)
    if (gone) kit.toast(`Deleted "${titleOf(gone.text)}" from Drafts`, { label: 'Undo', run: () => void undo(gone) })
  }
  const undo = (gone: NonNullable<Awaited<ReturnType<typeof discard>>>) =>
    restore(io, gone).then(() => kit.toast(`"${titleOf(gone.text)}" is back in Drafts`), (err: Error) => kit.toast(err.message))

  /** Closes the actions' sheet, the head drawn again with them. */
  const closeActs = () => {
    acts.open = false
    drawHead()
  }
  acts.addEventListener('openchange', (e) => e.target === acts && !(e as CustomEvent<{ value: boolean }>).detail.value && closeActs())

  const attach = async (files: File[]) => {
    if (text.hasAttribute('readonly')) return
    uploading++
    drawHead()
    try {
      for (const file of files) {
        if (closed || done) break
        try {
          const line = await attachments.keepAttachment(tower, board, { file })
          if (closed || done) return void kit.toast('Draft closed before the attachment could be added')
          const { value } = text
          const separator = !value || value.endsWith('\n\n') ? '' : value.endsWith('\n') ? '\n' : '\n\n'
          text.appendText(separator + line)
        } catch (err) {
          kit.toast((err as Error).message)
        }
      }
    } finally {
      uploading--
      if (!closed && !done) drawHead()
    }
  }
  picker.addEventListener('change', () => {
    void attach([...picker.files!])
    picker.value = ''
  })
  text.addEventListener('paste', (event) => {
    const data = event.clipboardData
    if (!data?.files.length || data.types.includes('text/plain') || !attachments.attachmentsDir(board)) return
    event.preventDefault()
    event.stopPropagation()
    void attach([...data.files])
  }, true)
  text.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes('Files') && attachments.attachmentsDir(board)) event.preventDefault()
  }, true)
  text.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length || !attachments.attachmentsDir(board)) return
    event.preventDefault()
    event.stopPropagation()
    void attach([...event.dataTransfer.files])
  }, true)

  text.addEventListener('input', () => {
    edit(d, text.value)
    hold()
    timer = setTimeout(() => void saveNow(), AUTOSAVE_MS)
    drawHead()
  })
  text.addEventListener('keydown', (e) => {
    const id = commandOf(board.keys, e, 'field')
    if (id === 'save-draft') (e.preventDefault(), void saveNow())
    if (id === 'submit') (e.preventDefault(), void send())
  })
  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (transfer.contains(target)) return
    const to = target.closest<HTMLButtonElement>('.draft-targets .targets button')?.value
    if (to) return void ((picking.open = false), sendTo(to))
    const file = fileCall(target)
    if (file) return void tower.run(file).catch((err: Error) => kit.toast(err.message))
    if (target.closest('[data-home]')) return kit.display('board')
    const copy = target.closest<HTMLElement>('[data-copy]')?.dataset.copy
    if (copy) return void copyTelling(copy, copy, kit.toast)
    const card = target.closest<HTMLElement>('[data-card]')?.dataset.card
    if (card) return kit.display(`card:${card}`)
    if (target.closest('[data-draft-more]')) return void ((acts.open = true), acts.body.replaceChildren(head.querySelector('.actions')!))
    const act = target.closest<HTMLElement>('[data-draft-act]')?.dataset.draftAct
    if (act && acts.open) closeActs()
    if (act === 'attach') return picker.click()
    if (act === 'send') return void send()
    if (act === 'transfer') return openTransfer()
    if (act === 'delete') return void remove()
    if (act === 'reload' || act === 'keep') {
      void settle(io, d, act === 'reload').then(() => !closed && drawHead())
      if (act === 'reload') text.value = d.text
      drawHead()
    }
  })

  /** The board shows the draft as it is now: deleted elsewhere closes it, a change elsewhere replaces or conflicts. */
  const followBoard = async () => {
    if (!d.id || done) return
    const outcome = await follow(io, d, item())
    if (closed || done) return
    if (outcome === 'gone') return (done = true, kit.display('board'), kit.toast('The draft was deleted elsewhere'))
    if (outcome === 'apart') kit.toast('That draft is gone: your edits were kept as a new draft')
    if (outcome === 'replaced') text.value = d.text
    drawHead()
  }

  const offError = tower.onBoardError((err) => {
    lost = err.code === 'disconnected'
    drawHead()
  })

  if (subject.kind === `item.${DRAFTS}`) {
    text.setAttribute('readonly', '')
    drawHead()
    const it = draftItem(board.floors, project, (subject.value as { id: string }).id)
    const loaded = it && (await openDraft(io, project, it).catch((err: Error) => (kit.toast(err.message), null)))
    if (loaded === null) kit.display('board')
    else if (!loaded) (kit.display('board'), kit.toast('That draft is gone'))
    else {
      d = loaded
      text.value = d.text
      text.removeAttribute('readonly')
    }
  }
  drawHead()
  text.focus()

  return {
    update(next) {
      board = next
      lost = false
      const it = item()
      if (it && mountedOn !== `item.${DRAFTS}:${project}/${it.id}`) {
        mountedOn = `item.${DRAFTS}:${project}/${it.id}`
        kit.display(itemSubject(project, DRAFTS, it), { view: ID })
      }
      waiting?.()
      void followBoard()
      drawHead()
    },
    show: (s) => s.key === mountedOn,
    close() {
      closed = true
      hold()
      waiting?.()
      region?.close()
      offError()
      transfer.close()
      picking.open = false
      if (done) return
      if (keepsApart(d)) kit.toast('Your edits were kept as a new draft')
      const { id } = d
      void leave(io, d).then(() => id && d.id !== id && kit.toast('That draft is gone: your edits were kept as a new draft'))
    },
  }
}
