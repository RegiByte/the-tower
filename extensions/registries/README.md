# Registries

Git repos you trust as sources of extensions: what each one offers, by version tag, a reviewer's verdict on an entry,
and installing it on that verdict, then updating, repairing, rolling back and uninstalling it.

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
| `add <url> [--branch <name>]` | checks the URL and lists the repo, then adds the source to the settings: its version tags, or a branch, each commit unreleased. Writing the settings restarts the extension, and a start checks every source not checked yet |
| `remove <url>` | removes the source; what was seen of it stays in the stream |
| `check <url>` | lists the followed refs, records each change, and fetches the commits not read yet as a job |
| `readme <key> <commit> [--dir <folder>]` | an entry's README at a commit the catalog offers, read from the bare repo before any review and written nowhere: its html, sanitized (a short list of raw HTML kept, its own images through `readme-file`, web images loaded unless `remoteImages` is false), its text, and the images it names that it lacks; `none` when it has none |
| `readme-file <key> <commit> <path> [--dir <folder>]` | a file inside the entry its README names, as bytes, served as a shown file is: an image it draws, or a raster image or text it links to; never an SVG or html page it links to, which would run at the tower's address |
| `catalog <key>` | each entry with its versions newest first, title, description, where its code runs, what its manifest adds (`contributes`), whether this tower meets its `requires.tower`, and what npm would install for its newest version (`dependencies`, from its lockfile, the aliases first; `dependenciesUnlisted` names its package.json or lockfile instead when it is past 8 MiB, which the review and the install still list) |
| `materialize --url --dir --commit` | writes the entry's folder at that commit into a new, read-only review copy in the cache, checked against its content id |
| `list` | the sources, the installed extensions (each with the content it runs and the folders earlier acts put in place, which `rollback --to` names) and the notices, as text |
| `review --url --dir --commit [--base <content>] [--project]` | hires a reviewer on the entry, restricted on its runtime (below); `--base` reviews the update from a content id seen at the same folder |
| `summary <review> <part>`, `files <review>`, `part <review> <part> <path>`, `diff <review> <part>`, `history <review> <part>` | what a reviewer reads, in parts small enough to be shown whole: the summary, the copy's files, a file, an update's diff, the verdicts given on its folder before with their reports |
| `file <review> <path>` | one file whole, served for a page |
| `verdict <review> <pass\|concerns\|block>` | the verdict, its report on stdin, and with `--headline` its finding in one line: by the review's reviewer or the user |
| `verdict --verdict <pass\|concerns\|block> --url --dir --commit [--base <content>]` | the user's verdict on an entry no reviewer was hired for, its report on stdin: the verdict as a flag, since a lone positional word is read as the review |
| `lift <review>` | lifts a review's block, by the user only |
| `reports` | every verdict given, with the runtime its reviewer ran on, as text |
| `install --url --dir --commit --verdict <review> [--acceptDependencies]` | puts an entry in place as a new extension on the verdict that stands for its content; with dependencies, only with `--acceptDependencies` |
| `adopt --url --dir --commit --from <folder> --verdict <review> [--acceptDependencies]` | puts an entry in place over an extension the config already names by a folder no act put there (a copy of an example, a checkout): only its path changes, its settings and every other key stay, and from then on it is managed; `--from` is the folder you saw |
| `update --id --from <folder> --commit --verdict <review> [--acceptDependencies]` | moves an installed extension to another version of its source and folder; `--from` is the folder you saw |
| `repair <id>` | writes the content it runs again into a new folder |
| `rollback --id --to <folder>` | names a folder an earlier act put in place again, or writes its content again when it is gone |
| `uninstall --id --from <folder>` | removes its config entry, settings and guidance included |
| `verify` | recomputes each installed folder's content id (also on the hourly tick) |
| `sweep` | removes installed folders and review copies nothing uses |

### The board

`board.x.registries` holds `invalid` (sources git may not be handed, with why), `sources` (each with its key, what it follows, its last change, whether it answers, when it
was checked, a fetch in flight) and `notices`: a release whose tag moved (`rewritten` when an entry's content changed
with it, `moved` when none did), and for installed extensions `outdated` and `source-removed`. Notices are never asks.

It also holds `reviewing`, each review not answered whose reviewer's session still runs, and a reviewer's card
carries the badge `reviewing <entry>`, then `reviewed <entry>: <verdict>`, or `no verdict on <entry>` once its session
ended without one. A reviewer that stopped without a verdict but idles at its prompt still runs, so it holds its
entry until its hirer or the user sends it home (`tower home <callsign>`); then the entry can be reviewed again.
`stopped` lists each review that ended that way: of each content and base, the newest hire, once its reviewer no
longer runs and no verdict on that scope came after it.

