import { SOUNDS } from '/lib/cards.js'
import { alertsSection, changesSection, faceInstalled, markdownSection, keepingTyped, prefSections, screenSection, settingsHtml, sidebarSection, soundSection, tipsSection, wirePrefs } from '/lib/settings.js'
import { ICON, morphPanel } from '/lib/view.js'
import { $ } from './kit.js'

/**
 * @import { Ring, Sound } from '/lib/cards.js'
 * @import { Loop } from '/lib/machine.js'
 * @import { ScreenGroup, SectionChoice, SectionState } from '/lib/settings.js'
 * @import { Viewer } from '/lib/viewer.js'
 * @import { PageState, PageEvent } from './page.js'
 */

/**
 * @typedef {{
 *   page: Loop<PageState, PageEvent>,
 *   viewer: () => Viewer,
 *   playSound: ({ notes, wave, step }: (typeof SOUNDS)[Sound]) => void,
 *   screens: () => ScreenGroup[],
 *   screen: (region: string, on: boolean) => void,
 *   sections: () => SectionChoice[],
 *   section: (view: string, state: SectionState) => void,
 * }} SettingsPaneDeps
 */

/**
 * The settings popover (`/lib/settings.js`): alerts, how often a wait rings and its sounds, the viewer's appearance,
 * how the brief draws markdown and the sidebar's sections, drawn again while open whenever what it shows may have changed.
 * @param {SettingsPaneDeps} deps
 */
export function settingsPane(deps) {
  const { page, viewer, playSound, screens, screen, sections, section } = deps
  /** @param {Ring} next */
  function chooseRing(next) {
    page.dispatch({ type: 'ring', ring: next })
    drawSettings()
  }

  const drawSettings = () => $('settings').open && paintSettings()

  function paintSettings() {
    const html = settingsHtml([alertsSection(Notification.permission), soundSection(page.state().attending.ring), ...prefSections(tower.prefs.get(), faceInstalled), markdownSection(viewer().briefMarkdown), changesSection(viewer().changesTree), sidebarSection(sections()), screenSection(screens()), tipsSection(viewer().tips, viewer().tipsDismissed.length)])
    keepingTyped($('settings').body, () => morphPanel($('settings').body, html))
  }

  $('settings-open').innerHTML = ICON.settings

  $('settings').addEventListener('openchange', (e) => /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value && paintSettings())

  $('settings').addEventListener('click', async (e) => {
    const el = /** @type {Element} */ (e.target).closest('[data-alerts-ask], [data-sound-play]')
    if (!el) return
    if (el.matches('[data-alerts-ask]')) return (await Notification.requestPermission(), drawSettings())
    playSound(SOUNDS[/** @type {Sound} */ (/** @type {HTMLElement} */ (el).dataset.soundPlay)])
  })

  $('settings').addEventListener('valuechange', (e) => {
    const el = /** @type {HTMLElement} */ (e.target)
    const value = /** @type {CustomEvent<{ value: string | null }>} */ (e).detail.value
    if (!el.matches('tower-choice') || value === null) return
    if (el.hasAttribute('data-section-state')) return section(/** @type {string} */ (/** @type {HTMLElement} */ (el.closest('[data-section-view]')).dataset.sectionView), /** @type {SectionState} */ (value))
    if (el.hasAttribute('data-on-screen')) return screen(/** @type {string} */ (/** @type {HTMLElement} */ (el.closest('[data-screen-region]')).dataset.screenRegion), value === 'on')
    if (el.hasAttribute('data-ring-choice')) return chooseRing(/** @type {Ring} */ (value))
  })

  wirePrefs($('settings'), tower.prefs.set)

  return { drawSettings }
}
