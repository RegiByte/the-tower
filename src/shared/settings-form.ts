import { esc } from './cards.ts'
import { choiceHtml } from './elements.ts'
import type { FloorSet, OfferedSetting } from './settings-offered.ts'

/** The form an extension's offered settings draw in the settings dialog, or in a view of its own (`settings-offered.ts`). */

/** One setting's row: its title, the control holding `value`, its description, and each floor setting its own. */
const settingHtml = (id: string, setting: OfferedSetting, value: unknown, floors: FloorSet[], why: string | undefined) => {
  const choices = setting.type === 'boolean' ? [false, true] : setting.enum
  const control = choices
    ? choiceHtml({
        label: setting.title,
        value: JSON.stringify(value),
        attrs: `data-setting="${esc(setting.key)}"`,
        options: choices.map((c) => ({ value: JSON.stringify(c), label: setting.type === 'boolean' ? (c ? 'On' : 'Off') : String(c), tip: `${setting.title}: ${String(c)}`, data: { 'setting-value': JSON.stringify(c) } })),
      })
    : `<input data-setting="${esc(setting.key)}" aria-label="${esc(setting.title)}" value="${esc(value === undefined ? '' : String(value))}"${setting.type === 'string' ? ' spellcheck="false" autocomplete="off"' : ' inputmode="decimal"'}>`
  return `<div class="setting" data-setting-row="${esc(setting.key)}" data-extension="${esc(id)}"><span class="lbl">${esc(setting.title)}</span>${control}${
    setting.description ? `<small class="means">${esc(setting.description)}</small>` : ''}${why ? `<small class="why">${esc(why)}</small>` : ''}${floors
    .map((f) => `<small class="floor-set">set on ${esc(f.floor)}: <b>${esc(JSON.stringify(f.value))}</b>, changed at <code>${esc(f.at)}</code> in the config</small>`)
    .join('')}</div>`
}

/**
 * The rows of an extension's settings `offered`, each control holding its system value from `values`, `floors` those a
 * floor sets of its own by key, `why` a field's refusal by key: what an extension's own view draws too, inside a
 * section (`section` of `/lib/settings.js`). A `valuechange` on a `tower-choice[data-setting]` says a choice (its value
 * JSON), and a `change` on an `input[data-setting]` a field's text to check (`checkedSetting`). @since 2.47
 */
export const settingsFormHtml = (id: string, offered: OfferedSetting[], values: Record<string, unknown>, floors: Record<string, FloorSet[]> = {}, why: Record<string, string> = {}) =>
  offered.map((s) => settingHtml(id, s, values[s.key], floors[s.key] ?? [], why[s.key])).join('')

/** The look of the rows, under `.settings` (`settingsCss`). @since 2.47 */
export const settingsFormCss = `
.settings .setting { display: grid; grid-template-columns: minmax(0, 1fr) minmax(12rem, 26rem); align-items: center; gap: var(--sp-2xs) var(--sp-m); font-size: var(--fs-s); }
.settings .setting > small { grid-column: 1 / -1; color: var(--muted); font-size: var(--fs-xs); }
.settings .setting > .why { color: var(--broken-text); }
.settings .setting > .floor-set code { font: var(--fs-xs)/1.3 var(--mono); }
.settings .setting input { width: 100%; min-width: 0; font: var(--fs-m)/1.3 var(--ui); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line-strong);
  border-radius: var(--radius-control); padding: var(--sp-xs) var(--sp-m); }
.settings .setting input:focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
`
