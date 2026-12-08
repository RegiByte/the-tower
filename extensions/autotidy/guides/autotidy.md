# Tidy as workers leave

```json
{ "keywords": ["autotidy", "tidy", "automatic", "worktrees", "branches", "cleanup", "send home"], "category": "Keeping things", "order": 54 }
```

Tidy waits for your press. **Autotidy** tidies by itself what a worker leaves as it goes home: for two minutes after, whatever Tidy lists of that worker's, and you turned on, is removed.

Turn on what it removes in **Settings** (the gear), among the extensions' settings:

- **Remove tidied worktrees**: its worktree, once nobody is in it, it is clean and its work landed;
- **Delete absorbed branches**: the branches cut under it that are already absorbed.

The config's `extensions.autotidy.settings` also takes `reap`, ending the processes it left, and `extensions`, filing its landed review thread.

It acts only when a worker is sent home, goes home itself or is let go: a worker that crashed may be resumed, so it is left alone. Anything not safe to remove stays in Tidy for you.
