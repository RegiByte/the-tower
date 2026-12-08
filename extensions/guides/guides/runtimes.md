# Several Claude commands, and opencode

```json
{ "keywords": ["runtime", "opencode", "account", "accounts", "command", "argv", "config", "claude", "model", "provider"], "category": "Floors", "order": 43 }
```

Every worker starts with the command the config names in `runtimes.claude.argv`, usually just `claude`.

**Several Claude commands.** If you run Claude with different accounts or setups, each through its own command or wrapper script, name them all:

```json
"runtimes": { "claude": { "argv": { "work": ["claude"], "personal": ["claude-personal"] } } }
```

The New worker form then offers a picker, and a floor can choose its usual one with its own `runtimes.claude.command`. The rate limits are read for each command apart.

**opencode.** The tower can also run opencode workers. Add a `runtimes.opencode` entry with its `argv`, and the New worker form offers a **Runtime** picker. The tower gives each opencode session its own config and leaves your own opencode setup as it is.

Ask a worker to make the change: "Add a second Claude command for my other account." `tower config check` checks the result.
