import { chordLabel } from '/lib/keys.js'
import { placements } from '/lib/layout.js'
import { ICON, type ViewCtx } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { Entry, Placed } from './model.ts'
import type { Picture } from '../views.ts'

type Contribution = NonNullable<Entry['preview']>
type Tower = ViewCtx['tower']
type Sample = { bodyClass: string; html: string }
type Scheme = 'light' | 'dark'

type Sketch = 'badge' | 'header' | 'tabs' | 'rail' | 'strip' | 'sections' | 'floor' | 'file' | 'menu' | 'palette' | 'settings'

const icon = (name: string) => Object.hasOwn(ICON, name) ? ICON[name as keyof typeof ICON] : ''
const kbd = (keys?: string[]) => keys?.length ? `<span class="cx-keys">${keys.map((k) => `<kbd>${esc(chordLabel(k))}</kbd>`).join(' ')}</span>` : ''

const sketchSvg = (sketch: Sketch) => {
  const rect = (x: number, y: number, w: number, h: number, kind = 'muted') =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" class="${kind}"/>`
  const mark = (x: number, y: number, w: number, h: number) => rect(x, y, w, h, 'spot')
  const rows = [23, 34, 45, 56].map((y) => rect(17, y, 19, 4)).join('')
  const overlay = rect(26, 15, 69, 46, 'paper')
  const highlight = {
    header: mark(49, 4, 65, 10),
    badge: mark(34, 33, 7, 6),
    rail: mark(3, 22, 7, 8),
    strip: mark(16, 5, 25, 6),
    sections: mark(16, 43, 25, 20),
    floor: mark(16, 14, 25, 6),
    tabs: mark(83, 5, 18, 8),
    file: mark(52, 21, 59, 46),
    menu: rect(63, 16, 44, 35, 'paper') + rect(68, 22, 19, 3) + mark(67, 29, 35, 7) + rect(68, 41, 25, 3),
    palette: overlay + rect(32, 21, 56, 6) + mark(32, 33, 56, 7) + rect(32, 46, 29, 3),
    settings: overlay + rect(31, 20, 14, 36) + rect(50, 21, 22, 4) + mark(50, 32, 39, 7),
  }
  return `<svg class="cx-map" aria-hidden="true" viewBox="0 0 120 76">${rect(1, 1, 118, 74, 'paper')}
    <path d="M13 1V75 M45 1V75 M45 16H119"/>${rect(3, 7, 7, 8)}${rect(17, 14, 23, 4)}${rows}
    ${rect(51, 6, 12, 5)}${rect(66, 6, 12, 5)}${highlight[sketch]}</svg>`
}

export const rules = `
  & .cx { max-width: 920px; container-type: inline-size; overflow-wrap: anywhere; }
  & .cx h3 { margin: var(--sp-xl) 0 var(--sp-m); }
  & .cx-place { display: grid; grid-template-columns: 132px minmax(0,1fr); gap: var(--sp-l); margin-bottom: var(--sp-xl); }
  & .cx-place h4 { margin: 0 0 var(--sp-s); font: 600 var(--fs-m)/1.4 var(--ui); }
  & .cx-map { width: 100%; max-width: 132px; fill: var(--line); }
  & .cx-map path, & .cx-map .paper { fill: var(--panel); stroke: var(--line); }
  & .cx-map .spot { fill: color-mix(in oklab,var(--accent) 30%,transparent); stroke: var(--accent); }
  & .cx-it { margin-bottom: var(--sp-s); }
  & .cx-it p { margin: 2px 0 0; color: var(--muted); font-size: var(--fs-s); }
  & .cx-tabs, & .cx-row, & .cx-field, & .cx-shots, & .cx-samples { display: flex; align-items: center; flex-wrap: wrap; gap: var(--sp-s); }
  & .cx-tabs > span { padding: 3px 8px; color: var(--muted); font-size: var(--fs-m); }
  & .cx-tabs .new { background: var(--selected-fill); color: var(--ink); border-radius: var(--radius-control); }
  & .cx-badge, & .cx-value { border: 1px dashed var(--muted); padding: 2px 7px; border-radius: var(--radius-control); }
  & .cx-command { display: flex; gap: var(--sp-s); align-items: center; min-height: 28px; }
  & .cx-command svg { width: 16px; height: 16px; flex: none; }
  & .cx-command strong { max-width: 55%; font-weight: 500; }
  & .cx-command > span:not(.cx-keys) { min-width: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; color: var(--muted); font-size: var(--fs-m); }
  & .cx-command .cx-keys { margin-left: auto; flex: none; }
  & .cx-shots { align-items: flex-start; }
  & .cx-shots img { max-width: min(100%, 380px); max-height: 260px; object-fit: contain; object-position: left top; }
  & .cx-samples { margin: var(--sp-s) 0; }
  & .cx-samples figure { min-width: 0; flex: 1 1 260px; margin: 0; }
  & .cx-samples iframe { width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--radius-control); height: 200px; pointer-events: none; }
  & .cx-samples figcaption { color: var(--muted); font-size: var(--fs-s); }
  & .cx blockquote { white-space: pre-wrap; margin: var(--sp-s) var(--sp-l); }
  & .cx button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  @container (max-width: 520px) { & .cx-place { grid-template-columns: 1fr; gap: var(--sp-s); } }
`

