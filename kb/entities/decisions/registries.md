---
{
  "type": "decision",
  "name": "Registries: git repos of extensions, offered by tag, trusted by content",
  "summary": "The bundled registries extension, off until turned on, keeps the git repos the user trusts as sources in its settings, lists each source's version tags (or a branch, unreleased) with git called inertly, fetches what is new as a job, and records where each ref pointed, what each commit holds and whether the source answers as facts of its own stream. An entry's content id is the git tree id of its folder, written blob by blob into a read-only review copy and computed again from the bytes on disk. Review and install build on these facts.",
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
    "hub/src/shared/extensions.ts#OFF_UNTIL_ON",
    "hub/docs/config.md",
    "hub/test/registries.test.ts"
  ],
  "links": [
    { "to": "extensions", "verb": "uses", "carries": "a bundled extension that ships off, its stream, a board fold and trigger, a slot, ctx.cacheDir" },
    { "to": "config-writes", "verb": "uses", "carries": "config/add, config/append and config/remove of its settings' sources" },
    { "to": "jobs-own-daemon", "verb": "uses", "carries": "each fetch as a job, its end read from board.jobs" },
    { "to": "logs-are-facts", "verb": "follows", "carries": "where refs pointed and what commits held as facts; offers, notices and due checks derived" },
    { "to": "no-credentials", "verb": "follows", "carries": "a URL carrying credentials refused; a credential helper named, never a credential" },
    { "to": "env-scrub", "verb": "uses", "carries": "every git call through ctx.run or a job, with an inert env set over the scrubbed one" }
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

**Alternatives considered.** A `registry.json` beside the manifests: it repeats what the tree says and drifts, and one
naming other authors' repos extends trust the user never gave. Sparse checkout or `git archive` to write a folder:
both run the user's checkout machinery or a repo's attributes (`export-subst`, filters). Trusting git's tree id
without recomputing: the bytes that run must be the bytes named. Fetching with `ctx.run`: a fetch can outlive its
timeout and a restart, so it is a job.

**Impact.** The tower can say what a registry offers and hand a reviewer an exact, read-only copy. Review, verdicts
and installing into `installations/` build on these facts without changing them.
