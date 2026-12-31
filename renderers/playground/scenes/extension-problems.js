import { fail } from '../checks.js'

/**
 * An extension's problems as the Extensions panel and registries' home draw them (`extensionProblemsHtml`): an error
 * and a warning, each with its fix, its notes folded under them, opened by a press or Enter on their count, and how many
 * the board left out. Under them, what turning an extension off or on would do (`toggleLine`), from three answers of
 * `extensions/preview/toggle`: one that stops a dependent and leaves another running without it, one turned on that
 * conflicts with the provider already running, and one that changes nothing, which says nothing.
 */

/** @param {'error' | 'warn' | 'info'} level @param {string} code @param {string} path @param {string} message */
const problem = (level, code, path, message) => ({ lane: 'load', level, code, path, message, at: 1, count: 1 })

/** As the board orders them: errors, then warnings, then notes. */
const PROBLEMS = [
  problem('error', 'invalid', 'settings.every', 'must be an integer'),
  problem('warn', 'unmet', 'folds.tasks.milestone', 'tasks-a provides tasks 1.0, which has no subject kind milestone, so this fold stays idle until it does'),
  problem('info', 'unmet', 'wants.calendar', 'wants calendar 1.0, which no extension provides: it runs without it, ctx.deps.calendar undefined'),
  problem('info', 'read-past', 'streams.log', '3 facts of code b, which its manifest does not declare, were read past'),
]

const TITLES = /** @type {Record<string, string>} */ ({ gantt: 'Gantt', planner: 'Planner', 'tasks-a': 'Tasks A' })

/** Answers of `extensions/preview/toggle`, each with the `off` it was asked with. */
const TOGGLES = [
  { off: true, preview: { id: 'tasks-a', state: 'off', problems: [], affected: [{ id: 'gantt', was: 'accepted', state: 'refused', problems: [] }, { id: 'planner', was: 'accepted', state: 'accepted', problems: [{ lane: 'load', level: 'info', code: 'unmet', path: 'wants.tasks', message: 'wants tasks 1.0, which no extension provides: it runs without it, ctx.deps.tasks undefined' }] }] } },
  {
    off: false,
    preview: {
      id: 'tasks-b',
      state: 'refused',
      problems: [{ lane: 'load', level: 'error', code: 'conflict', message: 'tasks-a and tasks-b all provide tasks: turn all but one off with extensions.<id>.off' }],
      affected: [{ id: 'gantt', was: 'accepted', state: 'skipped', problems: [] }, { id: 'tasks-a', was: 'accepted', state: 'refused', problems: [] }],
    },
  },
  { off: true, preview: { id: 'themes', state: 'off', problems: [], affected: [] } },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'extension-problems',
  title: "An extension's problems and its toggle's effect",
  about: "extensionProblemsHtml: errors, then warnings, each with its fix, the notes folded under their count. toggleLine: what turning an extension off or on would do to the others, said only when it changes something.",
  size: [560, 360],
  css: `body { padding: var(--sp-l); font: var(--fs-m)/1.4 var(--ui); color: var(--ink); } #toggles { margin: var(--sp-l) 0 0; padding: 0; list-style: none; display: grid; gap: var(--sp-xs); color: var(--muted); }`,
  html: () => '<style id="problems-css"></style><div id="problems"></div><ul id="toggles"></ul>',
  async wire(doc) {
    const { extensionProblemsHtml, toggleLine } = await import('/lib/extensions-panel.js')
    const { extensionProblemsCss } = await import('/lib/view.js')
    const { esc } = await import('/lib/words.js')
    const style = /** @type {HTMLElement} */ (doc.getElementById('problems-css'))
    style.textContent = extensionProblemsCss
    const host = /** @type {HTMLElement} */ (doc.getElementById('problems'))
    host.innerHTML = extensionProblemsHtml(/** @type {any} */ ({ problems: PROBLEMS, problemsLeft: { warn: 2, info: 10 } }))
    const lines = TOGGLES.map((t) => toggleLine(/** @type {any} */ (t.preview), t.off, 'tasks', (id) => TITLES[id] ?? id))
    const toggles = /** @type {HTMLElement} */ (doc.getElementById('toggles'))
    toggles.innerHTML = lines.map((line) => (line ? `<li>${esc(line)}</li>` : '')).join('')
    const levels = [...host.querySelectorAll(':scope .extension-problems > .problems > .problem')].map((li) => li.className.replace('problem ', ''))
    if (levels.join() !== 'broken,working') fail('an error, then a warning, listed above the notes', levels)
    if (lines[2] !== undefined) fail('nothing said for a toggle that changes nothing', lines[2])
    const notes = /** @type {HTMLDetailsElement} */ (host.querySelector('details.notes'))
    return {
      /** The notes' fold opened by a press on its count, and what it then lists. */
      openNotes: () => {
        const count = /** @type {HTMLElement} */ (notes.querySelector('summary'))
        count.click()
        return { open: notes.open, notes: notes.querySelectorAll('.problem').length }
      },
      /** What each toggle says, undefined for one that changes nothing. */
      lines: () => lines,
    }
  },
}
