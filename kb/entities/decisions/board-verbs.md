---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "The board advertises verbs",
  "summary": "Each card, conversation and floor on the board lists what can be done with it right now as its actions, decided in the bridge, each request among them with its call ready; renderers map a verb to a label and never decide availability.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-04",
  "refs": [
    "hub/src/bridge/checkouts.ts#checkoutState",
    "hub/src/bridge/verbs.ts#resourceOffers",
    "hub/src/bridge/verbs.ts",
    "hub/src/bridge/verbs.ts#cardVerbs",
    "hub/src/bridge/verbs.ts#conversationVerbs",
    "hub/src/bridge/board.ts#unresumableAt",
    "hub/src/bridge/board.ts#checkoutGone",
    "hub/src/bridge/verbs.ts#floorVerbs",
    "hub/src/shared/verb-words.ts#VERB_WORDS",
    "hub/src/bridge/verbs.ts#cardOffers",
    "hub/src/bridge/verbs.ts#isLive",
    "hub/src/bridge/board.ts#board",
    "hub/test/board.test.ts",
    "hub/src/shared/offered.ts#can",
    "hub/src/shared/health.ts#whyNot",
    "hub/src/bridge/verbs.ts#worktreeVerbs",
    "hub/src/bridge/verbs.ts#branchOffers",
    "hub/src/tower/spawning.ts#resume",
    "hub/src/tower/dispatch.ts#reapProcess",
    "hub/src/bridge/verbs.ts#floorOffers",
    "hub/src/bridge/verbs.ts#sendHomeActions"
  ]
}
---
**Problem.** What can be done with a session (resume it, kill it, reap it) depends on rules over its status, its
conversations and the daemons. Decided inside each renderer, the rules get copied into every one, untested, and
drift.

**Why.** [[renderer-is-disposable]]: a rule a next renderer needs belongs in the bridge. Tower 3D's objects offer
several verbs each (a desk: sit, brief, resume, kill), fed by one declaration, the way the Sims' objects advertise
their interactions ([[verb-prompts]]).

