import type { Board, Floor } from '../bridge/board.ts'
import type { Call, Replies, Verbs } from './api.ts'
import { onBackdropPress } from './ask.ts'
import { branchPlaceholder, callsignRefusal, chipFaceHtml, chipName, chipPopover, chipsOf, cutLine, cutNameOf, effortChoices, floorlessFormHtml, formFields, modelNote, nameRefusal, type OpenedOn, promptPlaceholder, providerHtml, spawnCall, spawnForm, spawnFormHtml, type SpawnForm } from './spawn-form.ts'
import { can } from './offered.ts'
import { floorRows } from './floor-picker.ts'
import { mountItemList } from './item-list.ts'
import { commandOf } from './keymap.ts'
import { tagOf } from './tags.ts'
import { loop, type Handlers, type Loop, type StateEffect } from './loop.ts'
import type { Draft, Subject, Text } from './subjects.ts'
import { titleLine } from './titles.ts'
import { attachSaying, typeAtCaret } from './uploads.ts'
import { composerTools } from './draft-insert.ts'
import { busOf, type CommandKit, type Kit, type RegionHandle } from './views.ts'

/**
 * The new-worker dialog as a machine, every renderer's: `spawnHandlers` its steps, `spawnIn` the shell it runs in
 * (`wireSpawn`, a modal dialog). It opens empty or on a subject's text (`spawnSource`), which the spawn then names as
 * what it was started from. Words it closes on without starting a worker go to whatever extension keeps them
 * (`spawn/unsent`); those a worker started on never do.
 */

/**
 * What the form is opened on: a subject's key, the version its `text` was read at when it has one, and how the form
 * names it. @since 2.85
 */
export type SpawnSource = OpenedOn & { subject: string; modifiedAt?: number; text: string }

/** The types of text the form takes as a prompt: an html page's or an image's source is none. */
const PROMPT_TYPES: readonly string[] = ['text/markdown', 'text/plain']

/**
 * `on` as the form opens on it, its text read now; `undefined` for a subject with no text to prompt with (a floor, a
 * worker, an image), on which the form opens empty. Rejects when the text can't be read, as once it is gone. The
 * version is the one `on` carries, read before the text: text that moved on since is never taken for that version.
 * @since 2.85
 */
export async function spawnSource(tower: { text(path: string): Promise<string> }, board: Board, on: Subject): Promise<SpawnSource | undefined> {
  const { text: path, body, type, modifiedAt, tag } = on.value as Text & { modifiedAt?: number; tag?: string }
  if (type === undefined || !PROMPT_TYPES.includes(type) || (body === undefined && path === undefined)) return undefined
  const text = body ?? (await tower.text(path!))
  const kept = board.floors.find((f) => f.id === on.project)?.collections.find((c) => on.kind === `item.${c.id}`)
  return {
    subject: on.key,
    ...(modifiedAt !== undefined && { modifiedAt }),
    text,
    title: titleLine(text) ?? tag ?? on.key,
    ...(kept && { collection: { label: kept.label, description: kept.description } }),
  }
}

/** A source as `spawn` and `spawn/unsent` take it: the subject and its version. @since 2.85 */
export const startedFrom = ({ subject, modifiedAt }: SpawnSource) => ({ subject, ...(modifiedAt !== undefined && { modifiedAt }) })

/**
 * The dialog: closed, filled in on a floor (`error`, why the last Start failed), or starting a worker while the tower
 * answers (`shown`: still open; a second Esc closes it whatever the page asks; `stay`: it opens again on the same choices
 * once the worker starts, @since 2.193). `from`: what it was opened on (@since
 * 2.85); `on`: a value of the renderer's own, handed back as a worker starts. `again`: open a second time on words that
 * could not be kept, so it is not opened a third (@since 2.85). An editing form's `project` is `undefined` until a floor
 * is picked, Start waiting on it.
 */
export type Spawning<D> =
  | { t: 'closed' }
  | ({ t: 'editing'; project: string | undefined; error: string } & Opened<D>)
  | ({ t: 'starting'; project: string; shown: boolean; stay: boolean } & Opened<D>)

type Opened<D> = { on: D | undefined; from?: SpawnSource; again?: true }

