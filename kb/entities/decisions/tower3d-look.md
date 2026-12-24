---
{
  "type": "decision",
  "name": "Tower 3D's look: a procedural city and shell, and lighting as a setting",
  "summary": "The city, the building's shell and its roof plant are geometry generated in TypeScript at load (exterior/), always drawn. The lighting (a sun that follows the clock and casts shadows with the interior's own ceiling light, contact shadows under your level, and the night's bloom on what is tagged to glow) is one setting in Tower 3D's settings popover, on by default, kept in tower.store and read before the page loads, so a change applies on reload. Off, the building and city are lit by the outside's hemisphere, sun and ambient alone.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-10",
  "reviewed": "2026-12-24",
  "refs": [
    "hub/extensions/tower3d/renderer/src/system.ts",
    "hub/extensions/tower3d/renderer/src/toon.ts#lightRamp",
    "hub/extensions/tower3d/renderer/src/light/setting.ts#startLighting",
    "hub/extensions/tower3d/renderer/src/light/setting.ts#LIGHTING_KEY",
    "hub/extensions/tower3d/renderer/src/light/setting.ts#lightingSection",
    "hub/extensions/tower3d/renderer/src/light/rig.ts#riseRig",
    "hub/extensions/tower3d/renderer/src/light/rig.ts#rigFrame",
    "hub/extensions/tower3d/renderer/src/light/rig.ts#rigRamp",
    "hub/extensions/tower3d/renderer/src/light/contact.ts#contactShadows",
    "hub/extensions/tower3d/renderer/src/light/bloom.ts#bloom",
    "hub/extensions/tower3d/renderer/src/toon.ts#glows",
    "hub/extensions/tower3d/renderer/src/frames.ts#lightFrame",
    "hub/extensions/tower3d/renderer/src/exterior/geo.ts",
    "hub/extensions/tower3d/renderer/src/exterior/skyline.ts#skyline",
    "hub/extensions/tower3d/renderer/src/exterior/neighbourhood.ts#neighbourhood",
    "hub/extensions/tower3d/renderer/src/exterior/neighbourhood.ts#inNeighbourhood",
    "hub/extensions/tower3d/renderer/src/exterior/shell.ts#frame",
    "hub/extensions/tower3d/renderer/src/exterior/roof.ts#roofPlant",
    "hub/extensions/tower3d/renderer/src/exterior/windows.ts#keepHours",
    "hub/extensions/tower3d/renderer/src/exterior/windows.ts#keepsHours",
    "hub/extensions/tower3d/renderer/src/exterior/beacons.ts#beacons",
    "hub/extensions/tower3d/renderer/src/exterior/clouds.ts#clouds",
    "hub/extensions/tower3d/renderer/src/outside.ts#buildings",
    "hub/extensions/tower3d/renderer/src/world.ts#plantOnRoof"
  ]
}
---
**Problem.** A building and city worth looking at through the day, generated rather than modelled, and a light rig
with shadows and a night bloom. The lighting costs GPU time, so anyone it annoys, or whose machine it slows, needs a
way to turn it off.

