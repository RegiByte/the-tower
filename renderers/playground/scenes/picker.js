import { fail } from '../checks.js'

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'picker',
  title: '<tower-picker>',
  about: 'Open with ↓ or click. Paste m42, @HUGIN-05, m99. Try a reply (m43) or toggle a chosen worker.',
  size: [460, 510],
  css: `.field { display: flex; align-items: center; gap: var(--sp-s); border: 1px solid var(--line-strong);
    background: var(--panel); padding: var(--sp-xs) var(--sp-s); border-radius: var(--radius-control); }
    tower-picker { flex: 1; }
    output { display: block; margin-bottom: var(--sp-m); }`,
  html: () => '<output></output><div class="field">From <tower-picker label="Sources" placeholder="Find a worker, thread or conversation" data-owned="children"></tower-picker></div>',
  async wire(doc, win) {
    const { pickable } = await import('/lib/elements.js')
    await import('/lib-ui/picker.js')
    const picker = doc.querySelector('tower-picker')
    if (!picker) throw new Error('Missing picker')
    const cards = ['HUGIN-05', 'TYR-12', 'ODIN-07', 'SIF-13', 'LOKI-04'].map((callsign, i) => ({
      id: callsign, callsign, lineage: [{ id: callsign }], project: 'lab', runtime: i ? 'claude' : 'codex',
      onDuty: i !== 2, status: 'working', attention: 'working', enteredAt: -i * 3600000,
    }))
    const board = /** @type {any} */ ({ floors: [{ cards }], adds: {
      'card:HUGIN-05': { badges: [{label:'designer'}], lines: [{text:'Review the keyboard flow'}] },
      'card:TYR-12': { lines: [{text:'Board updates'}] },
    } })
    const threads = ['Keyboard navigation', 'Shipping the new search'].map((firstLine, i) => ({
      root: 42 + i * 5, firstLine, participants: [], size: 3, home: '#design', lastAt: '',
    }))
    picker.search = async q => {
      const query = q.toLowerCase()
      const matches = threads.filter(t => !q || query === 'm' + t.root || (query === 'm43' && t.root === 42) || t.firstLine.toLowerCase().includes(query))
      return pickable(q, { board, now: 0, kinds: ['thread', 'worker', 'direct'],
        threads: { threads: matches, names: {}, total: matches.length }, nearby: { threads, names: {}, total: threads.length },
        direct: [{ id: 'HUGIN-05', label: 'You and HUGIN-05', hint: '12 messages · yesterday' }],
      })
    }
    const chosen = new Map([['worker:HUGIN-05', 'HUGIN-05']])
    const draw = () => {
      picker.setAttribute('chosen', JSON.stringify([...chosen.keys()]))
      const output = doc.querySelector('output')
      if (output) output.textContent = 'Chosen · ' + ([...chosen.values()].join(', ') || 'None')
    }
    draw()
    const keys = /** @type {string[]} */ ([])
    picker.addEventListener('boundary', e => keys.push(/** @type {CustomEvent} */ (e).detail.key))
    picker.addEventListener('pick', e => {
      const { add, remove } = /** @type {CustomEvent} */ (e).detail
      for (const row of add) chosen.set(row.key, row.label)
      for (const row of remove) chosen.delete(row.key)
      draw()
    })
    return {
      focus: () => (win.focus(), picker.box.focus(), true),
      check: () => {
        if (picker.open || [...chosen.values()].join() !== 'HUGIN-05,Keyboard navigation' || keys.join() !== 'ArrowLeft,Backspace') fail('picked thread, closed and handed off keys', [[...chosen], keys])
        return true
      },
    }
  },
}
