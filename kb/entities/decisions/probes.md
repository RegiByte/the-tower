---
{
  "type": "decision",
  "name": "Probes: periodic readings of the account's rate limits, kept as facts in a stream, by the bundled quota extension",
  "summary": "The bundled extension quota reads each argv command's rate limits from Claude while no turn of that command does, decided each minute from its own stream, and appends each answer as a reading of the core's fact kind tower/rate-limits, which the core folds beside the sessions' readings, so the limits, the weekly budget and its pace have no holes while no session runs.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-11",
  "reviewed": "2026-12-26",
  "refs": [
    "hub/extensions/quota/extension.json",
    "hub/extensions/quota/server.ts",
    "hub/extensions/quota/status.ts#due",
    "hub/extensions/quota/status.ts#waitOf",
    "hub/extensions/quota/status.ts#step",
    "hub/extensions/quota/status.ts#stepByCommand",
    "hub/extensions/quota/status.ts#withReads",
    "hub/extensions/quota/status.ts#statusOf",
    "hub/src/shared/rate-limits.ts#RateLimitsReading",
    "hub/extensions/quota/usage.ts#usageAnswer",
    "hub/extensions/quota/usage.ts#usageReading",
    "hub/src/bridge/rate-limits.ts#limitsStep",
    "hub/src/bridge/rate-limits.ts#accountLimits",
    "hub/src/bridge/rate-limits.ts#accountsOf",
    "hub/src/bridge/rate-limits.ts#commandLimits",
    "hub/src/bridge/rate-limits.ts#streamLimitsStep",
    "hub/src/system.ts#probesGone",
    "hub/src/bridge/rate-limits.ts#readingStreams",
    "hub/extensions/quota/client/quota.ts#quotaOf",
    "hub/extensions/quota/client/quota.ts#probeLine",
    "hub/extensions/quota/client/probe.ts#mount",
    "hub/src/shared/paths.ts#systemStreamsPath",
    "hub/test/fixtures/probe-usage.out",
    "hub/test/fixtures/probe-quota.jsonl",
    "hub/test/quota.test.ts",
    "hub/extensions/quota/usage.ts#USAGE_ARGS",
    "hub/extensions/quota/status.ts#commandLimitsLine"
  ],
  "links": [
    { "to": "logs-are-facts", "verb": "amends", "carries": "one writer per log: the tower writes streams/" },
    { "to": "stats", "verb": "feeds", "carries": "seven_day readings from probe reads" },
    { "to": "env-scrub", "verb": "follows", "carries": "the probe's claude runs with the command's env, the parent session scrubbed" },
    { "to": "log-retention", "verb": "follows", "carries": "a stream's closed months, archived by Tidy" },
    { "to": "extensions", "verb": "follows", "carries": "a bundled extension, its stream in the folder the core wrote" }
  ]
}
---
**Problem.** The account's rate limits arrive only with a session's turn (`session.measure`). While nobody works the
board's limits age, and the weekly budget's history has holes exactly when use happens elsewhere (claude.ai, the
desktop app, a phone) or when the user is away: the moment standing work would need a fresh reading.

**Why.** The readings are facts about the account the system can observe on its own: Claude Code answers the
`get_usage` control request with `/usage`'s data and spends no API time on it (`test/fixtures/probe-usage.out`).
Facts go in a log ([[logs-are-facts]]); what they mean is folded.

