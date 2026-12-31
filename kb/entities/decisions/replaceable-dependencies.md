---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Dependencies stay replaceable: behind our names, pinned when they move",
  "summary": "A dependency sits behind names of the tower's own, so the contract renderers and extensions rely on never includes a library's API; a prerelease is pinned exactly and bumped in a commit of its own; a large dependency is not taken on for a sliver of what it does.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-24",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/package.json",
    "hub/src/lib-ui/sdk.ts",
    "hub/src/lib-ui/markdown-engine.ts#createEditor",
    "hub/src/shared/pty.ts",
    "hub/src/tower/served.ts#vendorModule"
  ]
}
---
**Problem.** Libraries change on their own schedule. A beta's API moves between releases, a maintained library can
stop being maintained, and a library whose names spread through the code and into what renderers and extensions
write can only be replaced by changing all of them.

**Why.** Renderers and extensions are written against the tower's contract and outlive any one version of a library
([[renderer-api-contract]]). Forking a library is always possible and never free: the fork is then the tower's to
maintain. So the cost of leaving a dependency has to stay small from the day it is adopted.

**How.**
- *Behind our names.* What renderers and extensions are promised is the tower's own: the
  [[tower-elements|`tower-*` elements]] wrap the UI SDK's parts, whose inner names stay free to change
  ([[tower-elements-wrap-the-sdk]]); `tower-markdown-editor` wraps CodeMirror through one module,
  [`markdown-engine.ts`](ref:hub/src/lib-ui/markdown-engine.ts#createEditor); the PTY library is reached through
  [`pty.ts`](ref:hub/src/shared/pty.ts) and the daemons that own PTYs. A library a page can load as itself
  ([`vendorModule`](ref:hub/src/tower/served.ts#vendorModule), `/xterm.js`, `/marked.js`) is that library's own API,
  outside the contract. Replacing or forking one changes what wraps it, not what others wrote.
- *Pinned when it moves.* A prerelease is pinned exactly in [`package.json`](ref:hub/package.json) (the UI SDK and the
  PTY library carry no caret), and a bump is its own commit that re-runs the checks that exercise it (`tool:lib-ui`
  in both engines for the SDK).
- *Worth its weight.* Before adopting one, look at what it brings with it: its own dependencies, size, licence,
  browser support and how it is maintained. A large dependency is not taken on for a small part of what it does, and
  a solution that exists is not written again.

**Alternatives considered.** *Writing everything in-house*: it trades a dependency's risk for the cost of building and
keeping what a library already does well, and the tower's elements would carry hand-written keyboard and focus
handling. *Using a library's API directly everywhere*: shorter today, and its replacement then touches every caller and
every extension that copied the pattern.

**Impact.** A review refuses a dependency's names in a served module's exports or an element's attributes, a caret
on a prerelease, and a bump mixed with other changes. [[principles]] states it as a rule.
