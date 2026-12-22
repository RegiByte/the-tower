# Extensions: add, turn off, check

```json
{ "keywords": ["extension", "extensions", "plugin", "add", "install", "turn off", "disable", "settings", "customize"], "category": "Extending", "order": 80 }
```

Much of the tower is made of **extensions**: drafts, reviews, scheduled policies, pins, the learning center and more are bundled ones, and they are on unless you turn them off. Each guide from an extension names it after its title.

**Add one.** An extension is a folder with an `extension.json`. Tell the config where it is:

```json
"extensions": { "mine": { "path": "/abs/path/to/my-extension" } }
```

The tower picks up the edit without a restart. Extensions others share are folders like this one: clone it, then add its path.

**Turn one off** with `"off": true` under its id, such as `"extensions": { "chat": { "off": true } }`. An extension's settings go under `settings`, and those it marks for it can be set in **Settings** (the gear) too.

**Check them.** `tower extensions` lists each one with its state and any problem, and `tower doctor --all` adds their warnings.

**Build one.** Describe what you want to a worker: "Make an extension that adds an Open in editor button on each worker." The tower's `docs/extending.md` is its recipe.

Extensions are at the center of the tower's philosophy, powered by a small core of built-in features. 
It is not the tower's objective to support every workflow in existence. You are empowered to build your own extensions with your agents and add your own workflows to the tower without asking for permission. And if you've built something really useful, consider sharing it with the community: open a pull request on [tower-commons](https://github.com/RegiByte/tower-commons), the registry the tower's examples moved to, that adds it beside them.