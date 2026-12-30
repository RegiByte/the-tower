/**
 * The settings every renderer offers in one small popover: pure views from a viewer's settings to html, and one
 * stylesheet (`settingsCss`). Each setting stays where it lives: the ring in `tower.store` under `RING_KEY`, how the
 * brief draws prompts and answers under `BRIEF_MARKDOWN_KEY` (`brief.ts`), the viewer's appearance with tower.js (`tower.prefs`), notifications with the browser. A renderer composes the
 * sections it offers with `settingsHtml`, draws it in a `popover` element of class `settings-pop` (`placeOnOpen` of
 * tips.ts stands it by its button) and wires, by the attribute on the button clicked:
 *
 *   data-alerts-ask              ask the browser to allow notifications
 *   data-sound-play="<sound>"    play a sound of `SOUNDS` the way the renderer rings
 *   data-tips-again              the tips dismissed for good shown again
 *
 * and, by the attribute on the `<tower-choice>` (`/lib-ui/choice.js`, which the renderer imports) whose `valuechange`
 * says `detail.value`:
 *
 *   data-ring-choice             how often a wait rings (`RINGS`), kept under `RING_KEY`
 *   data-brief-markdown          prompts and answers rendered or raw (`BRIEF_MARKDOWNS`), kept under `BRIEF_MARKDOWN_KEY`
 *   data-changes-files           Changes' file tree `shown` or `hidden` beside the diffs, kept under `CHANGES_TREE_KEY` (`panels.ts`)
 *   data-tips                    whether tips show, `on` or `off`, kept under `VIEWER_KEYS.tips` (`viewer.ts`)
 *   data-section-state           a sidebar section open, folded or off (`sidebarSection`), inside its `data-section-view`
 *   data-on-screen               a group's buttons `on` screen or `off` it (`screenSection`), inside its `data-screen-region`
 *
 * Each item of a choice also carries its attribute with its own value (`data-ring-choice="once"`), so a press still
 * reaches a renderer wiring the click on it; a choice made with the arrow keys fires no click, so a renderer that
 * takes keyboard choices listens for `valuechange`.
 *
 * The appearance is data: `PREF_SECTIONS` describes each setting of `tower.prefs`, `prefSections` draws them, and
 * `wirePrefs(popover, tower.prefs.set)` wires every one, so a setting added here reaches every renderer with no wiring
 * of its own. A renderer draws the popover again when `tower.prefs.on` says the record changed.
 *
 * Every control carries its `data-tip`.
 */
import type { SchemeChoice } from './shelf-page.ts'
import { BRIEF_MARKDOWNS, BRIEF_MARKDOWN_LABEL, BRIEF_MARKDOWN_MEANS } from './brief.ts'
import { WORKER_OPENS, type BriefMarkdown, type DocSide, type WorkerOpens } from './viewer.ts'
import { esc } from './format.ts'
import { type SOUNDS, REMIND_MS, RINGS, type Ring, type Sound } from './rings.ts'
import { ICON } from './icons.ts'
import { GENERIC_FACES, PREFS_DEFAULT, PREF_CHOICES, TERM_SIZES, faceFamily, type Prefs } from './prefs.ts'
import { type } from './design.ts'
import { domId } from './dom-id.ts'
import { choiceHtml, comboboxHtml } from './elements.ts'

/** Notifications as the browser allows them: `default` until it has asked the viewer. */
export type Alerts = 'default' | 'granted' | 'denied'

export const ALERTS_NAME: Record<Alerts, string> = { default: 'Off', granted: 'On', denied: 'Blocked' }
export const ALERTS_MEANS: Record<Alerts, string> = {
  default: 'this browser has not been asked to show the tower’s notifications',
  granted: 'a notification whenever a worker starts waiting on you or shows you something',
  denied: 'this browser blocks the tower’s notifications: allow them in its settings for this site, then reload',
}

export const RING_LABEL: Record<Ring, string> = { once: 'Once', remind: 'Remind', off: 'Off' }
export const RING_MEANS: Record<Ring, string> = {
  once: 'a sound as a worker starts waiting on you',
  remind: `a sound as a worker starts waiting on you, and again every ${REMIND_MS / 1000} s while a wait goes unwatched`,
  off: 'silent: a wait shows on screen, and in notifications when they are on',
}