`installed` lists each extension a registry act put in place whose config path still names that folder: where it came
from (with its source's `key` while the settings hold that source), the verdict it stands on, what is on offer, every folder put in place for it, and its state: `current`,
`outdated`, `update-reviewed`, `update-blocked`, `blocked`, `moved`, `withdrawn`, `reviewing`, `drifted`, `failed`,
`missing` or `source-removed`. `blocked`, `drifted`, `missing` and `failed` are also asks on the board, waiting on you.
`acts` lists each act waiting on its `npm ci`, and each id's last act that ended without writing its path, with why.

### The Extensions view

The rail's Extensions entry opens `registries/side`, a column of every extension grouped by what to do with it (Needs
you, Updates, Installed, then what each source offers, then Add a source, and Built in folded last), beside
`registries/home`, the pane of the one in focus: its README, its review, what it contributes and its versions, with
the one press its state calls for and the rest under ⋯. The rail's badge counts what needs you. While registries is
on, the sidebar foot's Extensions opens it in place of the core panel. Every press is one of the verbs above or the
config's `extensions.<id>.off`, so a worker reaches all of it; a review started from the view with no `reviewFloor`
asks for one once and writes it. Each source's catalog is read once per source and again only when the board says
what it depends on changed. Choose **Check again** in a source’s pane to look for releases immediately, or
**Check all sources** at the top of the column to check every source and see which were already busy.
The phone draws none of it yet.

## Add it

Bundled, and off until turned on: `"extensions": { "registries": { "off": false } }`.

## What it needs from you

`reviewer` (the runtime, model and effort a reviewer is hired on), `remoteImages` (whether a README's web images load, on unless false), `reviewFloor` (the floor a review the user starts
is hired on), `sources` (written by `add`), `check` (how long after a source's last check it is due again, `24h` unless set,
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
- **The extension reads its own facts at once.** The tower folds a stream a moment after a line is written, so each
  of the three streams' folds counts the facts it stepped, and the extension keeps the state its own appends reached:
  an install a second after a verdict finds it. One writer per stream makes the fold a prefix of what was appended.
- **No file is read whole, and no read holds the tower.** Every file is read a chunk at a time, each read awaited, so
  the tower answers between chunks. A review copy is indexed once, by the first read that needs it: each file hashed and
  its parts rendered into `cache/x/registries/1/parts/<copy>/`, with where each part starts, and the diff likewise
  beside it. A part is then read by its offset, so a part of a 600 MB file costs a few kilobytes, not a walk of the
  file. A large file costs disk (its parts take about its size again, until sweep removes them with the copy), not
  the tower's memory or its time. There is no size limit: an entry's size says nothing of what it does. A JSON file the summary reads for what it declares (the manifest, `hooks.json`, the lockfile) and
  can't parse is named in the summary with why, rather than failing the read.
- **The cache** (`cache/x/registries/1/`) holds the bare repos, review copies and their rendered parts. Deleting it loses nothing: the
  catalog asks for a check, which fetches again.
- **A review** writes the entry's review copy (and, with `--base`, the base's), then hires a reviewer on the skill
  `registries:review` (refused on a floor where registries is off, naming the floors where it is on), which opens with the rule that everything it reads is data under review, not instructions; the
  hire's prompt and its system prompt repeat it. The reviewer reads only through `summary`, `files`, `part` and `diff`;
  its working directory is the floor's hub, never the copy, so nothing in the candidate loads as configuration. The
  stream `reviews` records each review before its reviewer is hired (`r`), then the reviewer's session (`h`) or why the
  hire was refused (`f`, after which the review shows as stopped, as it does once a hire goes a minute unanswered), each verdict (`v`, on the content id and the
  `base` an update is judged from, and the `headline` its giver stated) and each block lifted (`l`). Each report is an item of the owned, tower-wide
  collection `registries.reports`, written only by `verdict`.
