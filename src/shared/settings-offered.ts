import type { Config } from './model.ts'
import { SETTINGS_TABS, type SettingsTab } from './subjects.ts'

/**
 * An extension's settings in the settings dialog, by opt-in: a property of its settings schema marked
 * `"x-settings": "<tab>"` is drawn in that tab, in a section headed by the extension's name; an unmarked one never is.
 * Read from the schema here, each value checked against its property before it is written (`checkedSetting`), and
 * written to the config by `settingWrite`, or taken out of it by `settingUnset`; `settings-form.ts` draws them.
 */

/**
 * The scalar types the form draws: a boolean, an `enum` or a `oneOf` of `const`s as a choice, a string or a number as a
 * field.
 */
const DRAWN = ['boolean', 'string', 'number', 'integer'] as const

/** A marked property of a settings schema, as the form draws it. @since 2.47 */
export type OfferedSetting = {
  key: string
  tab: SettingsTab
  type: (typeof DRAWN)[number]
  /** The label: the property's `title`, else its key. */
  title: string
  description?: string
  /**
   * The values it takes, when it takes only a few: an `enum`'s, each with its value as its label and no tip, or a
   * `oneOf`'s `const`s, each labelled by its `title` and tipped by its `description`, the standard way to describe
   * choices.
   */
  choices?: SettingChoice[]
  /** Whether the schema's `required` names it: an empty field is refused, where it otherwise takes the key out. */
  required: boolean
  /** The whole settings schema it is a property of, which checks a field's text as the config's parse does, `$ref`s included. */
  schema: Record<string, unknown>
}

/** One value a setting takes among a few: the value, the word on it, and what choosing it does. @since 2.48 */
export type SettingChoice = { value: string | number | boolean; label: string; tip?: string }

/** A property of a settings schema, as far as the form reads one. */
type Property = { type?: unknown; enum?: unknown; oneOf?: unknown; title?: unknown; description?: unknown; 'x-settings'?: unknown }

/** A `oneOf` member describing one value: its `const`, and its `title` and `description` when it has them. */
type Described = { const: string | number | boolean; title?: unknown; description?: unknown }

const isDescribed = (o: unknown): o is Described =>
  typeof o === 'object' && o !== null && 'const' in o && ['string', 'number', 'boolean'].includes(typeof (o as { const: unknown }).const)

/** The choices a property offers, or why its `oneOf` can't be drawn as choices; none when it offers no list. */
const choicesOf = (p: Property): SettingChoice[] | string | undefined => {
  if (p.enum !== undefined && p.oneOf !== undefined) return 'give the settings dialog an enum or a oneOf of described choices, not both'
  if (Array.isArray(p.enum)) return (p.enum as SettingChoice['value'][]).map((value) => ({ value, label: String(value) }))
  if (p.oneOf === undefined) return undefined
  if (!Array.isArray(p.oneOf) || !p.oneOf.every(isDescribed))
    return 'the settings dialog draws a oneOf only as described choices, each { "const": <a string, number or boolean>, "title": <label>, "description": <what it does> }'
  return p.oneOf.map((o) => ({
    value: o.const,
    label: typeof o.title === 'string' ? o.title : String(o.const),
    ...(typeof o.description === 'string' && { tip: o.description }),
  }))
}

const typeOf = (p: Property, choices: SettingChoice[] | undefined): unknown => p.type ?? (choices && typeof choices[0]?.value)

/**
 * The properties `schema` (an extension's `settings`) marks with `x-settings`, in its order, and why a mark can't be
 * drawn: one naming no tab of the dialog, or on a property the form has no field for (an object, an array). @since 2.47
 */
