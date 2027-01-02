import { scene as cardHead } from './scenes/card-head.js'
import { scene as extensionProblems } from './scenes/extension-problems.js'
import { scene as picker } from './scenes/picker.js'
import { scene as composer } from './scenes/composer.js'
import { scene as discussions } from './scenes/discussions.js'
import { scene as reviewRound } from './scenes/review-round.js'
import { scene as references } from './scenes/references.js'
import { scene as mentionLinks } from './scenes/mention-links.js'
import { scene as ask } from './scenes/ask.js'
import { scene as answer } from './scenes/answer.js'
import { scene as attach } from './scenes/attach.js'
import { scene as brief } from './scenes/brief.js'
import { scene as briefMessages } from './scenes/brief-messages.js'
import { scene as briefLong } from './scenes/brief-long.js'
import { scene as collapsible } from './scenes/collapsible.js'
import { scene as zoom } from './scenes/zoom.js'
import { scene as choice } from './scenes/choice.js'
import { scene as listbox } from './scenes/listbox.js'
import { scene as combobox } from './scenes/combobox.js'
import { scene as triggerMenu } from './scenes/trigger-menu.js'
import { scene as defined } from './scenes/defined.js'
import { scene as floorPicker } from './scenes/floor-picker.js'
import { scene as dialog } from './scenes/dialog.js'
import { scene as drawer } from './scenes/drawer.js'
import { scene as documentView } from './scenes/document.js'
import { scene as glance } from './scenes/glance.js'
import { scene as marks } from './scenes/marks.js'
import { scene as escapeOut } from './scenes/escape-out.js'
import { scene as fit } from './scenes/fit.js'
import { scene as framePress } from './scenes/frame-press.js'
import { scene as markdownEditor } from './scenes/markdown-editor.js'
import { scene as menu } from './scenes/menu.js'
import { scene as menuInDialog } from './scenes/menu-in-dialog.js'
import { scene as menuSheet } from './scenes/menu-sheet.js'
import { scene as tabs } from './scenes/tabs.js'
import { scene as settings } from './scenes/settings.js'
import { scene as shelf } from './scenes/shelf.js'
import { scene as shown } from './scenes/shown.js'
import { scene as slots } from './scenes/slots.js'
import { scene as fallback } from './scenes/fallback.js'
import { scene as split } from './scenes/split.js'
import { scene as rail } from './scenes/rail.js'
import { scene as popover } from './scenes/popover.js'
import { scene as popoverSheet } from './scenes/popover-sheet.js'
import { scene as workerCard } from './scenes/worker-card.js'
import { scene as fields } from './scenes/fields.js'
import { scene as toolbar } from './scenes/toolbar.js'
import { scene as tips } from './scenes/tips.js'
import { scene as toasts } from './scenes/toasts.js'
import { scene as writes } from './scenes/writes.js'
import { scene as viewport } from './scenes/viewport.js'

/**
 * A scene: one element or behavior, drawn in a frame from fixture data, its module `scenes/<id>.js` exporting it as
 * `scene`. `html` is its markup and `css` its layout, both
 * written into the frame; `wire` runs inside the frame once it has loaded, imports what it draws with (`/lib/` and
 * `/lib-ui/` modules are imported there, never at a scene module's top: the playground's own page imports the scenes,
 * and so does `tool:lib-ui` in Node for their fixtures) and returns its steps, what an agent runs through
 * `playground.act`. One that hosts views awaits its view host's `settled()` before it returns, so `playground.ready()`
 * resolves only once they have drawn or failed. `size` is the frame's width and height in CSS pixels: its width the least it is drawn at, the grid's columns sharing
 * what is left of the page's width.
 *
 * @typedef {{ id: string, title: string, about: string, size: [number, number], css?: string, html: () => string, wire: (doc: Document, win: Window) => Steps | Promise<Steps> }} Scene
 * @typedef {Record<string, (...args: any[]) => unknown>} Steps
 */

/** Every scene, in the playground's order: the elements, then the behaviors. @type {Scene[]} */
export const SCENES = [menu, combobox, triggerMenu, picker, composer, dialog, drawer, split, rail, popover, popoverSheet, workerCard, fields, cardHead, toolbar, collapsible, choice, listbox, tabs, zoom, markdownEditor, settings, documentView, glance, marks, discussions, reviewRound, references, mentionLinks, shelf, shown, slots, extensionProblems, fallback, defined, tips, toasts, floorPicker, attach, ask, answer, writes, brief, briefMessages, briefLong, fit, framePress, escapeOut, menuInDialog, menuSheet, viewport]
