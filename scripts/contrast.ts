/**
 * Contrast: every colour pair the renderers draw from the design tokens (`src/shared/design.ts`), measured as WCAG 2.x
 * contrast in both schemes against what AA asks: 4.5:1 for text, 3:1 for large text (24px, or 18.66px bold) and for
 * what identifies a control (a field's edge, a focus ring). Each pair is data below, named for where it is drawn: a
 * new use of a token as text, or a new surface under text, adds its pair here.
 *
 *   npm run tool:contrast            every pair in both schemes, failures marked; exits 1 on any failure
 *   npm run tool:contrast -- --fails only the failures
 *
 * A colour is a token of the scheme's palette, a colour role (`roles`, resolved to its token), a `#rrggbb`, or a mix as
 * `color-mix(in oklab, a p%, b)` draws it.
 * Project colours come from the config, so the project tones are measured on sample colours: the terminal's ANSI hues,
 * the kind of colour a config picks. A worker's title in its colour is fitted when drawn (`hueTextOn`), so each named
 * hue is fitted to a palette's card surfaces and measured on each, in every bundled theme too.
 */
import { readFileSync } from 'node:fs'
import themes from '../extensions/themes/extension.json' with { type: 'json' }
import { HUES, hueTextOn, mixOklab, palettes, roles, terminalTheme, type Scheme } from '../src/shared/design.ts'

type Palette = (typeof palettes)[Scheme]
type Token = { [K in keyof Palette]: Palette[K] extends string ? K : never }[keyof Palette]
type Role = keyof typeof roles
type Colour = Token | Role | `#${string}` | { mix: [Colour, number | Token, Colour] }
type Need = 'text' | 'large' | 'ui'
type Pair = { fg: Colour; bg: Colour; need: Need; where: string }

const MINIMUM: Record<Need, number> = { text: 4.5, large: 3, ui: 3 }
const PROJECT_SAMPLES = (['red', 'green', 'yellow', 'blue', 'magenta', 'cyan'] as const).map((hue) => terminalTheme('dark')[hue])

const mix = (a: Colour, percent: number | Token, b: Colour): Colour => ({ mix: [a, percent, b] })
const on = (fgs: Colour[], bgs: Colour[], need: Need, where: string): Pair[] => fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, need, where })))

const ATTENTION = ['needs', 'ready', 'working', 'broken'] as const
const PAPER: Colour[] = ['wall', 'panel', 'panel2']

const accentMark = { fg: 'panel', bg: 'accent', need: 'text', where: 'count badges, unseen notes, a moved anchor' } as const satisfies Pair

/** What a worker card draws, measured in every bundled theme as well, since each theme sets its own inks. */
const CARDS: Pair[] = [
  ...on(['ink', 'muted', 'faint', ...ATTENTION.map((a) => `${a}Text` as const)], [mix('ink', 7, 'panel')], 'text', 'a selected card (selectedFill)'),
  ...on(['ink', 'muted', 'faint', 'needsText'], [mix('needs', 7, 'panel'), mix('needs', 10, 'panel'), mix('needs', 14, 'panel')], 'text', 'a card that needs you: at rest, while washes show, selected'),
  ...on(['needsText'], [mix('needs', 16, 'panel')], 'text', "a card that needs you under the pointer, in Tower 3D's panels"),
]

