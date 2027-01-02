---
{
  "reviewed": "2027-01-02",
  "type": "store",
  "name": "System root",
  "summary": "The directory holding config.json (intent), the logs (facts: sessions/<id>.jsonl by the host, jobs/ by the jobs daemon, streams/ and messaging/ by the tower), collections/ (files kept for later) and installations/ (versions of extensions a registry put in place): the only stored state of the system, beside cache/, which is never authoritative.",
  "in": "tower",
  "refs": [
    "hub/src/shared/paths.ts#systemPaths",
    "hub/src/shared/paths.ts#systemStreamsPath",
    "hub/src/checkpoints.ts#foldLog",
    "hub/src/shared/model.ts#Config",
    "hub/src/shared/model.ts#LogEvent",
    "hub/src/collections.ts",
    "hub/src/shared/paths.ts#configPath",
    "hub/src/shared/paths.ts#extensionCachePath"
  ]
}
---
`~/.tower/` by default; `TOWER_CONFIG` names another config, and its directory becomes the root
([`configPath`](ref:hub/src/shared/paths.ts#configPath)). Next to the config live:

- `sessions/<id>.jsonl`: one log per session, written by the host. A header line ([[session]]'s `SessionHeader`,
  its `runtime` absent from an older host's logs, which are Claude's), then `[t, code, data]` events, `t` in seconds
  since `startedAt`: `o` output, `i` input, `r` resize, `h` a hook or mod event (named by `hook_event_name`), `x` exit
  (`signal` when one it didn't catch ended it, `hostStopped` when the host's own stop did).
  `<id>.jsonl.gz` is a log Tidy archived, read as the plain log; beside one Tidy split, `<id>.screen.gz` holds the
  screen output its facts part left out, read only by the screen readers, or, once Tidy trimmed it
  (`retention.screenDays`), its first line alone, holding the session's last frame ([[log-retention]]).
- `streams/system/<stream>/YYYY-MM.jsonl` and `streams/projects/<project>/<stream>/YYYY-MM.jsonl`: facts the tower
  observes that belong to no session, one file per UTC month, written only by the tower
  ([`systemStreamsPath`](ref:hub/src/shared/paths.ts#systemStreamsPath)): an extension's streams, `<cap>.<name>`,
  appended only through its ctx ([[extensions]]). A built-in that moved into an extension keeps its old folder
  ([`streamFolder`](ref:hub/src/shared/extensions.ts#streamFolder)): the quota extension's reads are in `probe.quota`
  ([[probes]]), a project's policies' runs and approvals in `runs` and `approvals` ([[policies]]). The tower's own
  stream `tower.marks` holds what the user dismissed of what waits on them, the workers they saw, up to which turns, and
  the workers they snoozed and woke ([`MARKS_STREAM`](ref:hub/src/bridge/marks.ts#MARKS_STREAM), [[waiting-on-you]]). Every stream is appended the same way
  ([`src/streams.ts`](ref:hub/src/streams.ts)) and read the same way ([`src/bridge/streams.ts`](ref:hub/src/bridge/streams.ts)):
  a header line, then `[t, code, fact, writer]` events, `writer` the implementation that wrote the fact and its version
  (`<id>@<version>`, the tower's own `tower@<API_VERSION>`), absent from a line written before writers were stamped
  ([`appendFact`](ref:hub/src/streams.ts#appendFact)).
  Logs like the session logs, not another kind of state ([[logs-are-facts]]).
- `jobs/YYYY-MM.jsonl`: the jobs log, in the streams' format (stream `jobs`) with no writer, written only by the [[jobs-daemon]]
  ([`appendSoleFact`](ref:hub/src/streams.ts#appendSoleFact)):
  each job's `started`, `cancelled` and `ended`, never its output or env ([[jobs-own-daemon]]).
- `messaging/YYYY-MM.jsonl`: the messaging log, one fact per line numbered by `n` across every month, written only by
  the tower ([[messaging-log]]).
- `collections/<project>/<collection>/<item>`: each project's [[collections]], and under `_tower/` the tower-wide
  ones (never a floor id), any format, written by the tower
  ([`src/collections.ts`](ref:hub/src/collections.ts)), by sessions or by hand. Dot files are staging files, never
  items. A collection an extension owns is written only by that extension ([[extensions]]): a `reviews` thread only
  through the reviews extension's `reviews/append` ([[review-threads]]).
- `cache/`: computed and kept to skip computing it again, never authoritative, safe to delete:
  `cache/facts/<id>.v8`, each log's fold checkpoint ([[fold-checkpoints]]); `cache/types/<API_VERSION>-<hash>/`, the
  declarations `tower types` copies out, one version of the code at a time ([[library]]);
  `cache/index/<repo>/<checkout>/<inode>-<mtime>-<size>`, a refreshed copy of each checkout's index that the repo reads
  go through, named by the real index it was copied from ([[live-system]]); `cache/skills/<hash>/`, the links a runtime
  loads a session's skills through ([[extension-skills]]); `cache/x/<cap>/`, each extension's own, which its ctx names
  `cacheDir` ([`extensionCachePath`](ref:hub/src/shared/paths.ts#extensionCachePath), [[extensions]]);
  `cache/stamps/<daemon>`, the hashes of files with pending stamps resolved for one socket daemon start ([[bring-up]]);
  `cache/compile/`, Node's compile cache for the `tower` command's modules, one folder per Node version, each entry
  checked against its module's source before use ([[tower-cli]]).
- `installations/`: the fourth kind of stored state ([[logs-are-facts]]), versions of extensions a registry put in
  place, each a folder written once, never edited, and removed when nothing names it. Not a cache: the tower loads it
  as it is, and its source may be gone (a force-push, a deleted repo, being offline). The core names it, as every extension's
  ctx `installationsDir`, so a replacement registries extension and the doctor find the same place; the core itself
  writes nothing there.
- `control.sock`, `hooks.sock` ([[host-daemon]]), `terms.sock` ([[terms-daemon]]) and `jobs.sock` ([[jobs-daemon]]).
- `host.log`, `terms.log`, `jobs.log`, `tower.log` and `host.pid`, `terms.pid`, `jobs.pid`, `tower.pid`: what the daemons print, each line dated by [`dated-log`](ref:hub/src/dated-log.ts) from the daemon's next start, and their
  pids, written when `tower up` starts them; `tower down` removes the pids.

The config is read fresh by the host on every spawn and by the tower on every read of it, so edits apply without
restarts.
