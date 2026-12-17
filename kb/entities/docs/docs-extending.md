---
{
  "type": "doc",
  "name": "docs/extending.md",
  "summary": "A guide and one reference per topic under docs/extending/ for how a user extends or copies a renderer and what the core promises it: the renderer API's verbs, reads and errors, the library and what the tower serves beside it, shelf pages, collections, extensions (a manifest and a start, this lane), plugins, keeping a fork and what is not an extension point.",
  "in": "tower",
  "reviewed": "2026-12-17",
  "refs": ["hub/src/tower/served.ts#libraryUrls", "hub/src/shared/extensions.ts#StartCtx", "hub/src/tower/http.ts#STATIC", "hub/src/tower/tower.js", "hub/src/shared/api.ts#QUERIES", "hub/src/shared/api.ts#ERROR_CODES", "hub/src/shared/shelf-page.ts", "hub/src/renderers.ts#BUILT_INS", "hub/src/shared/health.ts#whyNot", "hub/scripts/extension-shots.ts", "hub/src/shared/extensions.ts#LEGACY"]
}
---
`docs/extending.md` is the guide, and `docs/extending/` holds a reference per topic (`renderers`, `regions`, `api`,
`library`, `extensions`, `views`), so an author reads the one file their task needs. Together they are the contract
written for people: a new renderer ([[renderers-in-config]]) or a theme over one
that ships ([[themes]]), shelf pages ([[shelf]]), the API ([[renderer-api]], [[renderer-api-contract]]: reads
from [`QUERIES`](ref:hub/src/shared/api.ts#QUERIES), errors from
[`ERROR_CODES`](ref:hub/src/shared/api.ts#ERROR_CODES), verbs left to `/schema`), the library ([[library]]) and what
the tower serves beside it (`tower.js`, `/design.css`, extensions' clients, the vendored files in
[`STATIC`](ref:hub/src/tower/http.ts#STATIC)), collections, plugins, a runtime an extension contributes
([[runtime-extensions]]), the `tower` command and the logs. Every recipe
and import in it uses the library.

Nothing in it is deprecated: what 2.0 removed is told by `docs/migrating-to-2.md`, not here.

It names an API version only where a sample needs one (`/tower.js?v=2.0`, `requires`) or where the tower says it
nowhere else (the character tokens of `/design.css`). A version that a manifest key's or a core hook's `x-since` at
`/schema`, or an `@since` in the declarations `tower types` writes, already carries is left to them, and so are the
shapes `/schema` describes: the references say what a thing is for and point there. `docs/extending/extensions.md`
says once where to ask, together with the `under-declared` warning of `tower extensions check`.

`docs/extending/extensions.md` also holds the standard every extension's `README.md` keeps (a title line and what it adds, a picture per surface
it reaches, and the other headings only where they say something true and recommended), whose pictures [`tool:extension-shots`](ref:hub/scripts/extension-shots.ts) takes from a throwaway sandbox
by the scenes in the extension's own `shots.json`, into its own `shots/`.

Its table of which renderer draws which subject kind is generated from the shipped renderers' `renderer.json` and
the CLI's regions ([`landing`](ref:hub/src/shared/regions.ts#landing)'s inputs), between `<!-- regions -->` markers in `docs/extending/extensions.md`,
by `npm run served:update`; `test/served.test.ts` fails while it is stale. So are the library's names
(`docs/extending/library-names.md`, each with the first sentence of its JSDoc, which a name must have) and the design
tokens, their words from [`PALETTE_WORDS`](ref:hub/src/shared/design-words.ts#PALETTE_WORDS) and its siblings.

It names library modules and their names, so a library name added or renamed (`npm run served:update`) re-checks it,
as does a read or an error code.