**How.**
- *The exterior is always drawn.* [`exterior/`](ref:hub/extensions/tower3d/renderer/src/exterior/geo.ts) is geometry as
  plain data, built by pure functions and turned into a BufferGeometry once
  ([`geometry`](ref:hub/extensions/tower3d/renderer/src/exterior/geo.ts#geometry)). The city
  ([`skyline`](ref:hub/extensions/tower3d/renderer/src/exterior/skyline.ts#skyline), drawn by
  [`buildings`](ref:hub/extensions/tower3d/renderer/src/outside.ts#buildings)) is tiered towers seeded per site. A building
  leaves out what is thinner than a pixel from the nearest a viewer at the glass comes to it: drawn thinner, it
  blinks as the view moves. On one side, between the ring road and the towers, the city gives way to a neighbourhood
  of houses and street trees ([`neighbourhood`](ref:hub/extensions/tower3d/renderer/src/exterior/neighbourhood.ts#neighbourhood)), which the city
  skips ([`inNeighbourhood`](ref:hub/extensions/tower3d/renderer/src/exterior/neighbourhood.ts#inNeighbourhood)). The shell
  ([`frame`](ref:hub/extensions/tower3d/renderer/src/exterior/shell.ts#frame)) is mullions, spandrels and a coping, a floor's
  glass the height of its storey ([[floor-plan]]); the roof plant
  ([`roofPlant`](ref:hub/extensions/tower3d/renderer/src/exterior/roof.ts#roofPlant)) is placed by
  [`plantOnRoof`](ref:hub/extensions/tower3d/renderer/src/world.ts#plantOnRoof).
- *The city follows the clock*, every part a pure function of the wall clock's hour (`?at`) or sim time
  (`?stepped`), so frames repeat. Each lit window keeps office hours hashed from where it stands
  ([`keepHours`](ref:hub/extensions/tower3d/renderer/src/exterior/windows.ts#keepHours)); the hours ride on its vertices and
  the window material compares them with the hour on the GPU
  ([`keepsHours`](ref:hub/extensions/tower3d/renderer/src/exterior/windows.ts#keepsHours)). Warning lights flash on the
  tallest towers and the roof's mast ([`beacons`](ref:hub/extensions/tower3d/renderer/src/exterior/beacons.ts#beacons)),
  tagged to glow, and clouds drift overhead, placed on the GPU from sim time
  ([`clouds`](ref:hub/extensions/tower3d/renderer/src/exterior/clouds.ts#clouds)). The rig's interior light is chained after a
  material's own shader patch, so the windows keep their hours with the lighting on.
- *The lighting is one setting.* [`startLighting`](ref:hub/extensions/tower3d/renderer/src/light/setting.ts#startLighting)
  reads `tower.store` under [`LIGHTING_KEY`](ref:hub/extensions/tower3d/renderer/src/light/setting.ts#LIGHTING_KEY) (on
  unless `false`), a resource of the page's system the stage depends on ([[tower3d-system]]), so it is read before
  anything draws. Every
  lighting path reads the one value it returns, `lit`, handed to the stage and the page; lit, it bands the toon ramp
  by the rig's ([`lightRamp`](ref:hub/extensions/tower3d/renderer/src/toon.ts#lightRamp)):
  - [`riseRig`](ref:hub/extensions/tower3d/renderer/src/light/rig.ts#riseRig) takes over the outside's lights and turns on a
    sun shadow map, which [`rigFrame`](ref:hub/extensions/tower3d/renderer/src/light/rig.ts#rigFrame) fits to what is seen
    each frame; the interior's ceiling light is patched into every lit material's shader, and the toon ramp is
    [`rigRamp`](ref:hub/extensions/tower3d/renderer/src/light/rig.ts#rigRamp)'s, so a low sun shows all three bands.
  - [`contactShadows`](ref:hub/extensions/tower3d/renderer/src/light/contact.ts#contactShadows) draws your level from under its
    floor, blurred, onto the floor.
  - [`bloom`](ref:hub/extensions/tower3d/renderer/src/light/bloom.ts#bloom) draws only what is tagged with
    [`glows`](ref:hub/extensions/tower3d/renderer/src/toon.ts#glows) and adds it to the canvas, as strong as the night is dark.

  [`lightFrame`](ref:hub/extensions/tower3d/renderer/src/frames.ts#lightFrame) runs the passes before the scene is drawn. With
  the camera within your level's storey and out of the elevator (walking, seated, petting, or flying between those)
  the sun's shadow
  fits that level and the contact shadows are drawn; anywhere else (the overview, a ride) the sun's shadow
  fits the whole building and there are none.
- *It applies on reload.* The ramp and the shader patches are fixed as materials are made, and the shadow map is
  renderer state. The popover's section
  ([`lightingSection`](ref:hub/extensions/tower3d/renderer/src/light/setting.ts#lightingSection)) stores the choice and offers
  "Reload to apply" while the page draws something other than what was chosen. A fixture page (`?board=`) starts
  [`fixtureLighting`](ref:hub/extensions/tower3d/renderer/src/light/setting.ts#fixtureLighting) instead, which takes
  `?lighting=off`; what it chooses stays in the page's own store. The lab never starts the lighting.
- *Off* lights the building and city by the outside's hemisphere, sun and ambient alone, with the three-step toon
  ramp.

**Alternatives considered.**
- *Each piece as its own setting*: the lighting's parts were tuned together (the bloom turns the rig's interior
  light off for its glow pass). One switch is what a viewer wants.
- *Switching live*: contact shadows and the bloom could, the rig can't without rebuilding every material. Half a
  switch that works live is worse than an honest reload.
- *The renderer's config `settings`* (as the cats' names are): no UI, so only someone who edits the config could
  turn it off. A viewer's choice about how the page draws is view state, and that goes through `tower.store`.
- *Screen-space AO and point lamps over your level*: a lot of GPU time for a subtle effect.

**Impact.** Tower 3D's frames on the fixture boards are drawn with the lighting on, unless `?lighting=off`.
