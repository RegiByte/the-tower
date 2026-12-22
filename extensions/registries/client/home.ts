import '/lib-ui/dialog.js'
import '/lib-ui/menu.js'
import '/lib-ui/tabs.js'
import type { Board } from '/lib/board.js'
import { menuHtml, tabsHtml } from '/lib/elements.js'
import { markdownCss, markdownHtml } from '/lib/markdown.js'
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
  earlierOf,
  groupsOf,
  healthOf,
  newestOf,
  normalUrl,
  partOf,
  placeOf,
  pressesOf,
  rowsOf,
  sourceKey,
  verdictOn,
  versionWords,
} from './model.ts'

/**
 * `registries/home`: the Extensions view's main pane, at `args` `[focus, tab]`. An extension's focus is its id, or
 * `<source key>/<folder>` for one a source offers; `src:<key>` a source's pane; `add` the form adding a source. An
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
  & .xh-frame { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow: auto; }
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
  & .xh-acts { display: flex; align-items: center; gap: var(--sp-s); flex: none; }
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
  & .xh-empty h2 { margin: 0 0 var(--sp-s); font: var(--display-weight) var(--fs-xl)/1.25 var(--display); }
  & .xh-dlg { display: grid; gap: var(--sp-m); font-size: var(--fs-m); max-width: 56ch; }
  & .xh-dlg p { margin: 0; }
  & .xh-dlg ul { margin: 0; padding-left: var(--sp-xl); max-height: 40vh; overflow: auto; }
  & .xh-dlg .xh-buttons { display: flex; justify-content: flex-end; gap: var(--sp-s); flex-wrap: wrap; }
  ${MARK_CSS}
  ${markdownCss}
}`

/** A README as the view holds it: being read, read, absent, or refused with the tower's words. */
type Readme = { t: 'reading' } | { t: 'read'; html: string; title?: string; missing?: string[] } | { t: 'none' } | { t: 'failed'; message: string }

/** A report as the view holds it. */
type Report = { t: 'reading' } | { t: 'read'; text: string } | { t: 'failed'; message: string }

