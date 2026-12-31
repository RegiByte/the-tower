---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Crews: who reports to whom is derived, drawn as a tree on duty and in the archive, and sent home together",
  "summary": "Each worker's current card says whom it reports to (card.reportsTo): the worker a launch contributor named in tower.reports-to at its spawn (a reviewer's author, by reviews), else its hirer, followed through resumes. Renderers and the worker directory that tower agents reads fold it into crews (crewTree), and every worker offers send-home: a kill per running worker under it and itself, the deepest first, the only way the renderers end a worker. Both archives list past workers by crew the same way (pastCrews).",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-07",
  "refs": [
    "hub/extensions/tower3d/renderer/src/meetings.ts#meetingsOf",
    "hub/src/bridge/board.ts#withReports",
    "hub/src/bridge/facts.ts#REPORTS_TO",
    "hub/extensions/tower3d/renderer/src/seating.ts#seatsOf",
    "hub/src/bridge/board.ts#withCrews",
    "hub/src/bridge/board.ts#carriedOn",
    "hub/src/bridge/verbs.ts#sendHomeActions",
    "hub/src/shared/crews.ts#hiresOf",
    "hub/src/shared/crews.ts#crewOf",
    "hub/src/shared/crews.ts#crewsOf",
    "hub/src/shared/crews.ts#crewTree",
    "hub/src/shared/crews.ts#goneHome",
    "hub/src/shared/crews.ts#crewFold",
    "hub/src/shared/crews.ts#workerNamed",
    "hub/src/shared/crews.ts#crewTreeIn",
    "hub/src/shared/crews.ts#dutyOrderIn",
    "hub/src/shared/crews.ts#orderMoving",
    "hub/src/shared/waits.ts#neighboursIn",
    "hub/src/shared/viewer.ts#VIEWER_KEYS",
    "hub/src/bridge/workers.ts#crewRows",
    "hub/src/directory.ts#floorLines",
    "hub/src/mod/skills/handbook/SKILL.md",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/renderers/page/sidebar.js#dragCrew",
    "hub/src/shared/crews.ts#sentHome",
    "hub/src/shared/duty.ts#sendHomeAsk",
    "hub/src/shared/past.ts#pastCrews",
    "hub/src/shared/past.ts#pastMatching",
    "hub/src/shared/past.ts#pastSize",
    "hub/src/shared/past.ts#pastOf",
    "hub/extensions/tower3d/renderer/src/ui.ts#archiveListHtml",
    "hub/extensions/phone/renderer/workers.js#goneRowsHtml",
    "hub/test/past.test.ts",
    "hub/test/crew-order.test.ts",
    "hub/test/send-home.test.ts"
  ],
  "links": [
    { "to": "hiring-limits", "verb": "uses", "carries": "card.hiredBy, the fact a hire leaves" },
    { "to": "reviewer", "verb": "uses", "carries": "a reviewer's crew edge, by reviews, to the author it works for" },
    { "to": "board-verbs", "verb": "extends", "carries": "the card verb `send-home`, its call a list of kills" }
  ]
}
---
**Problem.** With several workers on a floor, nothing showed which belonged together. A worker hires workers and
reviewers, and they hire in turn, but a flat list by start scatters a coordinator among its hires and among unrelated
workers, on duty and in the archive alike. And once a hire's work is done, it and whoever it hired stay on duty with
nothing left to do, ended one by one by hand.

**Why.** Who hired whom was already a fact ([[hiring-limits]]) and a reviewer's author is logged at its spawn
([[reviewer]]). The tree is computable, so it is computed. Nothing here is a "task": a worker may be a
coordinator handing out work, or a conversation that just says hi. The model is who works for whom.

