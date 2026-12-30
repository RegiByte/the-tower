import { AT_COMPOSER, AT_PROMPT, COMPOSER_CLEARED, isPlain, promptRefusal, TYPED_ORIGINS } from '../bridge/composer.ts'
import { towerFact, type ComposerRead } from '../bridge/events.ts'
import { KEYED_BY, PROMPTED_BY, type Facts } from '../bridge/facts.ts'
import { composerOf, interruptOf, midTurnOf } from '../bridge/normalize.ts'
import type { Status } from '../bridge/status.ts'
import { isUpload, pressSubmit, typeText } from '../machine.ts'
import { queue } from '../queue.ts'
import { apiError, isApiError, type ApiError } from '../shared/api.ts'
import { imagePaste, promptPastes, promptPieces, type FromHost, type PromptPiece } from '../shared/protocol.ts'
import { STATUS_NAME } from '../shared/status-words.ts'
import { OK, type Answer } from './answers.ts'
import type { SessionInput } from './dispatch.ts'
import type { ConfigResource } from './spine.ts'

type Deps = SessionInput & {
  paths: ConfigResource['paths']
  daemon: (ask: () => Promise<FromHost>) => Promise<Answer>
}

/** The three submit verbs and interrupt share one queue per session across typing, clearing and pressing keys. */
export const promptHandlers = ({
  system, screens, paths, host, daemon, hostRefused, actedBy, withSession, fromWorker, nameOf, TRACK_TIMEOUT_MS,
}: Deps) => {
  const PROMPT_FROM_WORKER = 'name the worker a prompt comes from'

  /** `act` runs once `fact` names `by` in the session's log, when `by` is given. */
  const namedFirst = (id: string, fact: string, by: string | undefined, doing: string, act: () => Answer | Promise<Answer>) =>
    fromWorker(by, async () => {
      const named = by ? (hostRefused(doing) ?? (await actedBy(id, fact, by))) : OK
      return named.t === 'error' ? named : act()
    })

  /** What a worker that takes no prompt is doing, said with what to do instead. */
  const NOT_AT_PROMPT: Record<Exclude<Status, 'idle' | 'done' | 'failed' | 'watching'>, string> = {
    booting: 'is starting: send once it sits at its prompt',
    blocked: "waits on one of Claude's screens: answer it in its terminal",
    working: 'is working: it takes a prompt once its turn ends',
    needs_input: 'asks you something: answer it in its terminal',
    exited: "isn't running: resume it first",
    lost: "isn't running: resume it first",
  }

  const notAtPrompt = (id: string, status: Status) => apiError('not_at_prompt', `${nameOf(id)} ${NOT_AT_PROMPT[status as keyof typeof NOT_AT_PROMPT]}`)

  /** How long a runtime may take to read a pasted image before the prompt is left unsent. */
  const ATTACH_TIMEOUT_MS = 15_000
  const ATTACH_POLL_MS = 40

  const occurrences = (text: string, part: string) => text.split(part).length - 1

  const composerOn = async (id: string, read: ComposerRead) => {
    const grid = await screens.grid(id)
    return grid ? read(grid) : undefined
  }

  /** Why an image wasn't seen taken: its composer wasn't drawn before the paste, or the runtime didn't take it in time. */
  type Untaken = { t: 'undrawn' } | { t: 'untaken' }

  /**
   * Pastes an image's path alone, then waits until the session's composer shows an image numbered past any before it, or
   * the path once more as text, which the runtime keeps when it can't read the file as an image. Keys typed before
   * then would land ahead of the image, and Enter would submit the prompt without it. `typedAsText` counts the path
   * in the prompt's text typed before it, which the screen may not have drawn yet when the wait starts.
   */
  const attachImage = async (id: string, file: string, typedAsText: number, read: ComposerRead): Promise<Answer | Untaken> => {
    const before = await composerOn(id, read)
    if (!before) return { t: 'undrawn' }
    const asText = Math.max(occurrences(before.text, file), typedAsText)
    const pasted = await host({ t: 'write', id, data: imagePaste(file) })
    if (pasted.t === 'error') return pasted
    const until = Date.now() + ATTACH_TIMEOUT_MS
    for (;;) {
      const now = await composerOn(id, read)
      if (now && (now.image > before.image || occurrences(now.text, file) > asText)) return OK
      if (Date.now() > until) return { t: 'untaken' }
      await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
    }
  }

  /** Backspace deletes the character or attachment before the caret, and nothing in an empty composer. */
  const BACKSPACE = '\x7f'

  /** Delete deletes the character or attachment after the caret, and nothing at the end of the composer. */
  const DELETE = '\x1b[3~'

  /** How long a composer may take to be drawn empty once the Backspaces that clear it are typed. */
  const CLEAR_TIMEOUT_MS = 5_000

  /**
   * Backspaces enough to delete what `pieces` typed into a composer: a press per character, an image's path counted
   * whole, which the runtime may have kept as text or made one attachment.
   */
  const clearingPresses = (pieces: PromptPiece[]) => pieces.reduce((n, piece) => n + [...(piece.t === 'text' ? piece.text : piece.path)].length, 0)

  /** How clearing a composer ended: drawn empty, with a pasted file still being read or not; still holding text; not drawn. */
  type Cleared = { t: 'cleared'; pasting: boolean } | { t: 'held'; text: string } | { t: 'undrawn' }

  /**
   * Types `presses` Backspaces into a composer that held nothing before the tower typed into it, once its screen draws
   * it, then waits until the screen draws it empty. Nothing is pressed while the composer isn't drawn, where the keys
   * would reach whatever covers it. More presses than it holds land on an empty composer and do nothing. Backspace
   * neither interrupts a turn nor, as Ctrl+C does, arms the runtime's exit.
   */
  const clearComposer = async (id: string, read: ComposerRead, presses: number): Promise<Cleared | ApiError> => {
    if (!(await composerOn(id, read))) return { t: 'undrawn' }
    const pressed = await host({ t: 'write', id, data: BACKSPACE.repeat(presses) })
    if (isApiError(pressed)) return pressed
    const until = Date.now() + CLEAR_TIMEOUT_MS
    for (;;) {
      const now = await composerOn(id, read)
      if (now?.text === '') return { t: 'cleared', pasting: now.pasting }
      if (Date.now() > until) return now ? { t: 'held', text: now.text } : { t: 'undrawn' }
      await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
    }
  }

  /** The end of a composer's text, short enough for a message. */
  const tailOf = (text: string) => (text.length > 60 ? `…${text.slice(-60)}` : text)

  /**
   * Answers a prompt whose image wasn't seen taken, `why`, after clearing what the tower typed of it, `typed`. It
   * clears only a composer the fold read as empty when the prompt started (`heldSince`, on which `submit/at-prompt`
   * refuses), that nobody typed into since, and that still has focus; else, and when clearing fails, the message says
   * what waits there for the user to clear. Once the composer is drawn empty with no pasted file still being read, the
   * tower logs `tower.composer-cleared`, so the fold reads it empty again and a prompt sent next starts clean.
   */
  const unsentPrompt = async (id: string, read: ComposerRead, start: Facts, typed: PromptPiece[], why: string): Promise<Answer> => {
    const unsent = (what: string) => apiError('not_attached', `${why}: the prompt was not sent, and ${what}`)
    const byHand = 'clear it in its terminal with Ctrl+C'
    if (!typed.length) return unsent('nothing of it was typed')
    if (start.heldSince !== undefined) return unsent('what the tower typed of it waits in its composer, after the text the composer held already: delete it there')
    const writes = start.typed + writesOf(typed)
    await system.until(() => system.session(id)!.facts.typed >= writes, TRACK_TIMEOUT_MS)
    const now = system.session(id)!.facts
    if (now.typed > writes) return unsent(`someone typed into its terminal meanwhile, so the tower left what it typed in its composer: ${byHand}`)
    if (!AT_COMPOSER.has(now.state.status)) return unsent(`what the tower typed waits in its composer, which ${nameOf(id)}'s screen now covers: ${byHand} once it is back`)
    const cleared = await clearComposer(id, read, clearingPresses(typed))
    if (cleared.t === 'error') return cleared
    if (cleared.t === 'undrawn') return unsent(`its composer isn't on its screen, so the tower left what it typed there: ${byHand} once it is back`)
    if (cleared.t === 'held') return unsent(`the tower couldn't clear what it typed: its composer still reads "${tailOf(cleared.text)}": ${byHand}`)
    if (cleared.pasting)
      return unsent(
        `the tower cleared what it typed, but ${nameOf(id)} still reads a pasted image, which it may yet put in its composer: once it does, clear it first and send again, or clear it in its terminal with Ctrl+C (a second Ctrl+C on an empty composer exits)`,
      )
    const logged = await markCleared(id)
    return isApiError(logged) ? logged : unsent('the tower cleared what it typed of it from its composer')
  }

  /** A prompt cut into what is typed: text, and the image paths the runtime takes as attachments (`promptPieces`). */
  const piecesOf = (text: string) => promptPieces(text, isUpload)

  /** How many writes typing `pieces` takes, each one typed input the fold counts. */
  const writesOf = (pieces: PromptPiece[]) => pieces.reduce((n, piece) => n + (piece.t === 'text' ? promptPastes(piece.text).length : 1), 0)

  /**
   * Presses Enter on a prompt typed as `pieces`. One holding an image is submitted once its runtime has read the image
   * again, so the session's next prompt waits until the composer no longer holds it: drawn empty, or not drawn at
   * all (the turn opened on a dialog). Keys typed before then land in the prompt being submitted, or are lost. A
   * composer still holding text after the wait is left as it is.
   */
  const pressSubmitOf = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
    const pressed = await daemon(() => pressSubmit(paths, id))
    const read = composerOf(system.session(id)!.header)
    if (pressed.t === 'error' || !read || !pieces.some((piece) => piece.t === 'image')) return pressed
    const until = Date.now() + ATTACH_TIMEOUT_MS
    for (;;) {
      const grid = await screens.grid(id)
      const text = grid && read(grid)?.text
      if (!text || Date.now() > until) return pressed
      await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
    }
  }

  /** How long a runtime may take to log a submitted prompt: the slowest seen took 1.5 s, a Codex mid-turn. */
  const TAKE_TIMEOUT_MS = 10_000

  /**
   * What a session's log records taken from its composer, typed by the user or by a worker through the tower: each
   * prompt and each command, which logs no prompt. A notice an app-server or plugin starts a turn with is not one.
   */
  const typedTaken = (id: string) => {
    const { prompts, commands } = system.session(id)!.facts
    return prompts.filter(([, origin]) => TYPED_ORIGINS.has(origin)).length + commands.length
  }

  /**
   * Presses Enter on a typed prompt and answers once the runtime logs it taken, into its conversation or its queue. A
   * terminal whose keyboard something else holds, such as Codex's file viewer, takes the keys and drops them.
   */
  const submitTaken = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
    const before = typedTaken(id)
    const pressed = await pressSubmitOf(id, pieces)
    if (pressed.t === 'error') return pressed
    await system.until(() => typedTaken(id) > before, TAKE_TIMEOUT_MS)
    if (typedTaken(id) > before) return pressed
    return apiError(
      'not_taken',
      `${nameOf(id)} didn't take the prompt within ${TAKE_TIMEOUT_MS / 1000} s: something in its terminal holds the keyboard, such as Codex's file viewer (Esc closes it). Look at its terminal before you send again: what was typed may wait in its composer`,
    )
  }

  /**
   * Types a prompt's pieces in order, each image taken by the runtime before anything after it is typed. A prompt whose
   * image isn't seen taken is not finished, and what the tower typed of it is cleared where it can be (`unsentPrompt`).
   */
  const typePrompt = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
    const read = composerOf(system.session(id)!.header)
    const start = system.session(id)!.facts
    const images = pieces.filter((piece) => piece.t === 'image').length
    const typed: PromptPiece[] = []
    let n = 0
    let typedText = ''
    for (const piece of pieces) {
      if (piece.t === 'text') typedText += piece.text
      else n++
      const which = images === 1 ? 'the image' : `image ${n} of ${images}`
      const done =
        piece.t === 'text' ? await daemon(() => typeText(paths, id, piece.text))
        : read ? await attachImage(id, piece.path, occurrences(typedText, piece.path), read)
        : await host({ t: 'write', id, data: imagePaste(piece.path) })
      if (read && done.t === 'undrawn') return unsentPrompt(id, read, start, typed, `${nameOf(id)}'s composer isn't on its screen, so the tower can't see it take ${which}`)
      if (read && done.t === 'untaken') return unsentPrompt(id, read, start, [...typed, piece], `${nameOf(id)} did not take ${which} within ${ATTACH_TIMEOUT_MS / 1000} s`)
      if (done.t === 'error') return done
      typed.push(piece)
    }
    return OK
  }

  /**
   * A session's prompts are typed one at a time, each to its Enter: a prompt typed while another waits on an image
   * would land inside it.
   */
  const prompting = queue()

  /** Text typed while a worker asks something or waits on a screen would answer it. */
  const submit = (id: string, text: string, by: string | undefined) =>
    withSession(id, () =>
      prompting(id, async () => {
        const { status } = system.session(id)!.facts.state
        if (!AT_COMPOSER.has(status)) return notAtPrompt(id, status)
        return namedFirst(id, PROMPTED_BY, by, PROMPT_FROM_WORKER, async () => {
          const pieces = piecesOf(text)
          const typed = await typePrompt(id, pieces)
          return typed.t === 'error' ? typed : submitTaken(id, pieces)
        })
      }),
    )

  /**
   * What a composer the fold reads as holding text holds on its screen. The fold counts every key typed at it, also
   * one deleted again or one a screen sharing the composer takes (the session feedback survey's rating digit), so
   * where the runtime draws its composer the screen decides: `empty`, `holds` its text or a pasted file still being
   * read, or `unseen`, not drawn or not read on this runtime.
   */
  type OnScreen = { t: 'empty' } | { t: 'holds'; text: string; pasting: boolean } | { t: 'unseen'; read: boolean }

  const composerOnScreen = async (id: string): Promise<OnScreen> => {
    const read = composerOf(system.session(id)!.header)
    const now = read && (await composerOn(id, read))
    if (!now) return { t: 'unseen', read: !!read }
    return now.text === '' && !now.pasting ? { t: 'empty' } : { t: 'holds', text: now.text, pasting: now.pasting }
  }

  const holdsRefusal = (id: string, { text, pasting }: { text: string; pasting: boolean }) =>
    apiError(
      'composer_holds',
      pasting && !text
        ? `${nameOf(id)} is still reading a file pasted into its composer: send again once it shows there`
        : `${nameOf(id)}'s composer holds "${tailOf(text)}", typed in its terminal or a prompt Esc put back: submit it there, or clear it first`,
    )

  const unseenRefusal = (id: string, { read }: { read: boolean }) =>
    read
      ? apiError('composer_unseen', `${nameOf(id)}'s composer may hold text, and it isn't on its screen to check: look at its terminal`)
      : apiError('composer_holds', `${nameOf(id)}'s composer holds text, typed in its terminal or a prompt Esc put back: submit it there, or clear it with Ctrl+C`)

  /**
   * Logs `tower.composer-cleared` for a composer its screen draws empty, and waits for the fold to read it, so it reads
   * the composer empty again.
   */
  const markCleared = async (id: string): Promise<Answer> => {
    const logged = hostRefused('log that it cleared a composer') ?? (await host({ t: 'fact', id, fact: towerFact(COMPOSER_CLEARED) }))
    if (logged.t === 'error') return logged
    await system.until(() => system.session(id)!.facts.heldSince === undefined, TRACK_TIMEOUT_MS)
    return OK
  }

  /**
   * Where the worker stands for a prompt typed at its prompt: `ready`, with the facts it is typed against; `holds`, its
   * screen draws text in its composer; or why not. A composer the fold reads as holding text that its screen draws
   * empty is marked cleared first.
   */
  type Readiness = { t: 'ready'; facts: Facts } | { t: 'holds'; text: string; pasting: boolean } | ApiError

  const readiness = async (id: string): Promise<Readiness> => {
    const facts = system.session(id)!.facts
    return promptRefusal(facts.state.status, facts.heldSince) === 'not_at_prompt' ? notAtPrompt(id, facts.state.status) : composerReady(id, facts)
  }

  /** Whether the composer is free to type into, by `facts`, the screen deciding where the log says it may hold text. */
  const composerReady = async (id: string, facts: Facts): Promise<Readiness> => {
    if (facts.heldSince === undefined) return { t: 'ready', facts }
    const screen = await composerOnScreen(id)
    if (screen.t === 'unseen') return unseenRefusal(id, screen)
    if (screen.t === 'holds') return screen
    const marked = await markCleared(id)
    if (isApiError(marked)) return marked
    return { t: 'ready', facts: system.session(id)!.facts }
  }

  const notPlain = (id: string, pieces: PromptPiece[]) => {
    const [first] = pieces
    return first?.t === 'text' && !isPlain(first.text)
      ? apiError('not_plain', `Claude reads a prompt starting with "${first.text.trimStart().charAt(0)}" as a command, not a prompt: run it in ${nameOf(id)}'s terminal`)
      : undefined
  }

  /** The composer once the screen draws its text other than `text`, or as it stands after `CLEAR_TIMEOUT_MS`. */
  const redrawn = async (id: string, read: ComposerRead, text: string) => {
    const until = Date.now() + CLEAR_TIMEOUT_MS
    for (;;) {
      const now = await composerOn(id, read)
      if (now?.text !== text || Date.now() > until) return now
      await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
    }
  }

  /**
   * Deletes what a composer its screen draws holding text holds, a round at a time until the screen draws it empty:
   * a Delete and a Backspace for each character of the text drawn, so what stands after the caret goes as well as what
   * stands before it, and lines scrolled out of view come into view as the rest is deleted. Both keys only edit text:
   * they neither interrupt a turn nor arm the runtime's exit, as Ctrl+C does whenever it clears a composer. A round
   * that leaves the drawn text as it was stops it; one that leaves it no shorter is progress, the rows above taking
   * the place of those deleted. Someone typing is told apart by the fold's count of typed input, which grows by one
   * write a round. A refusal partway leaves the rest of the text where it was.
   * Nothing is pressed while a pasted file is still being read, nor once the worker has left its prompt. The fold
   * doesn't read Backspaces as emptying a composer, so the composer drawn empty is marked cleared.
   */
  const clearHeld = async (id: string, held: { text: string; pasting: boolean }): Promise<Readiness> => {
    if (held.pasting) return holdsRefusal(id, held)
    const read = composerOf(system.session(id)!.header)!
    const { state: { since }, typed } = system.session(id)!.facts
    let text = held.text
    for (let rounds = 0; text !== ''; rounds++) {
      const facts = system.session(id)!.facts
      if (!AT_PROMPT.has(facts.state.status) || facts.state.since !== since) return readiness(id)
      if (facts.typed > typed + rounds) return apiError('composer_holds', `Someone typed into ${nameOf(id)}'s terminal while the tower cleared its composer, which now reads "${tailOf(text)}": clear it there`)
      const presses = [...text].length
      const pressed = await host({ t: 'write', id, data: DELETE.repeat(presses) + BACKSPACE.repeat(presses) })
      if (isApiError(pressed)) return pressed
      const now = await redrawn(id, read, text)
      if (!now) return unseenRefusal(id, { read: true })
      if (now.pasting) return holdsRefusal(id, now)
      if (now.text === text) return apiError('composer_holds', rounds === 0 ? `Delete and Backspace didn't clear ${nameOf(id)}'s composer: it still reads "${tailOf(text)}". Clear it in its terminal` : `The tower deleted part of what ${nameOf(id)}'s composer held, and the rest still reads "${tailOf(text)}": clear it in its terminal`)
      text = now.text
    }
    const marked = await markCleared(id)
    return isApiError(marked) ? marked : readiness(id)
  }

  /**
   * Why Enter wasn't pressed on the text typed, by what the log says now against what it said before: the worker left
   * where it took the prompt (`left`), someone else typed, or the fold didn't read the text back in time.
   */
  const movedWhileTyped = (id: string, before: Facts, after: Facts, typed: number, left: boolean) => {
    const name = nameOf(id)
    const where = 'the text waits unsent in its composer'
    if (left)
      return apiError('moved', `${name} went from ${STATUS_NAME[before.state.status]} to ${STATUS_NAME[after.state.status]} while the text was typed: ${where}`)
    if (after.typed > typed) return apiError('moved', `Someone typed into ${name}'s terminal while the text was typed: ${where}`)
    return apiError('moved', `The tower did not see the text reach ${name}'s log within ${TRACK_TIMEOUT_MS / 1000} s: ${where}`)
  }

  /** At its prompt, the worker still sits where it sat: the same status since the same moment. */
  const samePlace = (before: Facts, after: Facts) => after.state.status === before.state.status && after.state.since === before.state.since

  /**
   * While it works, the worker still takes a typed prompt: working, or its turn ended to its prompt, where Enter sends
   * the text as a prompt of its own; not asking or held by a screen, where Enter would answer it.
   */
  const stillTakes = (_before: Facts, after: Facts) => AT_COMPOSER.has(after.state.status)

  /** `typeChecked` at its prompt. */
  const typeAtPrompt = (id: string, pieces: PromptPiece[], by: string | undefined, before: Facts) => typeChecked(id, pieces, by, before, samePlace)

  /**
   * Types a prompt into a composer that reads empty in `before`, then checks again once the fold has read every paste
   * back from the log: Enter is pressed only if the worker is still where `still` wants it and nobody else typed in
   * between. A worker's prompt is named just before Enter, so text left unsent names nobody.
   */
  const typeChecked = async (id: string, pieces: PromptPiece[], by: string | undefined, before: Facts, still: (before: Facts, after: Facts) => boolean): Promise<Answer> => {
    const unnamed = by ? hostRefused(PROMPT_FROM_WORKER) : undefined
    if (unnamed) return unnamed
    const typing = await typePrompt(id, pieces)
    if (typing.t === 'error') return typing
    const typed = before.typed + writesOf(pieces)
    await system.until(() => system.session(id)!.facts.typed >= typed, TRACK_TIMEOUT_MS)
    const after = system.session(id)!.facts
    const left = !still(before, after)
    if (left || after.typed !== typed) return movedWhileTyped(id, before, after, typed, left)
    const named = by ? await actedBy(id, PROMPTED_BY, by) : OK
    return named.t === 'error' ? named : submitTaken(id, pieces)
  }

  /** Checked as the call arrives; a composer holding text on its screen is refused, quoted. */
  const submitAtPrompt = (id: string, text: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => prompting(id, async () => {
        const pieces = piecesOf(text)
        const plain = notPlain(id, pieces)
        if (plain) return plain
        const ready = await readiness(id)
        if (ready.t === 'holds') return holdsRefusal(id, ready)
        return ready.t === 'error' ? ready : typeAtPrompt(id, pieces, by, ready.facts)
      })),
    )

  /** `submitAtPrompt`, with a composer holding text on its screen cleared first. */
  const submitAfterClear = (id: string, text: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => prompting(id, async () => {
        const pieces = piecesOf(text)
        const plain = notPlain(id, pieces)
        if (plain) return plain
        const found = await readiness(id)
        const ready = found.t === 'holds' ? await clearHeld(id, found) : found
        if (ready.t === 'holds') return holdsRefusal(id, ready)
        return ready.t === 'error' ? ready : typeAtPrompt(id, pieces, by, ready.facts)
      })),
    )

  /**
   * A prompt typed while the worker works goes where its runtime puts one (`midTurnOf`): into its own queue, or into
   * the running turn at once. It is typed only into a composer that holds nothing the tower didn't write, read off the
   * screen where the runtime draws one, as at its prompt. A worker at its prompt takes it as `submitAtPrompt` would:
   * that closes the race where the turn ends between a caller reading the card working and the call arriving, so the
   * caller never has to send it again by another verb.
   */
  const submitFollowUp = (id: string, text: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => prompting(id, async () => {
        const pieces = piecesOf(text)
        const plain = notPlain(id, pieces)
        if (plain) return plain
        const { header, facts } = system.session(id)!
        const { status } = facts.state
        if (AT_PROMPT.has(status)) {
          const ready = await readiness(id)
          if (ready.t === 'holds') return holdsRefusal(id, ready)
          return ready.t === 'error' ? ready : typeAtPrompt(id, pieces, by, ready.facts)
        }
        if (status !== 'working') return notAtPrompt(id, status)
        if (midTurnOf(header) === 'none') return apiError('not_at_prompt', `${nameOf(id)} takes no prompt while it works: send it once its turn ends`)
        const ready = await composerReady(id, facts)
        if (ready.t === 'holds') return holdsRefusal(id, ready)
        return ready.t === 'error' ? ready : typeChecked(id, pieces, by, ready.facts, stillTakes)
      })),
    )

  /** How long a runtime may take to end a turn once its interrupt keys are pressed. */
  const INTERRUPT_TIMEOUT_MS = 10_000

  /**
   * Presses the runtime's interrupt keys (`interruptOf`) and answers once the fold reads the main loop's turn ended,
   * the worker back at its prompt. Pressed only while it works with nothing asked: under a dialog the keys would
   * answer it. A worker's interrupt is named in the log as `tower.keys` before the first key, so the turn's end isn't
   * read as the user's stop.
   */
  const interrupt = (id: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => prompting(id, async () => {
        const { header, facts: { state, broken } } = system.session(id)!
        if (broken) return apiError('refused', `The tower can't read ${nameOf(id)}'s log to its end, so it wouldn't see its turn end: stop it in its terminal`)
        if (state.status !== 'working') return apiError('not_working', `${nameOf(id)} ${state.status === 'needs_input' || state.status === 'blocked' ? NOT_AT_PROMPT[state.status] : `is ${STATUS_NAME[state.status]}, with no turn running to stop`}`)
        const keys = interruptOf(header)
        return namedFirst(id, KEYED_BY, by, 'name the worker that interrupts a turn', async () => {
          for (const [n, data] of keys.presses.entries()) {
            if (n > 0) await new Promise((resolve) => setTimeout(resolve, keys.gapMs))
            const pressed = await host({ t: 'write', id, data })
            if (pressed.t === 'error') return pressed
          }
          await system.until(() => system.session(id)!.facts.state.status !== 'working', INTERRUPT_TIMEOUT_MS)
          const now = system.session(id)!.facts.state.status
          if (AT_PROMPT.has(now)) return OK
          if (now === 'working')
            return apiError('not_taken', `${nameOf(id)}'s turn didn't end within ${INTERRUPT_TIMEOUT_MS / 1000} s of its interrupt keys: something in its terminal holds the keyboard, such as a menu or a file viewer. Look at its terminal`)
          return apiError('moved', `${nameOf(id)} went from working to ${STATUS_NAME[now]}, not to its prompt, as its interrupt keys were pressed: look at its terminal`)
        })
      })),
    )

  return { submit, submitAtPrompt, submitAfterClear, submitFollowUp, interrupt }
}