**How.** The probe is the bundled extension `quota` ([[extensions]]). Its accounts are the commands of
`runtimes.claude.argv` (`argv` below), as `ctx.commands('claude')` gives them.
- *Settings.* `extensions.quota.settings.every` (default `10m`, a minute at least) and `extensions.quota.off`
  ([`extension.json`](ref:hub/extensions/quota/extension.json)). The old spelling, `probes.quota.*`, is refused: the
  tower says so on the board and `tower config check` fails it, each naming the line to write
  ([`probesGone`](ref:hub/src/system.ts#probesGone)). The sandbox turns the extension off, so a throwaway system never reads the real account.
- *The reader.* Each command in turn, run as a session of it runs (through any wrapper),
  in print mode with stream-json input and nothing loaded or saved ([`USAGE_ARGS`](ref:hub/extensions/quota/usage.ts#USAGE_ARGS)),
  through `ctx.run` from the temp dir with the command's env ([[env-scrub]]), sent one line, the `get_usage` control
  request, and killed at a timeout ([`server.ts`](ref:hub/extensions/quota/server.ts)). The answer becomes a reading
  in the sessions' shape ([`usageAnswer`](ref:hub/extensions/quota/usage.ts#usageAnswer),
  [`usageReading`](ref:hub/extensions/quota/usage.ts#usageReading)), each reset rounded to the second as a session
  measures it, so a window is one whichever read it. A read sends no prompt, starts no session and calls no verb.
- *Due, from facts.* The extension's `tick` slot fires every minute and reads each command that is
  [`due`](ref:hub/extensions/quota/status.ts#due): never while a turn of that command within the last `every` read
  every limit the last answer had (a model's own weekly limit, which no session measures, keeps it reading); else
  once its wait ([`waitOf`](ref:hub/extensions/quota/status.ts#waitOf)) has passed: `every`, a doubling backoff after
  failures in a row, a long wait after an answer saying the account has no rate limits. The wait is read from the
  stream, so a restart doesn't reset it; the extension holds only the read in flight and a floor between a command's
  starts. A tick reads what is due in turn, one in flight, so two accounts never run Claude at once and one failing
  leaves the next to read. `quota/read-now` reads one `command`, or every command but those within the floor.
- *A stream, one writer.* Its stream `reads` lives in `streams/system/probe.quota/`, the folder the core's own probe
  wrote ([`LEGACY`](ref:hub/src/shared/extensions.ts#LEGACY)): `u` an answered read, of the core's kind
  `tower/rate-limits`; `f` a read with no answer; `p` a read in the core probe's shape, never written again: the
  extension's status folds it, the core's limits don't. A read names its `command` where `argv` names them; the extension folds by
  that name ([`stepByCommand`](ref:hub/extensions/quota/status.ts#stepByCommand)), and what names none is the default
  command's, derived when read ([`withReads`](ref:hub/extensions/quota/status.ts#withReads)). Skipped reads are not
  logged; each read stands alone, so a broken line costs that read only.
- *Folded beside the sessions.* A stream fact declaring `tower/rate-limits`
  ([`RateLimitsReading`](ref:hub/src/shared/rate-limits.ts#RateLimitsReading)) in a system stream of any resolved
  manifest is folded by the core ([`readingStreams`](ref:hub/src/bridge/rate-limits.ts#readingStreams),
  [`limitsStep`](ref:hub/src/bridge/rate-limits.ts#limitsStep)), so turning the probe off stops new reads and keeps
  every past one. Each `argv` command is an account ([`accountsOf`](ref:hub/src/bridge/rate-limits.ts#accountsOf)):
  a turn's reading is its session header's command's, a stream's its `command`'s, kept apart within the stream
  ([`streamLimitsStep`](ref:hub/src/bridge/rate-limits.ts#streamLimitsStep)), and what names none the default
  command's, so old readings need no migration; what names a command `argv` no longer holds is no account's.
  `board.limits` has one entry per command in `argv`'s order
  ([`commandLimits`](ref:hub/src/bridge/rate-limits.ts#commandLimits)), each the newest of its sessions and streams
  ([`accountLimits`](ref:hub/src/bridge/rate-limits.ts#accountLimits)), a limit only the other source reads carried
  from a recent reading of it. The weekly budget, its pace and the use from outside the tower read both sources
  ([[stats]]).
- *How it stands, derived.* The extension folds its stream ([`step`](ref:hub/extensions/quota/status.ts#step),
  [`statusOf`](ref:hub/extensions/quota/status.ts#statusOf)) into `x.quota` on the board: state, last read, last
  error and `nextAt`, a time rather than "due now", for the default command and for each in `commands`. Its client
  words it ([`quotaOf`](ref:hub/extensions/quota/client/quota.ts#quotaOf),
  [`probeLine`](ref:hub/extensions/quota/client/quota.ts#probeLine)), and its view `quota/probe`
  ([`mount`](ref:hub/extensions/quota/client/probe.ts#mount)) draws it in a renderer's region on a command's limits
  (`limits.foot`, [[ui-model]]): a line at `row`, a lamp with its name at `chip`, each with a refresh control (the row labels it **Check now**) that says what it
  came to. No renderer names quota. It is a view because the line says how long ago and how soon: the view words it
  again every second from the renderer's clock while the board stays still, where a badge would go stale or bring every
  renderer a kind of text that counts. Its reads (`tower x quota limits`,
  `tower x quota probes`) and the doctor's check `reading` answer from the same folds
  ([`commandLimitsLine`](ref:hub/extensions/quota/status.ts#commandLimitsLine)), and `quota/read-now` reads through the
  path a tick takes.
- *Closed months archived* by Tidy like any stream's ([[log-retention]]).

**Alternatives considered.** A kind whose facts are Claude's raw answer: the core would parse each runtime's answer
for good; a reading of `RateLimit[]` keeps the core runtime-neutral. Folding `p` facts in the core: they predate the kind, and the
core would read one extension's private shape; an old `p` reading sets no limits.
Rewriting the old folder into the new codes: a rollback would find nothing. A timer in the host: it must stay small,
its changes kill sessions, and it knows no Claude flags ([[host-owns-ptys]]). A mod hook: runs only while a session
runs, the gap itself. A daemon of its own, cron or launchd: another process to supervise, blind to the board.
Calling the OAuth usage endpoint: the tower would handle the user's tokens. Readings in memory: no history. Readings
in a pseudo-session's log: it would show on the board, in chains and in Tidy. A collection: collections are the
user's and workers' files, and these are observed facts.

**Impact.** The readings are logs, not a new kind of state ([[logs-are-facts]]). The limits on the board stay current
while no session runs, at one short `claude` process per read.