**How.**
- *One edge, on the board.* [`withReports`](ref:hub/src/bridge/board.ts#withReports) gives each worker's current card (no
  `continuedBy`) `reportsTo`: the card of the worker its crew edge names (`card.crew`: a launch contributor's
  `reportsTo`, logged at its spawn as `tower.reports-to {callsign, session, by}`, the session that callsign named then,
  [[extensions]]; reviews gives a reviewer's), else of its hirer,
  each carried on through resumes ([`carriedOn`](ref:hub/src/bridge/board.ts#carriedOn): `hiredBy.session`
  is where the hire was made, and the hirer may have been resumed since). The edge is a core fact read while the core's
  board is built, never an extension's fold, so send-home, seats, `tower agents` and `tower home` follow it; a fork
  carries none. A reviewer the user started has no hirer and
  still nests under its author: it works for that worker. A worker whose launch logged no edge reports to its hirer
  alone, or to nobody. A worker whose crew edge names a worker seated when it comes sits beside it
  in Tower 3D ([`seatsOf`](ref:hub/extensions/tower3d/renderer/src/seating.ts#seatsOf)), a reviewer beside its author. A fork is a new worker with neither, so it heads its own crew.
- *Folds every renderer shares* (`src/shared/crews.ts`): `hiresOf` (who reports to a worker, by first start: the
  first session of its lineage, so a resumed worker keeps its place among its peers), `crewOf` (everyone under it, each
  before those under it) and `crewTree` (each worker on duty with nobody on duty above it heads a crew, by first start,
  everyone under it follows at its depth, on duty or not). `dutyOrderIn`, the order the move keys step through,
  walks the same tree.
- *The viewer's order.* A viewer may put a floor's crews in the order they want to check them: `Viewer.crewsOrder`,
  kept in `tower.store` under `crews.order` for every renderer of theirs, lists crews' heads by worker key
  (`workerKeyOf`, the first session of the lineage, so a resume keeps the place). `crewTreeIn`, `dutyOrderIn` and
  `neighboursIn` take it: the heads it names come first in its order, the rest after by first start, so a new worker
  joins at the end; `crewTree` and `neighbours` are them with no order. Only heads are ordered: a crew's
  members stay in the order they were hired, since that is the tree. `orderMoving` writes a move (a head before another
  head of its floor, or to its end) as the whole floor's heads in their new order, dropping keys of workers no longer on
  the board. The order is view state, not intent: the config and the logs never hold it, and `tower agents` lists by
  first start. `goneHome` (off duty, nobody on duty under it) and `crewFold` (a worker's hires split into those
  drawn and those gone home, with how many the fold holds) say what a renderer may fold. A renderer or the bridge walking a whole floor's crews indexes the cards once, `hiresBy`,
  `crewsOf` and `crewFoldsOf` returning the lookup each of those makes per worker, linear in the cards where a `crewOf` per
  worker is quadratic; the board's `send-home` offers use `crewsOf`.
- *Sent home together.* Every worker offers `send-home` while it or anyone under it runs
  ([`sendHomeActions`](ref:hub/src/bridge/verbs.ts#sendHomeActions)). Its call is a list of `kill` calls, the deepest
  first, so every kill can be resumed. A worker with nobody running under it ends alone: its
  call is its own `kill`. `sentHome` (shared, `cards.ts`) names the cards those calls kill, the worker first, then its
  crew; both renderers read it over every floor's cards.
- *Moving between crews.* The crew edge is a fact a worker's log can hold again: `crew/move` (API 2.187) logs a
  new `tower.reports-to` in a running worker's log through the host, naming the new lead, keeping the capability its
  last edge named (`tower` when it had none) and the worker that moved it as `movedBy`; the card reads the lineage's
  latest edge. A moved hire's answer to its hire prompt then waits on its new lead, not its hirer
  ([`withReports`](ref:hub/src/bridge/board.ts#withReports), [[waiting-on-you]]); an edge without `movedBy` (a reviewer's,
  or a move the user made) leaves that wait on the hirer. `tower whoami` keeps its hired-by line and, when the edge names
  a lead other than the hirer, says the worker reports to that lead now and how to reach it
  ([`crewLine`](ref:hub/src/directory.ts#crewLine)). A lead that is the worker or anyone under it is refused: a crew is a tree. A worker moves one with
  `tower crew move <CALLSIGN> <LEAD-CALLSIGN> [--stays]`, named as its act. An edge can say `stays`
  (a launch contributor's `stays` beside `reportsTo`, or `crew/move`'s): when its lead is sent home and the lead's own
  lead runs, `send-home`'s list moves the worker up to that lead first and leaves it and everyone under it out of the
  kills, its edge no longer staying, so the next lead's going home takes it. A worker that stays under a top-level lead,
  a lead whose own lead isn't running, or a lead deeper in the crew being sent home goes home with the rest, so sending a
  head home still ends its whole crew. The list stays precomputed data every renderer, `tower home` and a leave run
  alike, so no reaction races the kills. Nothing in the core says what a staying worker is for: the reviews extension
  gives its reviewers one until their verdict ([[reviewer]]). Sending home removes nothing: what the crew left is
  Tidy's, applied by itself where the [[autotidy]] extension's settings say so.
- *The one way to end a worker.* Hires left running have no hirer to report to, so the chain is the unit: the
  renderers show Send home and no Kill. Ending a lead and leaving its hires running is the API's `kill` (`tower kill`).
- *Drawn.* The tower page hangs each crew in the sidebar from its head as a tree (design.css's `.tree`, which the archive
  view draws its crews with too): a trunk from under the head's lamp (a nested crew's from just inside its head's edge, so a level costs little width), a rounded elbow into each member at its name,
  dashed for one gone home, the trunk stopping at the last; members gone home fold into one line under
  their hirer that unfolds them, the unfolded hirers kept per viewer in `tower.store`. On a floor of two crews or more,
  each head's row shows a grip in its lamp's place while the pointer is on it (always where nothing hovers): dragged, it moves the whole crew, a line showing where it lands and
  Escape putting it back; focused, ↑ and ↓ move it one place. Only the grip starts a drag, so a click anywhere else on
  the row (a badge's action, a verb, the row itself) does what it did. The drag's pointer is captured by the sidebar,
  which outlives the redraws a board makes mid-drag; the move is written as the viewer's order (`orderMoving`). A member gone home with someone
  on duty under it stays drawn, so the tree holds. Send home's confirm names everyone it ends, who is working and what
  a resume costs (`sendHomeAsk`). `tower agents` lists crews and whom each reports to, `tower agent` who is under a
  worker, and `tower home <CALLSIGN>` runs the card's call (the handbook says to read `tower agents` first and never
  name a worker above you); with the caller's own callsign it logs a leave the tower
  acts on once the turn ends ([[leave]]). A crew can span floors (a hire on another floor, [[hire]]): `reportsTo` and
  `send-home` are derived over every floor's cards and `crewTree` runs per floor, so the hire heads a crew on its own
  floor, its card saying "hired by X (floor)", while `tower agents` links it under its hirer in one line,
  `└ KBKEEPER-86 · working · on lab`. The board carries what the link needs (`reportsTo`, `hiredBy.project`). The
  tower page's [sidebar](ref:hub/renderers/page/sidebar.js#sidebar) draws each such hire still on duty as a link row in its hirer's crew, painted in its floor's colour, that opens the hire's card on its floor. Tower 3D draws
  no link. Tower 3D sends a worker home with its crew and draws no crew tree on duty; its crews gather in meeting rooms instead ([[whereabouts]]).
- *The archive by crew.* [`pastCrews`](ref:hub/src/shared/past.ts#pastCrews) groups `pastOf`'s cards (the board's
  off-duty ones and the archive read, [[board-archive]], so a crew split between them stays whole) into the same tree:
  archived cards carry `reportsTo` because `withCrews` runs over every card before the past ones are picked. A worker
  heads a crew when it reports to no past worker and to no worker on duty; one on duty that a past worker reports to,
  directly or through others on duty, is drawn over that crew as its hirer, said to be on duty, with no conversations
  and no crew of its own beyond them, so a hire that went home while its lead works still shows who hired it. A hirer on
  duty is no past worker: [`pastSize`](ref:hub/src/shared/past.ts#pastSize) leaves it out of the count. Its hires follow in the order they were hired (a resumed hire by its
  first life's start), each leading its own sub-crew; crews go by their latest start, the newest first. A worker's
  earlier lives follow its latest one and its crew at the same depth. [`pastMatching`](ref:hub/src/shared/past.ts#pastMatching)
  filters by words: a worker that does not match leaves its place to its crew, so an indent always means "reports to
  the worker it hangs from", and a hirer on duty stays only over a crew that matches. The page's archive view, Tower
  3D's archive panel and the phone's gone-home list draw it, the phone indenting each hire under the worker it reports
  to (three steps at most); Tower 3D's filing cabinet's drawers stay by day.

**Alternatives considered.**
- *A derived `tasks` list on the board.* Rejected by the user: nothing in the hierarchy says what is a task, and a
  primitive (who reports to whom) covers coordinators, pairs and reviews alike.
- *Only `hiredBy` on the board, each renderer resolving resumes and reviewers itself.* The edge has two sources and a
  resume to follow: three renderers would each get it slightly wrong.
- *Kill beside Send home.* For a lone worker or a hire with nobody under it the two did the same; for a lead, Kill
  left hires running with nobody to report to. When two actions have the same effect, the user sees only one.
- *A server verb that kills a subtree.* The board already knows the crew; a list of ready calls keeps the API as it is.
- *Keeping a worker alive by reacting to its lead's end.* The list kills the crew, the deepest first, before any
  reaction to the lead's end could run, so whatever keeps a worker must be in the list when the board is built.
- *The archive's coordinator after its hires, closing its crew*: an indent reads as belonging to the row above it, so
  every crew read upside down, the other way round from the floor on duty.
- *Keeping a non-matching coordinator as a dimmed context row while filtering*: more rows than the words asked for.

**Impact.** Board: `card.reportsTo` (and `card.crew`, the latest edge logged, with `stays` and `movedBy`) and the card verb `send-home`, its call a list of moves then kills, on every worker; API: `crew/move`, `crew` reserved;
renderers draw no Kill on a worker. Shared: the crew folds and the archive's order are `cards.ts` exports every
renderer draws from. The board carries only today's past cards, so the sidebar's fold counts those; the archive's
tree reads the archive too.
