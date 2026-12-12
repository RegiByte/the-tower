# Echo

A runtime of its own: workers that answer each prompt with what it said, run by an agent of a few lines. The example to
copy for an extension that brings a coding agent to the tower.

## What it adds

- **The New Worker form** offers Echo beside Claude Code once the config names its command, and `tower hire runtime
  echo` starts one.
- **A card** per echo worker, its status through each turn (idle, working, done), its callsign, and its last answer.
- **The Brief** shows each prompt, the `count` tool call it makes, and its answer; a resume continues the conversation.
- **`tower doctor`** reads its release (`agent.mjs --version`) against the range the manifest declares tested.

```
lab (floor "lab"): 1 on duty
  BABBAGE-05  ·  done  ·  for 6s  ·  no messages between workers on Echo: `tower submit <id> <text>` types a prompt to it  ·  echo
    ↳ You said: hello from the fixture (22 characters)
```

What the board declares absent for it, so a renderer draws nothing in their place: rate limits, `watching`, messages
between workers, the callsign in its own terminal, slash commands and a model list.

## Add it

Copy the folder anywhere and name it, with the agent as the runtime's command:

```json
{
  "extensions": { "echo": { "path": "/abs/path/to/echo" } },
  "runtimes": { "echo": { "argv": ["node", "/abs/path/to/echo/agent.mjs"] } }
}
```

It needs tower 2.92 or later. Turned off, its workers' cards say their runtime is off, and read again once it is on.

## How it works

- **`extension.json`** declares `runtime`: the module, the label, the tested releases, the statuses its workers can be
  in, what the tower can't offer for them, and how `tower doctor` reads its release.
- **`agent.mjs`** is the agent. It posts each thing it does to the tower host, one JSON line each (`echo.started`,
  `echo.prompt`, `echo.tool`, `echo.tool.done`, `echo.answer`), in order, over `$TOWER_HOOKS_SOCKET`.
- **`runtime.ts`** is the module the tower imports: `reader` says what each line means in the tower's neutral events
  and words a tool call; `spawn` and `resume` compose the agent's arguments: the callsign, the worker's brief, the
  conversation a resume continues, the first prompt.

The tests replay two sessions of it recorded on a sandbox (`test/fixtures/echo-*.jsonl`, `test/runtime-extensions.test.ts`).

## Make it yours

Copy the folder and replace `agent.mjs` with your agent's plugin, hook or wrapper: whatever posts what it does. Then
change `runtime.ts` to read those lines, and the manifest to say what your agent can and can't show. A real agent
takes the brief into its system prompt; echo only counts its lines.
