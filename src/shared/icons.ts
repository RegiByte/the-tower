import type { Gist } from './status-words.ts'
import { type Runtime, isRuntime } from './model.ts'

/** An icon on a 16 unit grid, `class="icon"` (sized by design.css's `--icon-s`, `--icon-m`) and hidden from assistive tech. */
const icon = (paint: string, body: string) => `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" ${paint}>${body}</svg>`
const stroke = (body: string, width = 1.3) => icon(`fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`, body)
const fill = (body: string) => icon('fill="currentColor"', body)

/**
 * The icons every renderer draws for the same things, as inline SVG in `currentColor`. An icon-only
 * control carries its name as `aria-label` and its tip as `data-tip`.
 */
export const ICON = {
  editor: stroke('<path d="M8 1.2 14 4.6v6.8L8 14.8 2 11.4V4.6z"/><path d="M2 4.6 8 8l6-3.4M8 8v6.8"/>'),
  finder: stroke('<path d="M1.5 3.5a1 1 0 0 1 1-1h3.6l1.4 1.6h6a1 1 0 0 1 1 1v7.4a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/><path d="M1.5 6.5h13"/>'),
  github: fill('<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>'),
  shell: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="m4.5 6 2 2-2 2M8.5 10.5h3"/>', 1.4),
  settings: stroke('<path d="M6.9 1.5h2.2l.4 1.9 1.3.7 1.8-.7 1.1 1.9-1.4 1.3v1.5l1.4 1.3-1.1 1.9-1.8-.7-1.3.7-.4 1.9H6.9l-.4-1.9-1.3-.7-1.8.7-1.1-1.9 1.4-1.3V6.6L2.3 5.3l1.1-1.9 1.8.7 1.3-.7z"/><circle cx="8" cy="8" r="2"/>'),
  stop: stroke('<circle cx="8" cy="8" r="6.2"/><rect x="5.6" y="5.6" width="4.8" height="4.8" rx=".6" fill="currentColor" stroke="none"/>'),
  play: fill('<path d="M4.5 2.8v10.4a.6.6 0 0 0 .9.5l8.1-5.2a.6.6 0 0 0 0-1L5.4 2.3a.6.6 0 0 0-.9.5z"/>'),
  system: stroke('<circle cx="8" cy="8" r="5.8"/><path d="M8 2.2v11.6a5.8 5.8 0 0 0 0-11.6z" fill="currentColor"/>'),
  light: stroke('<circle cx="8" cy="8" r="3"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M3.2 12.8l1.1-1.1M11.7 4.3l1.1-1.1"/>'),
  dark: stroke('<path d="M13.6 10.2A5.9 5.9 0 0 1 5.8 2.4a5.9 5.9 0 1 0 7.8 7.8z"/>'),
  remote: stroke('<path d="M9 2h5v5M14 2 7 9M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5"/>', 1.4),
  close: stroke('<path d="m4 4 8 8M12 4l-8 8"/>', 1.6),
  info: stroke('<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".5" fill="currentColor"/>'),
  help: stroke('<circle cx="8" cy="8" r="6.2"/><path d="M6.1 6.2a2 2 0 1 1 2.8 1.8c-.6.3-.9.7-.9 1.3v.3"/><circle cx="8" cy="11.6" r=".5" fill="currentColor"/>'),
  sidebar: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 2.5v11"/>'),
  draft: stroke('<path d="M10.8 2.2 13.8 5.2 5.5 13.5l-3.6.6.6-3.6z"/><path d="m9.3 3.7 3 3"/>'),
  branch: stroke('<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="4.5" r="1.5"/><path d="M4.5 5v6M11.5 6c0 3.2-7 2.3-7 5"/>'),
  lock: stroke('<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2M8 10v1.5"/>'),
  person: stroke('<circle cx="8" cy="5.5" r="2.8"/><path d="M2.5 14c.6-2.9 2.8-4.3 5.5-4.3s4.9 1.4 5.5 4.3"/>'),
  export: stroke('<path d="M8 2.5v7.5M5 5.5l3-3 3 3"/><path d="M3 9.5v4h10v-4"/>'),
  thread: stroke('<path d="M2.5 3.5h11v7.5H7.2L4.2 13.5V11H2.5z"/>'),
  react: stroke('<path d="M13.7 8.3A5.7 5.7 0 1 1 7.7 2.3"/><path d="M5.6 9.6s.9 1.3 2.4 1.3 2.4-1.3 2.4-1.3M6 6.4h.01M10 6.4h.01M11 3.5h4M13 1.5v4"/>', 1.4),
  archive: stroke('<rect x="1.5" y="2.5" width="13" height="3.2" rx=".8"/><path d="M2.5 5.7v6.8a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V5.7M6.5 8.5h3"/>'),
  collection: stroke('<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 8h11M8 2.5v11"/>'),
  tidy: stroke('<path d="M9.4 2.4a1 1 0 0 1 1.4 0l2.8 2.8a1 1 0 0 1 0 1.4L7.2 13H4.6l-2.2-2.2a1 1 0 0 1 0-1.4z"/><path d="m5.6 6.2 4.2 4.2M7.2 13H14"/>'),
  hub: stroke('<path d="M2 7.5 8 2.5l6 5"/><path d="M3.8 6.2v7.3h8.4V6.2M6.6 13.5v-3.6h2.8v3.6"/>'),
  repo: stroke('<path d="M3.5 12.2V3a.5.5 0 0 1 .5-.5h8.5v8.4H4.8a1.3 1.3 0 0 0 0 2.6h7.7"/>'),
  resume: stroke('<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M12 1.8v3H9"/>', 1.4),
  letGo: stroke('<path d="M6.5 4.5H5a3.5 3.5 0 0 0 0 7h1.5M9.5 4.5H11a3.5 3.5 0 0 1 0 7H9.5"/><path d="M8 1.5v1.6M8 12.9v1.6"/>', 1.4),
  sendHome: stroke('<path d="M1.5 7.2 8 1.8l6.5 5.4"/><path d="M8 7.6V5.8"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 7.6h6a1.2 1.2 0 0 1 1.2 1.2v4a1.2 1.2 0 0 1-1.2 1.2H5a1.2 1.2 0 0 1-1.2-1.2v-4A1.2 1.2 0 0 1 5 7.6zM5.8 9.4v1.7h1.6V9.4zM8.6 9.4v1.7h1.6V9.4z"/>'),
  plus: stroke('<path d="M8 3v10M3 8h10"/>', 1.6),
  attach: stroke('<path d="M13.2 7.6 8 12.8a3.3 3.3 0 0 1-4.7-4.7l5.6-5.6a2.2 2.2 0 0 1 3.1 3.1L6.4 11.2a1.1 1.1 0 0 1-1.6-1.6L9.9 4.5"/>', 1.4),
  search: stroke('<circle cx="7" cy="7" r="4.6"/><path d="m10.4 10.4 3.6 3.6"/>', 1.5),
  caret: stroke('<path d="m4 6 4 4 4-4"/>', 1.6),
  back: stroke('<path d="m10 4-4 4 4 4"/>', 1.6),
  snooze: stroke('<circle cx="8" cy="9" r="5"/><path d="M8 6.5V9l1.6 1.4M2.6 3.4 4.6 1.9M13.4 3.4l-2-1.5"/>'),
  check: stroke('<path d="m3.5 8.5 3 3 6-7"/>', 2),
  warn: stroke('<path d="M7.1 2.6a1 1 0 0 1 1.8 0l5.4 9.9a1 1 0 0 1-.9 1.5H2.6a1 1 0 0 1-.9-1.5z"/><path d="M8 6.3v3.2"/><circle cx="8" cy="11.6" r=".5" fill="currentColor"/>'),
  shield: stroke('<path d="M8 1.8 13 3.6v4.1c0 3.1-2.1 5.5-5 6.5-2.9-1-5-3.4-5-6.5V3.6z"/>', 1.4),
  shieldCheck: stroke('<path d="M8 1.8 13 3.6v4.1c0 3.1-2.1 5.5-5 6.5-2.9-1-5-3.4-5-6.5V3.6z"/><path d="m5.6 7.9 1.7 1.7 3.2-3.3"/>', 1.4),
  shieldX: stroke('<path d="M8 1.8 13 3.6v4.1c0 3.1-2.1 5.5-5 6.5-2.9-1-5-3.4-5-6.5V3.6z"/><path d="m6 6 4 4M10 6l-4 4"/>', 1.4),
  shieldDash: stroke('<path d="M8 1.8 13 3.6v4.1c0 3.1-2.1 5.5-5 6.5-2.9-1-5-3.4-5-6.5V3.6z"/><path d="M5.75 8h4.5"/>', 1.4),
  power: stroke('<path d="M8 2v5.5"/><path d="M4.6 4.2a5 5 0 1 0 6.8 0"/>', 1.4),
  diff: stroke('<path d="M5 2.5v6M2 5.5h6M2 12.5h6"/><path d="M11 2.5v11M9 11.5l2 2 2-2"/>'),
  compact: stroke('<path d="M3 4h10M3 8h10M3 12h10"/>'),
  answer: stroke('<path d="M3.5 2.5v5a2.5 2.5 0 0 0 2.5 2.5h7"/><path d="m10.5 7.5 2.5 2.5-2.5 2.5"/>', 1.4),
  prompt: stroke('<path d="m5.5 3.5 4.5 4.5-4.5 4.5"/>', 1.8),
  page: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 5.5h13"/>'),
  doc: stroke('<path d="M3.5 1.5h6l3 3v10h-9z"/><path d="M9.5 1.5v3h3M5.5 8h5M5.5 10.5h5"/>'),
  globe: stroke('<circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c-3.2 3.4-3.2 9 0 12.4M8 1.8c3.2 3.4 3.2 9 0 12.4"/>'),
  music: stroke('<path d="M6 12V3.2l7-1.4v8.7"/><circle cx="4.2" cy="12" r="1.8" fill="currentColor"/><circle cx="11.2" cy="10.5" r="1.8" fill="currentColor"/>'),
  silent: stroke('<path d="M6 12V3.2l7-1.4v8.7"/><circle cx="4.2" cy="12" r="1.8" fill="currentColor"/><circle cx="11.2" cy="10.5" r="1.8" fill="currentColor"/><path d="m1.5 1.5 13 13"/>'),
  more: fill('<circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/>'),
  grip: fill('<circle cx="6" cy="3.5" r="1.1"/><circle cx="10" cy="3.5" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12.5" r="1.1"/><circle cx="10" cy="12.5" r="1.1"/>'),
  contents: stroke('<path d="M5.5 4h8M5.5 8h8M7.5 12h6"/><circle cx="2.8" cy="4" r=".6" fill="currentColor"/><circle cx="2.8" cy="8" r=".6" fill="currentColor"/><circle cx="4.8" cy="12" r=".6" fill="currentColor"/>'),
  columnLeft: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M3.8 5.5h5M3.8 8h5M3.8 10.5h5"/>'),
  columnCenter: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h5"/>'),
  columnRight: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M7.2 5.5h5M7.2 8h5M7.2 10.5h5"/>'),
  widthFull: stroke('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M4 8h8M5.6 6.4 4 8l1.6 1.6M10.4 6.4 12 8l-1.6 1.6"/>'),
  pin: stroke('<path class="pin-head" d="M6.5 1.8h3v3.6l2.5 3v1H4v-1l2.5-3z"/><path d="M5.5 1.8h5M8 9.4v4.8"/>'),
  copy: stroke('<rect x="5.5" y="5.5" width="8" height="8" rx="1.2"/><path d="M10.5 5.5V3.7a1.2 1.2 0 0 0-1.2-1.2H3.7a1.2 1.2 0 0 0-1.2 1.2v5.6a1.2 1.2 0 0 0 1.2 1.2h1.8"/>'),
  extensions: stroke('<path d="M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5z"/><path d="M11.25 9v4.5M9 11.25h4.5"/>', 1.4),
  tower: stroke('<path d="M4 14.5V2.5h8v12M2.5 14.5h11"/><path d="M6 5h1M9 5h1M6 8h1M9 8h1M6 11h1M9 11h1"/>', 1.4),
}