const PROJECT_WIDE = '_tower'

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

  /** Opens the dialog with `body` and its buttons, resolving to the value of the one pressed, or undefined once closed without one. */
  const ask = (label: string, body: string, buttons: { value: string; label: string; primary?: boolean }[]): Promise<string | undefined> =>
    new Promise((resolve) => {
      dialog.setAttribute('label', label)
      dialog.body.innerHTML = `<div class="xh-dlg">${body}<div class="xh-buttons">${buttons
        .map((b) => `<button type="button" class="${b.primary ? 'primary' : 'secondary'}" data-answer="${esc(b.value)}">${esc(b.label)}</button>`)
        .join('')}</div></div>`
      const done = (value: string | undefined) => {
        dialog.removeEventListener('openchange', closed)
        dialog.body.removeEventListener('click', pressed)
        dialog.open = false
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
      .map((p) => `<li><code>${esc(p.at)}</code>${p.version ? ` ${esc(p.version)}` : ''}${p.from ? ` is <code>${esc(p.from)}</code>` : ''}${p.installScript ? ' <span class="xh-meta">(says it has an install script, which never runs)</span>' : ''}</li>`)
      .join('')}</ul>`

  /** The confirm an ask draws; true once the viewer accepts it. */
  const confirmed = async (a: Ask): Promise<boolean> => {
    switch (a.t) {
      case 'packages':
        return (
          (await ask(
            `Install ${a.title}\u2019s packages?`,
            `<p>${esc(a.title)} comes with ${a.dependencies.packages.length} package${a.dependencies.packages.length === 1 ? '' : 's'} from npm. The review read ${esc(a.title)}\u2019s own files, not these.</p>${packagesHtml(a.dependencies)}`,
            [
              { value: 'cancel', label: 'Cancel' },
              { value: 'ok', label: 'Install with these packages', primary: true },
            ],
          )) === 'ok'
        )
      case 'concerns':
        return (
          (await ask(`Install ${a.title}?`, `<p>The reviewer raised concerns${a.verdict.headline ? `: ${esc(a.verdict.headline)}` : '.'}</p><p>Read the review before you install it.</p>`, [
            { value: 'cancel', label: 'Cancel' },
            { value: 'ok', label: 'Install', primary: true },
          ])) === 'ok'
        )
      case 'anyway':
        return (
          (await ask(
            a.running ? `Keep ${a.title} anyway?` : `Install ${a.title} anyway?`,
            `<p>It failed its review${a.verdict.headline ? `: ${esc(a.verdict.headline)}` : '.'}</p><p>${a.running ? 'It keeps running, and the tower stops asking you about it.' : 'The tower installs it despite the failed review.'}</p>`,
            [
              { value: 'cancel', label: 'Cancel' },
              { value: 'ok', label: a.running ? 'Keep it' : 'Install anyway', primary: true },
            ],
          )) === 'ok'
        )
      case 'uninstall':
        return (
          (await ask(`Uninstall ${a.title}?`, `<p>The tower stops running it and takes it out of your config. Its installed folder stays until nothing names it.</p>`, [
            { value: 'cancel', label: 'Cancel' },
            { value: 'ok', label: 'Uninstall', primary: true },
          ])) === 'ok'
        )
    }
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
    const write = settingWrite(board.config, 'registries', 'reviewFloor', picked)
    await tower.call(write.verb as never, write.body as never)
    return picked
  }

  const runStep = async (step: Step) => {
    switch (step.t) {
      case 'call':
        return tower.call(step.verb as never, step.input as never)
      case 'off': {
        const was = board.config.extensions?.[step.id]?.off
        return step.off
          ? tower.call((was === undefined ? 'config/add' : 'config/set') as never, { key: ['extensions', step.id, 'off'], value: true, ...(was !== undefined && { was }) } as never)
          : tower.call((was === undefined ? 'config/add' : 'config/set') as never, { key: ['extensions', step.id, 'off'], value: false, ...(was !== undefined && { was }) } as never)
      }
      case 'review': {
        const project = await reviewFloor()
        if (!project) throw Object.assign(new Error(''), { quiet: true })
        return tower.call('registries/review' as never, { ...step.input, project } as never)
      }
    }
  }

  /** A press: what it asks first, then its steps in order; the first refusal is said where the press is. */
  const press = async (button: HTMLElement | undefined, key: string, p: Press) => {
    for (const a of p.asks ?? []) if (!(await confirmed(a))) return
    busy = p.id
    said = undefined
    draw()
    const run = async () => {
      for (const step of p.steps) await runStep(step)
    }
    try {
      await (button ? pressing(button, run) : run())
    } catch (err) {
      const e = err as Error & { quiet?: boolean; code?: string }
      if (!e.quiet) said = { key, text: e.message }
    } finally {
      busy = undefined
      draw()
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
    v.verdict === 'pass' ? `<b>Reviewed:</b> ${v.headline ? esc(v.headline) : 'no problems found'}` : v.verdict === 'concerns' ? `<b>Concerns:</b> ${esc(v.headline ?? 'something to weigh before installing')}` : `<b>Failed review${v.headline ? ':' : ''}</b> ${esc(v.headline ?? '')}`

  const byWords = (v: { by: string; at: number; runtime?: string }) => ` <span class="xh-meta">\u00b7 by ${esc(v.by === 'user' ? 'you' : v.by)}${v.runtime ? ` on ${esc(v.runtime)}` : ''}, ${esc(agoWords(Date.now() - v.at))}</span>`

  const verdictLine = (key: string, v: Verdict) => line(MARKS[v.verdict === 'pass' ? 'pass' : v.verdict === 'concerns' ? 'concerns' : 'block'], `${verdictWords(v)}${byWords(v)} ${reviewLink(key)}`)

  const packagesLine = (entry: Entry) =>
    entry.dependencies?.packages.length
      ? line({ icon: 'warn', tone: 'warn' }, `Comes with ${entry.dependencies.packages.length} package${entry.dependencies.packages.length === 1 ? '' : 's'} from npm that the review didn\u2019t read. <button type="button" class="xh-link" data-packages>See them</button>`)
      : ''

  const failedAct = (part: Part, id: string) => part.acts.filter((a) => a.id === id && a.state === 'ended').at(-1)

  /** The lines under an extension's head: where it stands, in the user's words. */
  const linesOf = (part: Part, p: Placed): string => {
    const { row, key } = p
    const offer = row.t === 'builtIn' ? undefined : row.offer
    const entry = offer?.entry
    const out: string[] = []
    const act = failedAct(part, row.id)
    if (act) out.push(line({ icon: 'warn', tone: 'bad' }, `${esc(act.act === 'install' ? 'Installing' : act.act === 'update' ? 'Updating' : act.act === 'adopt' ? 'Putting the reviewed version in place' : act.act === 'repair' ? 'Repairing' : 'Going back')} failed: ${esc(act.message ?? act.code ?? '')}`))
    if (said?.key === key) out.push(line({ icon: 'warn', tone: 'bad' }, esc(said.text)))
    if (row.t === 'installed') {
      const v = row.view
      const title = esc(row.title)
      const current = versionWords(v.ref, entry?.versions)
      switch (v.state) {
        case 'blocked': {
          const verdict = entry?.verdicts?.find((x) => x.review === v.standing?.review)
          out.push(`<div class="xh-line bad xh-ask">${ICON.shieldX}<p><b>Failed review${verdict?.headline ? ':' : ''}</b> ${esc(verdict?.headline ?? `${row.title} failed a review after you installed it.`)} ${reviewLink(key)}</p></div>`)
          break
        }
        case 'drifted':
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title}\u2019s files changed on disk after its review.</b> They no longer match ${esc(current)}, and it is still running the changed code. Repair puts back the reviewed files.</p></div>`)
          break
        case 'missing':
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title}\u2019s installed folder is gone.</b> Repair writes the reviewed files again.</p></div>`)
          break
        case 'failed': {
          const problem = row.ext?.problems.find((x) => x.level === 'error')
          const back = earlierOf(v)
          out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${title} failed to start.</b> ${problem ? esc(problem.message) : ''} ${back ? `Go back to ${esc(versionWords(back.ref, entry?.versions))} to run the version that worked.` : 'Turn it off until its author fixes it.'}</p></div>`)
          break
        }
        case 'outdated':
          out.push(line({ icon: 'info' }, `${esc(v.offered!.version)} is out. Review the update before you install it.`))
          break
        case 'update-reviewed': {
          const verdict = entry?.verdicts?.find((x) => x.review === v.update!.review)
          out.push(line({ icon: 'info' }, `${esc(v.offered!.version)} is out.`))
          if (verdict) out.push(verdictLine(key, verdict))
          break
        }
        case 'update-blocked': {
          const verdict = entry?.verdicts?.find((x) => x.review === v.update!.review)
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
          if (verdict) out.push(verdictLine(key, verdict))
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
      else if (p.mark === 'newer') out.push(line(MARKS.newer, `It needs tower ${esc(entry.requires ?? 'a newer version')}; this tower runs ${esc(board.config ? (board as { version?: string }).version ?? '' : '')}.`))
      else if (p.mark === 'reviewing') out.push(line(MARKS.reviewing, `Being reviewed by ${esc(part.reviewing.find((r) => r.content === newest.content)?.callsign ?? 'a worker')}.`))
      else if (p.mark === 'stopped') out.push(line(MARKS.stopped, `<b>Review stopped:</b> the reviewer ended without a verdict. Review it again to install it.`))
      else if (p.mark === 'installing') out.push(line(MARKS.installing, 'Installing: npm is installing its packages.'))
      else if (verdict) {
        out.push(verdictLine(key, verdict))
        if (verdict.verdict === 'block' && verdict.lifted) out.push(line({ icon: 'info' }, 'You chose to install it despite the failed review.'))
      } else out.push(line({ icon: 'info' }, 'Not reviewed yet. A review reads it before you install it.'))
      out.push(packagesLine(entry))
    }
    if (row.t === 'local') {
      out.push(line({ icon: 'info' }, `Installed from your own folder <code>${esc(row.ext.path ?? '')}</code>, not by a registry.`))
      if (offer) {
        const newest = newestOf(offer.entry)
        const verdict = verdictOn(offer.entry, newest.content)
        out.push(line({ icon: 'info' }, `${esc(offer.source.name)} offers ${esc(newest.version)}.`))
        if (verdict) out.push(verdictLine(entryKey(offer), verdict))
      }
      if (row.ext.state === 'failed' || row.ext.state === 'refused') {
        const problem = row.ext.problems.find((x) => x.level === 'error')
        out.push(`<div class="xh-line bad xh-ask">${ICON.warn}<p><b>${esc(row.title)} failed to start.</b> ${esc(problem?.message ?? '')}</p></div>`)
      }
    }
    if (row.t === 'builtIn') out.push(line({ icon: 'info' }, `Ships with the tower${row.ext.state === 'off' ? '. Off: turn it on to use it.' : '.'}`))
    return out.join('')
  }

  const entryKey = (offer: { source: { key: string }; entry: { dir: string } }) => `${offer.source.key}/${offer.entry.dir}`

  const versionOf = (row: Row): string | undefined => {
    if (row.t === 'installed') return versionWords(row.view.ref, row.offer?.entry.versions)
    if (row.t === 'offered') return newestOf(row.offer.entry).version
    return row.ext.version || undefined
  }

  const headHtml = (part: Part, p: Placed) => {
    const { row } = p
    const offer = row.t === 'builtIn' ? undefined : row.offer
    const { primary, more } = pressesOf(part, row)
    const version = versionOf(row)
    const where = row.t === 'installed' ? `installed ${agoWords(Date.now() - row.view.at)}` : row.t === 'offered' ? 'not installed' : row.t === 'local' ? 'your own folder' : 'built in'
    const from = offer ? sourceLink(offer.source.url, offer.source.name) : ''
    const menuId = `${ctx.scope}/more`
    return `<div class="xh-head"><div class="xh-who"><h2><span class="xh-title" data-tip="${esc(row.title)}">${esc(row.title)}</span>${version ? `<span class="xh-ver">${esc(version)}</span>` : ''}</h2>
      <p class="xh-from">${from}<span>${from ? '\u00b7 ' : ''}${esc(where)}</span></p></div>
      <div class="xh-acts">${primary ? `<button type="button" class="primary" data-press="${esc(primary.id)}"${busy ? ' disabled' : ''}${primary.tip ? ` data-tip="${esc(primary.tip)}"` : ''}>${esc(primary.label)}</button>` : ''}${
        more.length ? `<tower-menu-button for="${esc(menuId)}" payload="${esc(p.key)}" label="More for ${esc(row.title)}" data-owned="children"></tower-menu-button>${menuHtml(menuId)}` : ''
      }</div></div>`
  }

  const readmeOf = (key: string, offer: { source: { key: string }; entry: Entry }): Readme => {
    const commit = newestOf(offer.entry).commit
    const at = `${offer.source.key}/${commit}?dir=${encodeURIComponent(offer.entry.dir)}`
    const held = readmes.get(at)
    if (held) return held
    readmes.set(at, { t: 'reading' })
    ;(tower.get(`registries/readme/${at}` as never) as Promise<{ t: 'readme'; html: string; title?: string; missing?: string[] } | { t: 'none' }>).then(
      (r) => (readmes.set(at, r.t === 'none' ? { t: 'none' } : { t: 'read', html: r.html, ...(r.title && { title: r.title }), ...(r.missing && { missing: r.missing }) }), draw()),
      (err: Error) => (readmes.set(at, { t: 'failed', message: err.message }), draw()),
    )
    void key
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

  const readmePanel = (p: Placed) => {
    const offer = p.row.t === 'builtIn' ? undefined : p.row.offer
    if (!offer) return `<p class="xh-meta">No source offers ${esc(p.row.title)}, so there is no README to show.</p>`
    const r = readmeOf(p.key, offer)
    switch (r.t) {
      case 'reading':
        return '<p class="xh-meta">Reading its README\u2026</p>'
      case 'none':
        return `<p class="xh-meta">${esc(p.row.title)} has no README.</p>${offer.entry.description ? `<p>${esc(offer.entry.description)}</p>` : ''}`
      case 'failed':
        return `<p class="xh-meta">Couldn\u2019t read its README: ${esc(r.message)}</p>`
      case 'read':
        return `${r.missing?.length ? line({ icon: 'warn', tone: 'warn' }, `Its README shows ${r.missing.length} image${r.missing.length === 1 ? '' : 's'} its folder doesn\u2019t hold: ${r.missing.map((m) => `<code>${esc(m)}</code>`).join(', ')}`) : ''}<div class="md xh-readme">${r.html}</div>`
    }
  }

  const verdictsOf = (p: Placed): Verdict[] => (p.row.t === 'builtIn' ? [] : (p.row.offer?.entry.verdicts ?? []))

  const reviewPanel = (part: Part, p: Placed) => {
    const verdicts = verdictsOf(p)
    const content = p.row.t === 'installed' ? p.row.view.content : p.row.t === 'offered' ? newestOf(p.row.offer.entry).content : undefined
    const live = part.reviewing.find((r) => r.content === content || (p.row.t === 'installed' && p.row.view.offered?.content === r.content))
    const head = live ? line(MARKS.reviewing, `${esc(live.callsign)} is reading it now. Its verdict shows here once given.`) : p.mark === 'stopped' ? line(MARKS.stopped, 'The reviewer ended without a verdict.') : ''
    if (!verdicts.length) return `${head}${live || p.mark === 'stopped' ? '' : `<p class="xh-meta">${p.row.t === 'builtIn' ? 'It ships with the tower, so no registry review reads it.' : 'Not reviewed yet. A review hires a worker that reads every file, and says what it found before you install it.'}</p>`}`
    const [newest, ...past] = verdicts
    const r = reportOf(newest!.report)
    const body = r.t === 'read' ? `<div class="md">${markdownHtml(r.text)}</div>` : r.t === 'failed' ? `<p class="xh-meta">Couldn\u2019t read the report: ${esc(r.message)}</p>` : '<p class="xh-meta">Reading the report\u2026</p>'
    return `${head}<h3>${verdictWords(newest!)}</h3><p class="xh-meta">${byWords(newest!).replace(' \u00b7 ', '')}${newest!.content !== content ? ' \u00b7 on another version than this one' : ''}</p>${body}${
      past.length ? `<h3>Earlier reviews</h3><ul>${past.map((v) => `<li>${verdictWords(v)}${byWords(v)}</li>`).join('')}</ul>` : ''
    }`
  }

  const contributionsPanel = (p: Placed) => {
    const ext: ExtensionView | undefined = p.row.t === 'offered' ? undefined : p.row.t === 'installed' ? p.row.ext : p.row.ext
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
      return `${section('On the page', page)}${section('For your workers', workers)}${section('In the background', background)}${
        problems.length ? `<h3>Problems</h3><ul>${problems.map((x) => `<li>${esc(x.message)}</li>`).join('')}</ul>` : ''
      }${page.length + workers.length + background.length ? '' : '<p class="xh-meta">It adds nothing you see: it works through what other extensions read.</p>'}`
    }
    const entry = (p.row as Extract<Row, { t: 'offered' }>).offer.entry
    const contributes = Object.entries(entry.contributes ?? {})
    return `${contributes.length ? `<ul class="xh-contrib">${contributes.map(([kind, names]) => `<li><b>${esc(kind)}</b>: ${names.map((n) => `<code>${esc(n)}</code>`).join(', ')}</li>`).join('')}</ul>` : ''}<p class="xh-meta">Where its code runs: ${esc(entry.touches.join(', ') || 'nowhere')}.</p>`
  }

  const versionsPanel = (p: Placed) => {
    const entry = p.row.t === 'builtIn' ? undefined : p.row.offer?.entry
    if (!entry) return `<p class="xh-meta">No source offers other versions of ${esc(p.row.title)}.</p>`
    const installed = p.row.t === 'installed' ? p.row.view.content : undefined
    return `<div class="xh-versions">${entry.versions
      .map((v) => {
        const verdict = verdictOn(entry, v.content)
        const what = [v.content === installed ? 'installed' : '', verdict ? (verdict.verdict === 'pass' ? 'reviewed' : verdict.verdict === 'concerns' ? 'reviewed, with concerns' : 'failed review') : 'not reviewed'].filter(Boolean).join(' \u00b7 ')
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

  const addPane = (part: Part) => {
    const commons = part.sources.some((s) => normalUrl(s.url) === normalUrl(COMMONS))
    return `<div class="xh-empty"><h2>${part.sources.length ? 'Add a source' : 'No sources yet'}</h2>
      <p>A source is a git repository of extensions you trust. The tower lists what it offers, and a review reads each one before you install it.</p>
      <form class="xh-form" data-add><input name="url" type="text" required placeholder="https://github.com/\u2026" aria-label="The source\u2019s git URL" autocomplete="off" spellcheck="false"><button type="submit" class="${commons ? 'primary' : 'secondary'}"${busy ? ' disabled' : ''}>Add</button></form>
      ${commons ? '' : `<p>Or start with <b>tower-commons</b>, the extensions the tower\u2019s authors keep. <button type="button" class="primary" data-add-commons${busy ? ' disabled' : ''}>Add tower-commons</button></p>`}
      ${said?.key === 'add' ? line({ icon: 'warn', tone: 'bad' }, esc(said.text)) : ''}</div>`
  }

  const placedOf = (part: Part, key: string | undefined): Placed | undefined => {
    const placed = placedNow(part)
    if (key !== undefined) return placed.find((p) => p.key === key)
    return groupsOf(part, placed, '').find((g) => g.group !== 'builtIn' && g.rows.length)?.rows[0]
  }

  const tabOf = (value: string | undefined): Tab => (TABS as readonly string[]).includes(value ?? '') ? (value as Tab) : 'readme'

  const draw = () => {
    const part = partNow()
    if (!part) return morph(frame, '<div class="xh-empty"><h2>Registries isn\u2019t running</h2><p>Turn registries on to see what your sources offer.</p></div>')
    const [focus, tabArg] = location()
    if (focus === 'add') return morph(frame, addPane(part))
    if (focus?.startsWith('src:')) return morph(frame, sourcePane(part, focus.slice('src:'.length)))
    const p = placedOf(part, focus)
    if (!p) return morph(frame, focus === undefined ? addPane(part) : `<div class="xh-empty"><h2>Nothing here</h2><p>No extension is at <code>${esc(focus)}</code> now. Pick one in the column.</p></div>`)
    const tab = tabOf(tabArg)
    morph(frame, extensionPane(part, p, tab))
    const tabs = frame.querySelector<HTMLElementTagNameMap['tower-tabs']>('tower-tabs')
    if (tabs) morph(tabs.panel(tab), `<div class="xh-panel">${panelOf(part, p, tab)}</div>`)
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
      return void press(undefined, at.focus, { id: 'remove', label: 'Remove', steps: [{ t: 'call', verb: 'registries/remove', input: { url: source.url } }] }).then(() => partNow()?.sources.some((s) => s.key === source.key) || go('add'))
    }
    const p = at.placed && pressesOf(at.part, at.placed.row).more.find((x) => x.id === value)
    if (p) void press(undefined, at.placed!.key, p)
  })
  host.addEventListener('click', (e) => {
    const target = e.target as Element
    const copy = target.closest<HTMLElement>('[data-copy]')
    if (copy) return void copyTelling(copy.dataset.copy!, copy.dataset.copyWhat!, (s) => kit.toast(s))
    const at = current()
    if (!at) return
    const pressed = target.closest<HTMLElement>('[data-press]')
    if (pressed && at.placed) {
      const p = pressesOf(at.part, at.placed.row).primary
      if (p) void press(pressed, at.placed.key, p)
      return
    }
    if (target.closest('[data-packages]') && at.placed && at.placed.row.t !== 'builtIn') {
      const entry = at.placed.row.offer?.entry
      if (entry?.dependencies) void ask(`${at.placed.row.title}\u2019s packages`, `<p>npm installs these with it. The review read ${esc(at.placed.row.title)}\u2019s own files, not these.</p>${packagesHtml(entry.dependencies)}`, [{ value: 'cancel', label: 'Close', primary: true }])
      return
    }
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

  /** Adds a source, checks it at once, and opens its pane. */
  const addSource = async (button: HTMLElement, url: string) => {
    let key: string | undefined
    await press(button, 'add', {
      id: 'add',
      label: 'Add',
      steps: [{ t: 'call', verb: 'registries/add', input: { url } }],
    })
    key = partNow()?.sources.find((s) => normalUrl(s.url) === normalUrl(url))?.key
    if (!key || said?.key === 'add') return
    await press(undefined, sourceKey(key), { id: 'check', label: 'Check', steps: [{ t: 'call', verb: 'registries/check', input: { url } }] })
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
    close: unheard,
  }
}
