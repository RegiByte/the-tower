# Handoff

Teaches every worker to leave a handoff note when it stops partway through a task. It has no server and draws
nothing: an extension that is only a skill, and the smallest one to copy for an extension of your own that teaches
workers.

## What it adds

A skill, `handoff:note`, in every session the tower starts on a floor where the extension is on, whatever its runtime. A worker reaches for
it when you say "hand this off", or when it stops before a task is done. On Claude you can also type `/handoff:note`.

Its one line of guidance is in `tower whoami`, so a worker knows it is there before it needs it.

## Add it

Copy the folder and name it in the config, then start a new session: a session is given its skills when it starts, so
ones already running don't get it.

```json
{ "extensions": { "handoff": { "path": "/Users/you/code/handoff" } } }
```

## What it needs from you

Nothing.

## Make it yours

Edit `skills/note/SKILL.md`: its `description` says when a worker reaches for it, its body what it does. Add as many
skills as you like, each a folder under `skills/`. Off on a floor
(`"projects": { "<floor>": { "capabilities": { "handoff": { "off": true } } } }`), its sessions don't load it. How this
works:
[An extension's skills](../../../docs/extending/extensions.md#an-extensions-skills).