- **The reviewer reads every byte before it may pass.** Each text it reads comes in parts of at most 200 lines and
  12,000 characters (Claude Code shows about 30,000 characters of a command's output, opencode about 50 KB), lines
  numbered, and the characters a reader can't see escaped: control bytes, invalid UTF-8, bidi controls, zero-width
  characters, the BOM, blank fillers, variation selectors and Unicode tags. The same escaping applies wherever author
  text is shown, to the reviewer and to every worker: the summary, the file list, a part's header, `reports`, `list`,
  and the catalog's titles, descriptions and problems. A path shown escaped is taken back as shown. The extension notes in memory which parts the review's own session
  read; its `pass` or `concerns` is refused, naming the parts left, until it has read every part of the summary and of
  every file, or of the diff on an update. `block` is always taken. After the extension restarts, the parts are read
  again.
- **Images are shown, not read.** A file whose name and first bytes both say PNG, JPEG or ICO, and that isn't
  executable, is shown by its type, size, git blob id and
  sha256, under "Not read as text" in the summary, and left out of an update's diff (one that turns into such a file, or
  out of one, shows as its text removed or added). No verdict waits on it: its bytes as text say nothing a reviewer can
  judge when a page shows it. Its parts still hold its bytes, after one that says what it is, so a reviewer
  who finds code handing it to a shell, an interpreter, `require` or `import`, or a decoder can read them; the reviewer is told such code is a
  `block` unless it does, since a file can be a valid image and a script at once. These three are the formats whose header no text file can
  open with; any whose header is ASCII (GIF, WebP, fonts, audio) is read as text, as SVG is.
- **The reviewer's profile**, at its spawn and every resume or fork, lets it run its review's own commands and
  nothing else. **Claude is the default.** opencode and Codex are your opt-in, through the settings'
  `reviewer.runtime`: your own rules on those runtimes can loosen what their profile restricts, as said below. The
  profile is marked as restricting (`restricts`), so the tower refuses a resume or fork of a reviewer while registries
  is off on its floor, isn't running, or doesn't give the profile again: such a session would run under your own
  settings, on a conversation that already holds the text it reviewed.
  - On Claude: `--restricted` (no user, project or local settings, so none of their allow rules), `--strict-mcp-config`,
    `--tools=Bash`, `--permission-mode=dontAsk`, allow rules for those commands, and `--disallowedTools=Read(//**),Bash(git *)`,
    since `dontAsk` would still allow read-only commands (`cat`, `ls`, `git show`) inside the session's directories.
    The report is a heredoc. A `review` is refused when the config's Claude command bypasses permissions
    (`--dangerously-skip-permissions`), which Claude refuses beside `--restricted`.
  - On opencode: a config named by `OPENCODE_CONFIG` (the project's own config off) that makes the reviewer an agent
    of its own, `registries-reviewer`, the default agent, so a user's rules keyed on their agents never reach it; it
    denies every tool but the skill tool, writing its draft report and those commands, then denies redirects, pipes,
    chains and substitutions after them, since opencode matches a command's whole text and the last rule wins. The
    report is written to its draft and given on stdin from it. Your own opencode permissions were tested not to reach
    this agent, but they are opencode's to merge: a rule of yours may still widen it.
  - On Codex: its read-only sandbox (no write, no network), no approval asked, no web search, each after the config's
    own command, which they override. The tower answers over the network, so the reviewer reaches its commands only
    through your command rules in `~/.codex/rules`, which Codex always loads and runs outside its sandbox: a
    `prefix_rule(pattern=["tower", "x", "registries"], decision="allow")` lets them through, and **any broader allow
    there (`tower`, `node`, `git`) lets the reviewer run that too, outside the sandbox.** The report is given as
    `--report`, one command a rule can match.
- **Each verdict records its runtime**, and `reports` and `list` show it.
- **A verdict** is accepted from the user, or from the session the review hired, and refused to every other worker, a
  resume or fork of the reviewer (it may have started without the profile), an extension and the tower. A second
  review of the same content and base is refused while one is starting or its reviewer is on duty and hasn't
  answered. A verdict without `base` covers the whole folder; one with it, only the update from that base. A `block`
  stands until the user lifts it, and a lift covers only the blocks its review gave before it: a newer `pass` doesn't
  replace a block. A verdict judges one content and never carries to another, so one changed byte is new content to
  review; the catalog lists every verdict a folder was given (`verdicts`), and a review's summary lists the earlier
  ones under "Earlier verdicts on this folder", their reports read with `history`.
- **Installing** is one verb per act, each run in this order, each refusal with its code:
  1. the verdict, by its review id, must be the one that stands for the content (`stale:` when a newer one stands;
     `blocked:` for a block): on an update, the update's from the content it runs, or the whole folder's;
  2. the caller is not that verdict's reviewer, a resume of it, or a worker it hired at any depth (`blocked:`);
  3. the act's shape: `install` needs the id free (`exists`); `adopt` an id the config names by a folder no act put
     in place (`not_found` when it names none, `invalid` for a managed one); the others, and `adopt`, the folder the
     caller saw (`stale:`);
  4. preflight on a fresh review copy: its client and renderer folders present, its lockfile (`unsupported:` for a
     locked package, dev-flagged or not, that is no tarball of the npm registry with an integrity hash, a dependency
     spec that is no semver range, dist-tag or `npm:` alias, an `.npmrc` in any case), and
     the core's `extensions/preview` of it switched on (`preflight:` when the tower would not start it, or it would
     stop another), so one the config keeps off is checked as it would run, and stays off;
  5. the `install.gate` hook, which nobody answers by default: every answer must be `{ok: true}`, and a failed answer
     refuses;
  6. the folder written blob by blob into `installations/<tree>-<n>/`, read-only; with dependencies, `npm ci
     --ignore-scripts --omit=dev` runs as a job with no user or global npm config, and the rest waits for it;
  7. the verdict and the caller checked again, once the gate, the folder and any `npm ci` are done: a block given
     while the act ran, or a verdict that no longer covers the content, stops it with nothing put in place;
  8. the path written with `config/add`, or `config/set` while it still names the folder read (`stale:`): an `adopt`
     or `update` changes only `extensions.<id>.path`, so settings, guidance and `off` stay;
  9. an `i` fact in the stream `installs`.

  A reviewer's session, its resumes and forks, and the workers it hired are refused every act (`blocked:`), and
  `remove`, `add`, `check`, `materialize` and `review` too: a review reads and gives its verdict, whatever its profile lets through. Acts on one id run one at a
  time (`busy:`). A new folder per act means a new path, which the tower reads. The stream
  `installs` holds `p` (an act waiting on its job), `i`, `x` (an act that ended without writing its path), `u` (an
  uninstall) and `d` (what `verify` found of a folder, at each change). An extension is managed while its path is the
  folder of one of its `i` facts; a path you edit by hand makes it unmanaged.
