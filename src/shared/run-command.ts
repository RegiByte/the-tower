import type { Board } from '../bridge/board.ts'
import { commandOf, towerOf } from './added-commands.ts'
import { actionId, actionWords, addedActions, commandUrl, isCommand, runVerb } from './adds.ts'
import { pressingAs, type Press } from './press.ts'
import type { Action, Added, CommandAction } from './extensions.ts'
import { importServed } from './import-served.ts'
import type { Subject } from './subjects.ts'
import { unlent } from './unlent.ts'
import type { CommandKit } from './views.ts'

/**
 * Runs a client command on `subject` with what the renderer running it lends (`kit`, since 1.104): imports its module
 * from `/x/<cap>/` and calls its export with the tower, the board, `target`, the subject, the action's `args` and the
 * kit. Only a renderer that imports modules runs one: the CLI leaves commands out.
 */
export const runCommandWith = async (board: Board, action: Added<CommandAction>, subject: Subject, kit: CommandKit): Promise<unknown> => {
  const command = commandOf(board, action)
  if (!command) throw new Error(`${action.cap} offers no command ${action.command} now`)
  const module = await importServed(commandUrl(action.cap, command.module))
  const run = module[command.export]
  if (typeof run !== 'function') throw new Error(`${commandUrl(action.cap, command.module)} exports no function ${command.export}`)
  return run({ tower: towerOf(), board, target: subject, args: action.args, kit })
}

/** The call to run once the viewer accepts, so a press can wrap just the request in its busy state. */
async function confirmedAction(board: () => Board, action: Added<Action>, subject: Subject | undefined, kit: CommandKit) {
  if (isCommand(action) && !subject) return kit.toast('That is no longer on the board')
  const words = actionWords(board(), action)
  if (words.destructive && !(await kit.confirm(`${words.label}?`, words.label))) return
  return () => isCommand(action) ? runCommandWith(board(), action, subject!, kit) : runVerb(action)
}

/**
 * Runs an extension action for a press, confirming destructive actions and marking accepted ones seen.
 * A command needs its subject and the renderer's kit. Failures go to the kit's toast. @since 2.%NEXT:tower%
 */
export async function runAdded({ board, kit, markSeen }: {
  board: () => Board
  kit: CommandKit
  markSeen: (ids: string[]) => void
}, press: Press, subject: Subject | undefined, action: Added<Action>) {
  const run = await confirmedAction(board, action, subject, kit)
  if (!run) return
  markSeen([actionId(action)])
  await pressingAs(press, run).catch((err: Error) => kit.toast(err.message))
}

/**
 * Runs the action extensions offer on `on` by its id, `<cap>/<name>`, as a press of its button does: a destructive one
 * confirmed first (`kit.confirm`), a command through `runCommandWith` with `kit`, a verb as the tower's call. Answers
 * whether `on` offers it, once it has run or been refused. For a renderer's `kit.run`. @since 2.89
 */
export const runActionOn = async (board: Board, id: string, on: Subject | undefined, kit: CommandKit): Promise<boolean> => {
  const action = on && addedActions(board, on).find((a) => actionId(a) === id)
  if (!action) return false
  const run = await confirmedAction(() => board, action, on, kit)
  if (run) await run()
  return true
}

/** The kit of a renderer that lends a command nothing: every member fails, naming itself. */
export const NO_KIT: CommandKit = {
  display: unlent('display'),
  toast: unlent('toast'),
  notice: unlent('notice'),
  confirm: unlent('confirm'),
  run: unlent('run'),
  bus: { publish: unlent('bus'), clear: unlent('bus'), at: unlent('bus'), under: unlent('bus'), on: unlent('bus'), mark: unlent('bus'), marks: unlent('bus'), onMark: unlent('bus') },
}

