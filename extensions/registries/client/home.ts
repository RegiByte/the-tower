import '/lib-ui/dialog.js'
import '/lib-ui/menu.js'
import '/lib-ui/tabs.js'
import type { Board } from '/lib/board.js'
import { menuHtml, tabsHtml } from '/lib/elements.js'
import { fenceText, markdownCss, markdownHtml } from '/lib/markdown.js'
import { morph } from '/lib/morph.js'
import { settingWrite } from '/lib/settings.js'
import { type Mount, ICON, copyTelling, pressing, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { catalogsNow, onCatalogs, syncCatalogs } from './catalogs.ts'
import { iconOf, MARK_CSS } from './marks.ts'
import {
  type Ask,
  type Entry,
  type ExtensionView,
  type Mark,
  type Part,
  type Placed,
  type Press,
  type Row,
  type Step,
  type Tab,
  type Verdict,
  HEALTH,
  MARKS,
  TABS,
  agoWords,
  badKey,
  earlierOf,
  defaultFocus,
  entryKey,
  healthOf,
  newestOf,
  normalUrl,
  partOf,
  npmOf,
  placeOf,
  placedAt,
  pressesOf,
  realOf,
  stopOf,
  updateStopped,
  rowsOf,
  sourceKey,
  verdictOn,
  versionWords,
} from './model.ts'

/**
 * `registries/home`: the Extensions view's main pane, at `args` `[focus, tab]`. An extension's focus is its id, or
 * `<source key>:<folder>` for one a source offers; `src:<key>` a source's pane; `add` the form adding a source. An
 * extension's pane is its head (title, version, its source as a link with a copy button, the state's one primary
 * press, ⋯ for the rest, and the lines saying where it stands) over its tabs: README first, Review, Contributions and
 * Versions, the tab row pinned while the pane scrolls. Every press is a registries verb or a config write.
 */

const ID = 'registries/home'

/** The registry the empty state offers. */
const COMMONS = 'https://github.com/RegiByte/tower-commons'

const TAB_LABEL: Record<Tab, string> = { readme: 'README', review: 'Review', contributions: 'Contributions', versions: 'Versions' }

const STYLE = `:where([data-view="${ID}"]) {
  display: flex; min-height: 0; height: 100%; font: var(--fs-l)/1.5 var(--ui); color: var(--ink);
  & .xh-frame { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow: auto; background: var(--panel);
    border: var(--fit-hair) solid var(--line); border-radius: var(--fit-outer); }
  & .xh-head { display: flex; align-items: flex-start; gap: var(--sp-l); padding: var(--sp-l) var(--sp-l) var(--sp-s) var(--sp-xl); }
  & .xh-who { flex: 1; min-width: 0; }
  & .xh-who h2 { margin: 0; display: flex; align-items: baseline; gap: var(--sp-m); min-width: 0; font: var(--display-weight) var(--fs-xl)/1.25 var(--display); }
  & .xh-title { min-width: 0; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  & .xh-ver { flex: none; font: 400 var(--fs-m)/1 var(--ui); color: var(--muted); font-variant-numeric: tabular-nums; }
  & .xh-from { margin: var(--sp-2xs) 0 0; display: flex; align-items: center; gap: var(--sp-xs); min-width: 0; color: var(--muted); font-size: var(--fs-m); }
  & .xh-from a { display: inline-flex; align-items: center; gap: 4px; min-width: 0; color: var(--accent); text-decoration: none; }
  & .xh-from a span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .xh-from a:hover { text-decoration: underline; }
  & .xh-from .icon { width: 13px; height: 13px; flex: none; }
  & .xh-acts { display: flex; align-items: center; gap: var(--sp-s); flex: none; max-width: 70%; flex-wrap: wrap; justify-content: flex-end; }
  & .xh-acts button.xh-beside { min-height: 30px; padding: 0 var(--sp-m); border-radius: var(--radius-control); font: 600 var(--fs-m)/1.2 var(--ui); color: var(--ink); overflow-wrap: anywhere; }
  & .xh-acts button.xh-beside:hover { background: var(--hover); }
  & .xh-acts button.primary { min-height: 30px; padding: 0 var(--sp-l); font: 600 var(--fs-m)/1 var(--ui); white-space: nowrap; }
  & .xh-body { padding: 0 var(--sp-xl) var(--sp-xl); }
  & .xh-desc { margin: 0 0 var(--sp-m); max-width: 72ch; overflow-wrap: anywhere; }
  & .xh-lines { display: grid; gap: var(--sp-xs); margin: 0 0 var(--sp-m); max-width: 90ch; font-size: var(--fs-m); }
  & .xh-lines:empty { display: none; }
  & .xh-line { display: flex; align-items: flex-start; gap: var(--sp-s); }
  & .xh-line > .icon, & .xh-line > .lamp { flex: none; margin-top: 3px; }
  & .xh-line .icon { width: 16px; height: 16px; color: var(--muted); }
  & .xh-line.ok > .icon { color: var(--ready-text); }
  & .xh-line.bad > .icon { color: var(--needs-text); }
  & .xh-line.warn > .icon { color: var(--working-text); }
  & .xh-line p { margin: 0; flex: 1; min-width: 0; overflow-wrap: anywhere; }
  & .xh-ask { padding: var(--sp-m) var(--sp-l); border: 1px solid color-mix(in oklab, var(--needs) 55%, var(--line)); border-radius: var(--radius-card);
    background: color-mix(in oklab, var(--needs) 11%, var(--panel)); }
  & .xh-link { color: var(--accent); text-decoration: none; background: none; border: 0; padding: 0; font: inherit; cursor: pointer; }
  & .xh-link:hover { text-decoration: underline; }
  & code { font: var(--fs-s)/1 var(--mono); color: var(--ink); overflow-wrap: anywhere; }
  & tower-tabs { display: block; }
  & tower-tabs ui-tabs-list { position: sticky; top: 0; z-index: 1; background: var(--panel); }
  & .xh-panel { padding: var(--sp-l) 0 0; max-width: 90ch; font-size: var(--fs-m); }
  & .xh-panel h3 { margin: var(--sp-l) 0 var(--sp-xs); font: 700 var(--fs-m)/1.3 var(--ui); }
  & .xh-panel h3:first-child { margin-top: 0; }
  & .xh-panel p { margin: 0 0 var(--sp-s); }
  & .xh-panel ul { margin: 0 0 var(--sp-s); padding-left: var(--sp-xl); }
  & .xh-meta { color: var(--muted); }
  & .xh-readme { font-size: var(--fs-l); }
  & .xh-readme img { max-width: 100%; }
  & .xh-versions { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr); gap: var(--sp-xs) var(--sp-2xl); align-items: baseline; }
  & .xh-versions > div { display: contents; }
  & .xh-versions .v { font-variant-numeric: tabular-nums; font-weight: 600; }
  & .xh-contrib li { margin: 0 0 var(--sp-xs); }
  & .xh-contrib b { font-weight: 600; }
  & .xh-form { display: flex; gap: var(--sp-s); align-items: center; max-width: 72ch; margin: var(--sp-m) 0; }
  & .xh-form input { flex: 1; min-width: 0; min-height: 30px; padding: 0 var(--sp-m); border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel); color: var(--ink); font: inherit; }
  & .xh-form input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  & .xh-empty { padding: var(--sp-2xl) var(--sp-xl); max-width: 72ch; }
  & .xh-suggest { display: flex; align-items: center; gap: var(--sp-l); margin-top: var(--sp-xl); padding-top: var(--sp-l); border-top: 1px solid var(--line); }
  & .xh-suggest p { margin: 0; flex: 1; min-width: 0; }
  & .xh-suggest p span { color: var(--muted); }
  & .xh-suggest button, & .xh-form button { min-height: 30px; padding: 0 var(--sp-l); font: 600 var(--fs-m)/1 var(--ui); white-space: nowrap; }
  & .xh-fine { margin: var(--sp-l) 0 0; color: var(--muted); font-size: var(--fs-m); }
  & .xh-empty h2 { margin: 0 0 var(--sp-s); font: var(--display-weight) var(--fs-xl)/1.25 var(--display); }
  & ui-dialog-title { overflow-wrap: anywhere; }
  & .xh-dlg summary { color: var(--accent); cursor: pointer; }
  & .xh-dlg summary:hover { text-decoration: underline; }
  & .xh-dlg { overflow-wrap: anywhere; display: grid; gap: var(--sp-m); font-size: var(--fs-m); max-width: 56ch; }
  & .xh-dlg p { margin: 0; }
  & .xh-dlg ul { margin: 0; padding-left: var(--sp-xl); max-height: 40vh; overflow: auto; }
  & .xh-dlg .xh-buttons { display: flex; justify-content: flex-end; gap: var(--sp-s); flex-wrap: wrap; }
  ${MARK_CSS}
  ${markdownCss}
  & .md.xh-report :is(h1, h2, h3) { margin: var(--sp-l) 0 var(--sp-xs); font: 700 var(--fs-m)/1.3 var(--ui); }
}`

/** A README as the view holds it: being read, read, absent, or refused with the tower's words. */
type Readme = { t: 'reading' } | { t: 'read'; html: string; title?: string; missing?: string[] } | { t: 'none' } | { t: 'failed'; message: string }

/** A report as the view holds it. */
type Report = { t: 'reading' } | { t: 'read'; text: string } | { t: 'failed'; message: string }

const PROJECT_WIDE = '_tower'

type Section = 'page' | 'workers' | 'background'

/** Where each manifest key's contributions show, the word for one, and the words for the key when it names none. A key not here is listed by its name, in the background. */
const KINDS: Record<string, [Section, string, string]> = {
  client: ['page', 'code', 'Code that runs in the page'],
  views: ['page', 'a view', 'Views'],
  commands: ['page', 'a command', 'Commands'],
  themes: ['page', 'a theme', 'Themes'],
  shelf: ['page', 'a shelf page', 'Shelf pages'],
  renderers: ['page', 'a renderer', 'Renderers'],
  regions: ['page', 'a region', 'Regions'],
  settings: ['page', 'a setting', 'Settings'],
  guidance: ['workers', 'guidance', 'Guides every worker'],
  verbs: ['workers', 'a verb', 'Verbs'],
  reads: ['workers', 'a read', 'Reads'],
  skills: ['workers', 'a skill', 'Skills'],
  spawn: ['workers', 'a field at hire', 'Fields at hire'],
  runtimes: ['workers', 'a runtime', 'Runtimes'],
  answers: ['workers', 'an answer', 'Answers'],
  around: ['workers', 'runs around a verb', 'Runs around verbs'],
  server: ['background', 'code', 'Code that runs in the tower'],
  hooks: ['background', 'a hook', 'Hooks'],
  slots: ['background', 'runs on a schedule', 'Scheduled work'],
  triggers: ['background', 'a trigger', 'Triggers'],
  checks: ['background', 'a check', 'Checks'],
  folds: ['background', 'a fold', 'Folds'],
  streams: ['background', 'a stream', 'Streams'],
  facts: ['background', 'a fact', 'Facts'],
  collections: ['background', 'a collection', 'Collections'],
  items: ['background', 'an item', 'Items'],
  subjects: ['background', 'a subject', 'Subjects'],
}

export const mount: Mount = (host, ctx) => {
  const { tower, kit } = ctx
  let board = ctx.board
  const readmes = new Map<string, Readme>()
  const reports = new Map<string, Report>()
  let busy: string | undefined
  let said: { key: string; text: string } | undefined
  host.innerHTML = `<style>${viewLayer(STYLE)}</style><div class="xh-frame" data-frame></div><tower-dialog size="fit" data-owned="children"></tower-dialog>`
  const frame = host.querySelector<HTMLElement>('[data-frame]')!
  const dialog = host.querySelector<HTMLElementTagNameMap['tower-dialog']>('tower-dialog')!

  const args = () => ctx.args ?? []
  const location = () => {
    const at = kit.location?.()
    return at?.view === ID ? (at.args ?? []) : args()
  }
  const href = (focus: string, tab?: Tab) => kit.href?.({ view: ID, subject: 'board', args: tab ? [focus, tab] : [focus] }) ?? '#'
  const go = (focus: string, tab?: Tab) => kit.go({ view: ID, subject: 'board', args: tab ? [focus, tab] : [focus] })

  const partNow = () => partOf(board)
  const placedNow = (part: Part) => rowsOf(part, board.extensions, catalogsNow()).map((r) => placeOf(part, r))
  const settings = () => (board.extensions.find((e) => e.id === 'registries')?.settings ?? {}) as { reviewFloor?: string; remoteImages?: boolean }

  /** The control the viewer last pressed in the view: where focus goes back to when a dialog closes, since WebKit focuses no button on a click. */
  let pressedLast: HTMLElement | undefined
  host.addEventListener('pointerdown', (e) => {
    pressedLast = (e.target as Element).closest<HTMLElement>('button, a, tower-menu-button') ?? undefined
  })

  /**
   * Set when a press ends, until the viewer next acts: the board update the act brings can take away the control focus
   * was on (Install once installed), and focus then goes to the pane's first control rather than the page.
   */
  let refocus = false
  const acted = () => (refocus = false)
  for (const type of ['pointerdown', 'keydown'] as const) document.addEventListener(type, acted, true)
  const repairFocus = () => {
    if (!refocus || focused()) return
    const control = frame.querySelector<HTMLElement>('.xh-acts button:not([disabled]), .xh-acts tower-menu-button')
    ;(control?.shadowRoot?.querySelector<HTMLElement>('button') ?? control?.querySelector<HTMLElement>('button') ?? control)?.focus()
  }

  /** The element focus is on, inside shadow roots. */
  const focused = (): HTMLElement | undefined => {
    let at = document.activeElement
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement
    return at instanceof HTMLElement && at !== document.body ? at : undefined
  }

  /** Opens the dialog with `body` and its buttons, resolving to the value of the one pressed, or undefined once closed without one. */
  const ask = (label: string, body: string, buttons: { value: string; label: string; primary?: boolean }[]): Promise<string | undefined> =>
    new Promise((resolve) => {
      const back = focused() ?? pressedLast
      dialog.setAttribute('label', label)
      dialog.body.innerHTML = `<div class="xh-dlg">${body}<div class="xh-buttons">${buttons
        .map((b) => `<button type="button" class="${b.primary ? 'primary' : 'secondary'}" data-answer="${esc(b.value)}">${esc(b.label)}</button>`)
        .join('')}</div></div>`
      const done = (value: string | undefined) => {
        dialog.removeEventListener('openchange', closed)
        dialog.body.removeEventListener('click', pressed)
        dialog.open = false
        requestAnimationFrame(() => back?.isConnected && back.focus())
        resolve(value)
      }
      const closed = (e: Event) => e.target === dialog && !(e as CustomEvent).detail.value && done(undefined)
      const pressed = (e: Event) => {
        const value = (e.target as Element).closest<HTMLElement>('[data-answer]')?.dataset.answer
        if (value !== undefined) done(value === 'cancel' ? undefined : value)
      }
      dialog.addEventListener('openchange', closed)
      dialog.body.addEventListener('click', pressed)
      dialog.open = true
    })

  const packagesHtml = (packages: Entry['dependencies'] & {}) =>
    `<ul>${packages.packages
      .map((p) => {
        const real = p.from && realOf(p.from)
        const what = real ? ` is <code>${esc(real.name)}</code> ${esc(real.version)}${p.version !== undefined && p.version !== real.version ? ` <span class="xh-meta">(the lockfile says ${esc(p.version)})</span>` : ''}` : p.version ? ` ${esc(p.version)}` : ''
        return `<li><code>${esc(p.at)}</code>${what}${p.installScript ? ' <span class="xh-meta">(says it has an install script, which never runs)</span>' : ''}</li>`
      })
      .join('')}</ul>`

  /** The confirm an ask draws: true once the viewer accepts it, or the press it offers instead when the viewer picks that. */
  const confirmed = async (a: Ask): Promise<boolean | Press> => {
    switch (a.t) {
      case 'unreviewed': {
        const { npm, review, lines } = a
        const count = npm?.t === 'listed' ? npm.dependencies.packages.length : undefined
        const packages = npm ? `<p>It also brings ${count === undefined ? 'packages' : `${count} package${count === 1 ? '' : 's'}`} from npm, which no review reads either.</p>${npm.t === 'listed' ? `<details><summary>See them</summary>${packagesHtml(npm.dependencies)}</details>` : '<p>There are too many packages to list before a review.</p>'}` : ''
        const answer = await ask(
          `Install ${a.title} without a review?`,
          `<p><b>No one has read ${esc(a.title)}’s code.</b> Once installed, it runs with no one having checked what it does${lines.length ? ':' : '.'}</p>${
            lines.length ? `<ul>${lines.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''
          }${packages}<p>${review ? 'A review is one press away: a worker reads every file and tells you what it found, before anything runs.' : 'A worker is reading it now. You can wait for the verdict before you install it.'}</p>`,
          [
            { value: 'cancel', label: 'Cancel' },
            ...(review ? [{ value: 'review', label: 'Review it first' }] : []),
            { value: 'ok', label: 'Install without a review', primary: true },
          ],
        )
        return answer === 'review' && review ? review : answer === 'ok'
      }
      case 'packages':
        return (
          (await ask(
            `Install ${a.title}\u2019s packages?`,
            a.npm.t === 'listed'
              ? `<p>${esc(a.title)} comes with ${a.npm.dependencies.packages.length} package${a.npm.dependencies.packages.length === 1 ? '' : 's'} from npm. A review reads ${esc(a.title)}\u2019s own files, not these.</p>${packagesHtml(a.npm.dependencies)}`
              : `<p>${esc(a.title)} comes with too many packages from npm to list before a review: its <code>${esc(a.npm.file)}</code> is past ${esc(sizeWords(a.npm.limit))}. The review\u2019s summary names each one. A review reads ${esc(a.title)}\u2019s own files, not these.</p>`,
            [
              { value: 'cancel', label: 'Cancel' },
              { value: 'ok', label: a.npm.t === 'listed' ? 'Install with these packages' : 'Install with its packages', primary: true },
            ],
          )) === 'ok'
        )
      case 'concerns':
        return (
          (await ask(`Install ${a.title}?`, `<p>The reviewer raised concerns${a.said.headline ? `: ${esc(a.said.headline)}` : '.'}</p><p>Read the review before you install it.</p>`, [
            { value: 'cancel', label: 'Cancel' },
            { value: 'ok', label: 'Install', primary: true },
          ])) === 'ok'
        )
      case 'anyway':
        return (
          (await ask(
            a.running ? `Keep ${a.title} anyway?` : `Install ${a.title} anyway?`,
            `<p>It failed its review${a.said.headline ? `: ${esc(a.said.headline)}` : '.'}</p><p>${a.running ? 'It keeps running, and the tower stops asking you about it.' : 'The tower installs it despite the failed review.'}</p>`,
            [
              { value: 'cancel', label: 'Cancel' },
              { value: 'ok', label: a.running ? 'Keep it' : 'Install anyway', primary: true },
            ],
          )) === 'ok'
        )
      case 'removeSource':
        return (
          (await ask(`Remove ${a.name}?`, '<p>The tower stops checking it and no longer lists what it offers. What you installed from it stays, and you keep the versions you run.</p>', [
            { value: 'cancel', label: 'Cancel' },
            { value: 'ok', label: 'Remove', primary: true },
          ])) === 'ok'
        )
      case 'uninstall': {
        const kept = Object.keys((await tower.get('config')).extensions?.[a.id] ?? {}).filter((k) => k !== 'path' && k !== 'off')
        const picked = await ask(
          `Uninstall ${a.title}?`,
          `<p>The tower stops running it and takes it out of your config.${a.instead ? ' Turning it off keeps it, ready to turn on again.' : ''}</p>${
            kept.length ? `<p>Your settings for it go with it: ${kept.map((k) => `<code>${esc(k)}</code>`).join(', ')}.</p>` : ''
          }`,
          [{ value: 'cancel', label: 'Cancel' }, ...(a.instead ? [{ value: 'instead', label: a.instead.label }] : []), { value: 'ok', label: 'Uninstall', primary: true }],
        )
        return picked === 'instead' && a.instead ? a.instead : picked === 'ok'
      }
    }
  }

  /** Said when the config still names what an uninstall would take out: the tower's words name each key. */
  const stillNamed = async (title: string, message: string, instead: Press | undefined): Promise<Press | undefined> => {
    const picked = await ask(
      `${title} is still in use`,
      `<p>Your config still names it, so it can\u2019t be uninstalled until those keys are changed.</p><p class="xh-meta">${esc(message)}</p>`,
      [{ value: 'cancel', label: instead ? 'Cancel' : 'Close', primary: !instead }, ...(instead ? [{ value: 'instead', label: instead.label, primary: true }] : [])],
    )
    return picked === 'instead' ? instead : undefined
  }

  /** The floor reviewers are hired on: the settings', else the one the viewer picks now, written to the settings. */
  const reviewFloor = async (): Promise<string | undefined> => {
    const kept = settings().reviewFloor
    if (kept) return kept
    const floors = board.floors.map((f) => ({ value: f.id, label: f.name }))
    const picked = await ask(
      'Which floor are reviewers hired on?',
      '<p>A review hires a worker that reads the extension. Pick the floor it works on. The tower remembers it in the registries settings, where you can change it.</p>',
      [{ value: 'cancel', label: 'Cancel' }, ...floors.map((f, i) => ({ ...f, primary: i === 0 }))],
    )
    if (!picked) return undefined
    const write = settingWrite(await tower.get('config'), 'registries', 'reviewFloor', picked)
    await tower.call(write.verb as never, write.body as never)
    return picked
  }

  const runStep = async (step: Step) => {
    switch (step.t) {
      case 'own': {
        const report = `Given by the user without a review, from the Extensions view. No reviewer read this code: the user chose to install it after the tower warned that it was not reviewed and what running it can do${step.lines.length ? ': ' + step.lines.join(' ') : '.'} Dependencies, if any, are acknowledged at install.`
        const given = (await tower.call('registries/verdict' as never, { ...step.scope, verdict: 'pass', report } as never)) as { review: string }
        return tower.call(`registries/${step.verb}` as never, { ...step.input, verdict: given.review } as never)
      }
      case 'call':
        return tower.call(step.verb as never, step.input as never)
      case 'off': {
        const was = (await tower.get('config')).extensions?.[step.id]?.off
        const key = ['extensions', step.id, 'off']
        return was === undefined ? tower.call('config/add', { key, value: step.off }) : tower.call('config/set', { key, value: step.off, was })
      }
      case 'review': {
        const project = await reviewFloor()
        if (!project) throw Object.assign(new Error(''), { quiet: true })
        return tower.call('registries/review' as never, { ...step.input, project } as never)
      }
    }
  }

  /** A press: what it asks first, then its steps in order; the first refusal is said where the press is. Answers the last step's reply once every step ran. */
  const press = async (button: HTMLElement | undefined, key: string, p: Press): Promise<unknown> => {
    for (const a of p.asks ?? []) {
      const answer = await confirmed(a)
      if (answer === false) return
      if (answer !== true) return press(button, key, answer)
    }
    busy = p.id
    said = undefined
    draw()
    let reply: unknown
    const run = async () => {
      for (const step of p.steps) reply = await runStep(step)
    }
    try {
      await (button ? pressing(button, run) : run())
      return reply
    } catch (err) {
      const e = err as Error & { quiet?: boolean; code?: string }
      const uninstalling = p.asks?.find((a) => a.t === 'uninstall')
      if (e.code === 'config' && uninstalling) {
        busy = undefined
        const instead = await stillNamed(uninstalling.title, e.message, uninstalling.instead)
        if (instead) return press(undefined, key, instead)
      } else if (!e.quiet) said = { key, text: e.message }
    } finally {
      busy = undefined
      draw()
      refocus = true
    }
  }

  const sourceLink = (url: string, name: string) => {
    const web = /^https?:/.test(url)
    return `${web ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(url)}"><span>${esc(name)}</span>${ICON.remote}</a>` : `<code>${esc(url)}</code>`}<button type="button" class="icon-btn" data-copy="${esc(url)}" data-copy-what="the link to ${esc(name)}" aria-label="${esc(`Copy the link to ${name}`)}" data-tip="${esc(`Copy the link to ${name}`)}">${ICON.copy}</button>`
  }

  const line = (mark: Mark | { icon: string; tone?: string }, html: string, cls = '') =>
    `<div class="xh-line${mark.tone ? ` ${mark.tone}` : ''}${cls ? ` ${cls}` : ''}">${iconOf(mark as Mark)}<p>${html}</p></div>`

  const reviewLink = (key: string) => `<a class="xh-link" href="${esc(href(key, 'review'))}">Read the review</a>`

  const verdictWords = (v: Verdict) =>
    v.unreviewed
      ? `<b>Not reviewed</b> · ${v.verdict === 'pass' ? 'allowed' : v.verdict === 'concerns' ? 'concerns raised' : 'blocked'}`
      : v.verdict === 'pass' ? `<b>Reviewed:</b> ${v.headline ? esc(v.headline) : 'no problems found'}` : v.verdict === 'concerns' ? `<b>Concerns:</b> ${esc(v.headline ?? 'something to weigh before installing')}` : `<b>Failed review${v.headline ? ':' : ''}</b> ${esc(v.headline ?? '')}`

  const byText = (v: { by: string; at: number; runtime?: string }) => `by ${esc(v.by === 'user' ? 'you' : v.by)}${v.runtime ? ` on ${esc(v.runtime)}` : ''}, ${esc(agoWords(Date.now() - v.at))}`

  const byWords = (v: { by: string; at: number; runtime?: string }) => ` <span class="xh-meta">\u00b7 ${byText(v)}</span>`

  const reviewNow = () => `<button type="button" class="xh-link" data-press="review"${busy ? ' disabled' : ''}>Review it now</button>`

  const verdictLine = (key: string, v: Verdict) => v.unreviewed
    ? line({ icon: 'shield' }, `${verdictWords(v)}${byWords(v)}`)
    : line(MARKS[v.verdict === 'pass' ? 'pass' : v.verdict === 'concerns' ? 'concerns' : 'block'], `${verdictWords(v)}${byWords(v)} ${reviewLink(key)}`)

  const packagesLine = (entry: Entry) => {
    const npm = npmOf(entry)
    if (!npm) return ''
    return npm.t === 'listed'
      ? line({ icon: 'warn', tone: 'warn' }, `Comes with ${npm.dependencies.packages.length} package${npm.dependencies.packages.length === 1 ? '' : 's'} from npm that no review reads. <button type="button" class="xh-link" data-packages>See them</button>`)
      : line({ icon: 'warn', tone: 'warn' }, 'Comes with too many packages from npm to list before a review. The review and the install list them; the review doesn\u2019t read them.')
  }

  /** A byte count in words: `8 MiB`. */
  const sizeWords = (bytes: number) => (bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024))} MiB` : `${Math.round(bytes / 1024)} KiB`)

  const failedAct = (part: Part, id: string) => part.acts.filter((a) => a.id === id && a.state === 'ended').at(-1)

  /** The lines under an extension's head: where it stands, in the user's words. */
  const linesOf = (part: Part, p: Placed): string => {
    const { row, key } = p
    const offer = row.t === 'builtIn' ? undefined : row.offer
    const entry = offer?.entry
    const out: string[] = []
    const act = failedAct(part, row.id)
    if (act) out.push(line({ icon: 'warn', tone: 'bad' }, `${esc(act.act === 'install' ? 'Installing' : act.act === 'update' ? 'Updating' : act.act === 'adopt' ? 'Putting the registry version in place' : act.act === 'repair' ? 'Repairing' : 'Going back')} failed: ${esc(act.message ?? act.code ?? '')}`))
    if (said?.key === key) out.push(line({ icon: 'warn', tone: 'bad' }, esc(said.text)))
    if (row.t === 'installed') {
      const v = row.view
      const title = esc(row.title)
      const current = versionWords(v.ref, entry?.versions)
      switch (v.state) {
        case 'blocked': {
          const verdict = v.standing
          out.push(`<div class="xh-line bad xh-ask">${ICON.shieldX}<p><b>Failed review${verdict?.headline ? ':' : '.'}</b> ${esc(verdict?.headline ?? `${row.title} failed a review after you installed it.`)} ${reviewLink(key)}</p></div>`)
          break
        }
        case 'drifted':
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title}\u2019s files changed on disk after installation.</b> They no longer match ${esc(current)}, and it is still running the changed code. Repair puts back the original files.</p></div>`)
          break
        case 'missing':
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title}\u2019s installed folder is gone.</b> Repair writes the original files again.</p></div>`)
          break
        case 'failed': {
          const problem = row.ext?.problems.find((x) => x.level === 'error')
          const back = earlierOf(v)
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title} failed to start.</b> ${problem ? esc(problem.message) : ''} ${back ? `Go back to ${esc(versionWords(back.ref, entry?.versions))} to run the version that worked.` : 'Turn it off until its author fixes it.'}</p></div>`)
          break
        }
        case 'outdated':
          out.push(
            updateStopped(part, v)
              ? line(MARKS.stopped, `<b>The review of ${esc(v.offered!.version)} stopped:</b> the reviewer ended without a verdict. You can review the update again.`)
              : line({ icon: 'info' }, `${esc(v.offered!.version)} is out. You can review the update before you install it.`),
          )
          break
        case 'update-reviewed': {
          const verdict = entry?.verdicts?.find((x) => x.review === v.update!.review)
          out.push(line({ icon: 'info' }, `${esc(v.offered!.version)} is out.`))
          if (verdict) out.push(verdictLine(key, verdict))
          break
        }
        case 'update-blocked': {
          const verdict = v.update
          out.push(line(MARKS.updateBlocked, `<b>${esc(v.offered!.version)} failed review${verdict?.headline ? ':' : '.'}</b> ${esc(verdict?.headline ?? '')} You keep ${esc(current)}. ${reviewLink(key)}`))
          break
        }
        case 'reviewing':
          out.push(line(MARKS.reviewing, `${esc(v.offered && v.reviewing && part.reviewing.find((r) => r.review === v.reviewing!.review)?.base ? v.offered.version : current)} is being reviewed by ${esc(v.reviewing?.callsign ?? 'a worker')}.`))
          break
        case 'moved':
          out.push(line(MARKS.rewritten, `Its author moved the release ${esc(current)} to other files. You keep the files you installed.`))
          break
        case 'withdrawn':
          out.push(line(MARKS.withdrawn, `${esc(offer?.source.name ?? 'Its source')} no longer offers it. You keep the version you run.`))
          break
        case 'source-removed':
          out.push(line(MARKS.sourceRemoved, `<code>${esc(v.url)}</code> is no longer one of your sources. You keep the version you run.`))
          break
        case 'current': {
          const verdict = entry?.verdicts?.find((x) => x.review === v.standing?.review)
          if (v.standing?.unreviewed) {
            const when = ` <span class="xh-meta">· ${esc(agoWords(Date.now() - v.at))}</span>`
            out.push(line({ icon: 'shield' }, `<b>Not reviewed:</b> you installed it without a review${when} ${row.offer ? reviewNow() : ''}`))
          } else if (verdict) out.push(verdictLine(key, verdict))
          if (row.ext?.state === 'off') out.push(line(MARKS.off, 'Off: installed and turned off.'))
          break
        }
      }
      if (p.mark === 'installing' || p.mark === 'updating') out.push(line(MARKS[p.mark], `${MARKS[p.mark].label}: npm is installing its packages.`))
    }
    if (row.t === 'offered' && entry) {
      const newest = newestOf(entry)
      const verdict = verdictOn(entry, newest.content)
      if (p.mark === 'unreadable') out.push(line(MARKS.unreadable, `Its <code>extension.json</code> can\u2019t be read: ${esc(entry.invalid ?? '')}`))
      else if (p.mark === 'newer') out.push(line(MARKS.newer, `It needs a newer tower${entry.requires ? ` (API ${esc(entry.requires)} or later)` : ''}. Update the tower to use it.`))
      else if (p.mark === 'reviewing') out.push(line(MARKS.reviewing, `Being reviewed by ${esc(part.reviewing.find((r) => r.content === newest.content)?.callsign ?? 'a worker')}.`))
      else if (p.mark === 'stopped') out.push(line(MARKS.stopped, `<b>Review stopped:</b> the reviewer ended without a verdict. You can review it again.`))
      else if (p.mark === 'installing') out.push(line(MARKS.installing, 'Installing: npm is installing its packages.'))
      else if (verdict) {
        out.push(verdictLine(key, verdict))
        const later = stopOf(part, newest.content)
        if (later && later.at > verdict.at) out.push(`<p class="xh-meta">A later review stopped without a verdict; this one stands.</p>`)
        if (verdict.verdict === 'block' && verdict.lifted) out.push(line({ icon: 'info' }, 'You chose to install it despite the failed review.'))
      } else out.push(line({ icon: 'info' }, 'Not reviewed yet. A review reads it first, or you can install it without one.'))
      out.push(packagesLine(entry))
    }
    if (row.t === 'local') {
      out.push(line({ icon: 'info' }, `Installed from your own folder <code>${esc(row.ext.path ?? '')}</code>, not by a registry.`))
      if (offer) {
        const newest = newestOf(offer.entry)
        const verdict = verdictOn(offer.entry, newest.content)
        out.push(line({ icon: 'info' }, `${esc(offer.source.name)} offers ${esc(newest.version)}.`))
        if (verdict) out.push(verdictLine(entryKey(offer.source.key, offer.entry.dir), verdict))
      }
      if (row.ext.state === 'failed' || row.ext.state === 'refused') {
        const problem = row.ext.problems.find((x) => x.level === 'error')
        out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${esc(row.title)} failed to start.</b> ${esc(problem?.message ?? '')}</p></div>`)
      }
    }
    if (row.t === 'builtIn') out.push(line({ icon: 'info' }, `Ships with the tower${row.ext.state === 'off' ? '. Off: turn it on to use it.' : '.'}`))
    return out.join('')
  }

  const versionOf = (row: Row): string | undefined => {
    if (row.t === 'installed') return versionWords(row.view.ref, row.offer?.entry.versions)
    if (row.t === 'offered') return newestOf(row.offer.entry).version
    return row.ext.version || undefined
  }

  const headHtml = (part: Part, p: Placed) => {
    const { row } = p
    const offer = row.t === 'builtIn' ? undefined : row.offer
    const { primary, beside, more } = pressesOf(part, row)
    const version = versionOf(row)
    const where = row.t === 'installed' ? `installed ${agoWords(Date.now() - row.view.at)}` : row.t === 'offered' ? 'not installed' : row.t === 'local' ? 'your own folder' : 'built in'
    const from = offer ? sourceLink(offer.source.url, offer.source.name) : ''
    const menuId = `${ctx.scope}/more`
    return `<div class="xh-head"><div class="xh-who"><h2><span class="xh-title" data-tip="${esc(row.title)}">${esc(row.title)}</span>${version ? `<span class="xh-ver">${esc(version)}</span>` : ''}</h2>
      <p class="xh-from">${from}<span>${from ? '\u00b7 ' : ''}${esc(where)}</span></p></div>
      <div class="xh-acts">${beside ? `<button type="button" class="xh-beside" data-press="${esc(beside.id)}"${busy ? ' disabled' : ''}>${esc(beside.label)}</button>` : ''}${primary ? `<button type="button" class="primary" data-press="${esc(primary.id)}"${busy ? ' disabled' : ''}${primary.tip ? ` data-tip="${esc(primary.tip)}"` : ''}>${esc(primary.label)}</button>` : ''}${
        more.length ? `<tower-menu-button for="${esc(menuId)}" payload="${esc(p.key)}" label="More for ${esc(row.title)}" data-owned="children"></tower-menu-button>${menuHtml(menuId)}` : ''
      }</div></div>`
  }

  /** The README at `commit` in a source's repository, read once. */
  const readmeAt = (source: string, commit: string, dir: string): Readme => {
    const at = `${source}/${commit}?dir=${encodeURIComponent(dir)}`
    const held = readmes.get(at)
    if (held) return held
    readmes.set(at, { t: 'reading' })
    ;(tower.get(`registries/readme/${at}` as never) as Promise<{ t: 'readme'; html: string; title?: string; missing?: string[] } | { t: 'none' }>).then(
      (r) => (readmes.set(at, r.t === 'none' ? { t: 'none' } : { t: 'read', html: r.html, ...(r.title && { title: r.title }), ...(r.missing && { missing: r.missing }) }), draw()),
      (err: Error) => (readmes.set(at, { t: 'failed', message: err.message }), draw()),
    )
    return { t: 'reading' }
  }

  const reportOf = (item: string): Report => {
    const held = reports.get(item)
    if (held) return held
    reports.set(item, { t: 'reading' })
    tower.text(`collection/${PROJECT_WIDE}/registries.reports/${encodeURIComponent(item)}`).then(
      (text) => (reports.set(item, { t: 'read', text }), draw()),
      (err: Error) => (reports.set(item, { t: 'failed', message: err.message }), draw()),
    )
    return { t: 'reading' }
  }

  /** A README's html without its first heading, which the pane's head already says. */
  const withoutFirstHeading = (html: string): string => {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
    doc.body.querySelector(':is(h1, h2)')?.remove()
    return doc.body.firstElementChild!.innerHTML
  }

  const readmePanel = (p: Placed) => {
    const offer = p.row.t === 'builtIn' ? undefined : p.row.offer
    if (!offer) return `<p class="xh-meta">No source offers ${esc(p.row.title)}, so there is no README to show.</p>`
    const r = p.row.t === 'installed' ? readmeAt(offer.source.key, p.row.view.commit, p.row.view.dir) : readmeAt(offer.source.key, newestOf(offer.entry).commit, offer.entry.dir)
    switch (r.t) {
      case 'reading':
        return '<p class="xh-meta">Reading its README\u2026</p>'
      case 'none':
        return `<p class="xh-meta">${esc(p.row.title)} has no README.</p>${offer.entry.description ? `<p>${esc(offer.entry.description)}</p>` : ''}`
      case 'failed':
        return `<p class="xh-meta">Couldn\u2019t read its README: ${esc(r.message)}</p>`
      case 'read': {
        const html = r.title !== undefined && r.title.trim() === p.row.title.trim() ? withoutFirstHeading(r.html) : r.html
        return `${r.missing?.length ? line({ icon: 'warn', tone: 'warn' }, `Its README shows ${r.missing.length} image${r.missing.length === 1 ? '' : 's'} its folder doesn\u2019t hold: ${r.missing.map((m) => `<code>${esc(m)}</code>`).join(', ')}`) : ''}<div class="md xh-readme">${html}</div>`
      }
    }
  }

  const verdictsOf = (p: Placed): Verdict[] => (p.row.t === 'builtIn' ? [] : (p.row.offer?.entry.verdicts ?? []))

  const reviewPanel = (part: Part, p: Placed) => {
    const verdicts = verdictsOf(p)
    const content = p.row.t === 'installed' ? p.row.view.content : p.row.t === 'offered' ? newestOf(p.row.offer.entry).content : undefined
    const live = part.reviewing.find((r) => r.content === content || (p.row.t === 'installed' && p.row.view.offered?.content === r.content))
    const head = live ? line(MARKS.reviewing, `${esc(live.callsign)} is reading it now. Its verdict shows here once given.`) : p.mark === 'stopped' ? '<p class="xh-meta">No verdict was given. Review it again: a new reviewer reads it from the start.</p>' : ''
    if (!verdicts.length) return `${head}${live || p.mark === 'stopped' ? '' : `<p class="xh-meta">${p.row.t === 'builtIn' ? 'It ships with the tower, so no registry review reads it.' : 'Not reviewed yet. A review hires a worker that reads every file, and says what it found before you install it.'}</p>`}`
    const [newest, ...past] = verdicts
    const earlier = past.length ? `<h3>Earlier reviews</h3><ul>${past.map((v) => `<li>${verdictWords(v)}${byWords(v)}</li>`).join('')}</ul>` : ''
    if (newest?.unreviewed && p.row.t === 'installed' && newest.review === p.row.view.standing?.review) {
      const action = p.row.view.state === 'current' ? reviewNow() : ''
      return `${head}<h3>${ICON.shield} Not reviewed</h3><p>No reviewer has read ${esc(p.row.title)}. You installed it without a review, ${esc(agoWords(Date.now() - p.row.view.at))}, after the tower warned you that its code was not checked.</p><p>A review hires a worker that reads every file and says what it found. If it finds a problem, ${esc(p.row.title)} moves to Needs you. ${action}</p>${earlier}`
    }
    const r = reportOf(newest!.report)
    const body = r.t === 'read' ? `<div class="md xh-report">${markdownHtml(r.text)}</div>` : r.t === 'failed' ? `<p class="xh-meta">Couldn\u2019t read the report: ${esc(r.message)}</p>` : '<p class="xh-meta">Reading the report\u2026</p>'
    return `${head}<h3>${verdictWords(newest!)}</h3><p class="xh-meta">${byText(newest!)}${newest!.content !== content ? ' \u00b7 on another version than this one' : ''}</p>${body}${earlier}`
  }

  const contributionsPanel = (p: Placed) => {
    const ext: ExtensionView | undefined = p.row.t === 'offered' ? undefined : p.row.ext
    if (ext) {
      const page = [
        ...ext.views.map((v) => `<li><b>${esc(v.words.label)}</b>${v.words.hint ? ` <span class="xh-meta">${esc(v.words.hint)}</span>` : ''}</li>`),
        ...ext.commands.map((c) => `<li><b>${esc(c.words.label)}</b>${c.words.hint ? ` <span class="xh-meta">${esc(c.words.hint)}</span>` : ''}${c.keys?.length ? ` <kbd>${esc(c.keys.join(', '))}</kbd>` : ''}</li>`),
        ...(ext.offeredSettings ?? []).map((s) => `<li><b>${esc(s.title ?? s.key)}</b> <span class="xh-meta">a setting</span></li>`),
      ]
      const workers = [...ext.verbs.map((v) => `<li><code>${esc(v.name)}</code>${v.description ? ` <span class="xh-meta">${esc(v.description)}</span>` : ''}</li>`), ...ext.reads.map((r) => `<li><code>${esc(r.path)}</code></li>`)]
      const background = ext.slots.map((s) => `<li><b>${esc(s.name)}</b> <span class="xh-meta">runs on a schedule</span></li>`)
      const problems = ext.problems.filter((x) => x.level !== 'info')
      const section = (title: string, items: string[]) => (items.length ? `<h3>${title}</h3><ul class="xh-contrib">${items.join('')}</ul>` : '')
      const offPage = page.length ? '' : '<p class="xh-meta">Nothing on the page: it works through your workers.</p>'
      return `${offPage}${section('On the page', page)}${section('For your workers', workers)}${section('In the background', background)}${
        problems.length ? `<h3>Problems</h3><ul>${problems.map((x) => `<li>${esc(x.message)}</li>`).join('')}</ul>` : ''
      }`
    }
    const entry = (p.row as Extract<Row, { t: 'offered' }>).offer.entry
    if (!entry.contributes) return `<p class="xh-meta">Its manifest can\u2019t be read, so what it adds isn\u2019t known.</p>`
    const items = (where: Section) =>
      Object.entries(entry.contributes!).flatMap(([key, names]) => {
        const kind = KINDS[key] ?? (['background', key, key] as const)
        if (kind[0] !== where) return []
        return names.length ? names.map((n) => `<li><b>${esc(n)}</b> <span class="xh-meta">${esc(kind[1])}</span></li>`) : [`<li><b>${esc(kind[2])}</b></li>`]
      })
    const page = items('page')
    const section = (title: string, list: string[]) => (list.length ? `<h3>${title}</h3><ul class="xh-contrib">${list.join('')}</ul>` : '')
    return `${page.length ? '' : '<p class="xh-meta">Nothing on the page: it works through your workers.</p>'}${section('On the page', page)}${section('For your workers', items('workers'))}${section('In the background', items('background'))}<p class="xh-meta">Where its code runs: ${esc(entry.touches.join(', ') || 'nowhere')}.</p>`
  }

  const versionsPanel = (p: Placed) => {
    const entry = p.row.t === 'builtIn' ? undefined : p.row.offer?.entry
    if (!entry) return `<p class="xh-meta">No source offers other versions of ${esc(p.row.title)}.</p>`
    const installed = p.row.t === 'installed' ? p.row.view.content : undefined
    return `<div class="xh-versions">${entry.versions
      .map((v) => {
        const verdict = p.row.t === 'installed' && v.content === installed ? p.row.view.standing : verdictOn(entry, v.content)
        const what = [v.content === installed ? 'installed' : '', verdict && !verdict.unreviewed ? (verdict.verdict === 'pass' ? 'reviewed' : verdict.verdict === 'concerns' ? 'reviewed, with concerns' : 'failed review') : 'not reviewed'].filter(Boolean).join(' \u00b7 ')
        return `<div><span class="v">${esc(v.version)}</span><span class="xh-meta">${esc(what)}</span><span class="xh-meta">${v.moved ? 'release rewritten' : ''}</span></div>`
      })
      .join('')}</div>`
  }

  const panelOf = (part: Part, p: Placed, tab: Tab) => {
    switch (tab) {
      case 'readme':
        return readmePanel(p)
      case 'review':
        return reviewPanel(part, p)
      case 'contributions':
        return contributionsPanel(p)
      case 'versions':
        return versionsPanel(p)
    }
  }

  const descriptionOf = (row: Row) => (row.t === 'builtIn' ? undefined : row.offer?.entry.description)

  const extensionPane = (part: Part, p: Placed, tab: Tab) =>
    `${headHtml(part, p)}<div class="xh-body">${descriptionOf(p.row) ? `<p class="xh-desc">${esc(descriptionOf(p.row))}</p>` : ''}<div class="xh-lines">${linesOf(part, p)}</div>${tabsHtml(
      `${ctx.scope}/tabs`,
      `${p.row.title}`,
      TABS.map((t) => ({ value: t, label: TAB_LABEL[t] })),
      tab,
    )}</div>`

  const HEALTH_WORDS: Record<keyof typeof HEALTH, (s: Part['sources'][number]) => string> = {
    auth: () => 'It asked for a password or a key the tower can\u2019t give. Check that your SSH agent holds the key, or name a credential helper in the registries settings, then check again.',
    unreachable: (s) => `The last check couldn\u2019t reach it${s.health?.message ? `: ${esc(s.health.message)}` : ''}. Check your network, then check again.`,
    notFound: (s) => `Nothing answers at <code>${esc(s.url)}</code>: it may have moved or been deleted.`,
    checking: () => 'Reading what it offers now.',
    moved: () => 'A release moved while the last check read it, so what it offers wasn\u2019t read. Check it again.',
    unchecked: () => 'Not checked yet. Check it to see what it offers.',
    cleared: () => 'What it offered was cleared from the tower\u2019s cache. Check it again to read it.',
    invalid: () => '',
  }

  const sourcePane = (part: Part, key: string) => {
    const source = part.sources.find((s) => s.key === key)
    if (!source) return `<div class="xh-empty"><h2>That source is gone</h2><p>It is no longer one of your sources.</p></div>`
    const catalog = catalogsNow().get(key)
    const health = healthOf(source, catalog)
    const offered = catalog?.t === 'read' ? catalog.catalog.entries.length : undefined
    const menuId = `${ctx.scope}/more`
    const check = health && health !== 'checking' ? `<button type="button" class="primary" data-source-check="${esc(source.url)}"${busy ? ' disabled' : ''}>${health === 'unchecked' ? 'Check now' : 'Check again'}</button>` : ''
    const status = health
      ? line(HEALTH[health], `<b>${esc(HEALTH[health].label)}.</b> ${HEALTH_WORDS[health](source)}`)
      : line({ icon: 'info' }, `Follows ${source.follow === 'tags' ? 'its version tags' : `the branch ${esc(source.follow.branch)}, each commit unreleased`}; checked ${esc(agoWords(Date.now() - source.checkedAt!))}${offered !== undefined ? `; offers ${offered} extension${offered === 1 ? '' : 's'}` : ''}.`)
    return `<div class="xh-head"><div class="xh-who"><h2><span class="xh-title">${esc(source.name)}</span></h2><p class="xh-from">${sourceLink(source.url, source.name)}</p></div>
      <div class="xh-acts">${check}<tower-menu-button for="${esc(menuId)}" payload="${esc(sourceKey(key))}" label="More for ${esc(source.name)}" data-owned="children"></tower-menu-button>${menuHtml(menuId)}</div></div>
      <div class="xh-body"><div class="xh-lines">${status}${said?.key === sourceKey(key) ? line({ icon: 'warn', tone: 'bad' }, esc(said.text)) : ''}</div></div>`
  }

  /** A source whose address git can't be handed: what is wrong with it, and Remove. */
  const badPane = (part: Part, key: string) => {
    const bad = part.invalid.find((_, i) => badKey(i) === key)
    if (!bad) return `<div class="xh-empty"><h2>That source is gone</h2><p>It is no longer one of your sources.</p></div>`
    return `<div class="xh-head"><div class="xh-who"><h2><span class="xh-title" data-tip="${esc(bad.url)}">${esc(bad.url)}</span></h2></div>
      <div class="xh-acts"><button type="button" class="primary" data-remove-bad${busy ? ' disabled' : ''}>Remove\u2026</button></div></div>
      <div class="xh-body"><div class="xh-lines">${line(HEALTH.invalid, `<b>${esc(HEALTH.invalid.label)}.</b> ${esc(bad.problem.replace(/^unsupported: /, ''))}. Remove it, then add the source again.`)}${
        said?.key === key ? line({ icon: 'warn', tone: 'bad' }, esc(said.text)) : ''
      }</div></div>`
  }

  /** Removing a source, asked first. */
  const removeSource = (url: string, name: string): Press => ({ id: 'remove', label: 'Remove\u2026', steps: [{ t: 'call', verb: 'registries/remove', input: { url } }], asks: [{ t: 'removeSource', name }] })

  const addPane = (part: Part) => {
    const commons = part.sources.some((s) => normalUrl(s.url) === normalUrl(COMMONS))
    const installed = board.extensions.filter((e) => !e.bundled).length
    const builtIn = board.extensions.length - installed
    return `<div class="xh-empty"><h2>${part.sources.length ? 'Add a source' : 'Add a source to find extensions'}</h2>
      <p>A source is a git repo of extensions you trust. A worker can review each version before you install it.</p>
      <form class="xh-form" data-add><input name="url" type="text" required placeholder="https://github.com/owner/repo" aria-label="The source\u2019s git URL" autocomplete="off" spellcheck="false"><button type="submit" class="primary" data-add-source${busy ? ' disabled' : ''}>Add source</button></form>
      ${said?.key === 'add' ? line({ icon: 'warn', tone: 'bad' }, esc(said.text)) : ''}
      ${commons ? '' : `<div class="xh-suggest"><p>tower-commons <span>\u00b7 the tower\u2019s own extensions: themes, a grid of workers, narration, roles and more</span></p><button type="button" class="secondary" data-add-commons${busy ? ' disabled' : ''}>Add tower-commons</button></div>`}
      ${part.sources.length ? '' : `<p class="xh-fine">The ${installed ? `${installed} extension${installed === 1 ? '' : 's'} you installed and the ` : ''}${builtIn} built in keep running as they are.</p>`}</div>`
  }

  const placedOf = (part: Part, key: string | undefined): Placed | undefined => {
    const placed = placedNow(part)
    const focus = key ?? defaultFocus(part, placed)
    return focus === undefined ? undefined : placedAt(placed, focus)
  }

  const tabOf = (value: string | undefined): Tab => (TABS as readonly string[]).includes(value ?? '') ? (value as Tab) : 'readme'

  const draw = () => {
    const part = partNow()
    if (!part) return morph(frame, '<div class="xh-empty"><h2>Registries isn\u2019t running</h2><p>Turn registries on to see what your sources offer.</p></div>')
    const [focus, tabArg] = location()
    if (focus === 'add') return morph(frame, addPane(part))
    if (focus?.startsWith('src:')) return morph(frame, sourcePane(part, focus.slice('src:'.length)))
    if (focus?.startsWith('bad:')) return morph(frame, badPane(part, focus))
    const p = placedOf(part, focus)
    if (!p) return morph(frame, focus === undefined ? addPane(part) : `<div class="xh-empty"><h2>Nothing here</h2><p>No extension is at <code>${esc(focus)}</code> now. Pick one in the column.</p></div>`)
    const tab = tabOf(tabArg)
    morph(frame, extensionPane(part, p, tab))
    const tabs = frame.querySelector<HTMLElementTagNameMap['tower-tabs']>('tower-tabs')
    if (tabs) morph(tabs.panel(tab), `<div class="xh-panel">${panelOf(part, p, tab)}</div>`)
    repairFocus()
  }

  const current = (): { part: Part; placed?: Placed; focus?: string } | undefined => {
    const part = partNow()
    if (!part) return undefined
    const [focus] = location()
    return { part, placed: placedOf(part, focus), ...(focus !== undefined && { focus }) }
  }

  host.addEventListener('valuechange', (e) => {
    const tabs = e.target as Element
    if (tabs.tagName !== 'TOWER-TABS') return
    const at = current()
    if (at?.placed) go(at.placed.key, (e as CustomEvent).detail.value as Tab)
  })
  host.addEventListener('payloadchange', (e) => {
    const menu = e.target as HTMLElementTagNameMap['tower-menu']
    const at = current()
    if (!at) return
    if (at.focus?.startsWith('src:')) {
      const source = at.part.sources.find((s) => sourceKey(s.key) === at.focus)
      menu.items = source ? [{ value: 'check', label: 'Check again' }, { value: 'remove', label: 'Remove this source\u2026' }] : []
      return
    }
    menu.items = at.placed ? pressesOf(at.part, at.placed.row).more.map((p) => ({ value: p.id, label: p.label, ...(p.tip && { hint: p.tip }) })) : []
  })
  host.addEventListener('action', (e) => {
    const value = (e as CustomEvent).detail.value as string
    const at = current()
    if (!at) return
    if (at.focus?.startsWith('src:')) {
      const source = at.part.sources.find((s) => sourceKey(s.key) === at.focus)
      if (!source) return
      if (value === 'check') return void press(undefined, at.focus, { id: 'check', label: 'Check again', steps: [{ t: 'call', verb: 'registries/check', input: { url: source.url } }] })
      return void press(undefined, at.focus, removeSource(source.url, source.name)).then(() => partNow()?.sources.some((s) => s.key === source.key) || go('add'))
    }
    const p = at.placed && pressesOf(at.part, at.placed.row).more.find((x) => x.id === value)
    if (p) void press(undefined, at.placed!.key, p)
  })
  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const code = target.closest<HTMLElement>('[data-copy-code]')
    if (code) return void copyTelling(fenceText(code), 'the code', (s) => kit.toast(s))
    const copy = target.closest<HTMLElement>('[data-copy]')
    if (copy) return void copyTelling(copy.dataset.copy!, copy.dataset.copyWhat!, (s) => kit.toast(s))
    const at = current()
    if (!at) return
    const pressed = target.closest<HTMLElement>('[data-press]')
    if (pressed && at.placed) {
      const { primary, beside, more } = pressesOf(at.part, at.placed.row)
      const p = [primary, beside, ...more].find((action) => action?.id === pressed.dataset.press)
      if (p) void press(pressed, at.placed.key, p)
      return
    }
    if (target.closest('[data-packages]') && at.placed && at.placed.row.t !== 'builtIn') {
      const entry = at.placed.row.offer?.entry
      if (entry?.dependencies) void ask(`${at.placed.row.title}\u2019s packages`, `<p>npm installs these with it. A review reads ${esc(at.placed.row.title)}\u2019s own files, not these.</p>${packagesHtml(entry.dependencies)}`, [{ value: 'cancel', label: 'Close', primary: true }])
      return
    }
    const removeBad = target.closest<HTMLElement>('[data-remove-bad]')
    const bad = removeBad && at.part.invalid.find((_, i) => badKey(i) === at.focus)
    if (removeBad && bad) return void press(removeBad, at.focus!, removeSource(bad.url, bad.url)).then(() => partNow()?.invalid.some((b) => b.url === bad.url) || go('add'))
    const check = target.closest<HTMLElement>('[data-source-check]')
    if (check) return void press(check, at.focus!, { id: 'check', label: 'Check', steps: [{ t: 'call', verb: 'registries/check', input: { url: check.dataset.sourceCheck! } }] })
    const commons = target.closest<HTMLElement>('[data-add-commons]')
    if (commons) return void addSource(commons, COMMONS)
  })
  host.addEventListener('submit', (e) => {
    e.preventDefault()
    const form = e.target as HTMLFormElement
    const url = new FormData(form).get('url')
    if (typeof url === 'string' && url.trim()) void addSource(form.querySelector('button')!, url.trim())
  })

  /** Adds a source and opens its pane, where it shows being checked: registries checks a new source as it starts again with it. */
  const addSource = async (button: HTMLElement, url: string) => {
    const added = (await press(button, 'add', { id: 'add', label: 'Add', steps: [{ t: 'call', verb: 'registries/add', input: { url } }] })) as { key: string } | undefined
    if (!added) return
    const { key } = added
    go(sourceKey(key))
  }

  const sync = () => {
    const part = partNow()
    if (part) syncCatalogs(tower, part)
  }
  const unheard = onCatalogs(draw)
  sync()
  draw()
  return {
    update(next: Board) {
      board = next
      sync()
      draw()
    },
    close: () => {
      unheard()
      for (const type of ['pointerdown', 'keydown'] as const) document.removeEventListener(type, acted, true)
    },
  }
}
