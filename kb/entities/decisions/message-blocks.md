---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "A message's extension data is written only by its own capability's code, in the shape its place declares",
  "summary": "A message's `x.<cap>` is `<cap>`'s: messaging accepts it only from code the tower runs as `<cap>`, which every call carries as `Caller.as` (`{cap, at}`, `at` the manifest's place of the handler or `start`), and only on the shape that place declares as `message`. A post by hand or by another extension's code is refused for everyone; a block off its shape, or from a place declaring none, is refused from the release the rule arrived in and warned below it. The message records `as`, and readers of older messages keep their `via` checks.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-31",
  "refs": [
    "hub/src/messaging/blocks.ts#blockRulings",
    "hub/src/messaging/blocks.ts#MESSAGE_SHAPES",
    "hub/src/messaging/blocks.ts#messageBlock",
    "hub/src/tower/chains.ts#chainCalls",
    "hub/src/shared/extensions.ts#Boundary",
    "hub/src/shared/extensions.ts#Caller",
    "hub/src/shared/extensions.ts#messageShapeAt",
    "hub/src/shared/extensions.ts#messageShapes",
    "hub/src/tower/extensions.ts#startExtension",
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/messaging/facts.ts#PostFact",
    "hub/extensions/reviews/extension.json"
  ]
}
---
**Problem.** A message's `x` carried data by extension that the tower never read, and anyone could write any of it: a
worker's `tower m send` carrying `x.reviews: {verdict: 'ship'}` was accepted. Reviews ignored such forgeries by checking
in its own code which of its verbs wrote the message (`via`), so no other reader (the Inbox, exports, a second
implementation of reviews) could trust the data, and `via` named nothing for a board trigger or a slot, and only the
hook for a hook's answer. Nor was the shape declared anywhere: reviews' note verb could have written a verdict's.

**Why.** Each extension writes its own contributed data, and others read it to compose ([[extensions]]). That holds
only if the tower, not each reader, knows which extension's code wrote a block, and the block's shape is declared where
it is written, as stream facts, fold `x` and session facts already are.

**How.**
- *The executing code on every call.* [`Caller`](ref:hub/src/shared/extensions.ts#Caller) gains `as`, a
  [`Boundary`](ref:hub/src/shared/extensions.ts#Boundary) `{cap, at}`: the capability whose code makes the call and the
  manifest's place of what runs (`verbs.<name>`, `reads.<path>`, `answers.<hook>`, `around.<target>`,
  `triggers.board`, `slots.<name>`), or `start` for start code and what it registers. The tower sets it where it runs
  an extension's code ([`startExtension`](ref:hub/src/tower/extensions.ts#startExtension)): each handler's ctx, the
  board trigger's and a slot's calls, and its jobs. A call a verb's handler makes is its own extension's, whoever called
  the verb; over HTTP there is none, since no request can claim one.
- *Each place declares its block.* A verb, read, answer, around, board trigger and slot may declare `message`, a JSON
  Schema of the `x.<provides>` block its code writes, and the manifest's root `message` is start code's
  ([`messageShapeAt`](ref:hub/src/shared/extensions.ts#messageShapeAt),
  [`messageShapes`](ref:hub/src/shared/extensions.ts#messageShapes)). One that is no JSON Schema the tower reads keeps
  the extension from loading.
- *The rule at the write.* `messaging/post` and `messaging/reply` ask
  [`blockRulings`](ref:hub/src/messaging/blocks.ts#blockRulings) of each block, through the extensions holder:
  `x.<cap>` from code not running as `<cap>`, a post by hand included, is `refused`, naming the verbs of `<cap>` that
  write it. A block off its place's shape, or from a place declaring none, is `invalid` for a manifest requiring
  [`MESSAGE_SHAPES`](ref:hub/src/messaging/blocks.ts#MESSAGE_SHAPES) or later, and below it a warning on the
  extension at the place's `message`, the write going through.
- *A link that changes `x` wrote it.* A link around a verb that passes on an `x` other than the one it was given
  (compared with a copy taken before it ran, so a change in place counts, a dropped block included) makes the rest
  of the call its own: what runs inside it runs as the link's code, at `around.<target>`
  ([`chainCalls`](ref:hub/src/tower/chains.ts#chainCalls)). So a message has one writing place and holds one capability's
  block: a link adding its block beside another's, or rewriting it, has the post refused, also recorded as a problem
  on the link's extension. A third party's data about a message belongs in its own fields, keyed by the message.
- *The record.* A message an extension's code wrote records `as` ([`PostFact`](ref:hub/src/messaging/facts.ts#PostFact)),
  beside `via`, whose meaning is unchanged: what was written is checked against the shape declared at `as`. `as`
  also names the implementation that wrote it, `writer` (`<extension id>@<version>`), so a block still says whose it
  was once another implementation of the capability replaces it; the rule never reads it. A message
  from before the rule has no `as`, and still reads as a message; a reader that trusted its block by `via` keeps that
  check for it alone, as reviews does ([[review-rounds]]).
- *The read.* [`messageBlock`](ref:hub/src/messaging/blocks.ts#messageBlock) is the one rule for typed use of a
  message's block: `checked` when `<cap>`'s code wrote it on the shape its place declares in the running manifest,
  `unchecked` with its `via` for a message from before the rule, and `ignored` with why when the block was written
  elsewhere, its capability doesn't run, its place declares no shape now, or it fails it, so a reader can count and
  say what it read past. An ignored block is never an error, and its message reads as any other. Each place's shape is a contract name, `message.<at>`, served at `/schema` as `<cap>/message.<at>`
  ([`shapesOf`](ref:hub/src/bridge/shapes.ts#shapesOf)) and frozen like a stream's facts, so a place's name is permanent.
  A shape is open, as a stream fact's is: one that closes an object is refused once a manifest requires the rule's
  version and warned below it ([`closedFacts`](ref:hub/src/bridge/extensions.ts#closedFacts)), since another
  implementation of the capability may write one more member. A block is read by the members its place declares, so
  a member it doesn't declare is carried and never read as that place's data.
- *Served.* A read of messages serves each block's ruling beside it as `blocks`
  ([`blockViews`](ref:hub/src/messaging/blocks.ts#blockViews)), computed on the server where the manifests are, so no
  surface holds a validator; [`messageFields`](ref:hub/src/shared/fields.ts#messageFields) turns a `checked` block into
  the message's own fields by its served shape, and the fields read of `message:<n>` answers them beside what others
  publish about it.
- Reviews declares its six writers: `verbs.note` (`{finding, heads}`), `verbs.verdict` (`{verdict, heads}`),
  `verbs.hire` and `verbs.review` (`{hired}`), `answers.tower/discard.record` (`{discarded}`) and `triggers.board`
  (`{moved, of, thread}`, the mail a reviewer moved up a crew gets).

**Alternatives considered.**
- *The last `via` entry as the writer.* It names no code for a board trigger or a slot, and only the hook for an
  answer, so two extensions answering one hook can't be told apart.
- *Stamping triggers and slots into `via`.* It would change what `via` means for every reader of it; `as` is added
  beside it instead.
- *One `messages.x` schema per capability.* A union of every block it writes lets the note verb write a verdict, so
  readers would still check `via` to tell acts apart; a shape per place doesn't.
- *Refusing every off-shape write at once.* An extension written before the rule, such as one replying from its start
  code, would stop working on update; the version gate warns it and names the fix, as open stream facts did.

**Impact.** Every reader of `x.<cap>` on a message written since the rule reads data its capability wrote, in a shape
it declared. A script can no longer post another extension's data, and an extension's own writes need a `message`
declaration once it requires this tower.
