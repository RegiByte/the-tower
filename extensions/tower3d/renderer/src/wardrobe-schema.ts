import { z } from 'zod'
import { ATLAS_NAMES, BONES, CHARACTERS, SLOTS, type Slot } from './contract.ts'

/**
 * The wardrobe's document (extensions/tower3d/renderer/wardrobe.json) as a schema: what the dresser and the tests parse
 * and save it with. Tower 3D reads the file as the build embeds it, checked by the tests, and imports only the types
 * from here, so the schemas' library stays out of its bundle.
 */

const vec3 = z.tuple([z.number(), z.number(), z.number()])
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'a #rrggbb colour')
const character = z.enum(CHARACTERS)
const atlas = z.enum(ATLAS_NAMES)
const build = z.object({ width: z.number(), height: z.number() })
const shape = z.partialRecord(z.enum(BONES), z.union([z.number(), vec3])).describe('times each bone scale over what its pose sets, along its own axes (y runs along the bone)')

export const Fit = z.object({
  at: vec3.optional().describe('added to the part made position, rig units in its bone space'),
  turn: vec3.optional().describe('degrees about the bone axes (XYZ), about the part own origin'),
  scale: z.union([z.number(), vec3]).optional().describe('times the part made scale, along its own axes'),
})

const Rule = z.object({
  chance: z.number().min(0).max(1).describe('of wearing something in the slot'),
  group: z.string().optional().describe('slots of one group share a roll, stacked in SLOTS order: at most one of them is worn'),
  seed: z.string().optional().describe('what the roll (without a group) and the choice hash under; the slot in lowercase by default. Changing it re-dresses the slot'),
  pool: z.array(z.string()).optional().describe('only these parts; every part of the slot by default'),
  except: z.array(z.string()).optional().describe('never these parts'),
  unless: z.array(z.string()).optional().describe('the slot stays bare on a look that, as rolled, wears any of these'),
})

export const Outfit = z.object({
  body: character.optional(),
  paint: atlas.optional().describe('the atlas its body is painted in: one of the body paints'),
  skin: colour.optional(),
  hair: colour.optional(),
  wear: colour.optional().describe('the colour of what it wears painted `wear_own`'),
  build: build.optional(),
  shape: shape.optional(),
  slots: z.partialRecord(z.enum(SLOTS), z.string().nullable()).optional().describe('a part, or null for bare; a slot left out is hashed from the mix'),
})

const slotRules = z.partialRecord(z.enum(SLOTS), Rule)

const Mix = z.object({
  bot: z.object({ share: z.number().min(0).max(1), slots: slotRules }),
  named: z.record(z.string(), z.string()).describe('the outfit a worker wears whose callsign has this name (CLANKER for CLANKER-07), whatever its session id rolls'),
  outfits: z.object({
    share: z.number().min(0).max(1),
    except: z.array(z.string()).optional().describe('outfits only worn by name or by body'),
    bodies: z.partialRecord(character, z.array(z.string()).min(1)).optional().describe('the outfits a worker the mix gives this body wears, one by rendezvous'),
  }),
  bodies: z
    .partialRecord(character, z.number().positive())
    .refine((b) => Object.keys(b).length > 0, 'at least one body')
    .describe('the characters the mix dresses from, each with its weight: their bodies, and the parts of their packs the slots draw'),
  repaint: z.number().min(0).max(1).describe('the chance a body is painted in another of its paints'),
  skins: z.array(colour).min(1),
  hairs: z.array(colour).min(1),
  wears: z.array(colour).min(1),
  build: z.object({ width: z.tuple([z.number(), z.number()]), height: z.tuple([z.number(), z.number()]) }).describe('the range of each, a roll over it'),
  slots: slotRules.describe('Head: the chance of a head other than the body own'),
})

export const Wardrobe = z.object({
  fits: z.record(z.string(), z.record(z.string(), Fit)).describe('fits[part]["*"], or fits[part][a part worn with it, or "bot"]'),
  outfits: z.record(z.string(), Outfit),
  mix: Mix,
})

export type Vec3 = z.infer<typeof vec3>
export type Fit = z.infer<typeof Fit>
export type Rule = z.infer<typeof Rule>
export type Outfit = z.infer<typeof Outfit>
export type Mix = z.infer<typeof Mix>
export type Wardrobe = z.infer<typeof Wardrobe>
export type Build = z.infer<typeof build>
export type Shape = z.infer<typeof shape>

/** A wardrobe's errors as one message per problem, each with its path in the document. */
export function parseWardrobe(json: unknown, name: string): Wardrobe {
  const r = Wardrobe.safeParse(json)
  if (r.success) return r.data
  throw new Error(`${name} is not a wardrobe:\n${r.error.issues.map((i) => `  ${i.path.join('/') || '(root)'}: ${i.message}`).join('\n')}`)
}

const ordered = <T extends object>(o: T, keys: readonly string[]) =>
  Object.fromEntries(keys.filter((k) => k in o && (o as Record<string, unknown>)[k] !== undefined).map((k) => [k, (o as Record<string, unknown>)[k]]))
const sortedKeys = (o: object, first: string[] = []) => [...first.filter((k) => k in o), ...Object.keys(o).filter((k) => !first.includes(k)).sort()]
const RULE_KEYS = Object.keys(Rule.shape)
const rulesOrdered = (rules: Partial<Record<Slot, Rule>>) => Object.fromEntries(SLOTS.filter((s) => rules[s]).map((s) => [s, ordered(rules[s]!, RULE_KEYS)]))

/**
 * The wardrobe as its file holds it: keys in a fixed order (fits and outfits by name, `*` first; everything else as the
 * schema lists it), two spaces, a list of numbers or names on one line. Saving through it keeps diffs to what changed.
 */
export function formatWardrobe(w: Wardrobe): string {
  const doc = {
    fits: Object.fromEntries(sortedKeys(w.fits).map((p) => [p, Object.fromEntries(sortedKeys(w.fits[p], ['*']).map((k) => [k, ordered(w.fits[p][k], Object.keys(Fit.shape))]))])),
    outfits: Object.fromEntries(
      sortedKeys(w.outfits).map((n) => {
        const o = w.outfits[n]
        return [n, { ...ordered(o, Object.keys(Outfit.shape)), ...(o.slots && { slots: ordered(o.slots, SLOTS) }) }]
      }),
    ),
    mix: { ...ordered(w.mix, Object.keys(Mix.shape)), bot: { share: w.mix.bot.share, slots: rulesOrdered(w.mix.bot.slots) }, slots: rulesOrdered(w.mix.slots) },
  }
  doc.mix = ordered(doc.mix, Object.keys(Mix.shape)) as typeof doc.mix
  return `${JSON.stringify(doc, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner: string) => `[${inner.split(/,\s+/).join(', ')}]`)}\n`
}