export const offeredSettings = (schema: Record<string, unknown> | undefined): { offered: OfferedSetting[]; problems: { key: string; message: string }[] } => {
  const properties = (schema?.properties ?? {}) as Record<string, Property>
  const required = Array.isArray(schema?.required) ? (schema.required as unknown[]) : []
  const offered: OfferedSetting[] = []
  const problems: { key: string; message: string }[] = []
  for (const [key, p] of Object.entries(properties)) {
    const tab = p['x-settings']
    if (tab === undefined) continue
    const at = `settings.properties.${key}`
    const choices = choicesOf(p)
    if (typeof choices === 'string') {
      problems.push({ key: `${at}.oneOf`, message: choices })
      continue
    }
    const type = typeOf(p, choices)
    if (!(SETTINGS_TABS as readonly unknown[]).includes(tab)) {
      problems.push({ key: `${at}.x-settings`, message: `${JSON.stringify(tab)} is no tab of the settings dialog: name one of ${SETTINGS_TABS.join(', ')}` })
      continue
    }
    if (!(DRAWN as readonly unknown[]).includes(type)) {
      problems.push({ key: `${at}.x-settings`, message: `the settings dialog draws a boolean, a string, a number or an enum, not ${JSON.stringify(type ?? 'a property with no type')}: drop x-settings, and draw it in a view of your own that asks for settings.${tab} in its optsInto` })
      continue
    }
    offered.push({
      key,
      tab: tab as SettingsTab,
      type: type as OfferedSetting['type'],
      title: typeof p.title === 'string' ? p.title : key,
      ...(typeof p.description === 'string' && { description: p.description }),
      ...(choices && { choices }),
      required: required.includes(key),
      schema: schema!,
    })
  }
  return { offered, problems }
}

/** What a field's text does to its setting: sets it to a value, takes it out of the config, or is refused, saying why. */
export type CheckedSetting = { t: 'set'; value: unknown } | { t: 'unset' } | { t: 'refused'; why: string }

/**
 * What a field's text does to `setting`, checked by its property in the whole settings schema, so the form takes
 * only what the config's parse takes. Empty text takes the key out, back to the schema's default or its absence, unless the schema
 * requires it. A choice needs no check: it offers only the property's values. Loads the schema parser on its first
 * check, so a page that only draws settings doesn't. @since 2.47
 */
export const checkedSetting = async (setting: OfferedSetting, text: string): Promise<CheckedSetting> => {
  if (text.trim() === '') return setting.required ? { t: 'refused', why: `${setting.title} needs a value` } : { t: 'unset' }
  const value = setting.type === 'string' ? text : Number(text)
  if (typeof value === 'number' && !Number.isFinite(value)) return { t: 'refused', why: `${setting.title} takes a number` }
  const { zodOfProperty } = await import('./json-schema.ts')
  const schema = zodOfProperty(setting.schema, setting.key)
  if (typeof schema === 'string') return { t: 'refused', why: `${setting.title}'s schema can't be read: ${schema}` }
  const parsed = schema.safeParse(value)
  return parsed.success ? { t: 'set', value: parsed.data } : { t: 'refused', why: `${setting.title}: ${parsed.error.issues.map((i) => i.message).join('; ')}` }
}

/** A floor that sets a key of its own, over the system's: what it sets, and where in the config. @since 2.47 */
export type FloorSet = { floor: string; value: unknown; at: string }

/** The keys each floor of `config` sets of its own for extension `id`, over the system's, by key. @since 2.47 */
export const floorSets = (config: Config, id: string): Record<string, FloorSet[]> => {
  const sets: Record<string, FloorSet[]> = {}
  for (const [floor, project] of Object.entries(config.projects))
    for (const [key, value] of Object.entries((project.extensions?.[id]?.settings ?? {}) as Record<string, unknown>))
      (sets[key] ??= []).push({ floor, value, at: `projects.${floor}.extensions.${id}.settings.${key}` })
  return sets
}

/**
 * The config verb that sets extension `id`'s `key` on the system to `value`, as `config` holds it now: `config/set`
 * from the value it holds, else `config/add`, which makes the objects on the way. @since 2.47
 */
export const settingWrite = (config: Config, id: string, key: string, value: unknown) => {
  const at = ['extensions', id, 'settings', key]
  const was = systemSetting(config, id, key)
  return was === undefined ? ({ verb: 'config/add', body: { key: at, value } } as const) : ({ verb: 'config/set', body: { key: at, value, was } } as const)
}

/**
 * The config verb that takes extension `id`'s `key` out of the system's settings, as `config` holds it now:
 * `config/remove` from the value it holds, or none when it holds none. @since 2.47
 */
export const settingUnset = (config: Config, id: string, key: string) => {
  const at = ['extensions', id, 'settings', key]
  const was = systemSetting(config, id, key)
  return was === undefined ? undefined : ({ verb: 'config/remove', body: { key: at, was } } as const)
}

const systemSetting = (config: Config, id: string, key: string): unknown => (config.extensions?.[id]?.settings as Record<string, unknown> | undefined)?.[key]