export const SOUND_LABEL: Record<Sound, string> = { question: 'Question', done: 'Answer', offer: 'Offer' }
export const SOUND_MEANS: Record<Sound, string> = {
  question: 'play the sound of a wait to answer: a screen, a tool to allow or a failure',
  done: 'play the sound of an answer to read',
  offer: "play the sound of a policy's slot offered: a run to start or let pass",
}

export const SCHEME_CHOICES: SchemeChoice[] = ['', 'light', 'dark']
export const SCHEME_LABEL: Record<SchemeChoice, string> = { '': 'System', light: 'Light', dark: 'Dark' }
export const SCHEME_MEANS: Record<SchemeChoice, string> = {
  '': 'the theme’s light or dark version, as this computer’s appearance is',
  light: 'the theme’s light version, whatever this computer’s appearance',
  dark: 'the theme’s dark version, whatever this computer’s appearance',
}
const SCHEME_ICON: Record<SchemeChoice, string> = { '': ICON.system, light: ICON.light, dark: ICON.dark }

/** One section of the settings popover: a title, what it is about, and its body. */
export const section = (title: string, aside: string, body: string) =>
  `<section><h3 class="eyebrow">${title}<small>${aside}</small></h3>${body}</section>`

/**
 * One choice of a segmented control: `attr` its data attribute, its value `value`; its look is `settingsCss`' `.seg`.
 * @deprecated until 3.0: draw the whole control with `choiceHtml` of `/lib/elements.js`, a `<tower-choice>`.
 */
export const choice = (attr: string, value: string | number, label: string, tip: string, on: boolean) =>
  `<button class="${on ? 'on' : ''}" ${attr}="${esc(String(value))}" aria-pressed="${on}" data-tip="${esc(tip)}">${label}</button>`

/** A choice of `PrefChoice`'s shape as an option of a `<tower-choice>`, its item marked by `data`. */
const optionOf = (o: PrefChoice, data: Record<string, string>) => ({ value: String(o.value), label: o.label, tip: o.means, icon: o.icon, data })

/**
 * A `<tower-choice>` named `label` whose `attr` (`ring-choice`) marks it `data-<attr>` and each item
 * `data-<attr>="<its value>"`.
 */
const choiceRow = (label: string, attr: string, value: string, options: PrefChoice[]) =>
  choiceHtml({ label, value, attrs: `data-${attr}`, options: options.map((o) => optionOf(o, { [attr]: String(o.value) })) })

/** A sound's score played on `audio`, each note fading out under a second after it starts. @since 2.47 */
export function playScore(audio: AudioContext, { notes, wave, step }: (typeof SOUNDS)[Sound]) {
  const now = audio.currentTime
  notes.forEach((freq, i) => {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = wave
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0, now + i * step)
    gain.gain.linearRampToValueAtTime(0.12, now + i * step + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * step + 0.9)
    osc.connect(gain).connect(audio.destination)
    osc.start(now + i * step)
    osc.stop(now + i * step + 1)
  })
}

/** Browser notifications: the state in words, and the button that asks while the browser hasn't. @since 2.47 */
export const alertsBody = (alerts: Alerts) =>
    `<p class="now ${alerts}"><b>${ALERTS_NAME[alerts]}</b> · ${esc(ALERTS_MEANS[alerts])}</p>` +
    (alerts === 'default' ? '<div class="row"><button data-alerts-ask data-tip="ask this browser to let the tower notify you">Turn on</button></div>' : '')

/** Browser notifications, as a section of the popover (`alertsBody`). */
export const alertsSection = (alerts: Alerts) => section('Alerts', 'browser notifications', alertsBody(alerts))

/** How often a wait rings, and each sound to hear. @since 2.47 */
export const soundBody = (ring: Ring) =>
    choiceRow('ring', 'ring-choice', ring, RINGS.map((r) => ({ value: r, label: RING_LABEL[r], means: RING_MEANS[r] }))) +
    `<div class="row plays">${(['question', 'done', 'offer'] as Sound[]).map((s) =>
      `<button data-sound-play="${s}" data-tip="${esc(SOUND_MEANS[s])}">${ICON.play}${SOUND_LABEL[s]}</button>`).join('')}</div>`

