---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "What points at this: a read of the log, never an index",
  "summary": "`messaging/refs` and `tower m refs <key>...` answer what points at each key from the messaging log at read time: threads homed on it, sources, inline `tower:` links, current labels' refs, and plain-text mentions exactly where a reader draws them as links, by one definition the page shares; each row names the keys it points at, so a caller walks one hop per call.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-31",
  "refs": [
    "hub/src/messaging/refs.ts#pointersOf",
    "hub/src/messaging/refs.ts#countsUnder",
    "hub/src/messaging/refs.ts#askedOf",
    "hub/src/messaging/refs.ts#needlesOf",
    "hub/src/messaging/log.ts#messagesHolding",
    "hub/src/messaging/desk.ts",
    "hub/src/messaging/reads.ts#RefWay",
    "hub/src/messaging/reads.ts#RefRow",
    "hub/src/shared/markdown.ts#proseOf",
    "hub/src/shared/references.ts#referencedIn",
    "hub/src/shared/references.ts#linksIn",
    "hub/src/messaging/words.ts",
    "hub/src/mod/skills/messaging/SKILL.md"
  ]
}
---
**Problem.** Nothing could be asked what points at a thing: which messages name a message, a document, a worker's
lines, a pull request or a channel. Almost every message points at something, nearly all of it in plain words
(`m412`, a path, a pull request's URL), so a worker following a trail grepped the log by hand, and every later feature
that needs "things linked to things" (review rounds, tasks, a whiteboard) would otherwise grow a relation store of its
own.

**Why a read, not an index.** The forward link is the fact a message already holds; the backlink is derived from it.
Tools that store inverse links pay in repair code and in backlinks that forget which comment made them. Folding a
backlink index into the messaging fold cost about 66 ms on every boot over ten days of log; a scan when asked costs a
few milliseconds a call and gives the same answer, and nothing is paid at boot or on a write.

**What points at a key.**
- *A home.* A thread homed on it, one row per thread, at its root (`home`).
- *Sources and inline links.* A source ref or a `tower:` link naming it (`source`, `inline`), with its place and quote.
- *Labels.* A current label whose ref names it (`label`), with its word and who set it: a label taken off stops pointing.
- *Mentions*, exactly where a reader draws one as a link (`mention`): `m412` only when 412 is a message, and `#name`
  for the channel holding that name now, both outside code spans, fences and links, read by
  [`referencedIn`](ref:hub/src/shared/references.ts#referencedIn) from [`proseOf`](ref:hub/src/shared/markdown.ts#proseOf),
  the parse Messages draws by. Messages and the Brief look up their message and channel links from the same function and
  draw a link only for what it read in that message's words
  ([`linksIn`](ref:hub/src/shared/references.ts#linksIn)), so a change to the definition moves the page and the read
  together. One known case is counted that the page leaves as text: an escaped character just before the number
  (`&amp;m412`), which the read sees as written and the page as the character it decodes to. A document's path counts as a message read resolves it (`MessageView.documents`).
- *Claimed URLs.* A URL an extension's `links` claims reads as that kind's key (`link`).
- *Copies and lines.* A worker's lines count under their file, and a worker's file or a document's copy under the
  document's home on its floor ([`countsUnder`](ref:hub/src/messaging/refs.ts#countsUnder)), so asking about a document
  finds the notes anchored on its lines.
- *Not counted:* addressees (a worker's inbox is `messaging/activity`), replies (the thread read), bare callsigns,
  shas and loose word matches.

**How.** [`askedOf`](ref:hub/src/messaging/refs.ts#askedOf) reads each key as asked (`m412`, `#channel`, an absolute path,
a claimed URL, a subject key or a home). [`needlesOf`](ref:hub/src/messaging/refs.ts#needlesOf) derives, from the key's
kind, strings any line pointing there must hold (the key, `m412`, `#name`, a document's file name, a claimed key's last
segment); [`messagesHolding`](ref:hub/src/messaging/log.ts#messagesHolding) finds the lines holding one in the month
files' bytes before any is parsed, and [`pointersOf`](ref:hub/src/messaging/refs.ts#pointersOf) reads what is left
whole. Labelled messages are read from the fold's labels. A row ([`RefRow`](ref:hub/src/messaging/reads.ts#RefRow)) is
the message, its thread and home (named in `names`), author and time, each way it points
([`RefWay`](ref:hub/src/messaging/reads.ts#RefWay)), its first line, and every key it points at: each one valid input to
the same read, so depth is the caller's, one hop per call. The CLI prints them ([words](ref:hub/src/messaging/words.ts)),
and the messaging skill teaches it in one line.

**Cost.** On a copy of the real log (14,394 facts, ten days), a call takes 4 to 13 ms; the worst key measured, `m1`,
whose needle every `m1…` holds, 22 ms. A cache keyed by the log's last `n` waits until a call passes about 100 ms. The
scan grows with the log, so that line will be met as months accrue.

**Alternatives considered.**
- *Three backlink maps in the messaging fold.* Paid at every boot, for a read asked now and then.
- *Only links an author chose.* The read would be near empty for months, and disagree with what the page draws.
- *A regex over the raw words.* Fast, but it counts `m412` inside code, which the page doesn't link.
- *Marked's full read of every message per call.* Exact, about 61 ms a call; the needles leave marked only the lines
  that could point there.

**Impact.** One read added to the API, no store, no fold change. Messages only: edges in session logs and streams wait
for a case that needs them, and the read takes keys of any kind, so they can join it.

See [[typed-references|the keys and their resolver]] and [[messaging-threads|thread search]].