/** The name of one of `ICON`'s icons. @since 2.20 */
export type IconName = keyof typeof ICON

/** An extension's own glyph, by its path below its client folder: an SVG file, named relative, without "..". */
export const SVG_PATH = /^(?!\/)(?!.*\.\.)[A-Za-z0-9._/-]+\.svg$/

/** A mark drawn on a 24 unit grid, set on the icons' 16. */
const on24 = (body: string) => fill(`<g transform="scale(.6667)" fill-rule="evenodd">${body}</g>`)

/**
 * Each runtime's mark, by `RUNTIMES`' key, each the trademark of its owner, naming the runtime: Claude's for Claude
 * Code, OpenAI's for Codex. Claude's is Simple Icons' (CC0); OpenAI's and opencode's are Lobe Icons' (MIT, © 2023
 * LobeHub): `THIRD_PARTY.md`.
 */
const RUNTIME_ICON: Record<Runtime, string> = {
  claude: on24('<path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/>'),
  codex: on24('<path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/>'),
  opencode: on24('<path d="M16 6H8v12h8V6zm4 16H4V2h16v20z"/>'),
}

/** A worker's face by the runtime it runs (`Card.runtime`): its runtime's mark, or a shell for a runtime the tower doesn't name. @since 2.154 */
export const runtimeIcon = (runtime: string) => (isRuntime(runtime) ? RUNTIME_ICON[runtime] : ICON.shell)

