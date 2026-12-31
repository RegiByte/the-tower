---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Review threads: one conversation per checkout, once kept as a markdown file",
  "summary": "Before review rounds, notes about unlanded work lived in one append-only markdown thread per checkout (a tower worktree across every repo of its project, or the main checkouts as `main`), kept in the `reviews` collection. Those files stay there as plain kept markdown, read as documents: no parser, fold, read or landing reads them, and a round on such a checkout names its file as a source ([[review-rounds]]).",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-06",
  "refs": [
    "hub/extensions/reviews/extension.json",
    "hub/extensions/reviews/client/reviews.ts#threadId",
    "hub/extensions/reviews/server.ts#oldThread",
    "hub/extensions/reviews/round-reads.ts",
    "hub/test/server.test.ts"
  ],
  "links": [
    {
      "to": "changes-view",
      "verb": "uses",
      "carries": "the diff notes are written over, and the lines they quote"
    },
    {
      "to": "collections",
      "verb": "uses",
      "carries": "one thread file per checkout in the `reviews` collection"
    }
  ]
}
---
*Superseded by [[review-rounds]]:* a review is a messaging round at the checkout's subject home. This records what
the old thread files are, since old reviews are still kept as them.

**Problem.** Reviewing a worker's work left feedback with no way back to the author, and the author, its resumes and a
reviewer had no shared place to talk about the same lines.

**Why.** A person reviewing the Changes pane, a [[reviewer]] worker, the author answering and a handoff to whoever
works in the checkout next share one shape: a message about a checkout's unlanded work, sometimes pointing at code.
Rounds keep that shape on messaging; the files were its first home.

**How the old files read.**
- *Storage:* `collections/<project>/reviews/<checkout>.md` ([`threadId`](ref:hub/extensions/reviews/client/reviews.ts#threadId)),
  a landed one filed as `<checkout>@<time>.md`. Each message is a heading `## <author> · <time> · n<k>[ · re n<j>]`,
  then optional anchors as `` `repo:path:lines` `` each followed by the quoted lines, then the body; a resolution
  opened `**Resolved:** n3, n4`, a verdict was a bold `**ship**` line.
- *Now plain kept markdown:* the `reviews` collection is declared by the reviews extension
  ([`extension.json`](ref:hub/extensions/reviews/extension.json)) but no longer owned, so it has the core's doors and
  the archive and `tower read <tag>` show a file as a document. Nothing parses one: no card or floor fold, no Changes
  marks, no history or Tidy filing. The round read says whether a checkout still has a file
  ([`round-reads.ts`](ref:hub/extensions/reviews/round-reads.ts)), and the first note of a round on such a checkout names
  it as a source ([`oldThread`](ref:hub/extensions/reviews/server.ts#oldThread)), so `tower m refs` connects them.

**Alternatives considered.**
- *One file per note:* nobody could read the thread as one file.
- *A thread per branch or per repo:* one ticket spanning repos would split into several threads.
- *Resolving by rewriting a note:* ends append-only, and the file would no longer be its history.
- *Findings as JSON with triage states:* not readable as a conversation; "addressed" can't be worked out from the diff.
- *Parsing the old files into rounds:* would keep a parser alive for files nobody writes; a round links its file instead.
