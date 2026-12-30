---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "The board as a summary is a read",
  "summary": "GET /board/summary answers the live board once as plain JSON cut down to how the system stands: the tower's health and wait counts, and each floor (or the one ?project names) with its git and collection counts and compact cards, every string a worker's turn writes clipped, so its size follows the number of cards and never what one of them said. Its reply is declared as a schema, served at /schema as the read's reply.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-19",
  "refs": [
    "hub/src/bridge/summary.ts#boardSummary",
    "hub/src/bridge/summary.ts#floorSummary",
    "hub/src/bridge/summary.ts#cardSummary",
    "hub/src/shared/api.ts#BOARD_SUMMARY",
    "hub/src/shared/api.ts#READ_REPLIES",
    "hub/src/shared/api.ts#SUMMARY_SAYS_CHARS",
    "hub/src/tower/http-reads.ts#summaryRead",
    "hub/src/tower/http.ts#describeReads",
    "hub/src/shared/format.ts#clipped",
    "hub/test/server.test.ts"
  ],
  "links": [
    { "to": "renderer-api", "verb": "refines", "carries": "a one-shot JSON read of the board beside its streams (API 2.103)" }
  ]
}
---
**Problem.** The board is the only read of how the whole system stands, and it is an SSE stream of a value that runs
to hundreds of kilobytes on a busy tower, most of it what renderers draw: every card's actions,
conversations, lineage, shown files, the floors' shelves and Tidy plans. A script, a worker, a phone on a relayed
link or a status bar that wants "is the host up, who is working, who waits" has to open the stream, read one event and
throw nearly all of it away, and a worker's noisy turn (a long `says`, a tool's whole command line) makes it larger.

**Why.** Asking how the tower stands should cost one plain request and a few kilobytes, whatever the workers are
saying, so it fits a shell one-liner, a poll and an agent's context.

**How.**
- **A pure cut of the live board.** [`boardSummary`](ref:hub/src/bridge/summary.ts#boardSummary) takes the board the
  publisher holds, the code the tower serves and the floors to summarize; nothing is stored or cached. The health is the
  whole tower's (`hostUp`, `hostOutdated`, `termsUp`, `jobsUp`, and `asks` and `waiting` as counts); each floor
  ([`floorSummary`](ref:hub/src/bridge/summary.ts#floorSummary)) keeps its id, name, `git`, its main checkouts summed
  (`unread` as a count), its default base, its worktrees, kept branches and archive as counts, each collection's item
  count, and its present as compact cards ([`cardSummary`](ref:hub/src/bridge/summary.ts#cardSummary)).
- **Bounded strings.** A card's free text is the latest thing it said this turn, on one line of at most
  [`SUMMARY_SAYS_CHARS`](ref:hub/src/shared/api.ts#SUMMARY_SAYS_CHARS) characters, and its tool's line at most
  `SUMMARY_TOOL_CHARS`, both by [`clipped`](ref:hub/src/shared/format.ts#clipped). The rest of a card is ids, names
  and numbers, so a card is at most about 500 bytes, under 1 KB when every clipped character takes three bytes in
  UTF-8: the summary grows with the number of cards alone.
- **One floor.** `?project=<id>` keeps only that floor, the health still the tower's; a floor the board doesn't hold
  answers `not_found` ([`summaryRead`](ref:hub/src/tower/http-reads.ts#summaryRead)).
- **The reply is a schema.** [`BOARD_SUMMARY`](ref:hub/src/shared/api.ts#BOARD_SUMMARY) declares it in zod, its types
  inferred from it, and [`READ_REPLIES`](ref:hub/src/shared/api.ts#READ_REPLIES) names it as the read's reply, which
  [`describeReads`](ref:hub/src/tower/http.ts#describeReads) serves at `/schema` beside its query. The server test
  reads it and checks that the schema holds every key it answers.

**Alternatives considered.**
- *An extension's read.* Its path would be `/<cap>/…`, apart from `/board`, for a cut of the core's own read that every
  renderer and worker can use; the board is core, so its summary is.
- *A query on `/board` or a projection by field paths (`?fields=`).* `/board` is a stream, and a client wanting one
  answer would still parse an event; a generic projection carries a card's `says` and `tool` whole, which is what makes
  the board large on a noisy turn, unless it learns per-field clipping, which is this read.
- *Caching the summary.* It is a few array maps over a board the publisher already holds: nothing to save.

**Impact.** An addition: API 2.103. The board, its stream and every existing read are unchanged. A field the summary
carries grows by an edit to its schema and its cut together, and the server test fails when they disagree.
