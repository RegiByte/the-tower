---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Registries: git repos of extensions, offered by tag, trusted by content",
  "summary": "The bundled registries extension, off until turned on, keeps the git repos the user trusts as sources in its settings, lists each source's version tags (or a branch, unreleased) with git called inertly, fetches what is new as a job, and records where each ref pointed, what each commit holds and whether the source answers as facts of its own stream. An entry's content id is the git tree id of its folder, written blob by blob into a read-only review copy and computed again from the bytes on disk. A review hires a reviewer, restricted on its runtime (Claude unless the user opts into opencode or Codex) to reading that copy and giving a verdict on the content id, accepted only from that reviewer or the user. Install, adopt, update, repair, rollback and uninstall each put a new read-only folder in place under installations/ on the verdict that stands, after the core's preview, the declared-folder and lockfile checks and the install.gate hook, prepare dependencies with npm ci as a job, write the path while the config still holds what the caller read, and record it in a stream of their own.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-21",
  "refs": [
    "hub/extensions/registries/extension.json",
    "hub/extensions/registries/server.ts#INERT_ENV",
    "hub/extensions/registries/sources.ts#urlProblem",
    "hub/extensions/registries/sources.ts#normalUrl",
    "hub/extensions/registries/sources.ts#versionTagOf",
    "hub/extensions/registries/seen.ts#step",
    "hub/extensions/registries/seen.ts#refChanges",
    "hub/extensions/registries/seen.ts#offeredOf",
    "hub/extensions/registries/seen.ts#noticesOf",
    "hub/extensions/registries/tree.ts#materialize",
    "hub/extensions/registries/tree.ts#treeIdOf",
    "hub/extensions/registries/tree.ts#entriesAt",
    "hub/extensions/registries/tree.ts#blobIdOf",
    "hub/extensions/registries/copy.ts#indexCopy",
    "hub/extensions/registries/copy.ts#mediaOf",
    "hub/extensions/registries/copy.ts#diffPairs",
    "hub/extensions/registries/views.ts#catalogEntryOf",
    "hub/extensions/registries/readme.ts#readmeOf",
    "hub/extensions/registries/readme.ts#namedFiles",
    "hub/extensions/registries/reviews.ts#effectiveVerdict",
    "hub/extensions/registries/reviews.ts#verdictRefusal",
    "hub/extensions/registries/reviews.ts#liveReview",
    "hub/extensions/registries/reviews.ts#stoppedOf",
    "hub/extensions/registries/reviews.ts#folderVerdicts",
    "hub/extensions/registries/profiles.ts#claudeArgs",
    "hub/extensions/registries/profiles.ts#opencodeConfig",
    "hub/extensions/registries/profiles.ts#codexArgs",
    "hub/extensions/registries/installs.ts#stepInstalls",
    "hub/extensions/registries/own.ts#ownStream",
    "hub/extensions/registries/installs.ts#managedOf",
    "hub/extensions/registries/installs.ts#installedView",
    "hub/extensions/registries/installs.ts#lockProblem",
    "hub/extensions/registries/installs.ts#lockedOf",
    "hub/extensions/registries/installs.ts#isAlias",
    "hub/extensions/registries/installs.ts#lockedWords",
    "hub/extensions/registries/installs.ts#missingFolders",
    "hub/extensions/registries/installs.ts#reviewerChain",
    "hub/extensions/registries/installs.ts#reviewerActRefusal",
    "hub/extensions/registries/client/model.ts#placeOf",
    "hub/extensions/registries/client/model.ts#pressesOf",
    "hub/extensions/registries/client/catalogs.ts#syncCatalogs",
    "hub/extensions/registries/install.ts#installer",
    "hub/extensions/registries/install.ts#NPM_ENV",
    "hub/extensions/registries/summary.ts#summaryText",
    "hub/extensions/registries/copy.ts#fileIn",
    "hub/extensions/registries/pages.ts#partsOf",
    "hub/extensions/registries/pages.ts#unseenEscaped",
    "hub/extensions/registries/skills/review/SKILL.md",
    "hub/src/shared/extensions.ts#OFF_UNTIL_ON",
    "hub/docs/config.md",
    "hub/test/registries.test.ts",
    "hub/test/registries-review.test.ts",
    "hub/test/registries-install.test.ts"
  ],
  "links": [
    { "to": "extensions", "verb": "uses", "carries": "a bundled extension that ships off, its stream, a board fold and trigger, a slot, ctx.cacheDir" },
    { "to": "config-writes", "verb": "uses", "carries": "config/add, config/append and config/remove of its settings' sources" },
    { "to": "jobs-own-daemon", "verb": "uses", "carries": "each fetch as a job, its end read from board.jobs" },
    { "to": "logs-are-facts", "verb": "follows", "carries": "where refs pointed and what commits held as facts; offers, notices and due checks derived" },
    { "to": "no-credentials", "verb": "follows", "carries": "a URL carrying credentials refused; a credential helper named, never a credential" },
    { "to": "env-scrub", "verb": "uses", "carries": "every git call through ctx.run or a job, with an inert env set over the scrubbed one" },
    { "to": "extension-skills", "verb": "uses", "carries": "the reviewer's skill registries:review, which a review's spawn starts on" },
    { "to": "system-root", "verb": "uses", "carries": "installations/, where each act writes a folder that is never written again" }
  ]
}
---
**Problem.** Extensions arrive as folders the user clones by hand and names in the config. Nothing says what a repo of
extensions offers, which version of an entry is which, or whether the bytes on disk are the bytes someone looked at.

