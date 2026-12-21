# Third-party notices

The tower's own code is MIT (`LICENSE`). These works ship with it, in the repo or in what it builds and serves.

## In the repo

| Work | Where | License |
| --- | --- | --- |
| KayKit Bits Bundle 1 (1.1), by Kay Lousberg (www.kaylousberg.com) | `extensions/tower3d/renderer/kaykit/` (the models Tower 3D uses, unchanged) | CC0 1.0 (`extensions/tower3d/renderer/kaykit/License.txt`) |
| KayKit Adventurers Character Pack (1.0), Character Animations (1.1), Character Pack: Skeletons (1.1) and Mystery Monthly Characters Series 5, by Kay Lousberg | `extensions/tower3d/renderer/kaykit/Characters/` (only the parts and clips Tower 3D uses, repacked by `scripts/tower3d-characters.ts`; the Clanker family's eight variants are generated from the Clanker, `Characters/README.md`) | CC0 1.0 (`extensions/tower3d/renderer/kaykit/Characters/License-*.txt`) |
| Universal Animation Library (Standard), by Quaternius (quaternius.com) | `extensions/tower3d/renderer/kaykit/Characters/rig_medium.glb` and `rig_large.glb` (nine of its clips, retargeted onto KayKit's rigs by `scripts/tower3d-characters.ts`, named `UAL_<clip>`) | CC0 1.0 (`extensions/tower3d/renderer/kaykit/Characters/License-UAL.txt`) |
| Claude's mark, from Simple Icons (simpleicons.org) | `src/shared/icons.ts` (`RUNTIME_ICON.claude`, its path as published, scaled onto the icons' grid) | CC0 1.0 |
| OpenAI's and opencode's marks, from Lobe Icons (github.com/lobehub/lobe-icons), © 2023 LobeHub | `src/shared/icons.ts` (`RUNTIME_ICON.codex`, `RUNTIME_ICON.opencode`, their paths as published, scaled onto the icons' grid) | MIT |
| Datastar's morph (`library/src/plugins/watchers/patchElements.ts`, v1.0.5), by Star Federation; parts of idiomorph (0.8.0), by Big Sky Software | `src/shared/morph.ts` (adapted: the morph alone, its working state passed along, ownership read from a `data-owned` attribute, with idiomorph's focus restore and attribute copy), each notice in the file's header | Datastar: MIT; idiomorph: 0BSD |

## Bundled or served from `node_modules`

Installed by `npm ci`. Tower 3D's bundle embeds three.js; the tower serves the others to the pages it draws.

| Package | Copyright | License |
| --- | --- | --- |
| `three` | three.js authors | MIT |
| `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-serialize`, `@xterm/headless` | The xterm.js authors; SourceLair Private Company | MIT |
| `highlight.js` | Ivan Sagalaev and the highlight.js authors | BSD-3-Clause |
| `marked` | MarkedJS; Christopher Jeffrey | MIT |
| `@ui-sdk/core`, `@ui-sdk/web` (in `/lib-ui/sdk.js`) | Vercel, Inc. | Apache-2.0 |
| `croner` (in `/policies.js`) | Hexagon | MIT |
| `diff` (in `/panels.js`) | Kevin Decker | BSD-3-Clause |
| `shiki`, `@shikijs/*` (in the files example's `/x/files/` modules) | Pine Wu, Anthony Fu; its grammars and themes gathered from VS Code and their own projects by tm-grammars and tm-themes | MIT |
| `@fontsource/atkinson-hyperlegible` (Atkinson Hyperlegible) | Braille Institute of America, Inc. | SIL Open Font License 1.1 |
| `@fontsource/jetbrains-mono` (JetBrains Mono) | The JetBrains Mono Project Authors | SIL Open Font License 1.1 |
| `@fontsource/overpass` (Overpass) | The Overpass Project Authors | SIL Open Font License 1.1 |

Each package's full license text is in its folder under `node_modules/`.
