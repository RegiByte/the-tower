import type { Board, Floor } from '../bridge/board.ts'
import type { Call, Replies, Verbs } from './api.ts'
import { branchPlaceholder, callsignRefusal, cutLine, cutNameOf, effortChoices, floorlessFormHtml, formFields, modelNote, promptPlaceholder, providerHtml, spawnCall, spawnForm, spawnFormHtml, spawnSummaryHtml, type SpawnForm } from './cards.ts'
import { commandOf } from './keymap.ts'
import { tagOf } from './tags.ts'
import { loop, type Handlers, type Loop, type StateEffect } from './loop.ts'
import { typeAtCaret, wireAttach } from './uploads.ts'

/**
 * The new-worker dialog as a machine, every renderer's: `spawnHandlers` its steps, `spawnIn` the shell it runs in
 * (`wireSpawn`, a modal dialog). A prompt it closes on without starting a worker is kept as a draft; one a worker started on never is.
 */

/**
 * The dialog: closed, filled in on a floor (`error`, why the last Start failed), or starting a worker while the tower
 * answers (`shown`: still open; a second Esc closes it whatever the page asks). `on`: the draft it was opened on, as
 * the renderer holds it. An editing form's `project` is `undefined` until a floor is picked, Start waiting on it.
 */
export type Spawning<D> =
  | { t: 'closed' }
  | { t: 'editing'; project: string | undefined; on: D | undefined; error: string }
  | { t: 'starting'; project: string; on: D | undefined; shown: boolean }

/**
 * `open`: on a floor, or none yet (`project` undefined); `floor`: another floor picked while it is filled in;
 * `cancel`: Cancel or Esc asked to close; `closed`: the dialog closed, with the prompt it held.
 */
export type SpawnEvent<D> =
  | { type: 'open'; project: string | undefined; on: D | undefined; text: string }
  | { type: 'floor'; project: string }
  | { type: 'start'; form: SpawnForm }
  | { type: 'cancel' }
  | { type: 'closed'; text: string }
  | { type: 'started'; reply: Replies['spawn'] }
  | { type: 'failed'; message: string }

/**
 * `show` draws the form on `project` with `text` as its prompt (`on`: the draft it was opened on, titled on the form) and
 * opens it; `refloor` draws it on `project` again, what was typed kept and each choice the new floor still offers
 * (runtime, model, effort, an extension's field), where it starts back at the new floor's default; `draw` redraws Start's busy and the error line from the state; `run` starts a worker on `form`; `keep`
 * keeps `text` as a draft (`keepUnsent`); `started` hands the new worker to the renderer; `dismissed`, the dialog closed
 * without starting one (after `keep`), never while Start waits, whose worker may still come.
 */
export type SpawnEffect<D> =
  | StateEffect<Spawning<D>>
  | { type: 'show'; project: string | undefined; text: string; on: D | undefined }
  | { type: 'refloor'; project: string }
  | { type: 'reshow' }
  | { type: 'draw' }
  | { type: 'close' }
  | { type: 'run'; project: string; form: SpawnForm }
  | { type: 'keep'; project: string | undefined; on: D | undefined; text: string }
  | { type: 'toast'; text: string }
  | { type: 'started'; id: string; on: D | undefined }
  | { type: 'dismissed' }

export const spawnClosed = <D>(): Spawning<D> => ({ t: 'closed' })

/** The dialog's steps. A dialog a second Esc closed while Start waits opens again as it was: when asked to open, or on the error of a start that failed. */
export const spawnHandlers = <D>(): Handlers<Spawning<D>, SpawnEvent<D>, SpawnEffect<D>> => ({
  open: (s, { project, on, text }) => {
    if (s.t === 'starting' && !s.shown) return [{ type: 'state', state: { ...s, shown: true } }, { type: 'reshow' }]
    return s.t === 'closed' ? [{ type: 'state', state: { t: 'editing', project, on, error: '' } }, { type: 'show', project, text, on }] : []
  },
  floor: (s, { project }) => (s.t === 'editing' && project !== s.project ? [{ type: 'state', state: { ...s, project, error: '' } }, { type: 'refloor', project }] : []),
  start: (s, { form }) =>
    s.t === 'editing' && s.project !== undefined
      ? [{ type: 'state', state: { t: 'starting', project: s.project, on: s.on, shown: true } }, { type: 'draw' }, { type: 'run', project: s.project, form }]
      : [],
  cancel: (s) => (s.t === 'editing' ? [{ type: 'close' }] : []),
  closed: (s, { text }) => {
    if (s.t === 'editing') return [{ type: 'state', state: { t: 'closed' } }, { type: 'keep', project: s.project, on: s.on, text }, { type: 'dismissed' }]
    return s.t === 'starting' && s.shown ? [{ type: 'state', state: { ...s, shown: false } }] : []
  },
  started: (s, { reply }) => {
    if (s.t !== 'starting') return []
    return [{ type: 'state', state: { t: 'closed' } }, { type: 'draw' }, { type: 'close' }, ...(reply.cut ? [{ type: 'toast' as const, text: cutLine(reply.cut) }] : []), { type: 'started', id: reply.id, on: s.on }]
  },
  failed: (s, { message }) => {
    if (s.t !== 'starting') return []
    return [{ type: 'state', state: { t: 'editing', project: s.project, on: s.on, error: message } }, ...(s.shown ? [] : [{ type: 'reshow' as const }]), { type: 'draw' }]
  },
})