const PAIRS: Pair[] = [
  ...on(['ink', 'muted', 'faint'], PAPER, 'text', 'the three text tiers'),
  ...on(['muted'], [mix('ink', 7, 'panel')], 'text', 'muted on selected fill'),
  ...on(['muted'], ['sunk'], 'text', 'the settings segmented control'),
  ...on(['ink'], ['sunk'], 'text', 'inline code and table heads in rendered words'),
  ...on(['ink', 'muted'], [mix('accent', 12, 'panel')], 'text', 'a prompt in the brief'),
  ...on(['ink', 'muted'], [mix('ink', 6, 'panel')], 'text', 'a worker’s message in the brief'),
  ...on(['ink', 'muted'], [mix('accent', 18, 'panel')], 'text', 'a chosen option of a listbox, a chosen document of an export'),
  ...on(['muted'], ['addedWash', 'removedWash'], 'text', "a diff line's +/- sign"),
  ...on(['ink'], ['addedWash', 'removedWash'], 'text', "a diff line's code with no syntax colours (the phone's ask)"),
  ...on(['muted'], ['addedGutter', 'removedGutter', mix('accent', 10, 'panel')], 'text', 'diff line numbers, hunk headers'),
  ...on(['accent'], ['panel', 'panel2'], 'text', 'links, a note’s re'),
  ...on(['accent'], [mix('accent', 8, 'panel')], 'text', 'the entry being read in a document’s contents'),
  ...ATTENTION.flatMap((a) => on([`${a}Text`], ['panel', 'panel2'], 'text', `${a} as text: a status`)),
  ...ATTENTION.flatMap((a) => on([`${a}Text`], ['wall'], 'text', `${a} as text: a status word in a main pane with no surface of its own`)),
  ...on(['offered'], ['panel', 'panel2'], 'text', 'offered as text: a badge'),
  ...on(['needsText'], [mix('needs', 8, 'panel')], 'text', 'a card that needs you'),
  ...CARDS,
  ...on(['needsText'], [mix('needs', 11, 'panel')], 'text', 'the ask bar'),
  ...on(['ink'], [mix('broken', 11, 'panel')], 'text', "a draft's conflict note"),
  accentMark,
  ...on(['added', 'removed'], ['panel', 'panel2'], 'text', '+N / −N counts'),
  ...on(['panel'], ['added', 'removed'], 'text', "a changed file's mark"),
  ...(['needs', 'ready', 'working', 'quiet', 'broken', 'offered'] as const).flatMap((a) =>
    on([`on${a[0].toUpperCase()}${a.slice(1)}` as Token], [a], 'text', a === 'needs' ? 'a needs pill, chip or tag, a stuck worker’s pill included' : `a ${a} pill, chip or tag`),
  ),
  ...on(['synKeyword', 'synString', 'synNumber', 'synComment', 'synTitle', 'synType', 'synAttr', 'synRegexp'], ['panel', 'addedWash', 'removedWash'], 'text', 'code syntax'),
  ...on(['ink', 'synKeyword', 'synString', 'synNumber', 'synComment', 'synTitle', 'synType', 'synAttr', 'synRegexp'], ['addedWord', 'removedWord'], 'text', "the words an edited line changed"),
  ...on(['onPrimary'], ['primary'], 'text', 'the primary action'),
  ...on(['ink', 'muted'], ['hover'], 'text', 'a row or menu item under the pointer'),
  ...on(['accent', 'muted'], ['hover', 'panel'], 'ui', "a menu item's pin, pinned or not, on a highlighted item or at rest"),
  ...on(['ink', 'muted'], [mix('ink', 7, 'panel')], 'text', 'a pressed participant of the brief, its name and count (selectedFill)'),
  ...on(['lineStrong'], ['panel', 'panel2'], 'ui', "a form field's edge"),
  ...on(['accent'], ['panel', 'panel2'], 'ui', 'the focus ring'),
  ...on(['accent'], ['panel', mix('accent', 12, 'panel'), mix('accent', 18, 'panel')], 'ui', 'a marked passage’s underline, on the page and on its own tint'),
  ...on(['ink'], [mix('accent', 12, 'panel'), mix('accent', 18, 'panel')], 'text', 'a marked passage, pointed at or not'),
  ...on(['ink'], ['panel2'], 'ui', 'the ring of a count of waits'),
  ...on(['broken'], ['sunk'], 'ui', 'a meter past hot'),
  ...on(['brokenText'], ['panel2'], 'ui', 'an invalid field'),
  ...on(['brokenText'], ['panel', 'hover'], 'text', "a new-worker chip's refusal word (taken, invalid), at rest and under the pointer; open, it keeps the hover fill"),
  ...on(['brokenText'], ['panel2'], 'ui', "Send home's icon in a compact worker head"),
  ...on(PROJECT_SAMPLES.map((p) => mix(p as Colour, 'pEdgeMix', 'ink')), ['panel2'], 'ui', 'a project’s focus ring and selected edge'),
]

