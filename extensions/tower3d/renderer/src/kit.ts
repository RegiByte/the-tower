import * as THREE from 'three'
import { atlasTexture, glowTexture, mapTexture, type Atlases } from '../../kaykit/src/atlas.ts'
import { FORGE, FORGE_BINDING, type Model, type Pack } from '../../kaykit/src/catalog.ts'
import { itemMatrix, nodeMatrices } from '../../kaykit/src/draw.ts'
import { meshesFrom, type ModelMesh, type Surface } from '../../kaykit/src/meshes.ts'
import type { ModelItem, Theme } from '../../kaykit/src/scene.ts'
import { layTheme } from '../../kaykit/src/scene-data.ts'
import { glows, shadowless, toonMapped, toonOwn } from './toon.ts'
import { bytesOf, KIT_FILE } from './files.ts'
import { kitLayout, type KitFile } from './kitfile.ts'
import type { Level } from './layout.ts'
import type { Prefabs } from './zones.ts'

/**
 * The KayKit models and forge props the office draws, on the playground's path: measured and packed by the
 * playground's own build (`scripts/tower3d-kit.ts` into `out/kaykit/kit.kaykit`, fetched as a file), placed as the
 * playground's scene items (`at`, `turn`, `scale` on top of the catalog's norms) and drawn as the playground draws them:
 * every model of a pack in one BatchedMesh per surface, toon-shaded over the pack's atlas as a theme paints it (an
 * alternate atlas, hue swaps), so a layer costs a draw call per pack, theme and surface however many models and
 * placements it holds.
 */

export type Kit = { models: Map<string, Model>; meshes: Map<string, ModelMesh>; atlases: Atlases; prefabs: Prefabs }

/** An atlas from its PNG's bytes, through a blob URL of this page's own, so WebGL takes it framed too. */
async function atlasOf(png: Uint8Array<ArrayBuffer>) {
  const img = new Image()
  img.src = URL.createObjectURL(new Blob([png], { type: 'image/png' }))
  await img.decode()
  return img
}

/** The kit's file: its catalog, meshes, atlases and prefabs. */
export async function loadKit(): Promise<Kit> {
  const packed = new Uint8Array(await bytesOf(KIT_FILE))
  const length = new DataView(packed.buffer, packed.byteOffset).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(packed.subarray(4, 4 + length))) as KitFile
  const at = kitLayout(length, header)
  const meshes = meshesFrom(header.meshes, packed.slice(at.meshes.from, at.meshes.to).buffer)
  const atlases: Atlases = new Map(await Promise.all(at.atlases.map(async ({ key, from, to }) => [key, await atlasOf(packed.subarray(from, to))] as const)))
  return { models: new Map(header.catalog.models.map((m) => [m.id, m])), meshes, atlases, prefabs: header.prefabs }
}

/** A model placed in a frame (a desk, a level): the item as a scene document writes it, and the theme its pack draws in. */
export type Placed = { item: ModelItem; frame: THREE.Matrix4; theme?: Theme }

/** KayKit's glass, the one part in the kit sampling no atlas: one batch for every KayKit pack. */
const GLASS = 'glass'

type Look = [pack: Pack, atlas: string, swaps: NonNullable<Theme['swaps']>[Pack], surface: Surface]

type Batch = { mesh: THREE.BatchedMesh; geometries: Map<THREE.BufferGeometry, number>; used: number }
export type KitLayer = { group: THREE.Group; batches: Map<string, Batch> }

export const makeLayer = (): KitLayer => ({ group: new THREE.Group(), batches: new Map() })

const materials = new Map<string, THREE.Material>()

/** How lit the kit's glowing parts are: the skyline windows' share, set with the sky by the clock (`glowKit`). */
let glow = 0
/** Emissive strength per unit of the sky's window light: lantern glass and City windows read lit at night, faint by day. */
const GLOW = 2.4

/** Lights the kit's glowing parts (lantern glass, City windows) to the sky's window light at this hour. */
export function glowKit(windows: number) {
  glow = windows
  for (const m of materials.values()) if (m instanceof THREE.MeshToonMaterial && m.emissiveMap) m.emissiveIntensity = glow * GLOW
}

/** What a pack's surface draws with under a theme: its batch's key, the same for every theme that paints the pack alike. */
const keyOf = (pack: Pack, theme: Theme | undefined, surface: Surface) =>
  surface === 'glass' && pack !== FORGE ? GLASS : JSON.stringify([pack, theme?.atlas?.[pack] ?? 'base', theme?.swaps?.[pack] ?? [], surface] satisfies Look)

