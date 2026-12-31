---
{
  "reviewed": "2026-12-31",
  "type": "library",
  "name": "Data model",
  "summary": "The shared types and pure builders: projects and config, the session header and log events, the host and terms protocols, and spawn/resume requests.",
  "in": "bridge",
  "refs": [
    "hub/src/shared/launch.ts#launchOf",
    "hub/src/shared/model.ts",
    "hub/src/shared/model.ts#projectCollections",
    "hub/src/shared/protocol.ts#ToHost",
    "hub/src/shared/protocol.ts#HOST_PROTOCOL",
    "hub/src/shared/protocol.ts#promptPastes",
    "hub/src/shared/protocol.ts#promptPieces",
    "hub/src/shared/terms.ts#ToTerms",
    "hub/src/shared/launches.ts#spawnRequest",
    "hub/src/shared/launch-opencode.ts#opencodeSpawn",
    "hub/src/shared/model.ts#configuredRuntimes",
    "hub/src/shared/model.ts#runtimeConfig",
    "hub/src/shared/env.ts#withoutParentSession",
    "hub/src/shared/model.ts#sessionDirs",
    "hub/src/shared/model.ts#inProject",
    "hub/src/shared/model.ts#worktreesConfig",
    "hub/src/shared/launch.ts#worktreeBrief",
    "hub/src/shared/model.ts#runtimePlugins",
    "hub/src/shared/model.ts#runtimeOf",
    "hub/src/moved-keys.ts#movedKeys",
    "hub/src/shared/model.ts#editorArgv",
    "hub/src/shared/model.ts#configuredCallsigns",
    "hub/src/shared/model.ts#callsignsOf"
  ]
}
---
`src/shared`. Every client builds host requests with [`spawnRequest`](ref:hub/src/shared/launches.ts#spawnRequest)
and [`resumeRequest`](ref:hub/src/shared/launches.ts#resumeRequest), which hand the launch to its runtime's composer,
given a `Place`: where the session finds the tower mod and its own state dir, its skills and the links its runtime loads
them from ([[extension-skills]]), and the session's folder as its realpath (Codex's composer, [[codex]], reads that and the skills). Claude's flags (model, effort, the first
prompt after `--`, `--resume`, `--name`) are composed in `launch.ts`; opencode's
([`opencodeSpawn`](ref:hub/src/shared/launch-opencode.ts#opencodeSpawn): `--standalone`, `-s`, `--prompt`, and its
config and state dir as env, [[opencode]]) in `launch-opencode.ts`; never in the host. A request carries its `env`
besides its args. A resume of opencode names the model and effort the source session last ran on (`ran`), since
opencode's model is config, not a flag of its saved session. The session id is minted here
([`newSessionId`](ref:hub/src/shared/launch.ts#newSessionId)). What the launch composes
comes after the config's `argv`, its model, effort and prompt last, so one reader,
[`launchOf`](ref:hub/src/shared/launch.ts#launchOf), reads back from a header's argv what the launch asked for (the
worker's name, the conversation it resumes, its model, effort and prompt), never what the config's command passes every
session, whichever command it is ([[host-owns-ptys]]). opencode's model goes in its env, so `launchOf` reads none from an
opencode header. What serves one runtime's own harness is keyed by it,
`runtimes.<id>`, at the top level and per project: `runtimes.claude` is required, and a runtime the config leaves
out is one the tower starts no sessions of ([`configuredRuntimes`](ref:hub/src/shared/model.ts#configuredRuntimes);
[`runtimeConfig`](ref:hub/src/shared/model.ts#runtimeConfig) throws a `ConfigError` naming the key to add); `runtimes.claude.argv` is one command, or several by name
(`commandNames`, `resolveCommand`, each given the runtime): a project's `runtimes.claude.command` picks its floor's
default, and a launch's `command` one for that session. A card's `runtime` is its header's, Claude's for a log written
before runtimes were logged ([`runtimeOf`](ref:hub/src/shared/model.ts#runtimeOf)). A card keeps its runtime after the
config drops it, so `board.runtimes` lists every runtime the config runs, then each other one the tower knows that a
session ran, archived ones included, marked `unconfigured`: drawn for its cards, never offered to start a worker
([`runtimeRefusal`](ref:hub/src/shared/spawn-form.ts#runtimeRefusal)). A 1.x key found at its old place
refuses the config, naming where it moved ([`movedKeys`](ref:hub/src/moved-keys.ts#movedKeys)). New sessions spawn at 120×40; the first viewer resizes them.

[`promptPastes`](ref:hub/src/shared/protocol.ts#promptPastes) cuts a prompt into bracketed pastes small enough
for Claude to take as typed text (at most 400 characters and two newlines each; past 800 characters or 3 lines it
wraps a paste as `<pasted_content>`), and `\r` follows as its own write ([[collections]]). Before that,
[`promptPieces`](ref:hub/src/shared/protocol.ts#promptPieces) takes out the image paths the runtime should take as
attachments, each pasted alone ([[prompt-images]]).
[`projectCollections`](ref:hub/src/shared/model.ts#projectCollections) gives a project the collections declared
for every project, then its own, and [`runtimePlugins`](ref:hub/src/shared/model.ts#runtimePlugins) the plugin
directories its sessions of a runtime load, the same way; Claude's spawn and resume requests pass each as
`--plugin-dir`, opencode's name each in its config's `plugins` ([[plugins]]).

[`sessionDirs`](ref:hub/src/shared/model.ts#sessionDirs) says which directories a session in `cwd` works in, its
own first: a project dir gives the project's dirs; `<dir>/.worktrees/<name>` gives that [[worktree]] of every project
dir, never the main checkouts; anything else throws. The host, terms and the tower's `open` accept a `cwd` only
through it ([[tower-cuts-worktrees]]). [`inProject`](ref:hub/src/shared/model.ts#inProject) is the same test as a
predicate, which the board asks of every past worker's `cwd` before it offers a resume ([[resume]]). Each config section is read through a function in `model.ts` that merges the project's keys over the top level's
and applies the defaults (`worktreesConfig`, `hiringConfig`, `briefConfig`, `editorArgv`, …); every key and its default
is in `docs/config.md`. Two of them throw a `ConfigError`, which the board shows ([[board-errors]]):
[`configuredUser`](ref:hub/src/shared/model.ts#configuredUser) for a `user.name` no note heading can carry
([[the-user]]), and [`configuredCallsigns`](ref:hub/src/shared/model.ts#configuredCallsigns) for a `callsigns`
setting (a list, or `{names, mode}` replacing or adding to `CALLSIGNS`) that can't name workers;
[`callsignsOf`](ref:hub/src/shared/model.ts#callsignsOf) names a session id from it, and
`spawnRequest` takes the name it gives ([[callsign]]). [`worktreeBrief`](ref:hub/src/shared/launch.ts#worktreeBrief) gives the
system prompt the worktree's name, branch, directories and the main checkouts they copy. It also carries link
sources for permissions. Spawn and resume requests take it, `undefined` in a main checkout, and grant each link's source as one of
the session's `additionalDirectories`, so a write through a link stays inside the session's directories ([[tower-cuts-worktrees]]). Claude
reads `--append-system-prompt` only when a conversation starts: `--resume` keeps the conversation's own system prompt
and ignores a new one, so what a resume must tell the worker goes in its prompt. A resume that brought its gone
worktree back says how ([`Restored`](ref:hub/src/shared/launch.ts#Restored)) in front of its prompt
([`restoredPrompt`](ref:hub/src/shared/launch.ts#restoredPrompt), [[resume]]).
