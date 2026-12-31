---
{
  "reviewed": "2026-12-31",
  "type": "system",
  "name": "Extension system",
  "summary": "How the tower runs extensions today: folders found and their manifests resolved into a graph before anything runs, each accepted one started as a braided resource beside the core, its verbs, reads, hooks, folds, slots and stores reached through the core, and a broken one costing only itself.",
  "in": "tower",
  "refs": [
    "hub/src/extensions.ts#discover",
    "hub/src/extensions.ts#foundIn",
    "hub/src/bridge/shapes.ts#shapesOf",
    "hub/src/bridge/shapes.ts#servedShapes",
    "hub/src/bridge/shapes.ts#shapesFingerprint",
    "hub/src/shared/fields.ts#fieldsOf",
    "hub/src/shared/fields.ts#shapesLoader",
    "hub/src/shared/extensions.ts#Manifest",
    "hub/src/shared/extensions.ts#MANIFEST_SCHEMA",
    "hub/src/shared/extensions.ts#StartCtx",
    "hub/src/shared/extensions.ts#CTX_SINCE",
    "hub/src/shared/extensions.ts#meets",
    "hub/src/bridge/extensions.ts#readOne",
    "hub/src/bridge/extensions.ts#resolve",
    "hub/src/bridge/extensions.ts#compileFolds",
    "hub/src/bridge/extensions.ts#chainOrder",
    "hub/src/bridge/extensions.ts#mismatchOf",
    "hub/src/bridge/extensions.ts#registry",
    "hub/src/bridge/extensions.ts#contractOf",
    "hub/src/bridge/extensions.ts#boundProblem",
    "hub/src/bridge/extensions.ts#siblingContractProblems",
    "hub/src/tower/extensions.ts#runExtensions",
    "hub/src/tower/extensions.ts#resourceOf",
    "hub/src/tower/extensions.ts#startExtension",
    "hub/src/tower/dispatch.ts#dispatch",
    "hub/src/tower/calls.ts#extensionCalls",
    "hub/src/tower/chains.ts#chainCalls",
    "hub/src/tower/stores.ts#storesOf",
    "hub/src/bridge/stores.ts#offOn",
    "hub/src/bridge/folds.ts#foldBoard",
    "hub/src/slots.ts#extensionSlots",
    "hub/src/tower/spine.ts#slots",
    "hub/src/extension-check.ts#checkFolder",
    "hub/src/extension-check.ts#freezeFolder"
  ],
  "links": [
    { "to": "system-root", "verb": "reads", "carries": "config.json's extensions.<id> (path, off, settings) and each floor's capabilities.<cap>.off" },
    { "to": "live-system", "verb": "uses", "carries": "an extension's streams folded by its reduce as their writes settle" },
    { "to": "tower-server", "verb": "uses", "carries": "verbs and reads by qualified name, /x/<cap>/ client folders, /extensions, /schema's manifest and the shapes of each extension's data" }
  ]
}
---
The structure of the extension system as it is built today, part by part, with the function at each step. The
reasons behind each rule (why a strict manifest, why one capability, why resolve before start) are in
[[extensions]]; this page is the map to read before changing any of it.

```mermaid
flowchart LR
  F[folders] -->|discover| R[resolve]
  R -->|accepted, in order| S[x:cap resources]
  S --> V[verbs and reads]
  S --> H[hooks and chains]
  S --> B[board folds]
  S --> T[slots]
  S --> D[streams, facts, collections]
  R -->|refused, off, skipped| G[registry]
  S --> G
```

## Parts

