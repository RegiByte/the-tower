---
{
  "reviewed": "2026-12-31",
  "type": "doc",
  "name": "Third-party notices",
  "summary": "THIRD_PARTY.md lists every work the tower ships that is not its own, in the repo or bundled and served from node_modules, with its licence; vendoring a pack or adding a served dependency re-checks it.",
  "in": "tower",
  "refs": [
    "hub/THIRD_PARTY.md",
    "hub/extensions/tower3d/renderer/kaykit/",
    "hub/src/shared/morph.ts",
    "hub/package.json",
    "hub/src/tower/served.ts#libraryUrls",
    "hub/src/tower/http.ts#STATIC"
  ]
}
---
Two tables: what is *in the repo* (the CC0 model and character packs vendored under
[`extensions/tower3d/renderer/`](ref:hub/extensions/tower3d/renderer/kaykit/), each with its licence beside its files, [[kaykit-workers]],
and the morph adapted from Datastar and idiomorph, [`morph.ts`](ref:hub/src/shared/morph.ts), their notices in its header),
and what is *bundled or served from `node_modules`*: three.js in Tower 3D's bundle, xterm.js as
[files of its own](ref:hub/src/tower/http.ts#STATIC), the libraries inside the
[library modules](ref:hub/src/tower/served.ts#libraryUrls) that import them, and the `@fontsource` faces under `/fonts/`.

A new vendored pack under `extensions/tower3d/renderer/`, code copied into `src/`, or a new runtime dependency in
[`package.json`](ref:hub/package.json) that ships to a page gets a row, with where it lives and its licence.
