---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "Log retention: ended workers' logs archived by Tidy, gzipped in place",
  "summary": "A session's log whose worker, as it runs now, ended more than the config's retention.days ago (not running, not stranded with a conversation to resume) is offered by its floor's Tidy to be archived: split into its facts part, gzipped in place as <id>.jsonl.gz, and its screen part, <id>.screen.gz, checked to merge back byte for byte and fold to the same facts; so is a stream's month file closed that long, a system stream's on every floor's Tidy and a project's on its own floor's. Every reader reads an archived log as the plain log it was, its offsets in plain bytes; the fold takes the checkpoint archiving leaves at the log's end without inflating it. With retention.screenDays, an archive's screen part, once its worker ended that long ago, is offered to be trimmed to the session's last frame, stored as a viewer is sent it. Never automatic; a fact is never deleted; retention.days unset offers nothing, and retention.screenDays unset trims nothing.",
  "in": "bridge",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/bridge/retention.ts#oldLogs",
    "hub/src/bridge/retention.ts#LogFile",
    "hub/src/bridge/retention.ts#oldStreams",
    "hub/src/bridge/retention.ts#StreamMonth",
    "hub/src/archive.ts#archiveStream",
    "hub/src/shared/model.ts#RetentionConfig",
    "hub/src/bridge/board.ts#TidyPlan",
    "hub/src/tail.ts#ARCHIVED",
    "hub/src/tail.ts#logFileOf",
    "hub/src/tail.ts#logSize",
    "hub/src/tail.ts#logBytes",
    "hub/src/tail.ts#readHeader",
    "hub/src/tail.ts#readEvents",
    "hub/src/tail.ts#readEventsAsync",
    "hub/src/archive.ts#archiveLog",
    "hub/src/split.ts#splitLog",
    "hub/src/bridge/split-rule.ts#SPLIT_RULE",
    "hub/src/bridge/split-rule.ts#KEPT_WHOLE",
    "hub/src/bridge/retention.ts#unsplitLogs",
    "hub/src/archive.ts#splitArchive",
    "hub/src/split.ts#splitRuleOf",
    "hub/src/split.ts#mergeLog",
    "hub/src/split.ts#readScreen",
    "hub/src/split.ts#ScreenHead",
    "hub/src/split.ts#pairedHeadOf",
    "hub/src/split.ts#trimmedScreen",
    "hub/src/bridge/retention.ts#oldScreens",
    "hub/src/bridge/retention.ts#keptWholeLogs",
    "hub/src/shared/tidy.ts#keptWholeLine",
    "hub/src/archive.ts#trimScreen",
    "hub/src/tower/screens.ts#lastFrames",
    "hub/src/bridge/screen.ts#frameRows",
    "hub/src/config-check.ts#retentionProblems",
    "hub/src/tail.ts#SCREEN_PART",
    "hub/test/split.test.ts",
    "hub/src/system.ts#watchSystem",
    "hub/src/tower/tidy.ts#tidyProject",
    "hub/src/shared/tidy.ts#tidyRows",
    "hub/test/checkpoints.test.ts"
  ],
  "links": [
    { "to": "system-root", "verb": "writes", "carries": "sessions/<id>.jsonl.gz: an ended worker's log, gzipped in place by Tidy; its facts part when Tidy split it" },
    { "to": "system-root", "verb": "writes", "carries": "sessions/<id>.screen.gz: the screen part of a log Tidy split, the output its facts part left out" },
    { "to": "tidy", "verb": "extends", "carries": "the plan's logs: the old logs to archive, each with its size" },
    { "to": "tidy", "verb": "extends", "carries": "the plan's splits: the floor's archives gzipped whole or split by another rule, to split in two, each with its size" },
    { "to": "tidy", "verb": "extends", "carries": "the plan's screens: the floor's split archives whose worker ended more than retention.screenDays ago, to trim to their last frame, each with its screen part's size" },
    { "to": "tidy", "verb": "extends", "carries": "the plan's streams: the system's and the floor's own streams' closed months to archive, each with its size" },
    { "to": "probes", "verb": "reads", "carries": "streams/system/probe.<name>/YYYY-MM.jsonl.gz: a closed month, gzipped in place by Tidy" }
  ]
}
---
**Problem.** Session logs are only ever appended to. [[fold-checkpoints]] keep the tower's start fast, but the disk
only fills.

