import type { Tower } from '/lib/client.js'
import { loop } from '/lib/machine.js'
import { copyText } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { rowsOf } from '../history.ts'
import { gestures, type Selection, type Gesture, type Effect } from './selection.ts'

type Rows = ReturnType<typeof rowsOf>
type Index = { session: string; callsign: string; digest: string; rows: Rows }
type Target = { kind: 'card'; value: { id: string } }
  | { kind: 'conversation'; value: { card: string; id: string } }
  | { kind: 'said'; value: { card: string; conversation: string; startedAt: number } }

const parts = { prompts: 'Prompts', words: 'Intermediate words', answers: 'Answers', peers: 'Sent messages', tools: 'Tool summaries', timing: 'Timing', shown: 'Shown references' }

const style = `
dialog.export-picker {
  box-sizing: border-box; width: min(48rem, 96vw); max-height: 94dvh; overflow: auto; padding: var(--sp-l);
  background: var(--panel); color: var(--ink); font: inherit; font-size: var(--fs-s);
  border: 1px solid var(--line); border-radius: var(--radius-card); box-shadow: var(--shadow-pop);
  &::backdrop { background: var(--backdrop); }
  & header, & nav, & footer, & .parts { display: flex; align-items: center; flex-wrap: wrap; gap: var(--sp-s); }
  & header, & footer { justify-content: space-between; }
  & h2 { font-size: var(--fs-l); margin: 0; }
  & .rows, & pre { margin: var(--sp-m) 0; overflow: auto; border-block: 1px solid var(--line); }
  & pre { max-height: 58dvh; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-s); }
  & .rows { height: 37dvh; }
  & .rows label { display: flex; gap: var(--sp-s); align-items: center; padding: var(--sp-s); cursor: pointer; user-select: none; }
  & label:hover, & label:has(:checked) { background: var(--hover); }
  & .rows label:focus-within { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .rows label > span { min-width: 0; display: grid; gap: var(--sp-2xs); }
  & .rows span > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .rows small, & .rows h3 { font-size: var(--fs-xs); color: var(--faint); }
  & .rows h3 { margin: var(--sp-s); }
  & input[type=checkbox] { accent-color: var(--accent); }
  & input[type=search] { min-width: 8rem; flex: 1; background: var(--panel); color: var(--ink); border: 1px solid var(--line); padding: var(--sp-s); }
  & nav, & footer { margin-top: var(--sp-m); }
  & [hidden] { display: none; }
}`

const compact = (s: string) => esc(s.slice(0, 160))
const rowHtml = (row: Rows[number], i: number, rows: Rows) => {
  const prev = rows[i - 1]
  const heading = !prev || prev.session !== row.session ? 'Session' : prev.conversation !== row.conversation ? 'Conversation' : ''
  return `${heading ? `<h3>${heading} · ${esc(new Date(row.startedAt).toLocaleString())}</h3>` : ''}<label>
  <input type="checkbox" value="${row.n}">
  <span><small>${esc(row.from ?? 'You')} · ${esc(new Date(row.startedAt).toLocaleString())} · ${row.tools} calls · ${row.shown} shown</small>
  <strong>${compact(row.prompt)}</strong><span>${row.answer === undefined ? 'No final answer' : compact(row.answer)}</span></span>
</label>`
}

const html = ({ callsign, rows }: Index) => `<style>${style}</style>
  <header><h2>Export ${esc(callsign)}</h2><button name="close">Close</button></header>
  <section>
    <nav><input type="search" placeholder="Find a turn…" aria-label="Find a turn"><button name="next">Find next</button>
      <button name="all">Whole worker</button><button name="clear">Clear</button></nav>
    <nav><button name="through">Select through…</button><output></output></nav>
    <div class="rows" role="group" aria-label="Turns">${rows.map(rowHtml).join('')}</div>
    <div class="parts">${Object.entries(parts).map(([key, label]) =>
      `<label><input type="checkbox" value="${key}" ${['prompts','words','answers'].includes(key) ? 'checked' : ''}> ${label}</label>`).join('')}
      <button name="activity">All Brief activity</button></div>
    <footer><span>Review for sensitive text before sharing.</span><button name="preview">Preview Markdown</button></footer>
  </section>
  <article hidden><pre tabindex="0"></pre>
    <footer><button name="back">Back</button><button name="copy">Copy Markdown</button><a>Save Markdown</a></footer>
  </article>
  <div role="status"></div>`

const initial = (target: Target, rows: Rows) => {
  if (target.kind === 'card') return rows
  if (target.kind === 'conversation') return rows.filter((r) => r.conversation === target.value.id)
  return rows.filter((r) => r.conversation === target.value.conversation && r.startedAt === target.value.startedAt)
}

