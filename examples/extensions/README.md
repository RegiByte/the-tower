# Example extensions

**These examples are moving.** Every one but `tower-design` now lives in the registry
[tower-commons](https://github.com/RegiByte/tower-commons), one folder and one version tag per extension, and the
copies here are removed at the next major release. If your config names one of these folders by its path, move it
now, keeping its settings: [Moving the examples](../../docs/migrating-examples.md). `tower-design` stays: it is the
tower's own design rules, which its CI reads.

Folders to copy and make your own: none runs until the config names it (`extensions.<id>.path`). They import the
tower's helpers from [the library](../../docs/extending/library.md#the-library) (`/lib/*.js`) and nothing else of it, so a copy
anywhere loads, and [`tower types`](../../docs/extending/library.md#types-outside-the-checkout) types a copy. `npm test` loads
each one as `tower extensions check` does, so every example here works with the tower it ships with.

- [`atrium`](atrium/): a renderer, the one to start yours from: the floors, and a worker with its tabs, its terminal and
  the buttons extensions add, in plain JavaScript with no build.
- [`narrate`](narrate/): Listen on drafts, shown files and sections, and workers' memos said aloud; the voice a command
  you choose, with samples for macOS `say` and ElevenLabs. Its README is the one other extensions' follow.
- [`tabline`](tabline/): a line under a worker's card, written by the user or the worker itself: a manifest with a
  writable fact and a projected fold, no code but the command that asks for the line.
- [`tabline-remind`](tabline-remind/): tab line, with its workers reminded to keep their line, in their brief as each
  starts or resumes, or at each prompt: one capability's other implementation (`provides`), with a launch contributor
  and a Claude hook.
- [`handoff`](handoff/): a skill that teaches workers to leave a handoff note, an extension that is only a Claude
  plugin, the one to copy for an extension that teaches workers.
- [`tower-design`](tower-design/): the tower's design rules as a skill, each with the anti-pattern it stops, for
  workers who draw tower UI; a reference for a design skill of your own project.
- [`grid`](grid/): a view in the main pane, workers' terminals side by side, kept per floor across reloads.
- [`files`](files/): a Files tab on every worker, its checkout as a tree with git's marks, a file opened beside it by
  the view its type picks, code highlighted as VS Code draws it. A copy runs `npm install` for Shiki.
- [`pr-status`](pr-status/): badges on a worker's card naming its branch's pull request, where it stands and its review
  and checks, asked of GitHub in one batched `gh` query as a turn ends and on a backed-off clock, kept in a stream only
  when it changes.
- [`roles`](roles/): a worker's role, its default model and effort, its prompt from a collection of the floor's and
  whether it hires or is consulted: a spawn field, a launch contributor that fills the field on a hire naming none, a
  `tower/spawn.gate` answer and a read for who to consult.

How extensions work: [docs/extending.md](../../docs/extending/extensions.md#extensions). What an extension's README holds, and how
its pictures are taken: [An extension's README](../../docs/extending/extensions.md#an-extensions-readme).
