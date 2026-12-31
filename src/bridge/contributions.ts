import { capabilityOf, type ExtensionView, Manifest } from '../shared/extensions.ts'
import { foldAdds } from '../shared/regions.ts'
import { zodOf } from '../shared/json-schema.ts'
import { shapesFingerprint, shapesOf } from './shapes.ts'
import { offeredSettings, type OfferedSetting } from '../shared/settings-offered.ts'

/** The settings a manifest's schema offers in the settings dialog, when it marks any. */
const offeredOf = (manifest: Manifest): { offeredSettings?: OfferedSetting[] } => {
  const { offered } = offeredSettings(manifest.settings)
  return offered.length ? { offeredSettings: offered } : {}
}

const discovery = (manifest: Manifest): Partial<ExtensionView> => {
  const renderers = Object.entries(manifest.renderers ?? {}).filter(([, r]) => r.listed !== false).map(([name]) => name)
  const adds = Object.fromEntries(Object.entries(manifest.folds ?? {}).map(([kind, fold]) => [kind, foldAdds(fold)] as const).filter(([, parts]) => parts.length))
  const optsInto = Object.fromEntries(Object.entries(manifest.folds ?? {}).flatMap(([kind, fold]) => (fold.optsInto ? [[kind, fold.optsInto] as const] : [])))
  const properties = (manifest.settings as { properties?: Record<string, unknown> } | undefined)?.properties
  return {
    ...(Object.keys(adds).length && { adds }),
    ...(Object.keys(optsInto).length && { optsInto }),
    ...(manifest.themes && { themes: manifest.themes }),
    ...(manifest.triggers && { triggers: Object.keys(manifest.triggers) }),
    ...(manifest.collections && { collections: Object.keys(manifest.collections) }),
    ...(renderers.length && { renderers }),
    ...(properties && { settingKeys: Object.keys(properties) }),
  }
}

/** A manifest's slots as the board shows them. */
const slotsOf = (manifest: Manifest | undefined): ExtensionView['slots'] =>
  Object.entries(manifest?.slots ?? {}).map(([name, slot]) => ({ name, scope: slot.scope ?? 'system', when: slot.when }))

/** A manifest's verbs as the board shows them, by qualified name. */
const verbsOf = (manifest: Manifest | undefined): ExtensionView['verbs'] =>
  Object.entries(manifest?.verbs ?? {}).map(([name, v]) => ({
    name: `${capabilityOf(manifest!)}/${name}`,
    scope: v.scope,
    ...(v.description !== undefined && { description: v.description }),
    ...(v.words && { words: v.words }),
    ...(v.deprecated && { deprecated: v.deprecated }),
  }))

/** A manifest's reads as the board shows them, by path below its capability. */
const readsOf = (manifest: Manifest | undefined): ExtensionView['reads'] =>
  Object.entries(manifest?.reads ?? {}).map(([path, r]) => ({
    path,
    scope: r.scope,
    ...(r.description !== undefined && { description: r.description }),
    ...(r.deprecated && { deprecated: r.deprecated }),
  }))

/** A manifest's session facts as the board shows them. */
const factsOf = (manifest: Manifest | undefined): ExtensionView['facts'] =>
  Object.entries(manifest?.facts ?? {}).map(([name, f]) => ({
    name,
    ...(f.description !== undefined && { description: f.description }),
    ...(f.writable && { writable: f.writable }),
  }))

/** A manifest's client commands as the board shows them. */
const commandsOf = (manifest: Manifest | undefined): ExtensionView['commands'] =>
  Object.entries(manifest?.commands ?? {}).map(([name, c]) => ({
    name,
    module: c.module,
    export: c.export,
    words: c.words,
    ...(c.on && { on: c.on }),
    ...(c.accepts && { accepts: c.accepts }),
    ...(c.keys && { keys: c.keys }),
    ...(c.optsOut && { optsOut: c.optsOut }),
    ...(c.deprecated && { deprecated: c.deprecated }),
  }))