const resolve = (p: Palette, c: Colour): string =>
  typeof c === 'object' ? mixOklab(resolve(p, c.mix[0]), percent(p, c.mix[1]), resolve(p, c.mix[2])) : c.startsWith('#') ? c : c in roles ? p[roles[c as Role]] : p[c as Token]

const percent = (p: Palette, k: number | Token) => (typeof k === 'number' ? k : parseFloat(p[k]))

const name = (c: Colour): string => (typeof c === 'object' ? `${name(c.mix[0])} ${c.mix[1]}% ${name(c.mix[2])}` : c)

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The surfaces a worker's title is fitted to: its panels and a selected card's fill. */
const TITLE_SURFACES: Colour[] = ['panel', 'panel2', mix('ink', 7, 'panel')]

/** What else a title sits on, unfitted: a card that needs you, at rest, while washes show and selected. */
const TITLE_UNDER: Colour[] = [mix('needs', 7, 'panel'), mix('needs', 10, 'panel'), mix('needs', 14, 'panel')]

/** Each named hue as a title's text, fitted to a palette's card surfaces, measured on each of them and on a needs-you card. */
const huedTitles = (p: Palette, scheme: Scheme, where: string) => {
  const fitted = TITLE_SURFACES.map((c) => resolve(p, c))
  return Object.entries(HUES).flatMap(([hue, hex]) => {
    const title = hueTextOn(hex, fitted) as `#${string}`
    return [...TITLE_SURFACES, ...TITLE_UNDER].map((bg) => {
      const ratio = contrast(title, resolve(p, bg))
      return { scheme, fg: title, bg, need: 'text' as Need, where: `${where}a worker's title in ${hue}`, ratio, ok: ratio >= MINIMUM.text }
    })
  })
}

const measured = (Object.keys(palettes) as Scheme[]).flatMap((scheme) => [
  ...PAIRS.map((pair) => {
    const ratio = contrast(resolve(palettes[scheme], pair.fg), resolve(palettes[scheme], pair.bg))
    return { scheme, ...pair, ratio, ok: ratio >= MINIMUM[pair.need] }
  }),
  ...huedTitles(palettes[scheme], scheme, ''),
])

// Each bundled theme declares a light palette and two dark ones (system and explicit choice).
for (const { title, file } of Object.values(themes.themes.page)) {
  const css = readFileSync(new URL(`../extensions/themes/${file}`, import.meta.url), 'utf8')
  const blocks = [...css.matchAll(/\{[^{}]*?\bcolor-scheme:\s*(light|dark);[^{}]*\}/g)]
  for (const scheme of ['light', 'dark'] as const) {
    const matching = blocks.filter(([, mode]) => mode === scheme)
    if (!matching.length) throw new Error(`${title}: missing ${scheme} palette`)
    for (const [block] of matching) {
      const token = (name: string) => {
        const variable = name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)
        const hex = block.match(new RegExp(`--${variable}:\\s*(#[0-9a-f]{6});`, 'i'))?.[1]
        if (!hex) throw new Error(`${title} ${scheme}: expected --${variable} as #rrggbb`)
        return hex
      }
      const palette = new Proxy({} as Palette, { get: (_, name: string) => token(name) })
      for (const pair of [accentMark, ...CARDS]) {
        const ratio = contrast(resolve(palette, pair.fg), resolve(palette, pair.bg))
        measured.push({ ...pair, scheme, where: `${title} ${pair.where}`, ratio, ok: ratio >= MINIMUM[pair.need] })
      }
      measured.push(...huedTitles(palette, scheme, `${title} `))
    }
  }
}

const shown = process.argv.includes('--fails') ? measured.filter((m) => !m.ok) : measured
for (const m of shown) {
  const pair = `${name(m.fg)} on ${name(m.bg)}`
  console.log(`${m.ok ? ' ' : '✗'} ${m.scheme.padEnd(5)} ${m.ratio.toFixed(2).padStart(5)} ≥ ${MINIMUM[m.need]}  ${pair.padEnd(44)} ${m.where}`)
}
const failed = measured.filter((m) => !m.ok).length
console.log(`${measured.length - failed} of ${measured.length} pairs reach AA${failed ? `, ${failed} fail` : ''}`)
process.exitCode = failed ? 1 : 0