/**
 * What moves the new-worker form.
 *
 * `open`: on a floor, or none yet (`project` undefined), `from` what it is opened on (@since 2.85); `floor`: another
 * floor picked while it is filled in; `cancel`: Cancel or Esc asked to close; `closed`: the dialog closed, with the
 * prompt it held; `unkept`: the words a closed form held could not be kept, and why (@since 2.85). `start` with `stay`
 * starts the worker without leaving the form, which stays on the same choices, its prompt emptied (@since 2.193).
 */
export type SpawnEvent<D> =
  | { type: 'open'; project: string | undefined; on: D | undefined; text: string; from?: SpawnSource }
  | { type: 'floor'; project: string }
  | { type: 'start'; form: SpawnForm; stay?: true }
  | { type: 'cancel' }
  | { type: 'closed'; text: string }
  | { type: 'started'; reply: Replies['spawn'] }
  | { type: 'failed'; message: string }
  | ({ type: 'unkept'; project: string | undefined; text: string; message: string } & Opened<D>)

/**
 * `show` draws the form on `project` with `text` as its prompt, titled with what it was opened on, and opens it; `refloor` draws it on `project` again, what was typed kept and each choice the new floor still offers
 * (runtime, model, effort, an extension's field), where it starts back at the new floor's default; `draw` redraws Start's busy and the error line from the state; `run` starts a worker on `form`; `keep`
 * hands `text` to what keeps unsent words; `started` hands the new worker to the renderer, `startedBehind` one started
 * while the form stays, its prompt emptied by `clear` (@since 2.193); `dismissed`, the dialog closed
 * without starting one (after `keep`), never while Start waits, whose worker may still come.
 */
export type SpawnEffect<D> =
  | StateEffect<Spawning<D>>
  | { type: 'show'; project: string | undefined; text: string; on: D | undefined }
  | { type: 'refloor'; project: string }
  | { type: 'reshow' }
  | { type: 'draw' }
  | { type: 'close' }
  | { type: 'run'; project: string; form: SpawnForm; from?: SpawnSource }
  | ({ type: 'keep'; project: string | undefined; text: string } & Opened<D>)
  | { type: 'toast'; text: string }
  | { type: 'started'; id: string; on: D | undefined; from?: SpawnSource }
  | { type: 'startedBehind'; id: string; on: D | undefined; from?: SpawnSource }
  | { type: 'clear' }
  | { type: 'dismissed' }

export const spawnClosed = <D>(): Spawning<D> => ({ t: 'closed' })

/** What the form was opened on, carried from one state to the next. */
const opened = <D>({ on, from, again }: Opened<D>): Opened<D> => ({ on, ...(from && { from }), ...(again && { again }) })

/** The dialog's steps. A dialog a second Esc closed while Start waits opens again as it was: when asked to open, or on the error of a start that failed. A closed one opens once more on words that could not be kept, its error saying why. */
export const spawnHandlers = <D>(): Handlers<Spawning<D>, SpawnEvent<D>, SpawnEffect<D>> => ({
  open: (s, { project, on, text, from }) => {
    if (s.t === 'starting' && !s.shown) return [{ type: 'state', state: { ...s, shown: true } }, { type: 'reshow' }]
    return s.t === 'closed' ? [{ type: 'state', state: { t: 'editing', project, ...opened({ on, from }), error: '' } }, { type: 'show', project, text, on }] : []
  },
  floor: (s, { project }) => (s.t === 'editing' && project !== s.project ? [{ type: 'state', state: { ...s, project, error: '' } }, { type: 'refloor', project }] : []),
  start: (s, { form, stay }) =>
    s.t === 'editing' && s.project !== undefined
      ? [{ type: 'state', state: { t: 'starting', project: s.project, ...opened(s), shown: true, stay: stay === true } }, { type: 'draw' }, { type: 'run', project: s.project, form, ...(s.from && { from: s.from }) }]
      : [],
  cancel: (s) => (s.t === 'editing' ? [{ type: 'close' }] : []),
  closed: (s, { text }) => {
    if (s.t === 'editing') return [{ type: 'state', state: { t: 'closed' } }, { type: 'keep', project: s.project, ...opened(s), text }, { type: 'dismissed' }]
    return s.t === 'starting' && s.shown ? [{ type: 'state', state: { ...s, shown: false } }] : []
  },
  started: (s, { reply }) => {
    if (s.t !== 'starting') return []
    const cut = reply.cut ? [{ type: 'toast' as const, text: cutLine(reply.cut) }] : []
    const worker = { id: reply.id, on: s.on, ...(s.from && { from: s.from }) }
    if (s.stay && s.shown) return [{ type: 'state', state: { t: 'editing', project: s.project, on: undefined, error: '' } }, { type: 'draw' }, { type: 'clear' }, ...cut, { type: 'startedBehind', ...worker }]
    if (s.stay) return [{ type: 'state', state: { t: 'closed' } }, ...cut, { type: 'startedBehind', ...worker }]
    return [{ type: 'state', state: { t: 'closed' } }, { type: 'draw' }, { type: 'close' }, ...cut, { type: 'started', ...worker }]
  },
  failed: (s, { message }) => {
    if (s.t !== 'starting') return []
    return [{ type: 'state', state: { t: 'editing', project: s.project, ...opened(s), error: message } }, ...(s.shown ? [] : [{ type: 'reshow' as const }]), { type: 'draw' }]
  },
  unkept: (s, { project, on, from, again, text, message }) =>
    s.t === 'closed' && !again
      ? [{ type: 'state', state: { t: 'editing', project, ...opened({ on, from, again: true }), error: message } }, { type: 'show', project, text, on }, { type: 'draw' }]
      : [{ type: 'toast', text: message }],
})

