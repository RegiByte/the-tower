# Registries

Git repos you trust as sources of extensions: what each one offers, by version tag, and a read-only review copy of an
entry, checked against its content id. It installs nothing yet.

## What it adds

### The CLI

`tower x registries` lists its words. A source is added by its URL, checked, and read as a catalog:

```
$ tower x registries add https://github.com/acme/tower-extensions
$ tower x registries list
tower-extensions-3fa2b1c0  https://github.com/acme/tower-extensions
  follows version tags; answers; checked 2 min ago
  last change: refs/tags/v1.0.0 → df0f4d14e8
  catalog: tower x registries catalog tower-extensions-3fa2b1c0

Notices:
  rewritten release: https://github.com/acme/tower-extensions refs/tags/v1.0.0 moved to ff1d50da0a, changing open-in
$ tower x registries catalog tower-extensions-3fa2b1c0
$ tower x registries materialize --url https://github.com/acme/tower-extensions --dir open-in --commit ff1d50da0a…
```

| Word | Does |
|---|---|
| `add <url> [--branch <name>]` | checks the URL and lists the repo, then adds the source to the settings: its version tags, or a branch, each commit unreleased |
| `remove <url>` | removes the source; what was seen of it stays in the stream |
| `check <url>` | lists the followed refs, records each change, and fetches the commits not read yet as a job |
| `catalog <key>` | each entry with its versions newest first, title, description, where its code runs, and whether this tower meets its `requires.tower` |
| `materialize --url --dir --commit` | writes the entry's folder at that commit into a new, read-only review copy in the cache, checked against its content id |
| `list` | the sources and the notices, as text |

### The board

`board.x.registries` holds `invalid` (sources git may not be handed, with why), `sources` (each with its key, what it follows, its last change, whether it answers, when it
was checked, a fetch in flight) and `notices`: a release whose tag moved (`rewritten` when an entry's content changed
with it, `moved` when none did), and for installed extensions `outdated` and `source-removed`. Notices are never asks.

No view draws them yet; the page, Tower 3D and the phone show nothing of it.

## Add it

Bundled, and off until turned on: `"extensions": { "registries": { "off": false } }`.

## What it needs from you

`sources` (written by `add`), `check` (how long after a source's last check it is due again, `24h` unless set,
`null` for only when asked) and `credentialHelper` for a private https source. [The config](../../docs/config.md#registries)
says each.

## How it works

- **A registry is a git repo.** Each `extension.json` at its root or one folder deep is an entry, dot folders and
  `node_modules` skipped. **Tags are the versions:** `v1.2.0` or `1.2` for the whole repo, `<id>/v1.2.0` for one entry,
  which then follows its own tags alone; pre-releases are never offered. A repo with no version tag is added only to
  follow a branch.
- **Git is called inertly:** no user or system config, no hooks or templates, no prompt (`BatchMode` for ssh), only
  `https`, `ssh` and `file` transports, the URL after `--`. A URL starting with `-`, a `<transport>::` URL, `http:` and
  a URL carrying credentials are refused before git sees them, whether `add` was given one or the settings were
  written by hand: such a source is listed under `invalid` with why, and never checked.
- **The stream `seen`** holds what happened: where each followed ref pointed whenever that changed (`t`, with `moved`
  for a tag that pointed elsewhere), what each commit holds (`e`, each entry's dir, id and content id), whether the
  source answers at each change (`h`), each check (`c`), and each fetch (`f`, `g`). The board, the catalog and the
  hourly tick are folded from it.
- **A check** runs `git ls-remote` and records each change; commits it hasn't read are fetched into a bare repo by a
  job of the jobs daemon. When the job ends, the board trigger hands it to `fetched`, which checks each ref fetched is
  at the commit listed (otherwise `moved`, and the source is checked again once) and records what each commit holds.
- **The content id** of an entry is `git-tree:<oid>`, the git tree id of its folder. `materialize` writes the folder
  blob by blob from git's objects (`git unpack-file`, no filter) into a folder it claims first, refuses a symlink, a
  submodule, `.git`, a committed `node_modules` (in any case) and names that differ only by case, computes the tree id again from the bytes it wrote, and makes the
  copy read-only.
- **The cache** (`cache/x/registries/1/`) holds the bare repos and review copies. Deleting it loses nothing: the
  catalog asks for a check, which fetches again.