/** A draft as the form keeps a prompt in it: its id once it is saved, and its text. */
export type KeptDraft = { id?: string; text: string }

/**
 * The drafts client's functions the form keeps a prompt with, as the renderer imports them from the drafts extension
 * (`/x/drafts/drafts.js`), so the form runs whichever drafts provider the page runs: `draftsOf`, a floor's drafts while
 * the extension is on there; `keepUnsent`, a prompt kept in a draft over the renderer's `I`, its collection calls;
 * `titleOf`, a draft's title.
 */
export type SpawnDrafts<I, K extends KeptDraft> = {
  draftsOf(f: Floor): unknown
  keepUnsent(io: I, project: string, from: K | undefined, text: string): Promise<K | undefined>
  titleOf(text: string): string
}

/**
 * What the dialog needs of its renderer. `sign`: the floor's sign as the renderer draws it; `drafts` and `draftIo`: the
 * drafts client and its collection calls, a page without `drafts` keeping no drafts, as a floor with drafts off (@since 1.89); `held`: the draft the form was opened on as the renderer holds it now, for
 * keeping a prompt in it; `kept`: a draft a prompt was kept in; `shown`: the dialog has just opened, before its prompt
 * takes focus; `started`: a worker started from the form, on the draft it was opened on, which the renderer deletes;
 * `dismissed`: the dialog closed without starting one (@since 1.146); `upload`: given, a file dropped or pasted on the
 * prompt is copied where Claude can read it, its bytes base64, and its path answered (`upload`, the verb) (@since 1.169).
 */
export type SpawnIo<D, I, K extends KeptDraft> = {
  board(): Board
  run(call: Call<'spawn'>, body: Partial<Verbs['spawn']>): Promise<Replies['spawn']>
  sign(f: Floor): string
  drafts?: SpawnDrafts<I, K>
  draftIo: I
  held(on: D): Promise<K | undefined>
  kept(d: K): void
  shown(): void
  started(id: string, on: D | undefined): void
  dismissed?(): void
  toast(text: string): void
  upload?(name: string, data: string): Promise<string>
}

/**
 * Where the form is drawn and shown: a modal dialog on a fine pointer, a sheet on a phone. `root` holds the form and
 * hears its events; `open` shows it and `close` hides it, its owner then dispatching what `closedIn` makes; `focus`
 * puts the caret where typing starts, or leaves it where a touch screen would raise its keyboard unasked.
 */
export type SpawnShell = {
  root: HTMLElement
  open(): void
  close(): void
  focus(prompt: HTMLTextAreaElement): void
}

/** The event a shell's owner dispatches once the shell closed, however it closed: with the prompt it held. */
export const closedIn = <D>(root: HTMLElement): SpawnEvent<D> => ({ type: 'closed', text: root.querySelector<HTMLTextAreaElement>('[name=prompt]')!.value })

/**
 * Runs the new-worker form in `shell`, opened by dispatching `open`. The form's summary, branch placeholder and callsign's
 * refusal follow its fields; Start (or the `submit` key) starts a worker once the form is valid, and Cancel
 * closes it, except while Start waits on the tower. The shell closes from its buttons, never by a form submit: a
 * shelf page runs sandboxed without `allow-forms`. Files dropped or pasted on the prompt, or picked with its Attach, land
 * in it as their paths, as on a terminal, when the renderer gives `upload`: a screenshot dragged in reaches Claude as its file.
 */