/** A draft as the form keeps a prompt in it: its id once it is saved, and its text. @deprecated since 2.85, read until 3.0: see `SpawnIo.unsent`. */
export type KeptDraft = { id?: string; text: string }

/**
 * The drafts client's functions the form keeps a prompt with, as the renderer imports them from the drafts extension
 * (`/x/drafts/drafts.js`), so the form runs whichever drafts provider the page runs: `draftsOf`, a floor's drafts while
 * the extension is on there; `keepUnsent`, a prompt kept in a draft over the renderer's `I`, its collection calls;
 * `titleOf`, a draft's title. @deprecated since 2.85, read until 3.0: see `SpawnIo.unsent`.
 */
export type SpawnDrafts<I, K extends KeptDraft> = {
  draftsOf(f: Floor): unknown
  keepUnsent(io: I, project: string, from: K | undefined, text: string): Promise<K | undefined>
  titleOf(text: string): string
}

/**
 * What the dialog needs of its renderer. `sign`: the floor's sign as the renderer draws it; `unsent`: the verb
 * `spawn/unsent`, which words the form closes on are handed to (@since 2.85), without it nothing keeps them; `shown`: the
 * dialog has just opened, before its prompt takes focus; `started`: a worker started from the form, with the open
 * event's `on` and, since 2.85, `from`, told as the spawn answers, so a board or more before the one that carries its card; `dismissed`: the dialog closed without starting one (@since 1.146); `upload`: given, a file dropped or pasted on the
 * prompt is copied where Claude can read it, its bytes base64, and its path answered (`upload`, the verb) (@since 1.169);
 * `region`: given, the renderer's regions (its view host's), the prompt's tools mounted beside its Attach
 * (`composer.tools`), each writing to the prompt while the form is open on it (@since 2.201); `bus`: the renderer's
 * bus, where the prompt's composer subject stands while the form is open, so a command on `composer` runs from its text
 * box (@since 2.202).
 *
 * Until 3.0 a renderer may still give `drafts`, the drafts client (@since 1.89), with `draftIo`, its collection calls,
 * `held`, the draft `on` is as the renderer holds it now, and `kept`, told which draft a prompt was kept in: without
 * `unsent`, the form then keeps prompts as drafts itself, and the renderer deletes the one a worker started on.
 */
