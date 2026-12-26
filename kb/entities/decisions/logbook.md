---
{
  "type": "decision",
  "name": "Tower 3D's logbook: a binder on every desk, a replay on its monitor, and the floor's filing cabinet",
  "summary": "Every desk has a binder as thick as its worker's lineage; it opens the desk panel's Logbook tab (the lineage brief under a chip per session), where a past session's last screen replays, sepia and stamped, in the panel and on the desk's monitor. Each floor's filing cabinet, beside its Running board, files the floor's archive read in drawers by day, a folder per worker whose logbook opens in the reader. A renderer change only: the board, the archive read and the screen stream already carry it.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-07",
  "reviewed": "2026-12-26",
  "refs": [
    "hub/extensions/tower3d/renderer/src/desk.ts#dressBinder",
    "hub/extensions/tower3d/renderer/src/screens.ts#monitorOf",
    "hub/extensions/tower3d/renderer/src/ui.ts#logbookBriefHtml",
    "hub/extensions/tower3d/renderer/src/panels.ts#drawDeskFoot",
    "hub/extensions/tower3d/renderer/src/panels.ts#drawLogbookBrief",
    "hub/extensions/tower3d/renderer/src/panels.ts#readTool",
    "hub/extensions/tower3d/renderer/src/ui.ts#sessionsHtml",
    "hub/extensions/tower3d/renderer/src/ui.ts#logbookTabsHtml",
    "hub/extensions/tower3d/renderer/src/panels.ts#logbookTab",
    "hub/extensions/tower3d/renderer/src/ui.ts#stampHtml",
    "hub/extensions/tower3d/renderer/src/ui.ts#drawerSideHtml",
    "hub/extensions/tower3d/renderer/src/panels.ts#replay",
    "hub/extensions/tower3d/renderer/src/panels.ts#mountDeskScreen",
    "hub/extensions/tower3d/renderer/src/building.ts#dressReplays",
    "hub/extensions/tower3d/renderer/src/panels.ts#openLogbook",
    "hub/extensions/tower3d/renderer/src/screens.ts#replayTexture",
    "hub/extensions/tower3d/renderer/src/archive.ts#readArchives",
    "hub/extensions/tower3d/renderer/src/archive.ts#drawersOf",
    "hub/extensions/tower3d/renderer/src/filing.ts#buildFiling",
    "hub/extensions/tower3d/renderer/src/filing.ts#poseFiling",
    "hub/extensions/tower3d/renderer/src/layout.ts#filingSpot",
    "hub/extensions/tower3d/renderer/src/layers.ts#filingsOf",
    "hub/src/bridge/screen.ts#lastFrame"
  ],
  "links": [
    { "to": "brief-turns", "verb": "uses", "carries": "the lineage brief (foldedBriefHtml) under the session chips" },
    { "to": "board-archive", "verb": "uses", "carries": "GET /archive/<project>, read for every floor when its archiveKey moves" }
  ]
}
---
**Problem.** A worker's past is text in the brief, which lists every session's conversations; what each session's
terminal ended on, and who worked on a floor last week, need a place in the building.

**Why.** Tower 3D is lived in. A worker's history should be a thing on its desk, and a floor's past workers a thing
in its corner; both from data the system already derives (`card.lineage`, the archive read, the screen stream), so
nothing is stored or added to the core ([[renderer-is-disposable]]).