export function spawnIn<D, I, K extends KeptDraft>(shell: SpawnShell, io: SpawnIo<D, I, K>): Loop<Spawning<D>, SpawnEvent<D>> {
  const { root } = shell
  const floorOf = (project: string) => io.board().floors.find((f) => f.id === project)
  const field = (name: string) => root.querySelector<HTMLInputElement>(`[name=${name}]`)!
  const form = () => root.querySelector<HTMLFormElement>('form')!
  const prompt = () => root.querySelector<HTMLTextAreaElement>('[name=prompt]')!
  const startButton = () => root.querySelector<HTMLElement>('[data-close=start]')!
  const shownFloor = () => {
    const s = machine.state()
    return s.t === 'closed' || s.project === undefined ? undefined : floorOf(s.project)
  }
  /** The runtime's part of the form, drawn again when another runtime is picked; its efforts and model note follow the model. */
  const syncProvider = (f: Floor, v: SpawnForm) => {
    const runtime = io.board().runtimes[v.runtime]
    const part = root.querySelector<HTMLElement>('[data-provider]')!
    if (part.dataset.provider !== v.runtime) {
      part.outerHTML = providerHtml(f, v.runtime, runtime)
      prompt().placeholder = promptPlaceholder(runtime.label)
      return spawnForm(f, new FormData(form()))
    }
    root.querySelector('tower-combobox[name=effort]')!.setAttribute('options', JSON.stringify(effortChoices(runtime, v.model)))
    const note = root.querySelector('[data-model-note]')
    if (note) note.textContent = modelNote(runtime, v.model)
    return v
  }
  /** The form's values once its floor is picked, what follows them drawn again; `undefined` while no floor is. */
  const sync = () => {
    const f = shownFloor()
    if (!f) return undefined
    const v = syncProvider(f, spawnForm(f, new FormData(form())))
    const refused = callsignRefusal(io.board(), v)
    field('branch').placeholder = branchPlaceholder(f, cutNameOf(v))
    field('callsign').setCustomValidity(refused)
    root.querySelector('[data-callsign-why]')!.textContent = refused
    root.querySelector('[data-summary]')!.innerHTML = spawnSummaryHtml(f, v, io.board().runtimes[v.runtime], formFields(io.board(), f))
    return v
  }
  const keep = async ({ project, on, text }: Extract<SpawnEffect<D>, { type: 'keep' }>) => {
    if (project === undefined) return void (text.trim() && io.toast('Your prompt was not kept: drafts are kept on a floor, and none was picked.'))
    const f = floorOf(project)
    const drafts = io.drafts
    if (!f || !drafts?.draftsOf(f)) return
    const from = on === undefined ? undefined : await io.held(on)
    const kept = await drafts.keepUnsent(io.draftIo, project, from, text)
    if (!kept) return
    io.kept(kept)
    io.toast(`${from ? 'Your edits were kept in the draft' : 'Your prompt was kept as a draft'}: ${drafts.titleOf(kept.text)} (${tagOf(kept.id!)})`)
  }
  /** Files given to the prompt: their paths typed at its caret once they are up, while the form is still being filled in. */
  const attach =
    io.upload &&
    wireAttach(
      root,
      io.upload,
      (paths) => {
        if (machine.state().t !== 'editing') return
        typeAtCaret(prompt(), paths.join(' '))
        sync()
      },
    )
  const takeFiles = (e: Event, list: FileList | undefined) => {
    if (!attach || !list?.length || machine.state().t !== 'editing') return
    e.preventDefault()
    attach([...list])
  }
  /** Chooses `value` in the form's choice `name` where it still offers it: an option of its, or any text where it takes text typed. */
  const choose = ([name, value]: string[]) => {
    const box = root.querySelector(`tower-combobox[name="${CSS.escape(name)}"]`)
    const options = JSON.parse(box?.getAttribute('options') ?? '[]') as { value?: string }[]
    if (box && (box.hasAttribute('custom') || options.some((o) => o.value === value))) box.setAttribute('value', value)
  }
  /** Draws the form on `project` with `text` as its prompt, or the form before a floor is picked when `project` is undefined. */
  const drawOn = (project: string | undefined, text: string, on: D | undefined) => {
    const f = project === undefined ? undefined : floorOf(project)!
    root.innerHTML = f
      ? spawnFormHtml(f, io.board(), { sign: io.sign(f), draft: on === undefined ? undefined : io.drafts?.titleOf(text), fields: formFields(io.board(), f) })
      : floorlessFormHtml(Object.values(io.board().runtimes)[0].label)
    prompt().value = text
    if (!io.upload) root.querySelector('.attach')!.remove()
    sync()
  }
  const machine = loop({
    state: spawnClosed<D>(),
    handlers: spawnHandlers<D>(),
    execute: {
      show: ({ project, text, on }) => {
        drawOn(project, text, on)
        shell.open()
        io.shown()
        shell.focus(prompt())
      },
      refloor: ({ project }) => {
        const s = machine.state()
        const typed = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea[name], input[name]:not([type=radio], [type=checkbox], [type=file])')].map((el) => [el.name, el.value])
        const chosen = [...root.querySelectorAll('tower-combobox[name][value]')].map((el) => [el.getAttribute('name')!, el.getAttribute('value')!])
        drawOn(project, prompt().value, s.t === 'editing' ? s.on : undefined)
        for (const [name, value] of typed) {
          const el = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`:is(textarea, input)[name="${CSS.escape(name)}"]`)
          if (el) el.value = value
        }
        const [runtime, rest] = [chosen.filter(([name]) => name === 'runtime'), chosen.filter(([name]) => name !== 'runtime')]
        runtime.forEach(choose)
        queueMicrotask(() => {
          sync()
          rest.forEach(choose)
          queueMicrotask(sync)
        })
      },
      reshow: () => (shell.open(), io.shown()),
      draw: () => {
        const s = machine.state()
        if (s.t === 'starting') startButton().setAttribute('aria-busy', 'true')
        else startButton().removeAttribute('aria-busy')
        root.querySelector('[data-spawn-error]')!.textContent = s.t === 'editing' ? s.error : ''
      },
      close: () => shell.close(),
      run: ({ project, form }, dispatch) =>
        void io.run(...spawnCall(floorOf(project)!, form)).then(
          (reply) => dispatch({ type: 'started', reply }),
          (err: Error) => dispatch({ type: 'failed', message: err.message }),
        ),
      keep: (effect) => void keep(effect),
      toast: ({ text }) => io.toast(text),
      started: ({ id, on }) => io.started(id, on),
      dismissed: () => io.dismissed?.(),
    },
  })
  root.addEventListener('input', sync)
  /** A choice in a combobox is no `input`: its value reaches the form once its `valuechange` is through. */
  root.addEventListener('valuechange', () => queueMicrotask(sync))
  /** Files dropped anywhere on the form go to the prompt, so a drop that misses it never opens the file in place of the page. */
  root.addEventListener('dragover', (e) => {
    if (!attach || !e.dataTransfer?.types.includes('Files') || machine.state().t !== 'editing') return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  })
  root.addEventListener('drop', (e) => takeFiles(e, e.dataTransfer?.files))
  /** A paste on the prompt with text in it is the text's (a sheet's or a document's copy carries a picture of itself too): the textarea's. */
  root.addEventListener('paste', (e) => {
    if ((e.target as Element).matches('[name=prompt]') && !e.clipboardData?.types.includes('text/plain')) takeFiles(e, e.clipboardData?.files)
  })
  root.addEventListener('click', (e) => {
    const close = (e.target as Element).closest<HTMLElement>('[data-close]')
    if (close?.dataset.close === 'cancel') return machine.dispatch({ type: 'cancel' })
    const v = close && form().reportValidity() && sync()
    if (v) machine.dispatch({ type: 'start', form: v })
  })
  root.addEventListener('keydown', (e) => {
    if (commandOf(io.board().keys, e, 'field') === 'submit') (e.preventDefault(), startButton().click())
  })
  return machine
}

/**
 * Runs the new-worker form in a modal `dialog` (`spawnIn`), Esc as Cancel. The `cancel` of Attach's file input, its
 * picker closed with nothing picked, bubbles to the dialog too, and is not Esc.
 */
export function wireSpawn<D, I, K extends KeptDraft>(dialog: HTMLDialogElement, io: SpawnIo<D, I, K>): Loop<Spawning<D>, SpawnEvent<D>> {
  const machine = spawnIn({ root: dialog, open: () => dialog.showModal(), close: () => dialog.close(), focus: (prompt) => prompt.focus() }, io)
  dialog.addEventListener('cancel', (e) => {
    if (e.target !== dialog) return
    e.preventDefault()
    machine.dispatch({ type: 'cancel' })
  })
  dialog.addEventListener('close', () => machine.dispatch(closedIn(dialog)))
  return machine
}