/** How often a wait rings and its sounds, as a section of the popover (`soundBody`). */
export const soundSection = (ring: Ring) => section('Sound', 'when a worker waits on you, or a policy offers a slot', soundBody(ring))

/** How the brief draws prompts and answers: markdown rendered, or as written. @since 2.47 */
export const markdownBody = (markdown: BriefMarkdown) =>
  choiceRow('brief', 'brief-markdown', markdown, BRIEF_MARKDOWNS.map((m) => ({ value: m, label: BRIEF_MARKDOWN_LABEL[m], means: BRIEF_MARKDOWN_MEANS[m] })))

/** How the brief draws prompts and answers, as a section of the popover (`markdownBody`). */
export const markdownSection = (markdown: BriefMarkdown) => section('Brief', 'prompts and answers', markdownBody(markdown))

const WORKER_OPENS_LABEL: Record<WorkerOpens, string> = { terminal: 'Terminal', brief: 'Brief', last: 'Last used' }
const WORKER_OPENS_MEANS: Record<WorkerOpens, string> = {
  terminal: 'its terminal while it runs, its Brief once it stops',
  brief: 'its Brief, prompts and answers with the chat box under them',
  last: 'the tab you last picked on any worker',
}

/** The tab a worker opens on when you go to it: its terminal, its Brief, or the tab last used. @since 2.196 */
export const workersBody = (opens: WorkerOpens) =>
  choiceRow('Workers open on', 'worker-opens', opens, WORKER_OPENS.map((w) => ({ value: w, label: WORKER_OPENS_LABEL[w], means: WORKER_OPENS_MEANS[w] })))

/** Whether Changes draws its file tree beside the diffs, the same choice as the Files button in its head. @since 2.47 */
export const changesBody = (tree: boolean) =>
  choiceRow('changes', 'changes-files', tree ? 'shown' : 'hidden', [
    { value: 'shown', label: 'Tree', means: 'the changed files as a tree beside the diffs, each going to its file' },
    { value: 'hidden', label: 'None', means: 'the diffs alone' },
  ])

/** Changes' file tree, as a section of the popover (`changesBody`). */
export const changesSection = (tree: boolean) => section('Changes', 'files beside the diffs', changesBody(tree))

const SIDES = (what: string): PrefChoice[] => [
  { value: 'left', label: 'Left', means: `${what} on the left of the document` },
  { value: 'right', label: 'Right', means: `${what} on the right of the document` },
]

/**
 * The sides a document drawn by sections keeps its contents and its gutter on, each a choice marked `data-doc-contents-side`
 * or `data-doc-gutter-side`. @since 2.53
 */
export const documentsBody = (contents: DocSide, gutter: DocSide) =>
  `<div class="pref"><span class="lbl">Contents</span>${choiceRow('Contents', 'doc-contents-side', contents, SIDES('the contents'))}</div>` +
  `<div class="pref"><span class="lbl">Section actions</span>${choiceRow('Section actions', 'doc-gutter-side', gutter, SIDES("each section's actions"))}</div>`

/** A group of a renderer's buttons, a region it labels: on screen, or in the menu only. @since 2.25 */
export type ScreenGroup = { region: string; label: string; on: boolean }

/**
 * Each group's buttons on screen or in the menu only (`LayoutEntry.onScreen`), a choice marked `data-on-screen` inside
 * its row's `data-screen-region`. What leaves the screen stays in the subject's ⋯ and the palette. @since 2.25
 */
export const screenSection = (groups: ScreenGroup[]) => (!groups.length ? '' : section('Buttons on screen', 'the rest stay in each ⋯ and ⌘K', screenBody(groups)))

