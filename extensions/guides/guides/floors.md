# Floors: hub and repos

```json
{ "keywords": ["floor", "project", "hub", "repos", "config", "claude.md", "setup"], "category": "Floors", "order": 40 }
```

A **floor** is a project. It has one **hub**, the directory its workers start in, and the **repos** it spans, the other directories its workers can work in.

Only the hub configures a worker: the harness loads the hub's project instructions (in Claude Code, its `CLAUDE.md`), skills and commands. The repos are opened for reading and writing only, so their own instructions and skills stay out. That makes the hub the project's brain: often a notes repo, or the main repo of a product, with the API, frontend and any other additional services beside it as repos. A project that is a single repo is its own hub, with no repos.

Floors live in the tower's config, `~/.tower/config.json`. The easiest way to change one is to ask a worker:

> "Add ~/code/my-app-web as a repo on this floor."

The tower reads the config again on every save. `tower config check` says what is wrong with it, at its key.