**How.** [`verbs.ts`](ref:hub/src/bridge/verbs.ts) holds the rules as pure functions, and
[`board`](ref:hub/src/bridge/board.ts#board) puts their results on the data every renderer reads. Lists keep a fixed
order, the first being the thing's primary verb. Each verb's meaning and when it is offered are the doc comments of
its type there (`CardVerb`, `ConversationVerb`, `FloorVerb`, `WorktreeVerb`, `BranchVerb`, `ResourceVerb`,
`PolicyVerb` and `OfferVerb` of the policies extension); the rules that read other decisions:
- A card ([`cardVerbs`](ref:hub/src/bridge/verbs.ts#cardVerbs)) is `live` ([`isLive`](ref:hub/src/bridge/verbs.ts#isLive))
  while its PTY runs: `drive` and `kill` then. `submit` while at Claude's composer, not on a startup screen nor a
  question ([[collections]]); `prompt` and `clear-and-prompt` while it sits at its prompt, what its composer holds read off its screen when the prompt is sent ([[submit-at-prompt]]); `interrupt` while it works and its log reads to its end, which stops its turn and answers once the turn ended ([[interrupt-verb]]), drawn as Stop its turn behind the card's ⋯ on the page and the phone and as a held act in Tower 3D; `follow-up` then too, and while it works where its runtime takes a prompt typed mid-turn ([[follow-up-prompts]]); `brief` always, whatever its state, so every card has the same tabs: empty until Claude saves a [[conversation]] (a composer in the Brief sends a running worker's first prompt); `carry-on` beside `resume` when the host
  cut it off mid-turn ([[carry-on]]); `reap` while it
  has [[leftover]]s; `send-home` while any of its crew runs ([`sendHomeActions`](ref:hub/src/bridge/verbs.ts#sendHomeActions),
  [[crews]]); `let-go` while stranded on duty ([[let-go]]). Review and a note on the review thread are no card verbs:
  the reviews extension's fold offers them in `board.adds` and `x.reviews`, while the checkout's work goes on
  ([`checkoutState`](ref:hub/src/bridge/checkouts.ts#checkoutState), [[reviewer]], [[review-threads]]).
- A conversation ([`conversationVerbs`](ref:hub/src/bridge/verbs.ts#conversationVerbs)): `goto` once another session
  resumed it, else `resume` once its session is no longer live, unless its card is `unresumable`
  ([`unresumableAt`](ref:hub/src/bridge/board.ts#unresumableAt): its `cwd` is no longer a dir of its floor, or a worktree
  whose folder is gone, read by [`checkoutGone`](ref:hub/src/bridge/board.ts#checkoutGone), that the resume can't
  restore under its name) ([[resume]]).
- A floor ([`floorVerbs`](ref:hub/src/bridge/verbs.ts#floorVerbs)): `spawn` and `cut` while the host is up (`cut` while
  every dir is a git repo with an origin branch), `shell` while the terms daemon is up, `editor` always, `tidy` while its Tidy
  lists anything ([[tidy]]). Spawn, shell and editor apply to every dir of the floor and to its worktrees.
- A floor's worktrees and kept branches ([`worktreeVerbs`](ref:hub/src/bridge/verbs.ts#worktreeVerbs),
  [`branchOffers`](ref:hub/src/bridge/verbs.ts#branchOffers)) by the states the fold decides ([[tower-cuts-worktrees]],
  [[discard]], [[absorbed]], [[carried]]); a card's leftover processes
  ([`resourceOffers`](ref:hub/src/bridge/verbs.ts#resourceOffers)) `reap` always; a policy `run` while
  it may run by hand and `approve` until its hash is approved, an open offer `accept` ([[policies]]).
- Each verb that is a request of the renderer API comes with its call, the pair one of the thing's `actions`
  ([`cardOffers`](ref:hub/src/bridge/verbs.ts#cardOffers) and its siblings, [`floorOffers`](ref:hub/src/bridge/verbs.ts#floorOffers)),
  so a renderer adds only what the user supplies ([[renderer-api-contract]]). `drive`, `brief` and `goto` move within
  the renderer and have no call. `actions` is the one shape: since 2.0 no `verbs` list or `calls` record repeats it.
- Renderers and the core ask whether a verb is offered ([`can`](ref:hub/src/shared/offered.ts#can), over `actions`) and
  take its call from the same list ([`callOf`](ref:hub/src/shared/offered.ts#callOf), none once the board stopped offering
  it; a press takes it through [`offeredCall`](ref:hub/src/shared/offered.ts#offeredCall), which throws once the board moved
  on). An absent verb is not drawn, except a verb whose daemon is down, drawn disabled with
  [`whyNot`](ref:hub/src/shared/health.ts#whyNot)'s sentence as its tip: a control never vanishes without saying why.
  Monitors and screens read `live`, a fact, not a verb.
- What a verb is called is shared too: [`VERB_WORDS`](ref:hub/src/shared/verb-words.ts#VERB_WORDS), keyed
  `<subject>/<verb>` since one name means different things on different subjects (`card/resume`, `branch/recut`),
  holds each verb's label, a hint, whether it asks first, the API verb its call makes (its agent facet, described in
  `VERBS`) and the keymap command that does the same; buttons and the palette read their words from it ([[command-palette]]).
- [Board tests](ref:hub/test/board.test.ts) pin the rules over the recorded fixtures.
- An offer is advice, not a permission. The server refuses only what the facts rule out: a conversation Claude
  hasn't saved, or one the session doesn't hold ([`resume`](ref:hub/src/tower/spawning.ts#resume)); a pid that
  isn't one of the session's leftovers ([`reapProcess`](ref:hub/src/tower/dispatch.ts#reapProcess)); a lost
  worktree; a prompt typed where it would answer a question or a screen, or, by `submit/at-prompt`, into a composer
  that holds text on its screen or a worker that isn't at its prompt ([[submit-at-prompt]]). A call the board doesn't offer right now, such as resuming the conversation of a session still
  running, goes through, the way it would from a terminal ([[agents-have-every-capability]]).

**Alternatives considered.**
- Verbs only on cards: the archive resumes any conversation of a worker, not only its latest.
- Verbs per dir: every dir of a floor is in config and offers the same verbs, so a per-dir list would repeat
  the floor's. `origin` (a dir's web URL) stays a link the renderer resolves, since finding it runs git.
- Screens reading `drive`: it would tie a picture to a menu; `live` says what they need.
- The server refusing every call the board doesn't offer: it would turn the bridge's advice into policy,
  an opinion on what a user or worker may do, where the facts don't forbid it.
- Drawing every unavailable verb disabled: buttons that fail, or explain themselves, add noise; the status word
  already says why most are missing. A daemon down is the exception.

**Impact.** A new verb is one rule here plus one entry in `VERB_WORDS`; Tower 3D's prompts ([[verb-prompts]]) build
on these lists.