/** Each group's buttons on screen or in the menu only, the rows of `screenSection`. @since 2.47 */
export const screenBody = (groups: ScreenGroup[]) =>
        groups.map((g) => `<div class="screen-row" data-screen-region="${esc(g.region)}"><span>${esc(g.label)}</span>${choiceRow(g.label, 'on-screen', g.on ? 'on' : 'off', [
          { value: 'on', label: 'Shown' },
          { value: 'off', label: 'Menu', means: `${g.label}: in the ⋯ and ⌘K only` },
        ])}</div>`).join('')

/** How a section of the sidebar is drawn for the viewer: open, folded to its heading, or off. @since 2.32 */
export type SectionState = 'open' | 'folded' | 'off'

/** A section the sidebar could draw: its view, its label and how it is drawn now. @since 2.32 */
export type SectionChoice = { view: string; label: string; state: SectionState }

const SECTION_LABEL: Record<SectionState, string> = { open: 'Open', folded: 'Collapsed', off: 'Off' }
const SECTION_MEANS: Record<SectionState, string | undefined> = { open: 'its rows in sight', folded: 'show only the heading and count', off: undefined }

/**
 * Each section of the sidebar open, folded or off on this screen, a choice marked `data-section-state` inside its
 * row's `data-section-view` (`LayoutEntry.folded` and `hidden`). @since 2.32
 */
export const sidebarSection = (sections: SectionChoice[]) => (!sections.length ? '' : section('Sidebar', 'its sections, on this screen', sectionsBody(sections)))

/** Each section open, folded or off, the rows of `sidebarSection`. @since 2.47 */
export const sectionsBody = (sections: SectionChoice[]) =>
        sections.map((c) => `<div class="screen-row" data-section-view="${esc(c.view)}"><span>${esc(c.label)}</span>${
          choiceRow(c.label, 'section-state', c.state, (['open', 'folded', 'off'] as const).map((st) => ({ value: st, label: SECTION_LABEL[st], means: SECTION_MEANS[st] && `${c.label}: ${SECTION_MEANS[st]}` })))}</div>`).join('')

/** Whether tips show, and the tips dismissed for good brought back. @since 2.47 */
export const tipsBody = (on: boolean, dismissed: number) =>
    choiceRow('tips', 'tips', on ? 'on' : 'off', [
      { value: 'on', label: 'On', means: 'a tip at a time where there is room, the next every few minutes' },
      { value: 'off', label: 'Off' },
    ]) +
    (dismissed ? `<div class="row"><button data-tips-again data-tip="show the tips you dismissed again">Show ${dismissed} dismissed again</button></div>` : '')

/** Whether tips show, as a section of the popover (`tipsBody`). */
export const tipsSection = (on: boolean, dismissed: number) => section('Tips', 'what the tower can do, one at a time', tipsBody(on, dismissed))

/**
 * One choice of a segmented setting: its value, the word on it, what choosing it changes, an icon before the word. A
 * choice whose word says it all has no `means`, and no tip.
 */
export type PrefChoice = { value: string | number; label: string; means?: string; icon?: string }

/** A setting of `tower.prefs`, drawn by its kind: a segmented choice, a face by name, a size in px. */
export type PrefSetting =
  | { kind: 'choice'; key: 'scheme' | 'motion' | 'contrast' | 'waits' | 'scale' | 'hints'; label?: string; choices: PrefChoice[] }
  | { kind: 'face'; key: 'ui' | 'display' | 'mono'; label: string; means: string; shipped: string; suggestions: string[] }
  | { kind: 'size'; key: 'termSize'; label: string; means: string; min: number; max: number }

export type PrefSection = { title: string; aside: string; settings: PrefSetting[] }