const diagrams: Record<string, Sketch> = {
  'board.main': 'file', 'board.glance': 'file', 'board.dialog': 'palette', 'board.rail': 'rail', 'board.nav': 'sections',
  'board.strip': 'strip', 'board.sections': 'sections', 'board.sign': 'menu', 'board.palette': 'palette',
  'board.screen': 'strip', 'board.hire': 'settings', 'board.notes': 'strip', 'board.skyline': 'file',
  'floor.section': 'floor', 'floor.sign': 'floor', 'floor.trays': 'floor',
  'card.row': 'badge', 'card.head': 'header', 'card.panes': 'tabs', 'card.changes': 'file', 'card.composer': 'file',
  'section.acts': 'menu', 'subsection.acts': 'menu', 'passage.acts': 'menu', 'said.acts': 'menu',
  'item.head': 'menu', 'shown.tab': 'tabs', 'shown.head': 'tabs', 'lines.acts': 'menu',
  'settings.appearance': 'settings', 'settings.alerts': 'settings', 'settings.access': 'settings',
  'settings.layout': 'settings', 'settings.extensions': 'settings',
}

const reach: Record<string, string> = {
  browser: 'the page', tower: 'the tower', context: 'your workers’ instructions',
  runtimes: 'a runtime of its own', processes: 'commands on a schedule',
}

