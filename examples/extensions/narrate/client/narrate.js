/**
 * Narration's commands, run by renderers that import client modules: `speak` is offered on every markdown or text item
 * and file a worker showed, on each section and sub-section of a markdown document, each prompt and answer of a brief
 * and each passage picked in a shown file; `fromHere`
 * on each section and sub-section of a markdown document; `pause`, `resume` and `stop` in the palette. Each reads through `window.tower`, as any renderer
 * does, and speaks through `voice.js`: the voice command when narrate's settings set one, else the browser's own
 * speech. While it reads, the part being read is marked on the page's bus (a document draws its section marked) and a
 * player says what is read, with its speed, Pause and Stop.
 */
import { textOf } from '/lib/board.js'
import { openPlayer } from './player.js'
import { speedOf, speedWords, step } from './speed.js'
import * as voice from './voice.js'

/** Narration's capability, which its marks on the bus are put under. */
const CAP = 'narrate'

/** What a part being read is marked with. */
const LISTENING = { label: 'Listening' }

/** Markdown as it is read aloud: headings, emphasis, code fences and link targets left out. */
export const spoken = (markdown) =>
  markdown
    .replace(/^```.*$/gm, '')
    .replace(/^\s{0,3}(#+|[-*+]|\d+\.)\s+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]+/g, '')
    .trim()

/** The sections the page holds of the document `of` names, in their order. */
const sectionsOf = (bus, of) => bus.under(of, 'section').sort((a, b) => a.value.n - b.value.n)

/**
 * What a document is read as from a sub-section to its end: the sub-section, the sub-sections of its section that
 * follow it, each read once (one within another is read with it), then the sections after its own.
 */
const fromSubsection = (bus, target) => {
  const { of, section, from } = target.value
  const run = []
  for (const s of bus.under(of, 'subsection').sort((a, b) => a.value.from - b.value.from))
    if (s.value.section === section && s.value.from >= from && (!run.length || s.value.from > run.at(-1).value.to)) run.push(s)
  return [...run, ...sectionsOf(bus, of).filter((s) => s.value.n > section)]
}

/** What a subject being read is called in the notice: a section's heading, an item's tag, a file's name, a passage's file and lines, a message's number. */
const nameOf = (subject) => {
  const v = subject.value
  if (subject.kind === 'passage') return `a passage of ${v.file?.split('/').pop() ?? 'the document'}${v.from === undefined ? '' : v.from === v.to ? ` (line ${v.from})` : ` (lines ${v.from}–${v.to})`}`
  if (subject.kind === 'section') return v.heading ?? v.title ?? 'the opening'
  if (subject.kind === 'subsection') return v.heading
  if (subject.kind === 'said') return v.side === 'prompt' ? 'the prompt' : v.side === 'answer' ? 'the answer' : v.side === 'error' ? 'the error' : "Claude's words"
  if (subject.kind === 'shown') return v.target.split('/').pop()
  if (subject.kind === 'message') return `m${v.n}`
  return v.tag ?? v.id ?? subject.key
}

/**
 * A narration's track over `subjects`, read in order: the one sounding marked on the bus and named in the player,
 * with its speed and Stop, until it ends.
 */
const tracking = (tower, kit, subjects) => {
  let marked
  let notice
  const mark = (key) => {
    if (marked) kit.bus.mark(marked, CAP, undefined)
    marked = key
    if (key) kit.bus.mark(key, CAP, LISTENING)
  }
  return {
    at(part) {
      const s = subjects[part]
      mark(s.key)
      const words = `Listening · ${nameOf(s)}${subjects.length > 1 ? ` (${part + 1} of ${subjects.length})` : ''}`
      if (notice) notice.say(words)
      else notice = openPlayer({ tower, words, stop: voice.stop })
    },
    end() {
      mark(undefined)
      notice?.close()
    },
  }
}

/** Reads `subjects` aloud in order, each one's text wherever the subject says it is. */
async function read({ tower, kit }, subjects) {
  const [texts, { command }, speed] = await Promise.all([Promise.all(subjects.map((s) => textOf(tower, s))), tower.get('narrate/voice'), speedOf(tower)])
  voice.setSpeed(speed)
  const parts = texts.map(spoken)
  const track = tracking(tower, kit, subjects)
  return command ? voice.speakCommand(tower, parts, kit.toast, track) : voice.speakBrowser(parts, track)
}

/**
 * Reads the subject aloud: a section, a sub-section or a prompt alone; a document the page draws by sections, section
 * by section from the first; anything else, its text.
 */
export function speak(ctx) {
  const { target, kit } = ctx
  const sections = target.kind === 'section' || target.kind === 'subsection' ? [] : sectionsOf(kit.bus, target.key)
  return read(ctx, sections.length ? sections : [target])
}

/** Reads a document aloud from this section or sub-section to its end, part by part. */
export function fromHere(ctx) {
  const { target, kit } = ctx
  if (target.kind === 'subsection') return read(ctx, fromSubsection(kit.bus, target))
  return read(ctx, sectionsOf(kit.bus, target.value.of).filter((s) => s.value.n >= target.value.n))
}

/** Pauses reading where it is. */
export function pause() {
  voice.pause()
}

/** Goes on reading from where it was paused. */
export function resume() {
  voice.resume()
}

/** Stops reading. */
export function stop() {
  voice.stop()
}

/** The viewer's speed stepped `by` along the speeds, read at from now, and toasted. */
async function stepSpeed({ tower, kit }, by) {
  kit.toast(`Reading at ${speedWords(await step(tower, by))}`)
}

/** Reads a step faster, from now and from then on. */
export function faster(ctx) {
  return stepSpeed(ctx, 1)
}

/** Reads a step slower, from now and from then on. */
export function slower(ctx) {
  return stepSpeed(ctx, -1)
}