/** A manifest's views as the board shows them, qualified. */
const viewsOf = (manifest: Manifest | undefined): ExtensionView['views'] =>
  Object.entries(manifest?.views ?? {}).map(([name, { module, export: exported, ...view }]) => ({ id: `${capabilityOf(manifest!)}/${name}`, module, export: exported, ...view }))

/** The regions a manifest's views declare, by id. */
const regionsOf = (manifest: Manifest | undefined): ExtensionView['regions'] => Object.entries(manifest?.regions ?? {}).map(([id, { layout: _, ...region }]) => ({ id, ...region }))

/** The default layout of the regions a manifest declares, by id: none when it gives none. */
const layoutsOf = (manifest: Manifest | undefined): Pick<ExtensionView, 'layout'> => {
  const given = Object.entries(manifest?.regions ?? {}).flatMap(([id, region]) => (region.layout ? [[id, region.layout] as const] : []))
  return given.length ? { layout: Object.fromEntries(given) } : {}
}

/** A manifest's own subject kinds as the board shows them, qualified. */
const subjectsOf = (manifest: Manifest | undefined): ExtensionView['subjects'] =>
  Object.entries(manifest?.subjects ?? {}).map(([kind, s]) => ({ kind: `${capabilityOf(manifest!)}.${kind}`, in: s.in, ...(s.list !== undefined && { list: s.list }), ...(s.threads && { threads: true as const }) }))

/** The spawn fields a manifest's form draws, when it has any. */
const spawnOf = (manifest: Manifest | undefined): Pick<ExtensionView, 'spawn'> => {
  const fields = Object.entries(manifest?.spawn?.fields ?? {})
    .filter(([, f]) => f.form !== false)
    .map(([name, f]) => ({ name, words: f.words, ...(f.options && { options: f.options.from }) }))
  return fields.length ? { spawn: { fields } } : {}
}

const declarationsOf = (manifest: Manifest | undefined) => ({
  verbs: verbsOf(manifest),
  reads: readsOf(manifest),
  facts: factsOf(manifest),
  commands: commandsOf(manifest),
  slots: slotsOf(manifest),
  subjects: subjectsOf(manifest),
  views: viewsOf(manifest),
  regions: regionsOf(manifest),
  ...layoutsOf(manifest),
  ...(manifest && discovery(manifest)),
})

/** The fingerprint of the shapes a manifest declares, when it declares any. */
const fingerprintOf = (manifest: Manifest | undefined): Pick<ExtensionView, 'shapesFingerprint'> => {
  const shapes = manifest && shapesOf(manifest)
  return shapes && Object.keys(shapes).length ? { shapesFingerprint: shapesFingerprint(shapes) } : {}
}

/** The same declarations for a candidate and a running extension, without starting any code. */
export const contributionsOf = (manifest: Manifest | undefined, skills?: string[]) => ({
  ...(skills && { skills }),
  ...(manifest && offeredOf(manifest)),
  ...declarationsOf(manifest),
  ...spawnOf(manifest),
  ...fingerprintOf(manifest),
})

/**
 * What a manifest would contribute before installation, with its defaults and the skill names read beside it.
 * An unreadable manifest has no preview. No extension module is loaded. @since 2.157
 */
export const previewContributions = (raw: unknown, skills: string[]) => {
  const parsed = Manifest.safeParse(raw)
  if (!parsed.success) return undefined
  const manifest = parsed.data
  const schema = manifest.settings && zodOf(manifest.settings)
  const settings = schema && typeof schema !== 'string' && schema.safeParse({})
  return {
    id: manifest.id,
    provides: capabilityOf(manifest),
    title: manifest.title,
    version: manifest.version,
    ...contributionsOf(manifest, skills.length ? skills : undefined),
    ...(settings && settings.success && { settings: settings.data }),
    ...(manifest.guidance && { guidance: manifest.guidance }),
  }
}
