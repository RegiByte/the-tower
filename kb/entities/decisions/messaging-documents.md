---
{
  "type": "decision",
  "name": "Messaging homes, document copies and participants",
  "summary": "A document has one discussion across checkouts while a link can identify a particular copy.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "reviewed": "2026-12-23",
  "refs": [
    "hub/src/messaging/keys.ts#placeOf",
    "hub/src/messaging/documents.ts#documentHome",
    "hub/src/messaging/document-reads.ts#documentReader",
    "hub/src/messaging/document-reads.ts#documentParticipants",
    "hub/src/messaging/document-reads.ts#documentCopy"
  ]
}
---
- *Homes.* `channel:<n>`, `inbox:user`, `inbox:<worker key>`, `doc:<floor>/<repo>/<path>` for a file in any checkout
  of a floor's repo (matched on the checkout's real path against the file's real folder plus its basename first, so a
  symlinked checkout like macOS's `/tmp` matches while a symlinked file inside a checkout stays that checkout's
  document across worktrees, then against the file's own real path so a symlink from outside into a checkout reaches
  its `doc:` home), else `path:<absolute path>` with symlinks left unresolved
  ([`documentHome`](ref:hub/src/messaging/documents.ts#documentHome)); a follow names a home or `thread:<root>`,
  never an inbox ([`placeOf`](ref:hub/src/messaging/keys.ts#placeOf)).
- *Documents in messages.* A path passed as `--ref` goes in the text as an absolute path. History and thread
  pages resolve words against the same checkout roots as homes, once per distinct name. The
  [reader](ref:hub/src/messaging/document-reads.ts#documentReader) sums thread lengths per home and finds the
  [current copy](ref:hub/src/messaging/document-reads.ts#documentCopy) in the main checkout first, then only the
  worktree named by the path. A relative path starting with a hidden folder resolves from the author's
  working directory, like one starting with `./`. Without an explicit `./`, a hidden folder needs a readable
  copy or existing discussion because pairs of file extensions can look like paths. A worktree link carries its checkout into the document read
  and tab (`doc-copy:<checkout>/<floor>/<repo>/<path>`, API 2.164) so another draft cannot take its place. A bare home has no checkout hint and searches worktrees oldest current session
  first. Floor configuration identifies each main checkout even without a worker. A worktree needs a current
  holder. Copies must be regular files of at most 50 MiB inside the checkout, excluding Git metadata. Line and heading suffixes stay in the words and share the file’s home.
  The send and reply receipts [flag](ref:hub/src/messaging/document-reads.ts#worktreeOnly) paths in the
  author's own worktree with no main copy, including a post's document destination. The CLI warns after
  confirmation so the author can preserve the file. The warning never enters the log.
  A missing copy leaves the discussion intact. Other views can batch these lookups through
  `messaging/documents`. That batch includes explicit `path:` discussions. It omits raw paths outside repos
  so callers discovering links in prose only receive repo documents they know how to preview.
  No file locations or back references are indexed or put on the board.
- *Document participants.* `messaging/participants` [combines](ref:hub/src/messaging/document-reads.ts#documentParticipants)
  a named worktree's holder (the current copy's for a bare home), the first and other workers who showed
  the document across checkouts and resumes ([[agent-show]]), then authors in its threads. The archive
  counts too. Each worker key keeps every reason and, off duty, the time it left. These signals let a
  reader find a contributor even when a coordinator showed the file again. None establishes authorship.

The [[messaging-desk|desk]] resolves copies when reading the [[messaging-log|log]]. See [[comms-view|opening a discussion in Messages]].