/** The first face of a stack of design.ts's `type`, by name: what shows when the viewer picks none. */
const shippedFace = (stack: string) => stack.split(',')[0].replace(/'/g, '')

export const PREF_SECTIONS: PrefSection[] = [
  {
    title: 'Theme', aside: 'colours of every panel',
    settings: [{ kind: 'choice', key: 'scheme', choices: SCHEME_CHOICES.map((c) => ({ value: c, label: SCHEME_LABEL[c], means: SCHEME_MEANS[c], icon: SCHEME_ICON[c] })) }],
  },
  {
    title: 'Type', aside: 'any face on this computer, by name',
    settings: [
      { kind: 'face', key: 'ui', label: 'Text', means: 'the face of every panel, list and document', shipped: shippedFace(type.ui),
        suggestions: ['system-ui', 'Inter', 'SF Pro Text', 'Helvetica Neue', 'Avenir Next', 'IBM Plex Sans', 'Verdana'] },
      { kind: 'face', key: 'display', label: 'Headings', means: 'the face of headings, signs and callsigns', shipped: shippedFace(type.display),
        suggestions: ['system-ui', 'Inter', 'Avenir Next', 'Futura', 'Helvetica Neue', 'IBM Plex Sans'] },
      { kind: 'face', key: 'mono', label: 'Code', means: 'the face of terminals and code', shipped: shippedFace(type.mono),
        suggestions: ['ui-monospace', 'SF Mono', 'Menlo', 'Monaco', 'Fira Code', 'IBM Plex Mono', 'Cascadia Code', 'Source Code Pro'] },
      { kind: 'size', key: 'termSize', label: 'Terminal', ...TERM_SIZES,
        means: 'the terminal’s font while you drive a session, in px: a bigger font gives the session fewer columns and rows. A terminal you watch shrinks to fit, up to this size' },
    ],
  },
  {
    title: 'Accessibility', aside: 'over this computer’s settings',
    settings: [
      { kind: 'choice', key: 'motion', label: 'Motion', choices: [
        { value: '', label: 'System', means: 'animations follow this computer’s reduce motion setting' },
        { value: 'reduce', label: 'Reduce', means: 'every animation runs once and moves no further: blinking lamps settle, the camera cuts' },
        { value: 'full', label: 'Full', means: 'every animation, whatever this computer’s setting' },
      ] },
      { kind: 'choice', key: 'contrast', label: 'Contrast', choices: [
        { value: '', label: 'System', means: 'contrast follows this computer’s increase contrast setting' },
        { value: 'more', label: 'More', means: 'muted text closer to ink, and stronger lines' },
      ] },
      { kind: 'choice', key: 'waits', label: 'Waits', choices: [
        { value: '', label: 'Colour', means: 'a worker waiting on you is coloured in the sidebar, its lamp blinking when it needs you' },
        { value: 'flash', label: 'Flash', means: 'a worker waiting on you flashes in the sidebar and on the skyline until you answer or dismiss it, an arrow at the sidebar’s edge points to one scrolled out of sight, and Tower 3D pulses its lamps as for one that needs you. Motion set to Reduce flashes it once' },
      ] },
      { kind: 'choice', key: 'scale', label: 'Text size', choices: PREF_CHOICES.scale.map((value) => ({ value, label: `${value}%`,
        means: `every panel’s text at ${value}% of this browser’s text size; terminals keep the Terminal size` })) },
    ],
  },
  {
    title: 'Menus', aside: 'each ⋯ and right-click',
    settings: [
      { kind: 'choice', key: 'hints', label: 'Hints', choices: [
        { value: '', label: 'Beside', means: 'what the action under the pointer or the keys does, beside the menu; on a touch screen, under each action' },
        { value: 'lines', label: 'Under each row', means: 'a line under each action saying what it does or what it is about' },
        { value: 'hide', label: 'Hidden', means: 'each action its words alone; a screen reader still reads what it does' },
      ] },
    ],
  },
]

/**
 * Whether a face is installed (or loaded by the page): text set in it measures otherwise than in each generic face
 * alone. A browser lists no installed faces, so this is how a name is checked.
 */
export function faceInstalled(name: string): boolean {
  if (GENERIC_FACES.includes(name)) return true
  const g = document.createElement('canvas').getContext('2d')!
  const width = (font: string) => ((g.font = font), g.measureText('mmmmmmmmmmlli1WQ@#').width)
  return ['monospace', 'serif', 'sans-serif'].some((base) => width(`72px ${faceFamily(name)}, ${base}`) !== width(`72px ${base}`))
}

/** The line of terminal text the terminal size draws beside it, at the size chosen. */
const TERM_SAMPLE = '<span class="prompt">~/project $</span> git status'

const settingHtml = (setting: PrefSetting, prefs: Prefs, installed: (name: string) => boolean) => {
  const label = setting.label ? `<span class="lbl">${setting.label}</span>` : ''
  if (setting.kind === 'choice') {
    return `<div class="pref">${label}${choiceHtml({ label: setting.label ?? setting.key, value: String(prefs[setting.key]), attrs: `data-pref="${setting.key}"`,
      options: setting.choices.map((c) => optionOf(c, { pref: setting.key, 'pref-value': String(c.value) })) })}</div>`
  }
  if (setting.kind === 'size') {
    return `<label class="pref">${label}<span class="size"><input type="number" id="${domId('pref', setting.key)}" data-pref="${setting.key}" min="${setting.min}" max="${setting.max}" step="1"
      value="${prefs[setting.key]}" data-tip="${esc(setting.means)}"> px</span></label><div class="term-preview" data-term-preview aria-hidden="true"
      style="font-size: ${prefs[setting.key]}px">${TERM_SAMPLE}</div>`
  }
  const picked = prefs[setting.key]
  const missing = picked && !installed(picked) ? `<small class="missing">not on this computer: ${esc(setting.shipped)} shows</small>` : ''
  const labelId = domId('pref/label', setting.key)
  const face = comboboxHtml({ place: 'pref', name: setting.key, labelledby: labelId, value: picked || null, placeholder: setting.shipped, empty: 'No suggested face matches: Enter takes the name typed', custom: true,
    options: setting.suggestions.filter(installed).map((f) => ({ value: f, label: f })) })
  return `<div class="pref"><span class="lbl" id="${labelId}">${setting.label}</span><span class="face" data-pref="${setting.key}"
    data-tip="${esc(`${setting.means}: pick a face, or type its name and press Enter; empty, then Enter, for ${setting.shipped}`)}">${face}</span></div>${missing}`
}

/** The settings of `tower.prefs` named by `keys`, in `PREF_SECTIONS`' order, as one body; `installed` as `prefSections`'. @since 2.47 */
export const prefsBody = (keys: readonly PrefSetting['key'][], prefs: Prefs, installed: (name: string) => boolean) =>
  PREF_SECTIONS.flatMap((s) => s.settings)
    .filter((setting) => keys.includes(setting.key))
    .map((setting) => settingHtml(setting, prefs, installed))
    .join('')

/** The viewer's appearance, a section each of `PREF_SECTIONS`; `installed` says whether a face is on this computer (`faceInstalled`). */
export const prefSections = (prefs: Prefs, installed: (name: string) => boolean) =>
  PREF_SECTIONS.map((s) => section(s.title, s.aside, s.settings.map((setting) => settingHtml(setting, prefs, installed)).join('')))

/** A choice of `tower.prefs`' `key` as `set` takes it: a number for a numeric pref. */
const chosenPref = (key: keyof Prefs, value: string): Partial<Prefs> => ({ [key]: typeof PREFS_DEFAULT[key] === 'number' ? Number(value) : value })

/** What `wirePrefs` hands `set` for the terminal size's field: a size kept within its range. */
const sizeValue = (input: HTMLInputElement): Partial<Prefs> =>
  ({ termSize: Math.min(TERM_SIZES.max, Math.max(TERM_SIZES.min, Math.round(input.valueAsNumber || PREFS_DEFAULT.termSize))) })

/**
 * Runs `write`, which draws the settings into `el` (`morphPanel`), and keeps the text and caret of the pref field the
 * viewer is typing in, whatever the html now says of its pref: another window changing the same pref doesn't take what
 * they typed. Leaving the field changed sets the pref to their text (`wirePrefs`), the latest change winning; leaving it
 * as it was shows the pref as drawn. A number field has no caret to keep. @since 2.19
 */
export function keepingTyped(el: HTMLElement, write: () => void) {
  const field = el.ownerDocument.activeElement
  if (!(field instanceof HTMLInputElement && field.matches('input[data-pref], [data-pref] tower-combobox input') && el.contains(field))) return write()
  const { value, selectionStart, selectionEnd, selectionDirection } = field
  write()
  if (field.value === value) return
  field.value = value
  if (selectionStart !== null) field.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
}

/**
 * Every setting `prefSections` draws in `el`: a choice on its `valuechange`, a face on its combobox's `valuechange` as
 * Enter or a pick chooses, never as its box is emptied (Enter on the empty box is the shipped face), a field once its text differs from what it held when it
 * took focus or last set its pref, on Enter, on leaving it and on `change` (a size's steppers). The field keeps that
 * text itself: a browser's own `change` can miss it, as WebKit's does once `keepingTyped` has put the text back. A field
 * left by pressing on another control in `el` changes as that press ends, with the control's own choice: setting it at
 * once would redraw the popover under the pointer, and the press would land on nothing. A field that sets its pref shows
 * what it set, a size kept within its range, a face trimmed. A field left as it was when it took focus or last set its
 * pref shows its pref as drawn since, which another window may have changed meanwhile (`keepingTyped`); one whose pref no
 * draw has brought since keeps its text, as while a framed page's change makes its way to the tower and back. The
 * terminal size's preview draws at the size typed as it is typed, kept within its range.
 */
export function wirePrefs(el: HTMLElement, set: (patch: Partial<Prefs>) => void) {
  let pressing = false
  let held: Partial<Prefs> = {}
  const settled = new WeakMap<HTMLInputElement, { value: string; drawn: string }>()
  const fieldOf = (e: Event) => (e.target as Element).closest<HTMLInputElement>('input[data-pref]')
  const settle = (field: HTMLInputElement) => settled.set(field, { value: field.value, drawn: field.defaultValue })
  const release = () => {
    const patch = held
    held = {}
    if (Object.keys(patch).length) set(patch)
  }
  const commit = (field: HTMLInputElement) => {
    if (field.value === settled.get(field)?.value) return
    const value = sizeValue(field)
    held = { ...held, ...value }
    field.value = String(Object.values(value)[0])
    settle(field)
    if (!pressing) release()
  }
  el.addEventListener('focusin', (e) => {
    const field = fieldOf(e)
    if (field) settle(field)
  })
  el.addEventListener('focusout', (e) => {
    const field = fieldOf(e)
    if (!field) return
    commit(field)
    const was = settled.get(field)!
    if (field.value === was.value && field.defaultValue !== was.drawn) field.value = field.defaultValue
  })
  el.addEventListener('keydown', (e) => {
    const field = fieldOf(e)
    if (field && e.key === 'Enter' && !e.isComposing) commit(field)
  })
  el.addEventListener('change', (e) => {
    const field = fieldOf(e)
    if (field) commit(field)
  })
  el.addEventListener('input', (e) => {
    const field = fieldOf(e)
    const preview = field?.type === 'number' && field.closest('.pref')?.nextElementSibling
    if (preview instanceof HTMLElement && preview.matches('[data-term-preview]')) preview.style.fontSize = `${sizeValue(field!).termSize}px`
  })
  el.addEventListener('pointerdown', () => (pressing = true))
  el.ownerDocument.addEventListener('pointerup', () => pressing && ((pressing = false), setTimeout(release)))
  el.addEventListener('valuechange', (e) => {
    const { value } = (e as CustomEvent<{ value: string | null }>).detail
    const control = (e.target as Element).closest<HTMLElement>('tower-choice[data-pref]')
    if (control && value !== null) return (held = { ...held, ...chosenPref(control.dataset.pref as keyof Prefs, value) }), release()
    const face = (e.target as Element).closest<HTMLElement>('tower-combobox')?.closest<HTMLElement>('[data-pref]')
    if (face) (held = { ...held, [face.dataset.pref as keyof Prefs]: (value ?? '').trim() }), release()
  })
}

/** The popover's content: the sections a renderer offers, in order. */
export const settingsHtml = (sections: string[]) => `<div class="settings"><h2>Settings</h2>${sections.join('')}</div>`

/** The popover's look, under `.settings-pop` (the popover element) and `.settings` (its content). `height: auto` over the UA's `fit-content`, which WebKit stretches to the `max-height`. */
export const settingsCss = `
.settings-pop { position: fixed; inset: auto; margin: 0; padding: 0; white-space: normal; text-align: left; width: min(21.5rem, calc(100vw - 16px)); height: auto; max-height: calc(100vh - 16px); overflow: auto;
  border: 1px solid var(--line); border-radius: var(--radius-card); background: var(--panel); color: var(--ink); box-shadow: var(--shadow-pop); }
.settings { font: var(--fs-m)/1.45 var(--ui); }
.settings h2 { margin: 0; padding: var(--sp-l) var(--sp-xl) var(--sp-m); font: var(--label-weight) var(--fs-m)/1 var(--display); letter-spacing: var(--label-tracking); text-transform: var(--label-case); }
.settings section { display: grid; gap: var(--sp-m); padding: var(--sp-l) var(--sp-xl); border-top: 1px solid var(--line); }
.settings h3 { display: flex; align-items: baseline; gap: var(--sp-m); margin: 0; }
.settings h3 small { font: 400 var(--fs-xs)/1 var(--ui); letter-spacing: 0; text-transform: none; color: var(--faint); }
.settings .now { margin: 0; color: var(--muted); font-size: var(--fs-s); }
.settings .now b { color: var(--ink); } .settings .now.denied b { color: var(--broken-text); }
.settings .row { display: flex; flex-wrap: wrap; gap: var(--sp-s); }
.settings .screen-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--sp-m); font-size: var(--fs-s); }
.settings .row button { display: inline-flex; align-items: center; gap: var(--sp-xs); padding: var(--sp-xs) var(--sp-l); font-size: var(--fs-s); }
/* For \`choice\`, deprecated until 3.0: the sections draw a <tower-choice>. */
.settings .seg { display: flex; gap: var(--sp-2xs); padding: var(--sp-2xs); border-radius: var(--radius-control); background: var(--sunk); }
.settings .seg button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-xs); padding: var(--sp-xs) var(--sp-s); border: 0; border-radius: var(--radius-control);
  background: none; color: var(--muted); font: 700 var(--fs-s)/1.3 var(--ui); cursor: pointer; }
.settings .seg button:hover { color: var(--ink); }
.settings .seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 2px #0003; }
.settings svg { width: 12px; height: 12px; flex: none; }
.settings tower-choice { display: flex; }
.settings .pref { display: grid; grid-template-columns: 4.75rem minmax(0, 1fr); align-items: center; gap: var(--sp-m); }
.settings .pref:not(:has(.lbl)) { grid-template-columns: minmax(0, 1fr); }
.settings .pref .lbl { color: var(--muted); font-size: var(--fs-s); }
.settings .pref input:not(tower-combobox input) { width: 100%; min-width: 0; font: var(--fs-m)/1.3 var(--ui); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line-strong);
  border-radius: var(--radius-control); padding: var(--sp-xs) var(--sp-m); }
.settings .pref input:not(tower-combobox input):focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
.settings .pref input:not(tower-combobox input)::placeholder { color: var(--faint); font-style: italic; }
.settings .pref tower-combobox { font: var(--fs-m)/1.3 var(--ui); }
.settings .pref tower-combobox :is(input, [data-slot=combobox-trigger]) { --ui-spacing: var(--sp-2xs); }
.settings .pref tower-combobox input::placeholder { font-style: italic; }
.settings .pref [data-pref=display] input { font-family: var(--display); } .settings .pref [data-pref=mono] input { font-family: var(--mono); }
.settings .pref .size { display: flex; align-items: center; gap: var(--sp-s); color: var(--muted); font-size: var(--fs-s); }
.settings .pref .size input { width: 4rem; font-variant-numeric: tabular-nums; }
.settings .term-preview { margin: calc(-1 * var(--sp-xs)) 0 0 calc(4.75rem + var(--sp-m)); padding: var(--sp-xs) var(--sp-m); overflow: hidden; border-radius: var(--radius-control);
  background: var(--enamel); color: var(--term-fg); font-family: var(--mono); line-height: 1.3; white-space: pre; text-overflow: ellipsis; }
.settings .term-preview .prompt { color: var(--ansi-green); }
.settings .missing { margin: calc(-1 * var(--sp-xs)) 0 0 calc(4.75rem + var(--sp-m)); color: var(--broken-text); font-size: var(--fs-xs); }
`
