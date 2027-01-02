import type { Draft, DraftIo } from '../../../drafts/client/drafts.ts'
import type { Call } from '/lib/extension.js'
import { type Held } from './acts.ts'
import { type SpawnSource, startedFrom, wireSpawn } from '/lib/spawn.js'
import '/lib-ui/combobox.js'
import { hiringHandlers, noHires } from './hiring.ts'
import type { Tower } from './api.ts'
import { itemKey, type SpawnForm, spawnCall, spawnDefaults } from './cards.ts'
import { loop } from '/lib/machine.js'
import { floorSignHtml } from './ui.ts'
import type { Titles } from './titles.ts'
import { heldIn } from './app.ts'
import type { Toasts } from './toasts.ts'
import type { Events } from './events.ts'
import { $ } from './dom.ts'
import { nowOf } from './now.ts'
import type { World } from './building.ts'
import type { Clients } from './clients.ts'
import type { Port } from './port.ts'
import type { Views } from './views.ts'

/** What the hires are started with. */
type SpawnDeps = { tower: Tower; clients: Clients; titles: Titles; port: Port; toasts: Toasts; events: Events; world: World; views: Pick<Views, 'region' | 'kit'> }

/** A draft on its way to the form: its text, and the version that text was read at, or an older one. */
type Sent = { note: Held; text: string; modifiedAt: number }

export type Spawn = ReturnType<typeof startSpawn>

/**
 * Hiring: the new-worker dialog, a modal over whatever panel is open (`spawning`), the hires in flight (`hiring`), and
 * the carried note handed to a session or hired on.
 */
