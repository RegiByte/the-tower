---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Fold checkpoints: a cache of each log's facts, keyed by the code that folds them",
  "summary": "Every reader that folds whole logs resumes each log from a checkpoint in <root>/cache/facts/: the facts at a line boundary of the log, kept with the log's header, the byte offset and a hash of the source of the code that folds. A checkpoint made by other code, past the log's end or for another header is not used; deleting the cache changes nothing but speed.",
  "in": "bridge",
  "status": "accepted",
  "date": "2026-10-07",
  "refs": [
    "hub/src/checkpoints.ts#foldLog",
    "hub/src/checkpoints.ts#foldLogAsync",
    "hub/src/checkpoints.ts#FOLD",
    "hub/src/checkpoints.ts#sourceHash",
    "hub/src/checkpoints.ts#writeCheckpoint",
    "hub/src/tail.ts#readHeader",
    "hub/src/tail.ts#readEvents",
    "hub/src/tail.ts#readEventsAsync",
    "hub/src/tail.ts#factEvents",
    "hub/src/system.ts#watchSystem",
    "hub/src/cli.ts",
    "hub/src/archive.ts#archiveLog",
    "hub/src/shared/paths.ts#systemPaths",
    "hub/test/checkpoints.test.ts"
  ],
  "links": [
    { "to": "system-root", "verb": "writes", "carries": "cache/facts/<id>.v8: a checkpoint per log, moved to its last full line by each fold that read past it" }
  ]
}
---
**Problem.** The [[live-system]] at every tower start, and `tower ls`, `tower kill` and `tower down`, need logs' facts.
Folding every log from byte 0 grows with history, yet nearly all of those logs have exited and never change.

**Why.** The facts of a closed file are a pure function of it and of the code that folds it; keep the result under
both and the next read is a lookup. A checkpoint is a cache, never authoritative and safe to delete, so it is not another
kind of stored state ([[logs-are-facts]]).

**How.** [`foldLog`](ref:hub/src/checkpoints.ts#foldLog) reads a log's header, takes the checkpoint at
`cache/facts/<id>.v8` if it holds, folds the complete lines after its offset onto its facts, and moves the checkpoint
to the new offset when it read anything. A checkpoint is `{fold, header, offset, facts, escape}`:

- **It holds** when `fold` is this code's hash, `offset` is within the log's size and `header` equals the log's.
  Otherwise, or when the file can't be deserialized (said in the reader's log), the log is folded from its start and a
  new checkpoint written. Logs are append-only, so a prefix never changes.
- **The fold hash is derived, never bumped by hand**: [`FOLD`](ref:hub/src/checkpoints.ts#FOLD) is a sha256 of the
  source of `src/checkpoints.ts` and every module it imports by a relative path to run, transitively
  ([`sourceHash`](ref:hub/src/checkpoints.ts#sourceHash)): the fold steps, the event filter and readers in `tail.ts`.
  A change to any of them retires every checkpoint at the next start; a comment or type change in one does too,
  costing one cold start. Imports are read from statements at a line's start and from dynamic `import('./…')`, so a
  path quoted in a comment is not one. A type-only statement (`import type`, `export type … from`) is erased before the
  code runs and is not followed, so a type reaching the board and `API_VERSION` doesn't retire every checkpoint at
  nearly every landing. An import mixing types and values (`import { type A, b }`) is followed.
- **Resuming on a line boundary**: the fold continues with [`readEvents`](ref:hub/src/tail.ts#readEvents) from the
  offset, reading the log a chunk at a time (an archive inflated whole; [`foldLogAsync`](ref:hub/src/checkpoints.ts#foldLogAsync)
  inflates it a chunk at a time too, for the start's threads), its filter ([`factEvents`](ref:hub/src/tail.ts#factEvents)) seeded with the checkpoint's state and
  `escape`, the unfinished [[codex]] state escape from the last output line or the empty string. The live tail
  takes both from the fold too. Losing the opening across either boundary can hide a failed turn or a dialog change.
- **Format**: `node:v8` serialization, which round-trips the facts exactly (a key holding `undefined`, `NaN`), written
  whole to a dot file and renamed into place ([`writeCheckpoint`](ref:hub/src/checkpoints.ts#writeCheckpoint)).
- **A broken log** ([[broken-logs]]): `broken` is a fact, so a checkpoint holds it. One made before the event the fold
  can't follow meets it again; one made after reads on with [`afterBreak`](ref:hub/src/tail.ts#afterBreak), folding
  only a `tower.letGo` ([[let-go]]).
- **Failures**: a write the file system refuses (`ENOSPC`, `EDQUOT`, `EACCES`, `EPERM`, `EROFS`) is said once per
  reader thread and the fold goes on without it; any other error is thrown.
- **Archived logs**: [`archiveLog`](ref:hub/src/archive.ts#archiveLog) folds a log to its end before archiving it.
  Split in two, the archive is its facts part, shorter than the log: the whole log's checkpoint lies past its end and
  no longer holds, so `archiveLog` writes the facts part's own once the plain log is gone, and that checkpoint holds
  without inflating the archive ([[log-retention]]). Written only after, a facts part's checkpoint never meets the
  whole log, where its offset would fall mid-line.
- **Readers**: [`watchSystem`](ref:hub/src/system.ts#watchSystem), `tower ls` and `tower kill`
  ([`readSessions`](ref:hub/src/cli.ts#readSessions)), bare `tower down` checking for a session mid-turn
  ([`refuseCuttingOff`](ref:hub/src/cli.ts#refuseCuttingOff)), and `archiveLog`. Screens and single-log reads (`tower resume`, a brief)
  read the log whole and keep no checkpoint.

[`test/checkpoints.test.ts`](ref:hub/test/checkpoints.test.ts) appends each fixture one event at a time. At every boundary
it resumes the previous checkpoint and compares the facts, offset and saved checkpoint with an uninterrupted
filtered fold. At EOF it resumes again and compares with the raw fixture's facts. This checks every transition
in one pass. The suite also checks misses and the hash's coverage.

**Alternatives considered.**
- A version constant bumped by hand: a change that forgets it serves stale facts silently, the one failure a cache
  must not have.
- Hashing a fixed list of files: misses a new import.
- Hashing the git commit: any commit invalidates, and a dirty working tree (every worker's) is not one.
- Hashing the code with its types stripped: exact for type changes, but it needs a TypeScript transform at every start;
  dropping type-only statements leaves only a type changed inside a module the fold runs costing a cold start.
- JSON: lossy (`undefined` keys vanish, `NaN` becomes `null`), so equality would hold only modulo JSON.
- A slot per fold hash (`facts/<fold>/<id>.v8`): two versions of the code reading one root would each keep theirs,
  but retired hashes' directories would pile up with nothing to remove them. With one slot per log they refold cold,
  still correct.
- Checkpoints beside the logs: `sessions/` is the facts, and its directory watch would wake on them.

**Impact.** Start time is proportional to what was appended since the last read; a cold start (no cache, or a fold
code change) folds every log and writes its checkpoint. The [[live-system]] can spread cold archives across
short-lived threads. A complete checkpoint passes the same header, size and hash checks on either path.
