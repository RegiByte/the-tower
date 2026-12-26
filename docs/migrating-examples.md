# Moving the examples to tower-commons

The example extensions in [`examples/extensions/`](../examples/extensions/) have a new home: the registry
[tower-commons](https://github.com/RegiByte/tower-commons), a git repo of extensions with a version tag per extension.
The copies in the tower stay, unchanged, until the next major release, which removes them, as 2.0 removed what 1.x
kept for compatibility. Moving now costs nothing and keeps your settings; after that release, a config that still names
a removed folder leaves its extension refused until you move it.

This guide is for you if your config names an example by its path in a tower checkout, such as
`"grid": { "path": "/abs/path/to/the-tower/examples/extensions/grid" }`. It is written so that Claude can apply it: point
a Claude session at this file and ask it to move your examples. Each step says the command, and what the tower answers
says whether it worked.

## Where each example went

Each example is a folder of tower-commons named by its id, tagged `<id>/vX.Y.Z`. Its first tag carries the version
its manifest has in the tower, so the first version you install is the code you run now.

| Example | In tower-commons | First tag |
| --- | --- | --- |
| `atrium` | [`atrium/`](https://github.com/RegiByte/tower-commons/tree/main/atrium) | `atrium/v1.0.0` |
| `files` | [`files/`](https://github.com/RegiByte/tower-commons/tree/main/files) | `files/v1.0.0` |
| `grid` | [`grid/`](https://github.com/RegiByte/tower-commons/tree/main/grid) | `grid/v2.5.0` |
| `handoff` | [`handoff/`](https://github.com/RegiByte/tower-commons/tree/main/handoff) | `handoff/v1.1.0` |
| `harbor` | [`harbor/`](https://github.com/RegiByte/tower-commons/tree/main/harbor) | `harbor/v1.1.0` |
| `narrate` | [`narrate/`](https://github.com/RegiByte/tower-commons/tree/main/narrate) | `narrate/v1.11.0` |
| `pr-status` | [`pr-status/`](https://github.com/RegiByte/tower-commons/tree/main/pr-status) | `pr-status/v1.0.0` |
| `roles` | [`roles/`](https://github.com/RegiByte/tower-commons/tree/main/roles) | `roles/v1.1.0` |
| `tabline` | [`tabline/`](https://github.com/RegiByte/tower-commons/tree/main/tabline) | `tabline/v1.0.0` |
| `tabline-remind` | [`tabline-remind/`](https://github.com/RegiByte/tower-commons/tree/main/tabline-remind) | `tabline-remind/v1.0.0` |

**What stays in the tower:** [`tower-design`](../examples/extensions/tower-design/), the tower's design rules as a
skill. It is tooling for working on the tower itself (its CI reads it), so it doesn't move and isn't removed. If your
config names it, leave it.

## What carries over

Your config keys each extension by its id, and the id doesn't change. Moving an extension is
`tower x registries adopt`, which puts the reviewed version from tower-commons in a new, read-only folder under
`~/.tower/installations/` and rewrites only `extensions.<id>.path`: its `settings`, `guidance`, `off` and every other
key stay (one you keep `off` is adopted and stays off), and so does everything that names it (a theme, a layout, a shelf entry, a floor's own settings, a kit that
`requires` it). From then on registries manages it: it tells you when tower-commons offers a newer version, and
`update`, `rollback`, `repair` and `uninstall` act on it.

What changes: the code no longer follows `tower update`. A new version arrives as a new tag in tower-commons, which
you review and `update` to, like any extension from a registry.

## Before you start: what you edited

Check each example you run for changes of your own, since `adopt` replaces the folder you run with the reviewed one:

```
git -C /abs/path/to/the-tower status --short examples/extensions/<id>
```

- **Nothing listed:** follow [Moving an example](#moving-an-example).
- **Changes listed, or you run a copy you made outside the checkout:** your copy is yours, and `adopt` would put the
  original in its place. Choose one:
  - **Keep running your copy.** Copy the folder out of the checkout and set its path there. `tower config set` takes
    the value and `--was` as JSON, so each path is quoted twice, and absolute:

    ```
    mkdir -p "$HOME/my-extensions"
    cp -R /abs/path/to/the-tower/examples/extensions/<id> "$HOME/my-extensions/<id>"
    tower config set extensions.<id>.path "\"$HOME/my-extensions/<id>\"" \
      --was '"/abs/path/to/the-tower/examples/extensions/<id>"'
    ```

    The next major removes only the tower's folder, never yours, and nothing else changes: you update it by hand, as
    you did.
  - **Keep it in a registry of your own.** Fork tower-commons, commit your changes in `<id>/`, tag the commit
    `<id>/v<a version above the one you changed>` and push the tag. Then follow
    [Moving an example](#moving-an-example) with your fork's URL in place of tower-commons. You get the same reviews,
    updates and rollbacks, from your own repo.
  - **Drop your changes.** `git -C /abs/path/to/the-tower checkout -- examples/extensions/<id>`, then move it as
    below.

## Moving an example

Run these in a terminal, as yourself. The examples below move `grid`; repeat steps 4 to 6 for each example you run,
in any order: `adopt` keeps each id, so whatever names one (a floor's settings, a theme, an extension of yours that
`requires` it) keeps finding it across the move.

1. **Find what you run from the examples.** `tower config get extensions` prints each extension's entry: every
   `path` ending in `examples/extensions/<id>` is one to move, except `tower-design`.

2. **Turn registries on.** It is bundled and off until you turn it on:

   ```
   tower config add extensions.registries '{"off":false}'
   ```

   If `tower config get extensions.registries` already shows an entry, set its `off` instead:
   `tower config set extensions.registries.off false --was true`. `tower extensions` then lists `registries` as
   running.

3. **Add tower-commons and read what it offers.**

   ```
   tower x registries add https://github.com/RegiByte/tower-commons
   tower x registries check https://github.com/RegiByte/tower-commons
   tower x registries list
   ```

   `add` answers the source's `key` (such as `tower-commons-1a2b3c4d`), and `check` fetches the repo as a job: give it
   a few seconds. Then `tower x registries catalog <key>` lists each entry with its versions newest first. Note, for
   the example you move, its `dir` (the folder, `grid`) and the `commit` of the version to install.

4. **Have it reviewed.** A review hires a worker that reads the entry's every file, restricted to reading it, and gives
   a verdict: `pass`, `concerns` or `block`.

   ```
   tower x registries review --project <floor> --url https://github.com/RegiByte/tower-commons --dir grid --commit <commit>
   ```

   `--project` names the floor the reviewer is hired on (the setting `reviewFloor` names one for every review). Its
   card shows `reviewing grid`, then `reviewed grid: pass`. `tower x registries reports` lists every verdict with its
   review id and its report; read the report. A `block` stops here: only you lift it (`tower x registries lift
   <review>`), once you have read why.

   You may also read the entry yourself and give the verdict as the user, with no reviewer:
   `tower x registries verdict --verdict pass --url <url> --dir grid --commit <commit>`, your report on stdin.

5. **Adopt it.** `--from` is the path your config names now, exactly as `tower config get extensions.grid.path`
   prints it:

   ```
   tower x registries adopt --url https://github.com/RegiByte/tower-commons --dir grid --commit <commit> \
     --from /abs/path/to/the-tower/examples/extensions/grid --verdict <review>
   ```

   It answers `"t": "adopt"` and the new `folder`. `files` installs [Shiki](https://shiki.style) with npm, whose code no
   review reads: the review's summary lists each package under Dependencies, and `adopt` is refused until you add
   `--acceptDependencies`, your acknowledgement that you read that list. Its folder is ready once its `npm ci` job ends.

6. **Check it.** `tower config get extensions.grid` shows the new path under `installations/` with your settings as
   they were, `tower extensions` lists it running (or off, if you keep it off), and `tower x registries list` lists it
   under Installed as `current` (`reviewing` while a reviewer you hired on it is still on duty). Pages take its code at their next load; a worker running when you moved it keeps the skills and plugins
   it started with until it is resumed.

What a refusal says, and what to do:

| Refused with | Means | Do |
| --- | --- | --- |
| `stale: grid runs <path> now, not <path>` | `--from` isn't the path the config names | read it again with `tower config get extensions.grid.path` |
| `No verdict covers git-tree:…` | the commit was never reviewed | step 4 on that commit |
| `stale: the verdict that stands for … is review <r>` | a newer verdict was given on that content | use review `<r>`, or read why |
| `blocked: review <r> blocked …` | the reviewer blocked it | read its report in `tower x registries reports` |
| `blocked: npm would install …` | the entry has dependencies | read the list, then add `--acceptDependencies` |
| `… which a registry act put in place: update it` | it is managed already | nothing: `update` moves it to a newer version |
| `preflight: …` | the tower would not start this version here | read the problem; often `requires.tower` asks for a newer tower: `tower update` first |

## After moving

- **Updates:** when tower-commons tags a new version, `tower x registries list` says the extension is `outdated`.
  Review the update from what you run: `review … --commit <new commit> --base <content>`, where `<content>` is the
  content `list` says it runs, on its folder line. Then
  `tower x registries update --id grid --from <folder it runs> --commit <new commit> --verdict <review>`.
- **Going back:** `tower x registries rollback --id grid --to <an earlier folder>` names a folder an earlier act put
  in place, one of the `earlier:` lines `list` gives under it, kept until `sweep` removes it. To run the tower's own copy again while it still ships, set the path
  back by hand, each path JSON-quoted; registries then leaves it alone, unmanaged:

  ```
  tower config set extensions.grid.path '"/abs/path/to/the-tower/examples/extensions/grid"' \
    --was '"<the installed folder, as tower config get extensions.grid.path prints it>"'
  ```
- **Cleaning up:** `tower x registries sweep` removes installed folders and review copies nothing uses anymore.

[The registries extension's README](../extensions/registries/README.md) says what each word does and every refusal;
[the config](config.md#registries) its settings.