**Why.** A log is the fact ([[logs-are-facts]]): an old worker's card, brief, screen and stats are read from it, so
deleting it loses facts. Session logs are mostly terminal output and repeated JSON, which gzip shrinks several
times over: compressing keeps every fact readable and gives back most of the space.

**How.**
- *What is eligible is derived* ([`oldLogs`](ref:hub/src/bridge/retention.ts#oldLogs)), per floor: a plain log
  whose worker, as it runs now (the card at the end of its resume chain, or for a session the board leaves out the
  same fields read from its facts), ended more than `retention.days` ago:
  not live, and not on duty (stranded with its latest conversation waiting to be resumed). A worker's sessions go
  together, so a chain still in use keeps every log its brief reads plain. The end is the card's `enteredAt`, when
  it exited or was lost. `retention.days` ([`RetentionConfig`](ref:hub/src/shared/model.ts#RetentionConfig)) is
  top level; unset, nothing is offered.
- *Offered by Tidy* ([[tidy]]): the floor's [`TidyPlan`](ref:hub/src/bridge/board.ts#TidyPlan) gains `logs`, each
  `{id, bytes}`, drawn as one row ([`tidyRows`](ref:hub/src/shared/tidy.ts#tidyRows)), since a floor can hold
  hundreds. Applied and refused like the rest of the plan. Never automatic: a change to the system root is the user's
  press.
- *Archiving in two* ([`archiveLog`](ref:hub/src/archive.ts#archiveLog)): fold the log first, so its checkpoint
  reaches the log's end, then split it ([`splitLog`](ref:hub/src/split.ts#splitLog)) into its facts part and its
  screen part. The facts part is every line but an output line, and of the output lines those before the session's
  first prompt (where a blocking screen is read) and those its runtime says something in once started
  (`SAID_IN_OUTPUT`, [[codex]]'s state escapes, with the neighbours a cut escape spans): about an eighth of a log's
  bytes, and itself a log in the same format, so every reader of facts reads it unchanged. The screen part,
  `<id>.screen.gz` ([`SCREEN_PART`](ref:hub/src/tail.ts#SCREEN_PART)), a name no reader of logs matches, older
  towers' included, starts with `{"of":<facts part's plain bytes>,"rule":"first-prompt/1"}`, then one
  `[k,<line>]` per output line it took, `k` the number of facts lines before it, so
  [`mergeLog`](ref:hub/src/split.ts#mergeLog) gives the log back byte for byte. Before anything is replaced the
  split is checked: the merge equals the log, and the facts part folds to the log's facts. Then the screen part is
  renamed into place, then the facts part as `<id>.jsonl.gz`, the plain log removed and the facts part's checkpoint
  written. At every moment one whole log exists; while both do, the plain one is the log, and a screen part beside an
  archive of another size than its `of` is not read. A split that fails its check (or a log whose first line holds
  no header) is gzipped whole in place, and Tidy's reply names it in `skipped`.
- *The rule's name* ([`SPLIT_RULE`](ref:hub/src/bridge/split-rule.ts#SPLIT_RULE)) is a constant, held to what the rule does by
  a golden of every fixture's facts part kept under it ([`test/split.test.ts`](ref:hub/test/split.test.ts)): a change
  to what the rule keeps fails it until the name moves. The same test fails a fold, timeline or brief that reads an
  output line the facts part left out.
- *Splitting archives made before* ([`unsplitLogs`](ref:hub/src/bridge/retention.ts#unsplitLogs)): the floor's
  `TidyPlan` gains `splits`, each `{id, bytes}`, its archives gzipped whole or split by another rule than
  `SPLIT_RULE`, drawn as one row (`Split N archives`). Never on their own: a change to the system root is the user's
  press, once per floor. [`splitArchive`](ref:hub/src/archive.ts#splitArchive) splits each as archiving does, checked
  the same; one split by another rule is first put back whole (its checkpoint dropped, since a facts part's offset
  would fall mid-line in the whole log) and its screen part removed, and a screen part that pairs with no archive (a
  split cut short) is removed. A split that fails its check leaves the archive whole, named in `skipped`, and marks it
  so on disk: a screen part of no lines naming `KEPT_WHOLE` (`whole/<SPLIT_RULE>`) and why (`why`), which pairs with
  the whole archive, so the row clears and offers it again only once the rule moves. Archiving does the same when its check
  fails. The board keeps the mark in sight: each floor's `keptWhole` ([`keptWholeLogs`](ref:hub/src/bridge/retention.ts#keptWholeLogs))
  lists those archives with why, drawn beside Tidy's rows as one line with nothing to press
  ([`keptWholeLine`](ref:hub/src/shared/tidy.ts#keptWholeLine)), since a check that fails means the rule met a log
  it doesn't read. The reply's `split` names the archives split. The live view keeps each archive's `split`, the rule its paired screen part names
  ([`splitRuleOf`](ref:hub/src/split.ts#splitRuleOf)), read when the archive is tracked and again whenever the
  archive or its screen part is among the changed files (or a part appears or goes); one that pairs with nothing yet is read again at each change of the directory until it does. Until
  then an archive with no screen part reads exactly as before: facts readers read it whole, screens find no part.
  The work runs off the main thread where it can (inflating, gzipping, the fold a chunk at a time), one archive after
  another.
- *Trimming screen recordings* ([`oldScreens`](ref:hub/src/bridge/retention.ts#oldScreens)): with
  `retention.screenDays` set, the floor's `TidyPlan` gains `screens`, each `{id, bytes}` (the screen part's size on
  disk): the archives split by `SPLIT_RULE` and not yet trimmed whose worker, as it runs now (as `oldLogs` reads it),
  ended more than that many days ago. Drawn as one row (`Trim N old screen recordings`), whose tip says it can't be
  undone. The config check refuses `screenDays` without `days` ([`retentionProblems`](ref:hub/src/config-check.ts#retentionProblems)),
  since only an archive has a screen part. [`trimScreen`](ref:hub/src/archive.ts#trimScreen) takes the last frame a
  viewer of the ended session is sent, from the whole log (the archive merged with the screen part it pairs with,
  never from the facts part alone), and writes the screen part again as its first line alone
  ([`trimmedScreen`](ref:hub/src/split.ts#trimmedScreen)): `{"of":…,"rule":…,"trimmed":<ISO>,"frame":{data,cols,rows}}`
  ([`ScreenHead`](ref:hub/src/split.ts#ScreenHead)), staged and renamed over the old part, so one of the two is
  there at every moment. The facts part is not touched. An archive with no untrimmed screen part it pairs with is
  left as it is, named in `skipped`; the reply's `trimmed` names the rest. The frame is stored, not rebuilt: replaying
  a log and serializing its screen again differs from what was served by a column on a wide character or a scrollback
  line. What a trim deletes is the output after the first prompt that no fact is read from; it keeps every fact, hook,
  input, resize, the exit, the boot screen and the last frame, so the card, Brief, stats and archive entry read the same.
  A trimmed archive is never split again (`unsplitLogs` leaves it out): its output is gone, so it stays under the rule
  it was split by.
- *Reading* (`src/tail.ts`): an archived log is read as the plain log it was, offsets counted in plain bytes.
  [`logFileOf`](ref:hub/src/tail.ts#logFileOf) finds a session's log, plain while it is.
  [`logSize`](ref:hub/src/tail.ts#logSize) of an archive is the gzip trailer's plain size, so a checkpoint at the archive's end holds and [`readEvents`](ref:hub/src/tail.ts#readEvents) returns
  nothing without inflating it: the tower's start reads the checkpoint and one header.
  [`readHeader`](ref:hub/src/tail.ts#readHeader) inflates only the archive's first bytes; the tower's start, folding
  archives again after the fold code changed, inflates each a chunk at a time
  ([`readEventsAsync`](ref:hub/src/tail.ts#readEventsAsync)); everything else that reads a whole archive
  ([`logBytes`](ref:hub/src/tail.ts#logBytes): screens, `tower screen`, the brief's turns) inflates it whole. The
  screens (`/screen`'s last frame, `tower screen`) read an archive merged with its screen part
  ([`readScreen`](ref:hub/src/split.ts#readScreen)); nothing else opens a screen part. Of a trimmed one,
  `readScreen` gives the facts part's own events, the last-frame read ([`lastFrames`](ref:hub/src/tower/screens.ts#lastFrames))
  serves the stored frame as is, `tower screen <id>` prints it drawn at its size ([`frameRows`](ref:hub/src/bridge/screen.ts#frameRows)),
  and `tower screen <id> <seconds>` refuses with `screen_trimmed`, naming the worker first and when Tidy trimmed it. `GET /stats` reads facts, never logs. An archived log is
  never tailed: its session ended.
- *The live view* ([`watchSystem`](ref:hub/src/system.ts#watchSystem)) tracks plain and archived logs and keeps
  each session's `LogFile` (`{archived, bytes, split, screen}`), its size read when tracked, when it exits and when it
  is archived, and its screen part's size and `trimmed` read from the part's first line when it appears, goes or is
  written again; the board reads it as `system.logs()`.
- *Streams' months* ([[probes]]): a stream's file is its UTC month's, appended to only during that month, so a
  month that ended more than `retention.days` ago is eligible ([`oldStreams`](ref:hub/src/bridge/retention.ts#oldStreams)).
  Streams under `streams/system/` belong to no floor, so every floor's Tidy lists them in the plan's `streams`, each
  `{file, bytes}` by its path under `streams/`, as one row; so does the jobs log, written by the [[jobs-daemon]] in the
  streams' format outside `streams/`, its months listed as `jobs/<month>` (no stream folder is named `jobs`) and
  archived from the system root, and so is the messaging log ([[messaging-log]]), as `messaging/<month>`, its folder
  watched only for a month file made or archived, since the board shows none of its appends; whichever
  floor applies it archives them, and the others' plans move on. Two floors' Tidy pressed together pass the same check,
  so the tower archives stream months one at a time and skips, naming it in `skipped`, a month already gone. A project's own streams (`streams/projects/<project>/`,
  [[policies]]' runs and approvals) are listed in that floor's Tidy alone, after the system's. [`archiveStream`](ref:hub/src/archive.ts#archiveStream) gzips in place the same way, with
  no fold first (streams keep no checkpoints); the live view reads a month plain while it is, else archived
  ([`StreamMonth`](ref:hub/src/bridge/retention.ts#StreamMonth) on `system.streamMonths()`), and its reads fold the same.
  `system.streamMonths()` lists every stream folder's month files from disk, whoever writes them, read again whenever
  anything under `streams/` changes ([`watchSystem`](ref:hub/src/system.ts#watchSystem)): an extension's streams
  (`<cap>.<name>/`, [[extensions]]) are offered and archived exactly as the core's, whether or not the extension is
  running, and its folds and `ctx.streams.read` read an archived month through [`tail.ts`](ref:hub/src/tail.ts).

[`test/checkpoints.test.ts`](ref:hub/test/checkpoints.test.ts) folds every fixture gzipped to the plain log's facts
and offset, from its start and from the checkpoint it leaves, and replays its screen the same.

**Alternatives considered.**
- *Moving logs to `sessions/archive/`*: saves no space, the problem itself.
- *Deleting old logs*: loses the facts the archive, briefs and stats read. Only ever the user's explicit choice,
  by hand; nothing in the tower offers it. Trimming a screen recording deletes no fact, and is offered only with
  `retention.screenDays` set.
- *Rebuilding the last frame of a trimmed log at read time*: differed from the frame served before in a sample of
  real archives, by a column on a wide character or a scrollback line. The trim stores the frame itself.
- *Storing the frame as one output event before the exit*: drawn after the boot output the facts part keeps, it
  would need a special case in every reader, and a frame is not something that happened in the session. It sits in
  the part's first line, outside the events.
- *Keeping only a resume chain's latest last frame*: about 5 KB a session, so keeping every session's costs a few MB
  over a thousand sessions, and needs no reasoning about chains at trim time.
- *Archiving on a timer*: a change to the system root nobody pressed for surprises. Tidy is the one place what can go is listed and applied as shown.
- *The host writing facts and screen to two files as it goes*: a host change kills running sessions, and two files
  written apart lose the one order the log has (an output before or after a hook). Split at Tidy, archives get the
  same with no host change.
- *A cache of each archive's fact lines*: a second copy of the facts, and a retention trim would still rewrite every
  archive.
- *Eligibility per session, by its own end*: archives the earlier sessions of a chain whose current session still
  runs, and its brief would inflate them on every open.

**Impact.** Config `retention.days` and `retention.screenDays`. No log format change: an archive, merged with its screen part when split,
inflates to the log byte for byte. A tower older than the split reads every fact of a split archive, and replays its
screen without the output after the first prompt.
