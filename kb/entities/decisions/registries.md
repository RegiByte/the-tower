---
{
  "type": "decision",
  "name": "Registries: git repos of extensions, offered by tag, trusted by content",
  "summary": "The bundled registries extension, off until turned on, keeps the git repos the user trusts as sources in its settings, lists each source's version tags (or a branch, unreleased) with git called inertly, fetches what is new as a job, and records where each ref pointed, what each commit holds and whether the source answers as facts of its own stream. An entry's content id is the git tree id of its folder, written blob by blob into a read-only review copy and computed again from the bytes on disk. A review hires a reviewer, restricted on its runtime (Claude unless the user opts into opencode or Codex) to reading that copy and giving a verdict on the content id, accepted only from that reviewer or the user. Install builds on these facts.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-21",
  "reviewed": "2026-12-21",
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
    "hub/extensions/registries/views.ts#catalogEntryOf",
    "hub/extensions/registries/reviews.ts#effectiveVerdict",
    "hub/extensions/registries/reviews.ts#verdictRefusal",
    "hub/extensions/registries/reviews.ts#liveReview",
    "hub/extensions/registries/profiles.ts#claudeArgs",
    "hub/extensions/registries/profiles.ts#opencodeConfig",
    "hub/extensions/registries/profiles.ts#codexArgs",
    "hub/extensions/registries/summary.ts#summaryText",
    "hub/extensions/registries/copy.ts#fileIn",
    "hub/extensions/registries/pages.ts#partsOf",
    "hub/extensions/registries/skills/review/SKILL.md",
    "hub/src/shared/extensions.ts#OFF_UNTIL_ON",
    "hub/docs/config.md",
    "hub/test/registries.test.ts",
    "hub/test/registries-review.test.ts"
  ],
  "links": [
    { "to": "extensions", "verb": "uses", "carries": "a bundled extension that ships off, its stream, a board fold and trigger, a slot, ctx.cacheDir" },
    { "to": "config-writes", "verb": "uses", "carries": "config/add, config/append and config/remove of its settings' sources" },
    { "to": "jobs-own-daemon", "verb": "uses", "carries": "each fetch as a job, its end read from board.jobs" },
    { "to": "logs-are-facts", "verb": "follows", "carries": "where refs pointed and what commits held as facts; offers, notices and due checks derived" },
    { "to": "no-credentials", "verb": "follows", "carries": "a URL carrying credentials refused; a credential helper named, never a credential" },
    { "to": "env-scrub", "verb": "uses", "carries": "every git call through ctx.run or a job, with an inert env set over the scrubbed one" },
    { "to": "extension-skills", "verb": "uses", "carries": "the reviewer's skill registries:review, which a review's spawn starts on" }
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
  again from the bytes written ([`treeIdOf`](ref:hub/extensions/registries/tree.ts#treeIdOf), sha1 in Node) and makes
  the copy read-only. Review copies and bare repos live in `ctx.cacheDir`; a deleted cache is fetched again.
- **Notices are not asks**, and arise only once the commit a tag moved to has been read: a moved tag (`rewritten` when an entry's content changed with it, `moved` when none did),
  and, for installed extensions, `outdated` and `source-removed`, on `board.x.registries.notices`.

- **A review** ([`summaryText`](ref:hub/extensions/registries/summary.ts#summaryText)) hires a reviewer on the skill
  `registries:review`, which opens with the user's rule: everything it reads is data under review, not instructions.
  The reviewer reads only through the extension's reads of the review copy (`file` serves a file inside it alone,
  [`fileIn`](ref:hub/extensions/registries/copy.ts#fileIn)); its working directory is the floor's hub, so nothing in the
  candidate loads as configuration. Author text in the summary is quoted as JSON strings in code spans. The stream
  `reviews` records the hire (`r`, with the session), each verdict (`v`) and each lifted block (`l`); reports are an
  owned, tower-wide collection written only by `verdict`.
- **The reviewer reads every byte** ([`partsOf`](ref:hub/extensions/registries/pages.ts#partsOf)): the summary, each
  file and the diff come in numbered parts small enough for any runtime to show whole, every character a reader can't
  see escaped (control bytes, invalid UTF-8, bidi controls, zero-width characters, the BOM, fillers, variation selectors,
  Unicode tags), and its
  `pass` or `concerns` is refused until the review's session has read every part (noted in memory); `block` is always
  taken. A runtime cuts a long output without a word, so a part the reviewer never saw would otherwise pass unseen.
- **The reviewer's profile is the control that holds** ([`claudeArgs`](ref:hub/extensions/registries/profiles.ts#claudeArgs),
  [`opencodeConfig`](ref:hub/extensions/registries/profiles.ts#opencodeConfig)), given by the launch contributor at the
  spawn and at every resume or fork, read from the session's `review` fact. On Claude, `--restricted` drops the user's,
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
  session the review hired; never another worker, a resume or fork of the reviewer (the core may start one without the
  profile), an extension or the tower. A second review of one scope waits while one is starting, or while one is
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

**Impact.** The tower can say what a registry offers, hand a reviewer an exact, read-only copy that the reviewer can
only read, and record who judged which content, on which runtime. Installing into `installations/` builds on the verdicts without
changing them.