function lookMaterial(kit: Kit, [pack, atlas, swaps, surface]: Look) {
  if (surface === 'decals') return shadowless(Object.assign(toonMapped(mapTexture(kit.atlases, pack, 'decals', THREE.SRGBColorSpace)), { alphaTest: FORGE_BINDING.decalCut }))
  const map = atlasTexture(kit.atlases, pack, { atlas: { [pack]: atlas }, swaps: { [pack]: swaps } })
  if (surface === 'glass') return Object.assign(toonMapped(map), { transparent: true, opacity: FORGE_BINDING.glassOpacity, depthWrite: false, side: THREE.DoubleSide })
  const toon = toonMapped(map)
  const lit = glowTexture(pack, kit.atlases)
  return lit ? glows(Object.assign(toon, { emissiveMap: lit, emissive: new THREE.Color('#ffffff'), emissiveIntensity: glow * GLOW })) : toon
}

function materialFor(kit: Kit, key: string) {
  let m = materials.get(key)
  if (!m) {
    m = key === GLASS ? Object.assign(toonOwn('#cfe3ee'), { transparent: true, opacity: 0.3, depthWrite: false }) : lookMaterial(kit, JSON.parse(key) as Look)
    materials.set(key, m)
  }
  return m
}

/** Every geometry a batch may draw: all prims of its surface of the kit's models of its pack, or all KayKit glass. */
function geometriesFor(kit: Kit, key: string) {
  const look = key === GLASS ? undefined : (JSON.parse(key) as Look)
  return [...kit.models.values()]
    .filter((m) => (look ? m.pack === look[0] : m.pack !== FORGE))
    .flatMap((m) => kit.meshes.get(m.id)!.nodes.flatMap((n) => n.prims.filter((p) => p.surface === (look ? look[3] : 'glass')).map((p) => p.geometry)))
}

function makeBatch(kit: Kit, key: string, instances: number): Batch {
  const unique = [...new Set(geometriesFor(kit, key))]
  const verts = unique.reduce((n, g) => n + g.attributes.position.count, 0)
  const indices = unique.reduce((n, g) => n + g.index!.count, 0)
  const mesh = new THREE.BatchedMesh(instances, verts, indices, materialFor(kit, key))
  return { mesh, geometries: new Map(unique.map((g) => [g, mesh.addGeometry(g)])), used: 0 }
}

/** Each placement's prims, by the batch that draws them, with the matrix each one is drawn at. */
function jobsOf(kit: Kit, placed: Placed[]) {
  const jobs = new Map<string, { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]>()
  for (const { item, frame, theme } of placed) {
    const model = kit.models.get(item.model)
    if (!model) throw new Error(`no model ${item.model} in the kit: list it in PROPS, CITY_MODELS or a PREFABS scene and run npm run tower3d`)
    const mesh = kit.meshes.get(item.model)!
    const base = frame.clone().multiply(itemMatrix(item, model))
    nodeMatrices(mesh, item.parts).forEach((m, k) => {
      for (const prim of mesh.nodes[k].prims) {
        const key = keyOf(model.pack, theme, prim.surface)
        if (!jobs.has(key)) jobs.set(key, [])
        jobs.get(key)!.push({ geometry: prim.geometry, matrix: base.clone().multiply(m) })
      }
    })
  }
  return jobs
}

/**
 * Draws exactly `placed` in the layer: each batch keeps its geometries and instances across calls, reusing an
 * instance per placement and hiding the rest, and grows when a call holds more than it fits.
 */
export function fillLayer(kit: Kit, layer: KitLayer, placed: Placed[]) {
  const jobs = jobsOf(kit, placed)
  for (const [key, list] of jobs) {
    if (!layer.batches.has(key)) {
      const batch = makeBatch(kit, key, Math.max(16, list.length * 2))
      layer.batches.set(key, batch)
      layer.group.add(batch.mesh)
    }
    const batch = layer.batches.get(key)!
    if (list.length > batch.mesh.maxInstanceCount) batch.mesh.setInstanceCount(list.length * 2)
  }
  for (const [key, batch] of layer.batches) {
    const list = jobs.get(key) ?? []
    list.forEach(({ geometry, matrix }, i) => {
      const id = batch.geometries.get(geometry)!
      if (i < batch.used) batch.mesh.setGeometryIdAt(i, id).setVisibleAt(i, true)
      else batch.mesh.addInstance(id)
      batch.mesh.setMatrixAt(i, matrix)
    })
    for (let i = list.length; i < batch.used; i++) batch.mesh.setVisibleAt(i, false)
    batch.used = Math.max(batch.used, list.length)
    batch.mesh.computeBoundingBox()
    batch.mesh.computeBoundingSphere()
  }
}

const UP = new THREE.Vector3(0, 1, 0)

/** Every model of a level's zones, each prefab's items in the frame its zone stands in. */
export function zonesPlaced(kit: Kit, level: Level): Placed[] {
  return level.zones.flatMap((z) => {
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(z.x, level.y + (z.y ?? 0), z.z), new THREE.Quaternion().setFromAxisAngle(UP, (z.turn * Math.PI) / 180), new THREE.Vector3(z.stretch ?? 1, 1, 1))
    return kit.prefabs[z.prefab].items.map((item) => ({ item, frame, theme: layTheme(z.theme, item.theme) }))
  })
}
