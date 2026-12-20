# Tower design

Teaches workers the tower's design rules before they draw UI: each rule with the anti-pattern it stops (a stripe down
one side of a card, floor colour as paint, every control a slab, capitals on every label, status said three times).
It has no server and draws nothing: an extension that is only a skill, like [`handoff`](../handoff/).

The rules come from auditing the tower's own pages and testing design guidance on a model redesigning them: guidance
that names the tell removes it, and guidance that doesn't, doesn't. It is not bundled: it is for workers who draw
tower UI, and stands as a reference for a design skill of your own project.

## What it adds

A skill, `tower-design:design`, in every session the tower starts on a floor where the extension is on. A worker
reaches for it before writing or changing CSS, a view, a renderer or a mock, and when reviewing UI. Its one line of
guidance is in `tower whoami`.

## Add it

Copy the folder or point at it, name it in the config, then start a new session: a session is given its skills when it
starts.

```json
{ "extensions": { "tower-design": { "path": "/Users/you/code/tower-design" } } }
```

## What it needs from you

Nothing.

## Make it yours

Edit `skills/design/SKILL.md`. Keep each rule paired with its anti-pattern: a rule that names the tell is the one a
model follows. Off on a floor (`"projects": { "<floor>": { "capabilities": { "tower-design": { "off": true } } } }`),
its sessions don't load it. How this works: [An extension's
skills](../../../docs/extending/extensions.md#an-extensions-skills).