export type SpawnIo<D, I, K extends KeptDraft> = {
  board(): Board
  run(call: Call<'spawn'>, body: Partial<Verbs['spawn']>): Promise<Replies['spawn']>
  sign(f: Floor): string
  unsent?(words: Verbs['spawn/unsent']): Promise<Replies['spawn/unsent']>
  /** @deprecated since 2.85, read until 3.0: give `unsent`. */
  drafts?: SpawnDrafts<I, K>
  /** @deprecated since 2.85, read until 3.0: give `unsent`. */
  draftIo?: I
  /** @deprecated since 2.85, read until 3.0: give `unsent`. */
  held?(on: D): Promise<K | undefined>
  /** @deprecated since 2.85, read until 3.0: give `unsent`. */
  kept?(d: K): void
  shown(): void
  started(id: string, on: D | undefined, from?: SpawnSource): void
  /** A worker started with the form staying open on its choices (⌥⌘↩), less those the worker now holds (a numbered callsign, a worktree name and branch): the renderer stays where it is. Without it, nothing more is told. @since 2.193 */
  startedBehind?(id: string, on: D | undefined, from?: SpawnSource): void
  dismissed?(): void
  toast(text: string): void
  upload?(name: string, data: string): Promise<string>
  region?: Kit['region']
  bus?: Kit['bus']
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

/** A `<tower-popover>` as the form opens and fills it. */
type Topic = HTMLElement & { open: boolean; readonly body: HTMLElement; openFrom(element: Element): Promise<unknown> }

/**
 * Runs the new-worker form in `shell`, opened by dispatching `open`. Its chips, branch placeholder and refusals follow
 * its fields; Start (the composer's, the `submit` key from any field, or `start-again`, which stays on the form) starts a
 * worker once the form is valid, and Close closes it, except while Start waits on the tower. A field that refuses what
 * was typed opens its chip with the field focused, the chip saying why in a word. The shell closes from its buttons,
 * never by a form submit: a shelf page runs sandboxed without `allow-forms`. Files dropped or pasted on the prompt, or
 * picked with its Attach, land in it as their paths, as on a terminal, when the renderer gives `upload`: a screenshot
 * dragged in reaches Claude as its file.
 */
export function spawnIn<D, I, K extends KeptDraft>(shell: SpawnShell, io: SpawnIo<D, I, K>): Loop<Spawning<D>, SpawnEvent<D>> {
  const { root } = shell
  const floorOf = (project: string) => io.board().floors.find((f) => f.id === project)
  const field = (name: string) => root.querySelector<HTMLInputElement>(`[name=${name}]`)!
  const form = () => root.querySelector<HTMLFormElement>('form')!
  const prompt = () => root.querySelector<HTMLTextAreaElement>('[name=prompt]')!
  const composer = () => root.querySelector<HTMLElement & { readonly box: HTMLTextAreaElement; readonly tools: HTMLElement; draft: Draft | undefined }>('tower-composer')!
  /**
   * The prompt's tools (`composer.tools`) and the draft they write: one per opening of the form and per start it stays
   * open after, which a form drawn on another floor keeps. Nothing keeps the prompt once the form closes.
   */
  let drafts = 0
  let tools: RegionHandle | undefined
  const mountTools = (project: string | undefined) => {
    tools?.close()
    tools = io.region && composerTools(composer(), { region: io.region, bus: io.bus ?? busOf() }, { t: 'open', key: `spawn:${drafts}` }, project === undefined ? 'board' : `floor:${project}`)
  }
  const topic = (id: string) => root.querySelector<Topic>(`tower-popover#${CSS.escape(chipPopover(id))}`)!
  const chip = (id: string) => root.querySelector<HTMLButtonElement>(`[data-chip="${CSS.escape(id)}"]`)!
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
      composer().setAttribute('placeholder', promptPlaceholder(runtime.label))
      return spawnForm(f, new FormData(form()))
    }
    root.querySelector('tower-combobox[name=effort]')!.setAttribute('options', JSON.stringify(effortChoices(runtime, v.model)))
    const note = root.querySelector('[data-model-note]')
    if (note) note.textContent = modelNote(runtime, v.model)
    return v
  }
  /** `input`'s refusal said beside it and on it, as its validity. */
  const refuse = (input: HTMLInputElement, why: string, line: string) => {
    input.setCustomValidity(why)
    root.querySelector(line)!.textContent = why
    if (why) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
  }
  /** Each chip's face and name as the form stands; the ARIA its popover wrote on it stays. */
  const drawChips = (f: Floor, v: SpawnForm) => {
    for (const c of chipsOf(io.board(), f, v, io.sign(f), formFields(io.board(), f))) {
      const button = chip(c.id)
      button.innerHTML = chipFaceHtml(c)
      button.setAttribute('aria-label', chipName(c))
      button.dataset.tip = c.tip
      button.classList.toggle('icon-only', !c.value)
    }
  }
  /** The form's values once its floor is picked, what follows them drawn again; `undefined` while no floor is. */
  const sync = () => {
    const f = shownFloor()
    if (!f) return undefined
    const v = syncProvider(f, spawnForm(f, new FormData(form())))
    field('branch').placeholder = branchPlaceholder(f, cutNameOf(v))
    refuse(field('callsign'), callsignRefusal(io.board(), v), '[data-callsign-why]')
    refuse(field('name'), nameRefusal(v), '[data-name-why]')
    drawChips(f, v)
    return v
  }
  /** The first field that refuses what was typed, its chip opened with it focused once the popover has placed its own focus; the chip already says why. */
  const reveal = (input: HTMLInputElement) => {
    const pop = input.closest<Topic>('tower-popover')!
    if (pop.open) return input.focus()
    pop.addEventListener('focusin', () => input.focus(), { once: true })
    void pop.openFrom(root.querySelector(`tower-popover-button[for="${CSS.escape(pop.id)}"] button`)!)
  }
  /** Starts a worker on the form as it stands, once every field takes what was typed; `stay`, the form stays on its choices. */
  const start = (stay: boolean) => {
    const v = sync()
    if (!v) return reveal(topic('floor').body.querySelector<HTMLInputElement>('input[type=search]')!)
    const refused = [...form().elements].find((el): el is HTMLInputElement => el instanceof HTMLInputElement && !el.validity.valid)
    if (refused) return reveal(refused)
    machine.dispatch(stay ? { type: 'start', form: v, stay: true } : { type: 'start', form: v })
  }
  /**
   * Hands the words a form closed on to what keeps them, each keeper's note said: words as they were opened on are
   * still where they came from. Nothing keeps them when no extension answers; when those that did all failed, or the
   * tower can't be reached, the form opens on them once more.
   */
  const handOver = async (unsent: NonNullable<typeof io.unsent>, words: Extract<SpawnEffect<D>, { type: 'keep' }>, dispatch: (e: SpawnEvent<D>) => void) => {
    const { project, from, text } = words
    if (!text.trim() || text === from?.text) return
    if (project === undefined) return io.toast('Your prompt was not kept: no floor was picked.')
    const unkept = (why: string) => dispatch({ ...words, type: 'unkept', project: floorOf(project) && project, message: `Your prompt was not kept: ${why}` })
    const reply = await unsent({ project, text, ...(from && { startedFrom: startedFrom(from) }) }).catch((err: Error) => err)
    if (reply instanceof Error) return unkept(reply.message)
    const answers = Object.entries(reply.x)
    const failures = answers.flatMap(([cap, a]) => ('code' in a ? [`${cap}: ${a.message}`] : []))
    const kept = answers.flatMap(([cap, a]) => ('code' in a || !(a.note || a.item) ? [] : [a.note ?? `Your prompt was kept by ${cap}`]))
    if (failures.length && !kept.length) return unkept(failures.join('; '))
    for (const line of [...kept, ...failures]) io.toast(line)
  }
  const keep = async ({ project, on, text }: Extract<SpawnEffect<D>, { type: 'keep' }>) => {
    if (project === undefined) return void (text.trim() && io.toast('Your prompt was not kept: drafts are kept on a floor, and none was picked.'))
    const f = floorOf(project)
    const drafts = io.drafts
    if (!f || !drafts?.draftsOf(f)) return
    const from = on === undefined ? undefined : await io.held!(on)
    const kept = await drafts.keepUnsent(io.draftIo!, project, from, text)
    if (!kept) return
    io.kept?.(kept)
    io.toast(`${from ? 'Your edits were kept in the draft' : 'Your prompt was kept as a draft'}: ${drafts.titleOf(kept.text)} (${tagOf(kept.id!)})`)
  }
  /** Files given to the prompt: their paths typed at its caret once they are up, while the form is still being filled in. */
  const attach =
    io.upload &&
    attachSaying(
      root,
      io.upload,
      (paths) => {
        if (machine.state().t !== 'editing') return
        typeAtCaret(prompt(), paths.join(' '))
        sync()
      },
      () => {},
    )
  const takeFiles = (files: File[]) => {
    if (attach && files.length && machine.state().t === 'editing') attach(files)
  }
  /** Chooses `value` in the form's choice `name` where it still offers it: an option of its, or any text where it takes text typed. */
  const choose = ([name, value]: string[]) => {
    const box = root.querySelector(`tower-combobox[name="${CSS.escape(name)}"]`)
    const options = JSON.parse(box?.getAttribute('options') ?? '[]') as { value?: string }[]
    if (box && (box.hasAttribute('custom') || options.some((o) => o.value === value))) box.setAttribute('value', value)
  }
  /** The floors a worker can start on, in the Floor chip's list; a floor picked there moves the form once the list has closed, a sheet once it says so. */
  const mountFloors = (chosen: string | undefined) => {
    const pop = topic('floor')
    const list = mountItemList(pop.body.querySelector<HTMLElement>('[data-floor-list]')!, 'floors', 'no floor', (project) => {
      const move = () => machine.dispatch({ type: 'floor', project })
      if (pop.querySelector('[data-presentation="sheet"]')) pop.addEventListener('closed', move, { once: true })
      else queueMicrotask(move)
      pop.open = false
    })
    list.draw(floorRows(io.board().floors.filter((f) => can(f, 'spawn'))), chosen)
  }
  /** Draws the form on `project` with `text` as its prompt, or the form before a floor is picked when `project` is undefined. */
  const drawOn = (project: string | undefined, text: string, on: D | undefined) => {
    const s = machine.state()
    const from = s.t === 'closed' ? undefined : s.from
    const f = project === undefined ? undefined : floorOf(project)!
    root.innerHTML = f
      ? spawnFormHtml(f, io.board(), { sign: io.sign(f), on: from, draft: on === undefined ? undefined : io.drafts?.titleOf(text), fields: formFields(io.board(), f) })
      : floorlessFormHtml(io.board(), Object.values(io.board().runtimes).find((r) => !r.unconfigured)!.label)
    for (const body of root.querySelectorAll<HTMLTemplateElement>('template[data-body]')) {
      root.querySelector<Topic>(`tower-popover#${CSS.escape(body.dataset.body!)}`)!.body.append(body.content)
      body.remove()
    }
    const { box } = composer()
    box.name = 'prompt'
    box.value = text
    mountTools(project)
    mountFloors(project)
    sync()
  }
  const machine = loop({
    state: spawnClosed<D>(),
    handlers: spawnHandlers<D>(),
    execute: {
      show: ({ project, text, on }) => {
        drafts++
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
        chip('floor').focus()
        queueMicrotask(() => {
          sync()
          rest.forEach(choose)
          queueMicrotask(sync)
        })
      },
      reshow: () => (shell.open(), io.shown()),
      draw: () => {
        const s = machine.state()
        composer().toggleAttribute('disabled', s.t === 'starting')
        root.querySelector('[data-spawn-error]')!.textContent = s.t === 'editing' ? s.error : ''
      },
      clear: () => {
        root.querySelector('header :is(.opened-on, .draft)')?.remove()
        prompt().value = ''
        for (const name of ['name', 'branch']) field(name).value = ''
        if (field('callsign').value.includes('-')) field('callsign').value = ''
        drafts++
        mountTools(shownFloor()?.id)
        sync()
        shell.focus(prompt())
      },
      close: () => shell.close(),
      run: ({ project, form, from }, dispatch) => {
        const [call, body] = spawnCall(floorOf(project)!, form)
        void io.run(call, { ...body, ...(from && body.prompt && { startedFrom: startedFrom(from) }) }).then(
          (reply) => dispatch({ type: 'started', reply }),
          (err: Error) => dispatch({ type: 'failed', message: err.message }),
        )
      },
      keep: (effect, dispatch) => void (io.unsent ? handOver(io.unsent, effect, dispatch) : keep(effect)),
      toast: ({ text }) => io.toast(text),
      started: ({ id, on, from }) => io.started(id, on, from),
      startedBehind: ({ id, on, from }) => io.startedBehind?.(id, on, from),
      dismissed: () => io.dismissed?.(),
    },
  })
  machine.subscribe(() => {
    if (machine.state().t !== 'closed' || !tools) return
    tools.close()
    tools = undefined
  })
  root.addEventListener('input', sync)
  /** A choice in a combobox is no `input`: its value reaches the form once its `valuechange` is through. */
  root.addEventListener('valuechange', () => queueMicrotask(sync))
  /** Files dropped anywhere on the form go to the prompt, so a drop that misses it never opens the file in place of the page; the composer takes its own. */
  root.addEventListener('dragover', (e) => {
    if (!attach || e.defaultPrevented || !e.dataTransfer?.types.includes('Files') || machine.state().t !== 'editing') return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  })
  root.addEventListener('drop', (e) => {
    if (e.defaultPrevented || !e.dataTransfer?.files.length) return
    e.preventDefault()
    takeFiles([...e.dataTransfer.files])
  })
  root.addEventListener('attach', (e) => takeFiles((e as CustomEvent<File[]>).detail))
  root.addEventListener('send', () => start(false))
  /** Enter in a lone text field (the Floor chip's search, before a floor is picked) would submit the form: it never does. */
  root.addEventListener('submit', (e) => e.preventDefault())
  root.addEventListener('click', (e) => {
    if ((e.target as Element).closest<HTMLElement>('[data-close]')?.dataset.close === 'cancel') machine.dispatch({ type: 'cancel' })
  })
  /** The keys that start, from any field of the form, inside a chip's popover too; the composer's box sends on its own. */
  root.addEventListener('keydown', (e) => {
    if (e.isComposing || e.defaultPrevented) return
    const command = commandOf(io.board().keys, e, 'field')
    if (command === 'submit') (e.preventDefault(), start(false))
    if (command === 'start-again') (e.preventDefault(), start(true))
  })
  return machine
}

