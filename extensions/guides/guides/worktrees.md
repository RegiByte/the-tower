# Worktrees: each worker its own

```json
{ "keywords": ["worktree", "branch", "git", "parallel", "isolation", "checkout", "links", "env"], "category": "Floors", "order": 41 }
```

By default, each new worker gets a **git worktree** of its own: a separate checkout of every repo on the floor, on a branch of its own (`tower/<name>`). Workers running in parallel never touch each other's files, and your main checkout stays yours.

The New worker form lets you pick where a worker works:

- a **new worktree** (the default);
- a worktree the floor already has, to join a worker already there or continue the work of a worker that went home;
- the **main checkout**, for quick work that doesn't need its own branch.

Files that git ignores but a worktree needs, such as an `.env` or local notes, can be linked into every new worktree with `worktrees.links` in the config. To start workers in the main checkout by default, set `worktrees.cutByDefault` to `false`, for every floor or for one.

When a worktree's work has landed, Tidy lists it for removal. It's a good practice to tidy up from time to time to avoid clutter.