/** The name of a remote's icon: GitHub's mark for github.com, an outward arrow for any other host. @since 2.203 */
export const originIconName = (url: string): IconName => (new URL(url).hostname === 'github.com' ? 'github' : 'remote')

/** A remote's icon (`originIconName`). */
export const originIcon = (url: string) => ICON[originIconName(url)]

/** The name of a shelf entry's icon by its kind. @since 2.203 */
export const SHELF_ICON_NAME = { html: 'page', md: 'doc', url: 'globe', link: 'remote', renderer: 'tower' } as const satisfies Record<string, IconName>

/** A shelf entry's icon by its kind. */
export const SHELF_ICON = Object.fromEntries(Object.entries(SHELF_ICON_NAME).map(([kind, name]) => [kind, ICON[name]])) as Record<keyof typeof SHELF_ICON_NAME, string>

/** The icon a gist's kind draws before its words, for `GIST_MARK`'s text marks (`/lib/cards.js`). */
export const GIST_ICON: Record<Gist['kind'], string> = {
  broken: ICON.close, blocked: ICON.warn, asks: ICON.warn, compacts: ICON.compact, runs: ICON.settings, answer: ICON.answer, prompt: ICON.prompt,
}

/** The marks shared words carry as text (`⎇ tower/odin-07`, worker-details.ts), each with the icon drawn in its place. */
const MARK_ICON: Record<string, string> = { '⎇': ICON.branch, '◇': ICON.thread, '▤': ICON.archive }

/** Escaped html of shared words with their marks drawn as icons: a mark stands alone between spaces or at an edge. */
export const withIcons = (html: string) => html.replace(/(?<=^|\s)[⎇◇▤](?=\s|$)/g, (mark) => MARK_ICON[mark])
