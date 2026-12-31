---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Typed references: one subject key, inline and as sources",
  "summary": "A message points at things in two placements, inline in its words as `[label](tower:<key>)` for what the reader should look at and as sources in its `refs` for what it was written from, both by one subject-key grammar (`<kind>:<rest>[#<place>]`) with one parse, one check in the writer and one resolver in the reads; every reader degrades to the label, and a subject that went away keeps its label and quote and says it is gone.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/shared/subject-keys.ts#subjectKey",
    "hub/src/shared/subject-keys.ts#keyOf",
    "hub/src/shared/subject-keys.ts#placeWords",
    "hub/src/messaging/check.ts#check",
    "hub/src/messaging/subjects.ts#inlineKeysIn",
    "hub/src/messaging/subjects.ts#subjectViewOf",
    "hub/src/messaging/reads.ts#SubjectView",
    "hub/src/messaging/words.ts",
    "hub/src/shared/markdown.ts",
    "hub/src/shared/references.ts#linkSubjects",
    "hub/src/shared/references.ts#sourcesHtml",
    "hub/src/shared/references.ts#subjectBadgeHtml",
    "hub/src/shared/references.ts#subjectLabelHtml",
    "hub/src/shared/references.ts#subjectLampHtml",
    "hub/src/messaging/subjects.ts#claimedIn",
    "hub/src/messaging/subjects.ts#claimOf",
    "hub/src/messaging/subjects.ts#subjectsNamed",
    "hub/src/shared/references.ts#claimDrawnLinks",
    "hub/src/shared/view-sections.ts#drawSections",
    "hub/extensions/quote/client/notes.ts#aboutMessage",
    "hub/src/mod/skills/messaging/SKILL.md"
  ]
}
---
**Problem.** Messages point at things all the time: a worker, a passage of another message, a line of a plan, a log
excerpt a reply was written from. Before, only three text patterns were links (`m412`, `#channel`, a document path),
and the `refs` the log already carried were drawn by nothing but the CLI, which dropped their place. A message that
named its sources said everything twice, once in prose and once in a row of refs, and a pointer in a sentence was
words a reader had to look up by hand.

**Why two placements.** They answer different questions, like a book's links and its references. An inline reference
points the reader at something from inside a sentence; a source says what the whole message was written from. Each
says its thing once. Both name the same subjects, so they share one key, one check, one resolver and one way of
opening: a new kind of subject is one more reader, never a second mechanism.

