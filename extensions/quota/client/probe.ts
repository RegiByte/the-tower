import type { Board, CommandLimits } from '/lib/board.js'
import { morphPanel, pressing, type Mount, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { commandProbes, PROBE_ATTENTION, PROBE_STATE_NAME, probedLines, probeLine, probeTitle, type ReadAnswer } from './quota.ts'

/**
 * `quota/probe`, under one command's limits: how that command's probe stands, its state's colour on the lamp and the
 * whole of it on hover, and a press that reads now and says what the read came to. At `row`, the probe's line beside its
 * "read now"; at `chip`, its name, and its state while that asks for the user, the whole chip the press. A command with
 * no probe draws nothing.
 */

const ID = 'quota/probe'

/** How often its ages and the time to the next read are worded again: a minute's change shows within a second. */
const WORDS_MS = 1000

const STYLE = viewLayer(`:where([data-view="${ID}"]) {
  & .probe { display: flex; align-items: center; gap: var(--sp-xs); color: var(--faint); font-size: smaller; }
  & .probe:is(.working, .broken) { color: var(--muted); }
  & .lamp { width: 7px; height: 7px; }
  & .read { flex: none; margin-left: auto; padding: 0 var(--sp-xs); border: 0; background: none; color: var(--muted); font-size: inherit; text-decoration: underline dotted; cursor: pointer; }
  & .read:hover { color: var(--ink); }
  & button.probe { padding: 0; border: 0; background: none; font: inherit; white-space: nowrap; cursor: pointer; }
  & button.probe small { color: var(--faint); font-weight: 400; }
  & button.probe:is(.working, .broken) small { color: var(--c-text); }
  & button.probe:hover small { color: var(--ink); }
}`)

type Probe = ReturnType<typeof commandProbes>[number]

/** What a press reads, on the control that asks it: the command, none in a single-command system. */
const readsHtml = (p: Probe) => `data-quota-read="${esc(p.command ?? '')}"`

const rowHtml = (p: Probe, now: number) =>
  `<div class="probe ${PROBE_ATTENTION[p.state]}" data-tip="${esc(probeTitle(p, now))}"><span class="lamp"></span>${esc(probeLine(p, now))}<button class="read" ${readsHtml(p)} data-tip="Check rate limits now. You can refresh once a minute.">Check now</button></div>`

const chipHtml = (p: Probe, now: number) =>
  `<button class="probe ${PROBE_ATTENTION[p.state]}" ${readsHtml(p)} data-tip="${esc(`${probeTitle(p, now)}\n\nCheck rate limits now. You can refresh once a minute.`)}"><span class="lamp"></span><small>${esc(PROBE_ATTENTION[p.state] === 'quiet' ? p.name : `${p.name} ${PROBE_STATE_NAME[p.state]}`)}</small></button>`

export const mount: Mount = (host, { tower, board: first, subject, kit, scale }) => {
  let board: Board = first
  const { command } = subject.value as CommandLimits
  const html = scale === 'chip' ? chipHtml : rowHtml
  const now = kit.now ?? Date.now

  const draw = () => {
    const probe = commandProbes(board).find((p) => p.command === command)
    morphPanel(host, probe ? `<style>${STYLE}</style>${html(probe, now())}` : '')
  }

  const read = () => tower.call('quota/read-now' as never, (command === undefined ? {} : { command }) as never) as Promise<ReadAnswer>

  host.addEventListener('click', (e) => {
    const control = (e.target as Element).closest('[data-quota-read]')
    if (!control) return
    void pressing(control, read).then(
      (answer) => answer && kit.toast(probedLines(answer)),
      (err: Error) => kit.toast(err.message),
    )
  })

  draw()
  const wording = setInterval(draw, WORDS_MS)

  return {
    update(next) {
      board = next
      draw()
    },
    close: () => clearInterval(wording),
  }
}