**Why.** Extensions run as the user, so trust has to attach to something that can't change under it. A tag can be
moved after a review and a URL can serve other bytes tomorrow; a folder's tree id can't. A registry is platform code
(it decides what runs), so it ships bundled, and since it reaches out to the network it ships off: turning it on and
adding a source is the user's consent to look.

**How.**
- **Sources are intent:** `extensions.registries.settings.sources`, each `{t: 'git', url, follow}`. `add` checks the
  URL ([`urlProblem`](ref:hub/extensions/registries/sources.ts#urlProblem): https, ssh, `user@host:path` or `file://`;
  never a leading `-`, a `<transport>::` URL or credentials), lists the remote, and refuses a repo with no version tag
  unless a branch is named. Sources are validated where they are read too, so one written by hand that `urlProblem`
  refuses is shown with why on `board.x.registries.invalid`, never checked, and costs no other source. Sources match by their normal URL ([`normalUrl`](ref:hub/extensions/registries/sources.ts#normalUrl):
  host lowercased, trailing `/` and `.git` dropped, scheme kept), and are read by a key derived from it.
- **Tags are what is offered** ([`versionTagOf`](ref:hub/extensions/registries/sources.ts#versionTagOf)): `v1.2.0` or
  `1.2` for the repo, `<id>/v1.2.0` for one entry, which then follows its own tags alone; pre-releases never. A branch
  follow offers its tip as unreleased.
- **What happened is the stream `seen`** ([`step`](ref:hub/extensions/registries/seen.ts#step)): `t` where a followed
  ref pointed at each change, `moved` when a version tag points elsewhere than the last commit it had and
  `commit: null` when a ref of the kind followed is gone; `e` the
  entries a commit holds, each `{dir, content, id?, version?, invalid?}`; `h` whether the source answers, at each change;
  `c` each check; `f` and `g` a fetch started and read. Facts name the source by its normal URL, so they outlive its
  removal. Offers ([`offeredOf`](ref:hub/extensions/registries/seen.ts#offeredOf)), notices
  ([`noticesOf`](ref:hub/extensions/registries/seen.ts#noticesOf)) and which sources are due are folded from it.
- **Git is called inertly** ([`INERT_ENV`](ref:hub/extensions/registries/server.ts#INERT_ENV)): no system or global
  config, hooks, fs monitor and credential helpers off but the settings' one, only https, ssh and file transports, no
  prompt, the URL after `--`, the bare repo made with no template; the credential helper is a name or a script's path,
  never a `!` command that could hold a secret. `ls-remote` and local reads run through `ctx.run`;
  a fetch runs as a job and the board trigger hands its end to `fetched`, which refuses a ref fetched at another commit
  than listed (`moved`), checks once more per ref and listed commit, records every other commit (a tag naming no commit,
  or a tree no entry may hold, as an `e` with a `problem` the catalog shows as `unread`; a read that failed for a reason
  that may pass as no fact, so the next check reads it again), and always closes the fetch with `g`.
- **The content id** is `git-tree:<oid>`, the tree of the entry's folder.
  [`materialize`](ref:hub/extensions/registries/tree.ts#materialize) writes it blob by blob (`git unpack-file`, no
  filter) into a folder it claims before awaiting anything, refuses symlinks, gitlinks, `.git`, a committed
  `node_modules` in any case and paths that differ only by case, computes the id
  again from the bytes written ([`treeIdOf`](ref:hub/extensions/registries/tree.ts#treeIdOf), sha1 in Node, each file
  read a chunk at a time by [`blobIdOf`](ref:hub/extensions/registries/tree.ts#blobIdOf)) and makes the copy read-only.
  No file is read whole and no read holds the event loop: each chunk read is awaited, and a review copy is indexed once
  ([`indexCopy`](ref:hub/extensions/registries/copy.ts#indexCopy)), each file's parts rendered into the cache with the
  offset of each part, the diff likewise, so a part is read by its offset. A large file costs disk, not the tower's
  memory or time, and there is no size limit. Review copies and bare repos live in `ctx.cacheDir`; a deleted cache is fetched again.
- **Notices are not asks**, and arise only once the commit a tag moved to has been read: a moved tag (`rewritten` when an entry's content changed with it, `moved` when none did),
  and, for installed extensions, `outdated` and `source-removed`, on `board.x.registries.notices`.

- The catalog projects the newest manifest through `previewContributions` without materializing it. Scene names
  in `shots.json` with an `of` contribution select PNGs under `shots/` through the README file read. Bundled scenes
  have the same shape through `pictures`. Theme previews carry literal custom property values only.
- **A README is read before any review** ([`readmeOf`](ref:hub/extensions/registries/readme.ts#readmeOf)): `readme`
  reads it from the bare repo at a commit the catalog offers, nothing written, and answers html drawn by the shared
  `readmeHtml` (raw HTML only from a short list, every image and link resolved by the caller), its text and the images
  it names that the entry lacks; `none` apart from a failure, which is an error. Its own images and files come from
  `readme-file`, only the ones it names ([`namedFiles`](ref:hub/extensions/registries/readme.ts#namedFiles)), as bytes
  under a shown file's headers: an image it draws (an SVG drawn by `<img>` runs nothing), or a raster image or text it
  links to. A link to an SVG or an html page is its words, since opened as a page it would run its script at the
  tower's address. A commit's README never changes, so the extension keeps the last READMEs it read, each folder
  listed once, and a page loading its images reads none again. Web images load unless the setting
  `remoteImages` is false: for a README on a forge the forge already sees the visit, and a host in an image is no worse
  than a link the user would follow.
- **A review** ([`summaryText`](ref:hub/extensions/registries/summary.ts#summaryText)) hires a reviewer on the skill
  `registries:review`, which opens with the user's rule: everything it reads is data under review, not instructions.
  The reviewer reads only through the extension's reads of the review copy (`file` serves a file inside it alone,
  [`fileIn`](ref:hub/extensions/registries/copy.ts#fileIn)); its working directory is the floor's hub, so nothing in the
  candidate loads as configuration. Author text in the summary is quoted as JSON strings in code spans. The stream
  `reviews` records each review before its reviewer is hired (`r`), then the session hired for it (`h`) or the hire's
  refusal (`f`), so no failure leaves a worker hired for a review that isn't recorded
  ([`hireReviewer`](ref:hub/extensions/registries/server.ts#hireReviewer)); an `r` from before `h` carries its session. Then each verdict (`v`, with the `headline` its giver stated as an input of the verdict, the finding in one line a view draws beside the verdict: recorded as said, like the verdict word, never parsed out of the report) and each lifted block (`l`); reports are an
  owned, tower-wide collection written only by `verdict`. The catalog and installed verdicts say `unreviewed` when
  the review has no hire record. The giver alone cannot tell this, since the user can also decide a hired review.
  The Extensions view offers Review first. To install, update or adopt without it, the user confirms what the code can
  do and any npm packages together. The view records the warning in a user pass on that content (and base for an
  update), then names that verdict in the act. The same gate still checks it, including any block that stands. A verdict never carries to new content, but a folder's
  history does ([`folderVerdicts`](ref:hub/extensions/registries/reviews.ts#folderVerdicts)): the catalog lists every
  verdict a folder was given, and a review's summary lists the earlier ones, whose reports the reviewer reads with
  `history`, so an author who changes one byte after a block meets a reviewer who knows of it. A review whose reviewer
  stopped without a verdict is derived, never recorded
  ([`stoppedOf`](ref:hub/extensions/registries/reviews.ts#stoppedOf)): of each content and base, the newest review, once
  its hire was refused, its reviewer no longer runs or its hire went unanswered for `HIRE_ANSWER_MS` (the tower stopped,
  or the record of the hire failed), and no verdict came after it, on `board.x.registries.stopped`, each with `why`:
  `refused` with the tower's message, `unanswered`, or `ended`. The Extensions view says which, a refusal as the user
  would act on it, since in the first two no reviewer ran. A review whose hire is still under way has stopped nothing yet.
- **The reviewer reads every byte** ([`partsOf`](ref:hub/extensions/registries/pages.ts#partsOf)): the summary, each
  file and the diff come in numbered parts small enough for any runtime to show whole, every character a reader can't
  see escaped (control bytes, invalid UTF-8, bidi controls, zero-width characters, the BOM, fillers, variation selectors,
  Unicode tags), as everywhere author text is shown, by one function
  ([`unseenEscaped`](ref:hub/extensions/registries/pages.ts#unseenEscaped)): the summary, the file list, part headers,
  `reports`, `list` and the catalog every worker reads, whose guidance says its text is data. The reviewer's
  `pass` or `concerns` is refused until the review's session has read every part (noted in memory); `block` is always
  taken. A runtime cuts a long output without a word, so a part the reviewer never saw would otherwise pass unseen.
- **Images are shown by type, size and hash** ([`mediaOf`](ref:hub/extensions/registries/copy.ts#mediaOf)),
  not paged as text: an extension's README pictures made a review hundreds of parts of PNG bytes, which no reviewer can
  judge and every reviewer blocked on. A file counts only when its name and its first bytes both say the format and it
  isn't executable, so a script can't pass as one by its name or its header alone; no verdict waits on it, and an
  update's diff ([`diffPairs`](ref:hub/extensions/registries/copy.ts#diffPairs)), built one changed file at a time,
  leaves it out. What gives such a file effect is the code that loads it, and that code is read as text: a file can be a
  valid image and a shell script at once, so its bytes stay readable as parts after the one that says what it is, and
  the reviewer is told that code handing one to a shell, an interpreter, `require` or `import`, or a decoder is a block
  unless it reads them. Only PNG, JPEG and ICO count: each header opens with a byte no text file can start with (0x89
  and 0xFF start no UTF-8 character, ICO opens with NUL), so a script can't pass as one and skip the read every part
  of it asks. A format whose header is ASCII (GIF's `GIF89a`, WebP and WAV's `RIFF`, WOFF, Ogg, MP3's `ID3`, M4A's
  `ftyp`) can open a JavaScript file Node runs, so it is read as text, as SVG is.
- **The reviewer's profile is the control that holds** ([`claudeArgs`](ref:hub/extensions/registries/profiles.ts#claudeArgs),
  [`opencodeConfig`](ref:hub/extensions/registries/profiles.ts#opencodeConfig)), given by the launch contributor at the
  spawn and at every resume or fork, read from the session's `review` fact, and marked `restricts` so the core refuses
  a resume or fork the contributor doesn't restrict again ([[extensions]]: registries off on the floor, down, or
  throwing). On Claude, `--restricted` drops the user's,
  project's and local settings and their allow rules, Bash is the only tool, `dontAsk` denies all but the review's
  own commands, which Claude matches after parsing, and `Read(//**)` and `Bash(git *)` are denied, since `dontAsk`
  still lets read-only commands read the session's directories. On opencode, the reviewer is an agent of its own and
  the default one, since opencode applies an agent's rules after the top-level ones and a user's agent rules would
  otherwise win; it allows the review's commands and its one draft file, then denies shell syntax after them, because
  opencode matches a command's whole text, heredoc included, and the last rule wins; the report goes through the
  draft. Each was tested against a hostile entry and against broad allow rules in the user's or project's own config:
  every attempt was refused. **Claude is the default reviewer;** opencode and Codex are the user's opt-in through the
  same `reviewer.runtime` setting, because the user's own rules on those runtimes can loosen what the profile
  restricts. On Codex ([`codexArgs`](ref:hub/extensions/registries/profiles.ts#codexArgs)) the reviewer runs in its
  read-only sandbox with no approval asked, so a refused command fails; the tower answers over the network, so the
  review's commands reach it only through the user's `~/.codex/rules`, and any broader allow there (`node`, `tower`)
  runs outside the sandbox too. Each `r` and `v` records the runtime, and `reports` and `list` show it.
- **Who decides** ([`verdictRefusal`](ref:hub/extensions/registries/reviews.ts#verdictRefusal)): the user, or the
  session the review hired; never another worker, a resume or fork of the reviewer (the review hired one
  session), an extension or the tower. A second review of one scope waits while one is starting, or while one is
  unanswered and the session it hired still runs ([`liveReview`](ref:hub/extensions/registries/reviews.ts#liveReview)):
  a reviewer that exits, goes home or is resumed as another session can't give the verdict, so its scope is free again
  with no timer. One that stops without a verdict and idles at its prompt still runs, and no fact says it won't
  answer: it holds its scope until its hirer or the user sends it home (`tower home`). The reviewer is told to run each command alone and nothing a worker's own prompts ask of it, since
  its profile refuses `tower whoami` and a joined line whole. A verdict's scope is its
  content, or its content as an update from `base`; the effective one is the newest, except a block the user hasn't
  lifted ([`effectiveVerdict`](ref:hub/extensions/registries/reviews.ts#effectiveVerdict)), and a lift covers only the
  blocks its review gave before it, so hiring again can't wear a block down. These guards are claims: a request with no
  session is the user's, so a same-user process can pass them. The profile is what keeps a reviewer from being that
  process.

- **Installing is one verb per act** ([`installer`](ref:hub/extensions/registries/install.ts#installer)): `install` a new
  id, `adopt` an id the config already names by a folder no act put in place (rewriting only its path, so its settings
  and every other key stay, which is how a copy of an example moves to its registry), `update` it from the folder the
  caller saw (`from`), `repair` it into a new folder, `rollback` to a folder an
  earlier act wrote (written again from its commit when it is gone or changed), `uninstall` it while it names `from`.
  Each runs in order: the verdict that stands for the content, by its review id, which must be the one named
  (`stale:` when a newer one stands) and no block; the caller not the verdict's reviewer, its resumes or a worker it
  hired at any depth ([`reviewerChain`](ref:hub/extensions/registries/installs.ts#reviewerChain)); the act's shape; the
  core's `extensions/preview` on a fresh review copy, switched on (an extension the config keeps off is checked as
  it would run once on, and the act keeps it off), plus the client and renderer folders the manifest declares
  ([`missingFolders`](ref:hub/extensions/registries/installs.ts#missingFolders): the preview stays faithful to what the
  core resolves, so the extension refuses those itself); for `install`, `adopt` and `update`, content with dependencies only with
  `acceptDependencies`, the caller's acknowledgement that no review reads what npm installs (the user's, or an agent's
  on the user's word: agents may give it, and the install fact records who did, `acknowledgedBy`) (the summary, the verdict's
  report, `list`, the act's reply and, before any review, the catalog for an entry's newest version name each package,
  and say so; the catalog, which reads them on every read, says instead which file is past its 8 MiB); the lockfile rules
  ([`lockProblem`](ref:hub/extensions/registries/installs.ts#lockProblem): every locked package, whatever its `dev`
  flag, a tarball of the npm registry with an integrity hash; specs only as semver ranges, dist-tags or `npm:` aliases;
  no `.npmrc` in any case; a package installed from another package's tarball, read from the tarball's URL by
  [`lockedOf`](ref:hub/extensions/registries/installs.ts#lockedOf), is taken and named as such in the summary); the `install.gate` hook, which nobody answers by default and which
  fails closed. Then the folder is materialized into `ctx.installationsDir`; with dependencies, `npm ci --ignore-scripts
  --omit=dev` runs as a job under an inert npm env ([`NPM_ENV`](ref:hub/extensions/registries/install.ts#NPM_ENV)) and
  the board trigger hands its end to `prepared`, read once per run; the verdict and the caller are checked again
  right before the path is written (the `p` fact keeps the update's base and the asking session), so a block given
  while the gate, the copy or `npm ci` ran stops the act with nothing put in place; the path is written by
  `config/add` or by `config/set` with `was`, so a config changed meanwhile refuses. An id is held by one act at a time, in memory and,
  while its job runs, by its `p` fact. A reviewer's chain (the session a review hired, its resumes and forks, and the
  workers it hired) is refused every act, and `remove`, `add`, `check`, `materialize` and `review`
  ([`reviewerActRefusal`](ref:hub/extensions/registries/installs.ts#reviewerActRefusal)), behind its profile.
- **Its own facts are read at once** ([`ownStream`](ref:hub/extensions/registries/own.ts#ownStream)): the tower folds a
  stream a moment after the append returns, so each fold counts the facts it stepped and the extension keeps the state
  its own appends reached, using whichever stepped more; with one writer the fold is a prefix of what was appended.
- **The stream `installs`** ([`stepInstalls`](ref:hub/extensions/registries/installs.ts#stepInstalls)): `p` an act
  waiting on its job, `i` an act that wrote the path, `x` one that ended without, `u` an uninstall, `d` what `verify`
  found of a folder, at each change. An extension is managed while its config path is the folder of one of its `i`
  facts ([`managedOf`](ref:hub/extensions/registries/installs.ts#managedOf)), so provenance needs no file in the folder
  and a hand-edited path is simply unmanaged. Its state
  ([`installedView`](ref:hub/extensions/registries/installs.ts#installedView)) is folded with the seen and reviews
  streams: missing, drifted, failed, blocked, reviewing, source-removed, update-blocked, update-reviewed, outdated,
  moved, withdrawn or current; the first four are asks, the rest only data. Each names its source by the key `sources`
  and the catalog use (`key`, derived from its URL, absent once the settings drop that source), so no view joins them
  by normalizing a URL of its own. `verify` runs on the hourly tick.
  Each start's board trigger requests a check once per unchecked source with no fetch in progress
  ([`checkedAtStart`](ref:hub/extensions/registries/server.ts#checkedAtStart)). Changing the sources restarts the
  extension. A page or worker can call again after `add` because dispatch waits for reconciliation ([[extensions]]).
  Deriving the first check from settings and the `seen` stream also covers a page closed after `add` and a source
  added by editing the config directly. `sweep`
  removes installed folders no path names, no act waits on and no live worker started while they were named, and the
  review copies no reviewer on duty reads; it refuses while an act or a review writes a folder, which nothing names yet. Uninstall goes through the core's config check, so a theme, layout or
  floor setting that still names the extension refuses it with the key, and the extension never strips the user's
  intent for them.
- **The Extensions view is the extension's own** ([`placeOf`](ref:hub/extensions/registries/client/model.ts#placeOf),
  [`pressesOf`](ref:hub/extensions/registries/client/model.ts#pressesOf)): a rail view, `registries/side`, groups every
  extension by what the user must do with it, and `registries/home` draws one with the actions its state allows,
  replacing the core's `tower/extensions` while registries is on. The column checks all sources on request, reporting busy
  sources it skips. Each source pane offers the same check for that source, disabled during a check or fetch.
  Both views derive their content from the board's
  `x.registries`, `board.extensions` and each source's catalog, read once per source and again only when what it
  depends on changes ([`syncCatalogs`](ref:hub/extensions/registries/client/catalogs.ts#syncCatalogs)); the view
  stores nothing but its folds. Opening Contributions groups declarations by renderer region and keeps the result
  across unrelated board updates. Author pictures sit below their places. Samples use the renderer's own preview,
  and guidance shows configured words when changed. Every press uses the verbs above or writes the config
  (`off` or a theme). The same caller rules apply everywhere, so only the user can give a verdict without a hire.
  An uninstall the config
  check refuses is said with the keys and offers turning the extension off instead.

**Alternatives considered.** A `registry.json` beside the manifests: it repeats what the tree says and drifts, and one
naming other authors' repos extends trust the user never gave. Sparse checkout or `git archive` to write a folder:
both run the user's checkout machinery or a repo's attributes (`export-subst`, filters). Trusting git's tree id
without recomputing: the bytes that run must be the bytes named. Fetching with `ctx.run`: a fetch can outlive its
timeout and a restart, so it is a job. Codex refused
as a reviewer: its TUI always loads the user's command rules, whose `allow` runs a command outside the sandbox, but the
user chose to keep it as an opt-in, said plainly, over losing it; the reviewer's own `sandbox_mode` comes after the
config's command and wins. The report as
a heredoc on opencode: its body is matched with the command, so a report with a backtick or `>` would be refused, and
allowing it would let a redirect through. `tower m` in the reviewer's allow list: it would let a planted request to
message someone succeed. A verdict from a resume of the reviewer, as the spec first had it: the core starts a resume
even when the profile can't be given. One whole file per read: Claude Code and opencode show a long output cut, and the
reviewer would pass code it never saw.

Sweeping by the cards' launch argv: the board doesn't carry it, and when a folder stopped being named is already a
fact, so a folder is kept while any live worker started before then. A sidecar file of provenance in the installed
folder: it would change the content id, and the `i` fact already says it. Install acts in one verb with flags: each act
checks a different shape (an id free, the folder seen, an earlier folder), so each is its own verb over one shared
core. Taking over a hand-named id in `install` (it refuses `exists`) or making the user remove the entry first: `adopt`
checks its own shape (a folder named, no act's, the one the caller saw), and removing the entry would lose its
settings and is refused while a theme or layout names the extension.

A size limit on an entry: size says nothing of what code does, and an extension that eats memory is that extension's
defect; the extension's own reads were what held a large file in memory, then the event loop, so they read it in
awaited chunks, and a copy's parts are rendered once and read by offset. Counting parts on each read: a reviewer of a
large file reads tens of thousands of parts, and each read walked the whole file. Carrying a
block to the next content of the same folder: new content is new content, and a block that outlived its
bytes would refuse a real fix; the folder's history shown to the user and the next reviewer says what came before
instead. Having the reviewer audit each dependency's code: a lockfile pulls in far more code than a review can read, so the
caller sees the list and acknowledges it apart from the verdict instead. Taking the acknowledgement from the user
alone: agents act for the user throughout the tower, and a user-only flag would leave no worker able to install an
entry with dependencies; recording who gave it keeps it accountable. Refusing a package installed from another
package's tarball: npm aliases are legitimate, so the tarball's package is read from its URL and named as what it is wherever a package is shown ("dayjs is dayjs-locale-sync 0.0.3", [`lockedWords`](ref:hub/extensions/registries/installs.ts#lockedWords); a tarball of the same package at another version than the lockfile says is no alias, [`isAlias`](ref:hub/extensions/registries/installs.ts#isAlias), and is said and flagged as that version), aliases first in every list and each named in the refusal that asks for the acknowledgement.

**Impact.** The tower can say what a registry offers, hand a reviewer an exact, read-only copy that the reviewer can
only read, record who judged which content on which runtime, and put exactly that content in place, in a new folder
per act that the tower reads at its new path. Dependency code is never reviewed, only named and acknowledged by the
caller; `node_modules` after `npm ci` is outside the content id, and `verify` doesn't hash it.