/**
 * The new-worker form `make` runs in its shell, given `io`, with `hire` to lend commands: it opens the form on an
 * editable prompt, on a floor or asking for one, and routes the starts it makes through `startedBehind`, each said to
 * its `started`, so the renderer stays where it is. It refuses (false) while the form is open or where no floor can
 * start a worker. @since 2.%NEXT:tower%
 */
export function hiring<D, I, K extends KeptDraft>(io: SpawnIo<D, I, K>, make: (io: SpawnIo<D, I, K>) => Loop<Spawning<D>, SpawnEvent<D>>): Loop<Spawning<D>, SpawnEvent<D>> & Required<Pick<CommandKit, 'hire'>> {
  let report: ((id: string) => void) | undefined
  const hire: NonNullable<CommandKit['hire']> = ({ prompt, project, from, started }) => {
    if (machine.state().t !== 'closed') return false
    if (!io.board().floors.some((f) => (project === undefined || f.id === project) && can(f, 'spawn'))) return false
    if (typeof started !== 'function') throw new TypeError('hire requires a started callback')
    report = started
    machine.dispatch({ type: 'open', project, on: undefined, text: prompt, ...(from && { from: { ...from, text: prompt } }) })
    return true
  }
  const behind: SpawnIo<D, I, K>['started'] = (id, on, from) => {
    const tell = report
    if (machine.state().t === 'closed') report = undefined
    io.startedBehind?.(id, on, from)
    tell?.(id)
  }
  const machine = make({
    ...io,
    started: (id, on, from) => report ? behind(id, on, from) : io.started(id, on, from),
    startedBehind: behind,
    dismissed: () => {
      report = undefined
      io.dismissed?.()
    },
  })
  return { ...machine, hire }
}

/**
 * Runs the new-worker form in a modal `dialog` (`spawnIn`), Esc and a press on its backdrop as Cancel. The `cancel` of
 * Attach's file input, its picker closed with nothing picked, bubbles to the dialog too, and is not Esc.
 * Lend the returned `hire` to commands (`hiring`, @since 2.212).
 */
export function wireSpawn<D, I, K extends KeptDraft>(dialog: HTMLDialogElement, io: SpawnIo<D, I, K>): Loop<Spawning<D>, SpawnEvent<D>> & Required<Pick<CommandKit, 'hire'>> {
  const machine = hiring(io, (wrapped) => spawnIn<D, I, K>({ root: dialog, open: () => dialog.showModal(), close: () => dialog.close(), focus: (prompt) => prompt.focus() }, wrapped))
  dialog.addEventListener('cancel', (e) => {
    if (e.target !== dialog) return
    e.preventDefault()
    machine.dispatch({ type: 'cancel' })
  })
  onBackdropPress(dialog, () => machine.dispatch({ type: 'cancel' }))
  dialog.addEventListener('close', () => machine.dispatch(closedIn(dialog)))
  return machine
}