export async function openPicker({ tower, target }: { tower: Tower; target: Target }) {
  const id = target.kind === 'card' ? target.value.id : target.value.card
  const index = await tower.call('exports/turns' as never, { session: id } as never) as Index
  const { rows, session, digest } = index
  if (!rows.length) throw new Error('This worker has no saved turns to export.')
  const dialog = document.createElement('dialog')
  dialog.className = 'export-picker'
  dialog.setAttribute('aria-label', 'Export worker turns')
  dialog.innerHTML = html(index)
  const button = (name: string) => dialog.querySelector<HTMLButtonElement>(`button[name="${name}"]`)!
  const checks = [...dialog.querySelectorAll<HTMLInputElement>('.rows input')]
  const categories = [...dialog.querySelectorAll<HTMLInputElement>('.parts input')]
  const status = dialog.querySelector<HTMLElement>('[role=status]')!
  const through = button('through')
  const preview = button('preview')
  const editor = dialog.querySelector('section')!
  const reader = dialog.querySelector('article')!
  const save = reader.querySelector('a')!
  const text = reader.querySelector('pre')!
  const all = new Set(rows.map((r) => r.n))
  const chosen = initial(target, rows)
  if (target.kind === 'said' && chosen.length !== 1) throw new Error('Could not identify this turn. Choose Export from the worker to select it manually.')
  const machine = loop<Selection, Gesture, Effect>({
    state: { picked: new Set(chosen.map((r) => r.n)), anchor: chosen.length === 1 ? chosen[0].n : undefined, through: false },
    handlers: gestures, execute: { draw: () => draw() },
  })

  function draw() {
    const state = machine.state()
    checks.forEach((input) => { input.checked = state.picked.has(+input.value) })
    through.disabled = state.anchor === undefined
    through.textContent = state.through ? 'Cancel range' : 'Select through…'
    dialog.querySelector('output')!.value = state.through ? 'Choose the last turn' : `${state.picked.size} of ${rows.length} selected · Shift-click for a range`
    preview.disabled = !state.picked.size || !categories.some((c) => c.checked)
    status.textContent = ''
  }
  button('all').onclick = () => machine.dispatch({ type: 'replace', picked: all })
  button('clear').onclick = () => machine.dispatch({ type: 'replace', picked: new Set() })
  through.onclick = () => machine.dispatch({ type: 'through' })
  button('activity').onclick = () => {
    categories.forEach((c) => { c.checked = true })
    draw()
  }
  categories.forEach((c) => { c.onchange = draw })
  let current = checks[0]
  checks.forEach((input, i) => {
    input.tabIndex = i === 0 ? 0 : -1
    input.onfocus = () => {
      current.tabIndex = -1
      current = input
      current.tabIndex = 0
    }
    input.onclick = (e) => machine.dispatch({ type: 'pick', n: +input.value, shift: e.shiftKey })
    input.onkeydown = (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const next = checks[i + (e.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return
      next.focus()
      if (e.shiftKey) machine.dispatch({ type: 'pick', n: +next.value, shift: true })
    }
  })

  const search = dialog.querySelector<HTMLInputElement>('input[type=search]')!
  let cursor = -1
  search.oninput = () => { cursor = -1 }
  button('next').onclick = () => {
    const query = search.value.toLowerCase().trim()
    for (let i = 1; i <= rows.length; i++) {
      const n = (cursor + i) % rows.length
      const r = rows[n]
      if ([r.prompt, r.answer, r.from, ...r.words].some((word) => word?.toLowerCase().includes(query))) {
        cursor = n
        checks[n].focus()
        status.textContent = ''
        return
      }
    }
    status.textContent = 'No matching turn'
  }
  search.onkeydown = (e) => { if (e.key === 'Enter') button('next').click() }

  const clearFile = () => {
    if (save.hasAttribute('href')) URL.revokeObjectURL(save.href)
    save.removeAttribute('href')
  }
  preview.onclick = async () => {
    const turns = checks.filter((c) => c.checked).map((c) => c.value).join(',')
    const include = categories.filter((c) => c.checked).map((c) => c.value).join(',')
    editor.inert = true
    status.textContent = 'Preparing preview…'
    try {
      const result = await tower.call('exports/markdown' as never, { session, digest, turns, include } as never) as { filename: string; text: string }
      if (!dialog.open) return
      text.textContent = result.text
      save.href = URL.createObjectURL(new Blob([result.text], { type: 'text/markdown;charset=utf-8' }))
      save.download = result.filename
      status.textContent = ''
      editor.hidden = true
      reader.hidden = false
      text.scrollTop = 0
      text.focus()
    } catch (err) {
      status.textContent = (err as Error).message
    } finally {
      editor.inert = false
    }
  }
  button('copy').onclick = async () => {
    try {
      await copyText(text.textContent!)
      status.textContent = 'Markdown copied'
    } catch (err) {
      status.textContent = (err as Error).message
    }
  }
  button('back').onclick = () => {
    clearFile()
    status.textContent = ''
    reader.hidden = true
    editor.hidden = false
    preview.focus()
  }
  button('close').onclick = () => dialog.close()
  dialog.onkeydown = (e) => e.stopPropagation()
  dialog.oncancel = (e) => {
    if (!editor.hidden && machine.state().through) {
      e.preventDefault()
      machine.dispatch({ type: 'through' })
    }
  }
  dialog.onclose = () => { clearFile(); dialog.remove() }
  document.body.append(dialog)
  draw()
  dialog.showModal()
  if (chosen.length === 1) checks[chosen[0].n - 1].focus()
}