**How.**
- **The binder** ([`dressBinder`](ref:hub/extensions/tower3d/renderer/src/desk.ts#dressBinder)) on every worker's desk (a
  reviewer beside its author has none) grows with the worker's lineage, a tab per session, where the desk dressing's
  `logbook` slot stands it ([[desk-dressing]]). Its act opens the desk panel's Brief tab where you stand.
- **At a desk** the Brief is the page's own `tower/brief`, a tab of the worker's `tower/card` ([[tower3d-desk]]); under
  the card, while it is open, a chip per session of the lineage, oldest first, the running one live
  ([`drawDeskFoot`](ref:hub/extensions/tower3d/renderer/src/panels.ts#drawDeskFoot)).
- **The Logbook** of a worker with no desk opens in the reader: its lineage brief
  ([`logbookBriefHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#logbookBriefHtml)), which reads as the tower page's does
  ([[brief-turns]]): each turn's steps, a tool call opened read once and kept for the next draw
  ([`readWhole`](ref:hub/extensions/tower3d/renderer/src/panels.ts#readWhole) for a conversation's earlier turns), read again as
  the worker's card moves while it is open, following its end as the page's Brief does
  ([`freshLogbooks`](ref:hub/extensions/tower3d/renderer/src/panels.ts#freshLogbooks)). A resume given no prompt of its own shows the same last
  screen as the session it resumed (Claude reprints the conversation), so its chip says "resumed, no new turns"
  ([`sessionsHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#sessionsHtml), from the shared `resumedIdle`).
- **Replay** ([`replay`](ref:hub/extensions/tower3d/renderer/src/panels.ts#replay)): a past session's chip puts that session's
  last screen in the desk's Terminal tab, read-only (`screen/<session>`, which the tower rebuilds from its log), sepia
  and stamped with its time, the card mounted again for it
  ([`mountDeskScreen`](ref:hub/extensions/tower3d/renderer/src/panels.ts#mountDeskScreen)), and on the desk's
  monitor in the world ([`replayTexture`](ref:hub/extensions/tower3d/renderer/src/screens.ts#replayTexture),
  [`dressReplays`](ref:hub/extensions/tower3d/renderer/src/building.ts#dressReplays)), where it stays after the panel closes until
  live is chosen again or the worker leaves. A replay is the session's last screen, not a playback over time: the API
  serves a screen rebuilt from the whole log and has no read of the screen at a time. Since Claude runs in the
  alternate screen ([[fullscreen-tui]]), the last screen is its final frame before it left to exit
  ([`lastFrame`](ref:hub/src/bridge/screen.ts#lastFrame)).
- **The filing cabinet** ([`buildFiling`](ref:hub/extensions/tower3d/renderer/src/filing.ts#buildFiling)) stands on every floor
  by the Running board, in the nook under the loft's deck against the archive's outer wall
  ([`filingSpot`](ref:hub/extensions/tower3d/renderer/src/layout.ts#filingSpot), [[floor-plan]]). Every floor's archive is
  read when its `archiveKey` moves, as held reads on a loop of Tower 3D's own
  ([`readArchives`](ref:hub/extensions/tower3d/renderer/src/archive.ts#readArchives), [[board-archive]]; the archive panel lists
  the same read, and its Read again reads one floor's again) and filed by [`drawersOf`](ref:hub/extensions/tower3d/renderer/src/archive.ts#drawersOf):
  a worker is its latest session nobody continued, filed by the day it started, the latest day in the top drawer, the
  last drawer holding every older day too. A drawer pulled out
  ([`poseFiling`](ref:hub/extensions/tower3d/renderer/src/filing.ts#poseFiling)) lists its folders beside the world
  ([`drawerSideHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#drawerSideHtml)); a folder opens the worker's logbook in the
  reader ([`openLogbook`](ref:hub/extensions/tower3d/renderer/src/panels.ts#openLogbook)) on two tabs
  ([`logbookTabsHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#logbookTabsHtml), [`logbookTab`](ref:hub/extensions/tower3d/renderer/src/panels.ts#logbookTab)):
  Logbook, the brief, which it opens on, and Screen, the session chips over a session's last screen, mounted only while
  it shows. The reader's brief is drawn only while its tab shows, and morphed
  ([`drawLogbookBrief`](ref:hub/extensions/tower3d/renderer/src/panels.ts#drawLogbookBrief)), so a selection, an answer shown in
  full, a call opened and where you scrolled stay as turns and calls arrive; after each draw, each call drawn open that
  hadn't ended is read again, one read per call at a time ([`readTool`](ref:hub/extensions/tower3d/renderer/src/panels.ts#readTool)).
  The desk's brief and the reader's draw their ids under their container's scope, `desk` and `logbook`, since the desk's
  is only hidden when you leave it and both can hold the same card's brief. The archive panel's rows open the same reader, and the keymap's `pane-*` commands switch its tabs
  ([[keymap]]).

**Alternatives considered.**
- *A separate Logbook tab beside Brief*: the same lineage brief twice.
- *Timed playback of a session*: needs a read of the screen at a time, which the core doesn't offer.
- *The logbook in the side panel*: too narrow for a terminal; the reader holds a screen and the brief.
- *The screen over the brief in one grid*: a long answer squeezed the screen to a strip.

**Consequences.** The screen keeps no checkpoint, so the replay of a long session waits for its whole log to be
rebuilt. `board.archiveAt` is one value for the whole board, so any worker archived anywhere moves every floor's
`archiveKey`, and Tower 3D reads `GET /archive/<project>` once per floor.