| Part | Where | Owns |
|------|-------|------|
| The contract | [`src/shared/extensions.ts`](ref:hub/src/shared/extensions.ts#Manifest) | the manifest's zod schema and its JSON Schema ([`MANIFEST_SCHEMA`](ref:hub/src/shared/extensions.ts#MANIFEST_SCHEMA), served at `/schema` as `extension`), the ctx a server module gets ([`StartCtx`](ref:hub/src/shared/extensions.ts#StartCtx), each member dated in [`CTX_SINCE`](ref:hub/src/shared/extensions.ts#CTX_SINCE)), version matching ([`meets`](ref:hub/src/shared/extensions.ts#meets)) |
| Shapes | [`src/bridge/shapes.ts`](ref:hub/src/bridge/shapes.ts#shapesOf) | pure: the JSON Schema of each stream fact, session fact, spawn field and fold `x` property a manifest declares, by contract name, served at `/schema` as `shapes` ([`servedShapes`](ref:hub/src/bridge/shapes.ts#servedShapes)), and their fingerprint on each `board.extensions` entry ([`shapesFingerprint`](ref:hub/src/bridge/shapes.ts#shapesFingerprint)), so a reader refetches one capability's at `/schema/shapes/<cap>` only when it moves |
| Fields | [`src/shared/fields.ts`](ref:hub/src/shared/fields.ts#fieldsOf) | pure: the fields extensions publish about subjects, read from the maps their folds' `x` mark `x-tower-fields` by the served shapes, with each value's writer and time; [`shapesLoader`](ref:hub/src/shared/fields.ts#shapesLoader) keeps a renderer's shapes by fingerprint; the marks are checked in [`compileFolds`](ref:hub/src/bridge/extensions.ts#compileFolds) |
| Finding | [`src/extensions.ts`](ref:hub/src/extensions.ts#discover) | the bundled `extensions/` folders and each folder `extensions.<id>.path` names, read into what was found ([`foundIn`](ref:hub/src/extensions.ts#foundIn)) |
| Resolving | [`src/bridge/extensions.ts`](ref:hub/src/bridge/extensions.ts#resolve) | pure: a manifest read and checked ([`readOne`](ref:hub/src/bridge/extensions.ts#readOne)), its folds compiled ([`compileFolds`](ref:hub/src/bridge/extensions.ts#compileFolds)), the graph resolved, the order links run in ([`chainOrder`](ref:hub/src/bridge/extensions.ts#chainOrder)), what a start returned checked against the manifest ([`mismatchOf`](ref:hub/src/bridge/extensions.ts#mismatchOf)), and the [`registry`](ref:hub/src/bridge/extensions.ts#registry) the board shows |
| Running | [`src/tower/extensions.ts`](ref:hub/src/tower/extensions.ts#runExtensions) | the `core:extensions` resource: one braided resource per accepted extension ([`resourceOf`](ref:hub/src/tower/extensions.ts#resourceOf)), started by [`startExtension`](ref:hub/src/tower/extensions.ts#startExtension), reconciled as the config changes |
| Calls | [`src/tower/dispatch.ts`](ref:hub/src/tower/dispatch.ts#dispatch), [`src/tower/calls.ts`](ref:hub/src/tower/calls.ts#extensionCalls) | a verb or read by qualified name routed to the extension that offers it |
| Chains | [`src/tower/chains.ts`](ref:hub/src/tower/chains.ts#chainCalls) | the links wrapped around verbs and hooks (`around`), and hooks raised to their answerers |
| Stores | [`src/tower/stores.ts`](ref:hub/src/tower/stores.ts#storesOf) | an extension's streams, facts and collections on its ctx, and its stream folds attached to the live system |
| Board folds | [`src/bridge/folds.ts`](ref:hub/src/bridge/folds.ts#foldBoard) | each extension's parts (actions, badges, lines, asks, marks, tidy) folded onto every subject in resolved order |
| Slots | [`src/slots.ts`](ref:hub/src/slots.ts#extensionSlots) | triggers and checks run on their slots, in the loop [`slots`](ref:hub/src/tower/spine.ts#slots) starts beside `core:extensions` |
| Author's loop | [`src/extension-check.ts`](ref:hub/src/extension-check.ts#checkFolder) | `tower extensions check`: a folder checked and its module started in a throwaway child that reaches nothing, then its `contract.json` written ([`freezeFolder`](ref:hub/src/extension-check.ts#freezeFolder), from [`contractOf`](ref:hub/src/bridge/extensions.ts#contractOf)) |

## The life of an extension

1. **Found.** [`discover`](ref:hub/src/extensions.ts#discover) reads the bundled folders, then each folder the config
   names. A config entry with a bundled id configures that extension (`off`, `settings`, `guidance`). Replacing a
   bundled extension takes one of its own id, `provides` naming the capability, with the bundled one off. A folder a
   registry installed under `installations/` runs only once the config names it ([[registries]]).
2. **Read.** [`readOne`](ref:hub/src/bridge/extensions.ts#readOne) refuses a `requires.tower` this tower can't meet
   before it reads any key: `too-new` for a newer tower, `too-old` for an older major. It then parses
   `extension.json` against the strict manifest, where an unknown key is `invalid`. It also checks the settings and
   guidance, and compiles the folds.
3. **Resolved.** [`resolve`](ref:hub/src/bridge/extensions.ts#resolve) settles the whole graph before anything runs:
   - an extension turned off is refused as `off`;
   - two that provide one capability `conflict`;
   - an unmet `requires` is `unmet`, matched by [`meets`](ref:hub/src/shared/extensions.ts#meets): the same major,
     at least the minor;
   - a cycle over `requires` and `wants` is `cycle`;
   - whatever requires a refused one is `skipped`, or `unmet` when no provider stands for the capability: a manifest
     that couldn't name it (not a JSON object, or naming no `id` or `provides`), or a conflict with no bundled winner;
   - a missing `wants` only leaves `ctx.deps.<cap>` undefined;
   - a name the manifest takes from another capability that its running provider lacks (a hook it answers, a verb
     or hook it wraps, a subject kind it folds, offers commands or views on or sets a region over, a collection its
     items join, a client module its own import from `/x/<cap>/`) is a warning at that key, and that part stays idle
     while the rest runs, under `requires` as under `wants`. The level is decided in one place
     ([`boundProblem`](ref:hub/src/bridge/extensions.ts#boundProblem));
   - `tower extensions replay` reads a log through two implementations of a capability, from their manifests, and
     says what each no longer sees of the other's facts: a stream, a code, a fact off its schema, a member undeclared or
     declared and never written ([`unseenBy`](ref:hub/src/bridge/replay.ts#unseenBy)); an author's tool, refusing nothing;
   - `tower extensions replies` starts each of the two in a throwaway process, folds the log with its own `reduce`,
     asks its reads (and those `replies.json` beside the log names) and says where the replies part, what each misses of
     what is expected, and what couldn't be asked ([`compareReplies`](ref:hub/src/bridge/replay.ts#compareReplies));
     the expected replies are what catch a meaning changed under one shape;
   - a provider is held to `contract.json`, the names its capability promised at a major
     ([`contractOf`](ref:hub/src/bridge/extensions.ts#contractOf)): replacing a bundled one, it must hold all of the
     bundled one's or it is refused; any other implementation the config names, off or not, at its major and a
     version no later than its own, gives a warning for each name it lacks
     ([`siblingContractProblems`](ref:hub/src/bridge/extensions.ts#siblingContractProblems)). A field renamed inside
     an entry of a list stays invisible to both;
   - its stored shapes are held to `contract.schemas.json`, the schemas of its stream codes, session facts, spawn
     fields and folds' top-level `x` as first frozen at the major ([`shapesOf`](ref:hub/src/bridge/shapes.ts#shapesOf), the
     shapes `/schema` serves): a shape that takes less than its own earlier freeze's, the bundled one
     it replaces or a sibling's (a member gone, another type, newly required, a value dropped, a pattern or bound
     added) is a `contract` warning at that schema, and widening says nothing
     ([`narrowings`](ref:hub/src/shared/narrowings.ts#narrowings)). It never refuses: a replacement is told what its
     predecessors' data it may no longer read.
4. **Started.** [`runExtensions`](ref:hub/src/tower/extensions.ts#runExtensions) makes each accepted extension the
   braided resource `x:<cap>`, after the core and the `x:` resources it requires ([[spine]]).
   [`startExtension`](ref:hub/src/tower/extensions.ts#startExtension) imports the server module fresh and calls its
   `start` with a [`StartCtx`](ref:hub/src/shared/extensions.ts#StartCtx), and
   [`mismatchOf`](ref:hub/src/bridge/extensions.ts#mismatchOf) holds what it returned to what the manifest declared.
   A config change resolves and reconciles again; a resource whose inputs didn't change is kept. A provider that
   restarts, on request or because what it starts from changed (its settings, its folder read again with a new
   version), restarts the extensions that depend on it with it, each keeping the code it was read with
   ([`runExtensions`](ref:hub/src/tower/extensions.ts#runExtensions)).
5. **Reached.** The tower routes what the extension offers:
   - **Verbs and reads.** Called by qualified name through [`dispatch`](ref:hub/src/tower/dispatch.ts#dispatch), the
     same path for HTTP, `tower x` ([[cli-words]]) and another extension's `ctx.call`.
   - **Links and hooks.** Links (`around`) wrap their targets, each input and reply checked against the target's
     schemas. Hooks go to their answerers in order, each under a deadline
     ([`chainCalls`](ref:hub/src/tower/chains.ts#chainCalls)).
   - **Stores.** Its streams fold through its `reduce` as their writes settle ([[live-system]]).
   - **Board parts.** Folded onto the board ([`foldBoard`](ref:hub/src/bridge/folds.ts#foldBoard)).
   - **Views, commands, renderers, settings and items.** Listed through the
     [`registry`](ref:hub/src/bridge/extensions.ts#registry).
   - **Triggers.** Fired on their slots ([`extensionSlots`](ref:hub/src/slots.ts#extensionSlots), [[policies]]).
   - **Skills.** Given to the floors' sessions ([[extension-skills]]).

## Off, and broken

- **Off everywhere.** `extensions.<id>.off` refuses an extension at resolve. No resource starts, and it contributes
  nothing: no verbs, reads, folds, slots, hooks or renderers ([[unused-costs-nothing]]). Whatever requires it is
  `unmet`.
- **Off on one floor.** `projects.<p>.capabilities.<cap>.off` keeps the extension running and leaves it out of that
  floor ([`offOn`](ref:hub/src/bridge/stores.ts#offOn)): its folds, links, project verbs and triggers are skipped
  there.
- **Broken.** One broken extension costs only itself and what stands on it:
  - A manifest that can't be read refuses that extension. Its dependents are skipped, or `unmet` when it couldn't
    even name its capability.
  - A start that throws, or one that returns what the manifest didn't declare, fails that resource while the core and
    the others run.
  - A fold that throws loses that extension's part on that subject, and the board still builds ([[board-errors]]).
  - Every refusal and problem shows as the extension's state and problems on `board.extensions` and
    `GET /extensions`.