**How.**
- *The key.* `<kind>:<rest>[#<place>]`, read by [`subjectKey`](ref:hub/src/shared/subject-keys.ts#subjectKey): a kind
  the grammar has (`card`, `shown`, `doc`, `doc-copy`, `file`, `lines`, `message`, `thread`, `direct`,
  `conversation`, `floor`, `collection`, `settings`, `renderer`, `shelf`, `limits`, `item.<collection>`, or an
  extension's own `<cap>.<kind>`; `board` and `limits` are keys alone: every kind `subjectAt` reads, so a label's
  `--subject` that opened something before still does), what follows its
  colon in that kind's shape, percent-encoded where a URL needs it ([`keyOf`](ref:hub/src/shared/subject-keys.ts#keyOf)
  writes one), and a place, lines (`L11`, `L3-5`) or a heading's slug; a `lines:` key keeps its own `#3-5`.
  [`placeWords`](ref:hub/src/shared/subject-keys.ts#placeWords) says a place as every reader says it.
- *Inline.* `[label](tower:<key>)` in the words. The label is free words; the contract is the scheme and the key.
  `markdownHtml` draws such a link as its words in a span carrying the key, so any reader that doesn't know it shows
  the label; Messages turns it into a link ([`linkSubjects`](ref:hub/src/shared/references.ts#linkSubjects)).
- *Sources.* `{ t: 'subject', id: <key>, quote? }` in a message's `refs`; an older `{ t: 'message', m }` reads as
  `message:<m>`, and `{ t: 'link' }` stays as it is. Messages draws them in a quiet row under the words, a quote
  folded under its cut first line and opened in place ([`sourcesHtml`](ref:hub/src/shared/references.ts#sourcesHtml)).
- *One check.* The writer's [`check`](ref:hub/src/messaging/check.ts#check) reads the `tower:` links in the words as
  markdown reads them ([`inlineKeysIn`](ref:hub/src/messaging/subjects.ts#inlineKeysIn), so one in code is text) and
  every subject source, and refuses a key that doesn't read with its kind's fix (`invalid`), or a `message:` or
  `thread:` key naming no message or no thread. It never asks whether anything else a key names still exists:
  things are allowed to go away.
- *One resolver.* Every read of messages names each subject a message refers to as it is now
  ([`SubjectView`](ref:hub/src/messaging/reads.ts#SubjectView): name, where it is, why it is gone, and how a worker
  opens it), derived by [`subjectViewOf`](ref:hub/src/messaging/subjects.ts#subjectViewOf) from the log, the cards,
  the checkouts and, only for kept items, floors and extensions' kinds, the board. Never stored. A kind no running part
  of the tower declares is left out, so readers draw its label.
- *Claimed links.* An extension's own kind may claim URLs (`links`, `:name` segments): a URL a message's words link
  or its sources name that one matches reads as that kind's key
  ([`claimedIn`](ref:hub/src/messaging/subjects.ts#claimedIn), [`claimOf`](ref:hub/src/messaging/subjects.ts#claimOf)),
  so a plain link becomes a subject with no writer change, old messages included. The extension's synchronous `views`
  names it and gives its badges from what it already holds, and being called tells it someone reads the subject now;
  readers draw the first badge after the link as a lamp and a word
  ([`subjectBadgeHtml`](ref:hub/src/shared/references.ts#subjectBadgeHtml)), in a document's frame; in a message as a
  lamp alone ([`subjectLampHtml`](ref:hub/src/shared/references.ts#subjectLampHtml)), and its words as a label of the message,
  the subject's name and the badge's label in its tone, derived as the message is drawn
  ([`subjectLabelHtml`](ref:hub/src/shared/references.ts#subjectLabelHtml)): where a subject stands reads at a glance
  beside the author, the line keeps its words, and nothing is stored, so the label follows the subject. pr-status's
  pull requests are the first.
  A kind that only claims links declares no `list`, since the board holds none of its subjects: a `tower:` key of
  it is named and badged by its `views` too ([`subjectViewOf`](ref:hub/src/messaging/subjects.ts#subjectViewOf)).
  A kind with a `list` may answer `views` as well: a key they name is drawn by that name over its board entry's, and
  never as gone when the board holds no entry, as a review home whose checkout has no thread file.
- *Subjects outside a message.* A document a worker showed or a shelf keeps links the same things, with no message read
  to name them. One read, `messaging/subjects`, takes subject keys and URLs and answers what a message read would
  ([`subjectsNamed`](ref:hub/src/messaging/subjects.ts#subjectsNamed), the same resolver and claims), one view per
  claimed URL so every link drawn is badged. A document's frame asks it once per draw for the web links it drew
  ([`claimDrawnLinks`](ref:hub/src/shared/references.ts#claimDrawnLinks), from
  [`drawSections`](ref:hub/src/shared/view-sections.ts#drawSections) and Tower 3D's markdown frames), so being read
  there tells an extension too that someone reads the subject now. The badge draws in the frame from the design's own
  `.sbadge` rule, the one Messages draws by.
- *Readers.* The CLI prints the words as written (label and key) and each source as a `↳ source:` line with its
  name, place, where it is, its quote, then its key and how to open it ([words](ref:hub/src/messaging/words.ts));
  exports say sources the same way and give an inline reference's key as its tip. A worker opens each kind with the
  verbs it has, from the [messaging skill's table](ref:hub/src/mod/skills/messaging/SKILL.md).
- *Writers.* `tower m send` and `reply` take a subject key with `--ref` and `--quote '<key> <words>'`; Quote's note
  on a passage of a message starts with an inline reference to it
  ([`aboutMessage`](ref:hub/extensions/quote/client/notes.ts#aboutMessage)), the passage still quoted in the words so
  it reads at once and in a terminal.

*What points back.* A key's backlinks are read from these same placements and the plain-text mentions readers link, when
  asked: [[messaging-refs]].

**What keeps it stable.** Kinds are added, never renamed or reused; a retired kind keeps a reader that says what it
was. New kinds and places are additions every reader reads past. The m412 and path patterns stay as shorthand.

**Alternatives considered.**
- *Sources alone.* Said everything twice: the prose named the thing, then the row named it again.
- *Inline alone.* Loses where a message's knowledge came from without cluttering its sentence.
- *Quote writing only a source with the passage, folded.* The comment would read before the passage it is about, and
  a terminal would show the passage after it; the inline reference keeps the passage first.
- *A generic read by key (`tower read <key>`).* Left for when the per-kind table shows its gaps. A read of what
  keys name is no longer deferred: shown documents needed it, and `messaging/subjects` is it; opening a key stays the
  per-kind table's.
- *Badges for documents on the board.* A board part listing what every shown document links would be computed for
  documents nobody has open; asked per draw, the work runs only while someone reads.
- *Claiming links in the client.* The claims and the extensions' `views` live with the running extensions; a renderer
  matching patterns itself would hold a copy of them and still need the views.
- *Opening a document at its place.* The page's `display` addresses a location by key, so a place handed with a
  subject is dropped; a document opens at its top until locations carry a place.

**Impact.** No new store and no new contribution point: `subjects` on every message read and a stricter key check are
additions to the API. Older readers already drew a `tower:` link as its words (`safeHref` refuses the scheme), so
words written now read as their labels there.

See [[messaging-log|the log and its checks]], [[comms-view|how Messages draws and opens them]] and
[[passage-picks|notes on a passage]].