export function startSpawn(started: SpawnDeps) {
  const { tower } = started
  const { DRAFTS, discardItem, draftItem, draftsOf, readDraft, titleOf } = started.clients
  const { port } = started
  const { toast, offered } = started.toasts
  const { events } = started
  const { syncStations, planNow, floorOf } = started.world
  const { noteText } = started.titles
  const { boardNow, unlock } = nowOf(port)

  /** The drafts collection over the renderer API. */
  const draftIo: DraftIo = { call: tower.call, read: noteText, failed: (err) => toast(err.message) }

  /** The floor the dialog's Start waits on, if it does. */
  const dialogStarting = () => {
    const d = spawning.state()
    return d.t === 'starting' ? d.project : undefined
  }

  /** A worker with `form` on a floor, on the carried note if given (`hiring`). */
  const hireWith = (project: string, form: SpawnForm, draft: Sent | undefined) =>
    hiring.dispatch({ type: 'hire', project, name: floorOf(project).name, form, on: draft?.note, ...(draft && { from: sourceOf(draft) }), starting: dialogStarting() })

  /** A worker where the floor starts one unless told, its own worktree or the hub: you sit down at it once its desk shows. */
  const hire = (project: string) => hireWith(project, spawnDefaults(floorOf(project)), undefined)

  /** The editor's last save, which a note's text is read after, and the draft it saved. */
  const saving: { last: Promise<boolean>; draft?: Draft } = { last: Promise.resolve(true) }

  /** The draft in your hand now: the verbs that send it are offered only while you hold one. */
  const inHand = () => heldIn(port.state().hand)!

  /** Whether you still hold `note`, the draft a send began on. */
  const holding = (note: Held) => {
    const held = heldIn(port.state().hand)
    return held?.project === note.project && held.id === note.id
  }

  /** Empty hands, if `note` is still in them. */
  const dropIfHeld = (note: Held) => holding(note) && port.dispatch({ type: 'hand/drop' })

  /**
   * `note` as a worker starts on it. The board may not carry the editor's last save yet, so a text that is that save's
   * takes its version; any other takes the one the board showed before the text was read, never a newer one than it has.
   */
  async function carried(note: Held): Promise<Sent | undefined> {
    const shown = draftItem(boardNow()!.floors, note.project, note.id)
    const text = await carriedText(note)
    if (!shown || text === undefined) return undefined
    const d = saving.draft
    const justSaved = d?.project === note.project && d.id === note.id && d.saved === text
    return { note, text, modifiedAt: justSaved ? d.modifiedAt! : shown.modifiedAt }
  }

  /** `note`'s text as it is on disk now, `undefined` when it can't be sent: a note that can't be read stays in hand. */
  async function carriedText(note: Held) {
    await saving.last
    const text = await readDraft(draftIo, note.project, note.id).catch((err: Error) => (toast(err.message), null))
    if (text === null) return undefined
    if (text === undefined) return (toast('The draft in your hand is gone'), dropIfHeld(note), undefined)
    if (!text.trim()) return (toast('The draft is empty'), undefined)
    return text
  }

  /** After a draft's words reached a session: it is deleted, and out of your hand if you held it. */
  async function sent(note: Held) {
    await discardItem(draftIo, note.project, note.id)
    dropIfHeld(note)
  }

  /** The carried note on its way to a session: pressing again meanwhile sends nothing. */
  let handing = false

  /** Sends the carried note with `send`, then deletes its draft: a failed send keeps it in your hand. */
  async function sendCarried(send: (text: string) => Promise<boolean>) {
    const note = inHand()
    if (handing || hiredOn(note)) return
    handing = true
    try {
      const text = await carriedText(note)
      if (text !== undefined && (await send(text))) await sent(note)
    } finally {
      handing = false
    }
  }

  const handOver = (c: Call<'submit'>) => sendCarried(async (text) => (await offered(c, { text }))?.t === 'ok')

  /** A worker hired on the carried note goes to work on it alone: you stay where you are, and the note leaves your hand once it started. The drafts extension deletes it once the worker takes it. */
  async function hireOnNote(project: string) {
    const note = inHand()
    if (hiredOn(note)) return toast(HIRED_ON_NOTE)
    if (handing) return
    const draft = await carried(note)
    if (draft) hireWith(project, spawnDefaults(floorOf(project), draft.text), draft)
  }

  const HIRED_ON_NOTE = 'A worker is being hired on the draft in your hand'

  /** Whether a hire waiting on the tower was made on `note`: it can't be sent anywhere else meanwhile. */
  const hiredOn = (note: Held) => Object.values(hiring.state()).some((h) => h.t === 'spawning' && h.on?.project === note.project && h.on.id === note.id)

  const spawn = $('spawn') as HTMLDialogElement

  /** The new-worker dialog (`wireSpawn`), opened on a floor or on a draft, which leaves your hand once a worker starts on it. */
  const spawning = wireSpawn<Held, never, never>(spawn, {
    board: () => boardNow()!,
    run: async (call, body) => {
      const project = call[1].project!
      if (hiring.state()[project]) throw new Error(`Already hiring a worker on ${floorOf(project).name}: wait for its desk`)
      const reply = await tower.run(call, body)
      hiring.dispatch({ type: 'arriving', project, name: floorOf(project).name, id: reply.id })
      hiring.dispatch({ type: 'board', board: boardNow()! })
      return reply
    },
    sign: (f) => floorSignHtml(planNow(), f.id),
    unsent: (words) => tower.call('spawn/unsent', words),
    shown: unlock,
    started: (id, note) => {
      port.dispatch({ type: 'pend', pending: { desk: id } })
      if (note) dropIfHeld(note)
    },
    startedBehind: (_, note) => void (note && dropIfHeld(note)),
    toast,
    upload: (name, data) => tower.call('upload', { name, data }).then((r) => r.path),
    region: started.views.region,
    bus: started.views.kit.bus,
  })

  started.views.kit.hire = (request) => (request.project === undefined || !hiring.state()[request.project]) && spawning.hire(request)
  spawning.subscribe(events.listen('spawning'))

  /** A draft as the form opens on it. */
  const sourceOf = ({ note, text, modifiedAt }: Sent): SpawnSource => {
    const { label, description } = draftsOf(floorOf(note.project))!
    return { subject: itemKey(note.project, DRAFTS, note.id), modifiedAt, text, title: titleOf(text), collection: { label, description } }
  }

  function openSpawn(project: string, draft?: Sent) {
    hiring.dispatch({ type: 'open', project, name: floorOf(project).name, on: draft?.note, text: draft?.text ?? '', ...(draft && { from: sourceOf(draft) }) })
  }

  /** The hires in flight, one per floor (`hiring.ts`): the open workstation of a floor hiring reads so until the new worker's desk shows. */
  const hiring = loop({
    state: noHires<Held>(),
    handlers: hiringHandlers<Held>(),
    execute: {
      run: ({ project, form, from }, dispatch) =>
        void Promise.resolve()
          .then(() => {
            const [call, body] = spawnCall(floorOf(project), form)
            return tower.run(call, { ...body, ...(from && { startedFrom: startedFrom(from) }) })
          })
          .then(
            (reply) => dispatch({ type: 'replied', project, reply }),
            (err: Error) => dispatch({ type: 'failed', project, message: err.message }),
          ),
      started: ({ id, on }, dispatch) => {
        if (on) dropIfHeld(on)
        else port.dispatch({ type: 'pend', pending: { desk: id } })
        dispatch({ type: 'board', board: boardNow()! })
      },
      open: ({ project, on, text, from }) => spawning.dispatch({ type: 'open', project, on, text, from }),
      toast: ({ text }) => toast(text),
      draw: () => boardNow() && syncStations(hiring.state()),
    },
  })

  hiring.subscribe(events.listen('hiring'))

  async function openSpawnOnNote(project: string, note: Held) {
    if (hiredOn(note)) return toast(HIRED_ON_NOTE)
    const draft = await carried(note)
    if (draft) openSpawn(project, draft)
  }

  return { draftIo, hire, saving, handOver, hireOnNote, spawn, openSpawn, hiring, openSpawnOnNote }
}
