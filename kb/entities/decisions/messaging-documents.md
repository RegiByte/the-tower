---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Messaging homes, document copies and participants",
  "summary": "A document has one discussion across checkouts while a link can identify a particular copy.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/messaging/keys.ts#placeOf",
    "hub/src/messaging/check.ts#followRefusal",
    "hub/src/messaging/check.ts#notHome",
    "hub/src/shared/homes.ts#isSharedHome",
    "hub/src/shared/homes.ts#threadKinds",
    "hub/src/messaging/documents.ts#documentHome",
    "hub/src/messaging/document-reads.ts#documentReader",
    "hub/src/messaging/document-reads.ts#documentParticipants",
    "hub/src/messaging/document-reads.ts#documentCopy"
  ]
}
---
- *Homes.* `channel:<n>`, `inbox:user`, `inbox:<worker key>`, `doc:<floor>/<repo>/<path>` for a file in any checkout
  of a floor's repo, else `path:<absolute path>` with symlinks left unresolved
  ([`documentHome`](ref:hub/src/messaging/documents.ts#documentHome), [`placeOf`](ref:hub/src/messaging/keys.ts#placeOf)),
  and a *subject home*: the key of a subject whose own kind (`<cap>.<kind>`) a running extension declares `"threads":
  true` on, whole, with no `#place`, in its kind's form (where its subjects sit, then its entry; any other shape is
  `malformed`) ([`notHome`](ref:hub/src/messaging/check.ts#notHome),
  [`threadKinds`](ref:hub/src/shared/homes.ts#threadKinds)). Only extension kinds declare it, `reviews.thread` the
  first; whether the subject still exists is never asked, and the fold never reads declarations, so an extension
  turned off refuses new posts and follows there while its threads stay and read. The tower's own kinds hold no
  threads, since one thing named by alias keys (`file:`, `doc-copy:`, `lines:` for one document) would split its
  talk: a post at one is refused with the home its talk has, a card's its worker's inbox. A thread opened at a subject
  home makes no author follow; following it is anyone's choice. Every reader names it by the subject's `SubjectView`
  name. The writer, the Inbox and Messages share the rule of which homes every reader shares
  ([`isSharedHome`](ref:hub/src/shared/homes.ts#isSharedHome)), served in `/lib/board.js`.
  A file is matched on its real folder plus its basename first, so a symlinked checkout (macOS's `/tmp`) matches while a
  tracked symlink inside a checkout stays that checkout's document across worktrees, then on its own real path, so a
  symlink from outside into a checkout reaches its `doc:` home. A follow
  names a home or a thread, never an inbox ([`followRefusal`](ref:hub/src/messaging/check.ts#followRefusal);
  the other checks are in [[messaging-log]]).
- *Documents in messages.* A document path passed as `--ref` goes in the text as an absolute path. History and thread
  pages resolve the words against the same checkout roots as homes, once per distinct name. The
  [reader](ref:hub/src/messaging/document-reads.ts#documentReader) sums thread lengths per home and finds the
  [current copy](ref:hub/src/messaging/document-reads.ts#documentCopy) in the main checkout first, then only the
  worktree the reference names, or for a bare home every worktree with a current holder, oldest session first. A
  worktree link carries its checkout into the document read and tab (`doc-copy:<checkout>/<floor>/<repo>/<path>`), so
  another worktree's draft cannot take its place. Floor configuration identifies each main checkout even without a
  worker; a worktree needs a current holder. A copy is a regular file inside its checkout, outside Git metadata.
  A relative path starting with a hidden folder resolves from the author's working directory, like one starting with
  `./`; without an explicit `./`, it is a document only with a readable copy or an existing discussion, since pairs of
  file extensions (`.js/.ts`) read like paths. Line and heading suffixes stay in the words and share the file's home.
  A missing copy leaves the discussion intact.
- *Worktree-only files.* The send and reply receipts [flag](ref:hub/src/messaging/document-reads.ts#worktreeOnly)
  paths in the author's own worktree with no main copy, a post's document destination included, and the CLI warns
  after confirmation so the author can land or keep the file before going home. The warning never enters the log.
- *Batch lookups.* Other views batch these reads through `messaging/documents`. The batch answers explicit `path:`
  homes but omits raw paths outside repos, so callers discovering links in prose only receive repo documents they can
  preview. No file locations or back references are indexed or put on the board.
- *Document participants.* `messaging/participants` [combines](ref:hub/src/messaging/document-reads.ts#documentParticipants)
  a named worktree's holder (the current copy's for a bare home), the first and other workers who showed the document
  across checkouts and resumes ([[agent-show]]), then authors in its threads. The archive counts too. Each worker key
  keeps every reason and, off duty, the time it left. These signals let a reader find a contributor even when a
  coordinator showed the file again. None establishes authorship.

The [[messaging-desk|desk]] resolves copies when reading the [[messaging-log|log]]. See [[comms-view|opening a discussion in Messages]].