const sampleFrame = (sample: Sample, scheme: Scheme, sheet: string, title: string) => {
  const sheets = [...document.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"]:not([data-tower-themes]), style')]
    .map((el) => el instanceof HTMLLinkElement ? `<link rel="stylesheet" href="${esc(el.href)}">` : `<style>${el.textContent}</style>`).join('')
  const doc = `<!doctype html><html data-scheme="${scheme}"><meta charset="utf-8">${sheets}${sheet}<style>
    body { margin: 0; background: var(--bg); color: var(--ink); overflow: hidden; display: block; }
    .preview .side { position: static; width: auto; height: auto; min-height: 0; overflow: visible; }
  </style><body class="${esc(sample.bodyClass)}"><div class="preview" inert>${sample.html}</div>`
  return `<figure><iframe inert tabindex="-1" title="${esc(title)} in ${scheme}" srcdoc="${esc(doc)}"></iframe><figcaption>${esc(title)}, ${scheme}</figcaption></figure>`
}

const workersHtml = (e: Contribution, override: { brief?: string; full?: string; also?: string } | undefined) => {
  const changed = override?.brief || override?.full || override?.also
  const verbs = e.verbs.map((v) => `<div class="cx-it"><code>tower x ${esc(v.name.replace('/', ' '))}</code> ${esc(v.words?.label ?? '')}</div>`)
  const skills = (e.skills ?? []).map((s) => `<div class="cx-it"><code>/${esc(e.provides)}:${esc(s)}</code></div>`)
  const n = e.reads.length
  const reads = n ? `<p>${n} ${n === 1 ? 'read' : 'reads'}. List them with <code>tower x ${esc(e.provides)}</code>.</p>` : ''
  const key = `<code>extensions.${esc(e.id)}.guidance</code>`
  const guidance = e.guidance ? `<p>${changed ? `Your config changes what your workers are told through ${key}.` : 'By default, your workers are told:'}</p>
    <blockquote>${esc([e.guidance.brief, override?.full, override?.also].filter(Boolean).join('\n\n'))}</blockquote>
    ${changed ? '' : `<p class="xh-meta">A default, not a rule: ${key} in your config replaces it or adds your own words.</p>`}` : ''
  return [...verbs, ...skills, reads, guidance].join('')
}

const backgroundHtml = (e: Contribution) => {
  const keys = e.settingKeys?.filter((k) => !e.offeredSettings?.some((s) => s.key === k)) ?? []
  const lines = [
    ...e.slots.map(({ when }) => 'every' in when ? `Every ${esc(when.every.replace(/(\d+)([smh])$/, '$1 $2').replace(/ m$/, ' min'))}` : `Scheduled for ${esc(when.cron.join(', '))} ${esc(when.tz ?? '')}`),
    ...(e.triggers?.includes('board') ? ['When something on the board changes'] : []),
    ...(e.collections ?? []).map((name) => `Keeps the ${esc(name)} collection`),
    ...(keys.length ? [`Reads ${keys.map((key) => `<code>${esc(key)}</code>`).join(', ')} from your config`] : []),
  ]
  return lines.map((line) => `<div class="cx-it">${line}</div>`).join('')
}

const activity = (e: Contribution) => [
  (e.views.length || e.commands.length || e.renderers?.length || e.themes) && 'browser',
  (e.verbs.length || e.reads.length || e.adds || e.triggers || e.slots.length) && 'tower',
  (e.guidance || e.skills?.length) && 'context',
].filter((key): key is string => typeof key === 'string')

const section = (heading: string, html: string) => html && `<h3>${heading}</h3>${html}`

export const contributionsHtml = async (tower: Tower, p: Placed) => {
  const { row } = p
  const entry = row.t === 'builtIn' ? undefined : row.offer?.entry
  const current = row.t === 'offered' ? undefined : row.ext
  const e = current ?? entry?.preview
  if (!e) return '<p class="xh-meta">Its manifest can’t be read. Check the source for another version.</p>'
  const [renderer, config, pictures, available] = await Promise.all([
    tower.renderer(),
    current && e.guidance ? tower.get('config') : undefined,
    current?.bundled ? (tower.get(`registries/pictures/${encodeURIComponent(e.id)}` as never) as Promise<{ pictures: Picture[] }>).then((r) => r.pictures) : entry?.pictures,
    e.renderers?.length ? tower.get('renderers') : undefined,
  ])
  if (!renderer) return '<p class="xh-meta">Open this extension in a tower renderer to see its places.</p>'
  const places = placements({ ...renderer, renderers: available?.renderers }, e)
  const sample = renderer.themeSample && places.some((r) => r.themes.length)
    ? ((await import(`/r/${encodeURIComponent(renderer.name)}/${renderer.themeSample}`)) as { sample(): Sample }).sample() : undefined
  const scheme = tower.scheme()
  const used = new Set<string>()
  const page = places.map(({ region, views, commands, adds, settings, fields, themes, renderers }) => {
    const heading = region.short ?? region.description ?? region.id
    const sketch = renderer.name === 'page' && Object.hasOwn(diagrams, region.id) ? diagrams[region.id] : undefined
    const parts: string[] = []
    const of = new Set<string>()
    for (const v of views) {
      of.add(`views.${v.id.split('/')[1]}`)
      const label = esc(v.words.label)
      const tab = `<div class="cx-tabs"><span>Brief</span><span>Changes</span><span class="new">${label}</span>${kbd(v.keys)}</div>`
      parts.push(`<div class="cx-it">${region.id === 'card.panes' ? tab : `<strong>${label}</strong> ${kbd(v.keys)}`}<p>${esc(v.words.hint ?? '')}</p></div>`)
    }
    for (const c of commands) {
      of.add(`commands.${c.name}`)
      const hint = esc(c.words.hint ?? '')
      parts.push(`<div class="cx-command"${hint ? ` data-tip="${hint}"` : ''}>${icon(c.words.icon ?? '')}<strong>${esc(c.words.label)}</strong><span>${hint}</span>${kbd(c.keys)}</div>`)
    }
    for (const add of adds) {
      of.add(`folds.${region.subject}.${add}`)
      const subject = region.subject === 'card' ? 'ORION-07' : region.subject === 'floor' ? 'Atlas' : ''
      const labels: Record<string, string> = { lines: 'A line of text', actions: 'Actions', asks: 'A request for your attention', marks: 'Marks beside changed lines', tidy: 'Items to tidy' }
      const part = add === 'badges'
        ? `<div class="cx-row">${subject} <span class="cx-badge">Badge</span></div><p class="xh-meta">The words depend on what’s happening.</p>`
        : esc(labels[add] ?? add)
      parts.push(`<div class="cx-it">${part}</div>`)
    }
    for (const s of settings) {
      of.add(`settings.${s.key}`)
      const value = (e.settings as Record<string, unknown> | undefined)?.[s.key]
      parts.push(`<div class="cx-field">${esc(s.title ?? s.key)} <span class="cx-value">${esc(String(value ?? 'Unset'))}</span></div>`)
    }
    for (const f of fields) parts.push(`<div class="cx-field">${esc(f.words.label)} <span class="cx-value">${esc(f.words.hint ?? '')}</span></div>`)
    for (const name of renderers) {
      of.add(`renderers.${name}`)
      parts.push(`<strong>${esc(e.title)}</strong> ${region.presents?.includes('screen') ? 'is offered on matching screens.' : 'opens from the rail.'}`)
    }
    for (const [name, theme] of themes) {
      of.add(`themes.${renderer.name}.${name}`)
      const pick = `${e.provides}/${name}`
      const enabled = current?.state === 'started'
      const samples = entry?.samples?.[renderer.name]?.[name]
      const frames = sample && (enabled || samples) ? (['light', 'dark'] as const).map((mode) => {
        const sheet = enabled ? `<link rel="stylesheet" href="${esc(tower.theme.sheet(pick))}">` :
          `<style>:root{${Object.entries(samples![mode]).map(([key, value]) => `${key}:${value}`).join(';')}}</style>`
        return sampleFrame(sample, mode, sheet, theme.title)
      }).join('') : ''
      const use = tower.theme.get().tower === pick ? 'In use' : enabled ? `<button type="button" data-theme-pick="${esc(pick)}">Use this theme</button>` : 'Install and enable to use this theme.'
      parts.push(`<strong>${esc(theme.title)}</strong><div class="cx-samples">${frames}</div>${use}`)
    }
    if (!parts.length) return ''
    const shots = (pictures ?? []).flatMap((picture) => {
      const src = picture[scheme] ?? picture.light ?? picture.dark
      if (!src || used.has(src) || !of.has(picture.of)) return []
      used.add(src)
      return [`<img loading="lazy" src="${esc(src)}" alt="${esc(e.title)} — ${esc(heading)}">`]
    })
    return `<div class="cx-place"><div>${sketch ? sketchSvg(sketch) : ''}</div><div><h4>${esc(heading)}</h4>${parts.join('')}
      ${shots.length ? `<p class="xh-meta">Its author’s picture</p><div class="cx-shots">${shots.join('')}</div>` : ''}</div></div>`
  }).join('')
  const acts = (entry?.touches ?? activity(e)).map((key) => reach[key]).filter(Boolean)
  const top = acts.length ? `<p class="xh-meta">Where it acts: ${esc(acts.join(', '))}.</p>` : '<p class="xh-meta">No code runs on the page.</p>'
  const workers = workersHtml(e, config?.extensions?.[e.id]?.guidance)
  return `<div class="cx">${top}${section('On the page', page || '<p class="xh-meta">Nothing on the page: it works through your workers.</p>')}${section('For your workers', workers)}${section('In the background', backgroundHtml(e))}</div>`
}