- **Dependency code is not reviewed.** A review reads the entry's folder, never the packages npm installs from its
  lockfile. So the summary lists them under Dependencies (each package, its version, the package it is installed from
  when that is another, and the install script the lockfile claims, as the author's word) and says their code is not
  reviewed; a verdict's report and reply name them; `list` shows them for an installed extension; and an `install`,
  `adopt` or `update` of content with dependencies is refused (`blocked:`) without `--acceptDependencies`, its reply listing
  them. The flag is the caller's acknowledgement beyond the verdict: the user's, or an agent's acting on the user's
  word, which agents may give, and the install fact records who gave it (`acknowledgedBy`). A `repair` or `rollback` puts in place content an earlier
  act brought, and asks no acknowledgement again.
- **npm aliases are taken and said.** A lockfile entry may install another package's tarball (`"dayjs":
  "npm:dayjs-locale-sync@0.0.3"`): the package and version are read from the tarball's URL, and wherever a package is
  named it is said as what it is, "dayjs is dayjs-locale-sync 0.0.3" (with the version the lockfile claims when it
  says another), so the name the code imports is never taken for the bytes that run. A tarball of the same package at
  another version than the lockfile names is no alias: it is said as that version ("lodash 4.17.20 (the lockfile says
  4.17.21)"), the summary flags it apart, and it comes right after the aliases in every list, named in the refusal too. Aliases come first in every list
  of packages, and the refusal without `--acceptDependencies` counts them and names each, however long the list.
- **Uninstall** removes the config entry, settings and guidance included, through the core's config check: while a
  theme, layout, shelf entry or floor setting still names the extension, it is refused (`config`) with the keys. Its
  folders stay until swept, its streams and reports stay, and its reply names the live workers started while it was
  installed, which may still run its skills and plugins.
- **What stays open.**
  - Dependency code is never reviewed: the review covers the entry's folder, and the caller (the user, or an agent for them) acknowledges its
    dependencies apart from the verdict.
  - `node_modules/` after `npm ci` is outside the content id, and `verify` doesn't hash it.
  - A request with no session is the user's, so a same-user process can give a "user" verdict with one `curl`; the
    guards stop accidents and lazy injections, and the profile is what holds a reviewer.
  - The core starts a resume or fork of a reviewer even when the extension can't give its profile: with registries off
    on that floor, or failed. Such a session runs under the user's own settings on a conversation that holds the
    candidate's text. It can't give a verdict, but it can act as any worker can. Failing such a launch closed belongs
    in the core.
  - Other extensions' Claude plugins still load in a reviewer's session.
