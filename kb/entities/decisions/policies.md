---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Policies: standing work kept as items, run at its slots by the bundled policies extension, its facts in project streams",
  "summary": "A policy is a markdown item of a floor's policies collection (a title, a strict json header, the prose a run's worker starts on); the bundled extension policies, fired at each slot by the core's slot loop, decides each due slot from the board alone (held, checked, run, offered) and writes one fact per slot it saw through policies/run or policies/pass, approvals, pauses and resumes through policies/approve, policies/pause and policies/resume, in the folders runs/ and approvals/ of streams/projects/<project>/; offers (as asks), approval, live runs, needs and a worker's run are its folds' part of the board, under floor.x.policies and card.x.policies.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-13",
  "refs": [
    "hub/extensions/policies/client/policies.ts#stepOf",
    "hub/src/shared/slots.ts#cronFields",
    "hub/src/shared/slots.ts#ruleWords",
    "hub/src/shared/slots.ts#slotWords",
    "hub/src/shared/slots.ts#slotsBetween",
    "hub/src/slots.ts#extensionSlots",
    "hub/extensions/policies/extension.json",
    "hub/extensions/policies/server.ts",
    "hub/extensions/policies/client/policies.ts#standing",
    "hub/extensions/policies/client/policies.ts#standingWords",
    "hub/extensions/policies/client/policies.ts#decide",
    "hub/extensions/policies/client/panel.ts#policiesHtml",
    "hub/extensions/policies/policy-file.ts#parsePolicy",
    "hub/extensions/policies/policy-file.ts#hashOf",
    "hub/extensions/policies/policies.ts#policyViews",
    "hub/extensions/policies/policies.ts#offersOf",
    "hub/extensions/policies/policies.ts#cardRun",
    "hub/extensions/policies/policies.ts#pausedOf",
    "hub/extensions/policies/policies.ts#liveRuns",
    "hub/extensions/policies/policies.ts#runsRead",
    "hub/extensions/policies/check.ts#runCheck",
    "hub/extensions/policies/cli.ts#policiesLines",
    "hub/src/shared/extensions.ts#LEGACY",
    "hub/src/shared/waits.ts#attentionOrder",
    "hub/src/shared/api.ts#spawnProblems",
    "hub/extensions/policies/server.ts#runNow",
    "hub/src/mod/skills/handbook/SKILL.md",
    "hub/test/policies.test.ts",
    "hub/test/server.test.ts"
  ],
  "links": [
    { "to": "extensions", "verb": "follows", "carries": "a bundled extension on the core's slots, its stream folders kept by LEGACY" },
    { "to": "probes", "verb": "amends", "carries": "the first project streams, read and appended by the same stream code" },
    { "to": "collections", "verb": "amends", "carries": "a collection an extension declares, the config's line an override of its words" },
    { "to": "logs-are-facts", "verb": "follows", "carries": "one fact per slot seen, everything else derived" },
    { "to": "env-scrub", "verb": "follows", "carries": "a check runs with the parent session scrubbed" },
    { "to": "agents-have-every-capability", "verb": "follows", "carries": "any worker may run, approve or accept" }
  ]
}
---
**Problem.** Work that should happen on a schedule (a weekly report, a bug hunt twice a day, triage while issues
wait) had no place in the tower: someone had to start it by hand each time, and nothing said whether it ran, why
not, or what the last run left.

**Why.** The tower already runs workers and keeps facts. Standing work is a prompt plus a rule for when, which is
intent the user writes and edits like any kept file; whether a slot ran is a fact. Everything else (offers,
approval, live counts, the reason a slot did nothing) can be derived ([[logs-are-facts]]). Since 1.91 it is the
bundled extension `policies` ([[extensions]]): nothing of it is the core's but the slot loop that fires it, and a
user may replace it by providing `policies`.

**How.**
- *The file.* An item of the floor's `policies` collection, which the extension declares open
  ([`extension.json`](ref:hub/extensions/policies/extension.json)); a config line declaring `collections.policies`
  overrides its label and description ([[collections]]). A `# Title` line, a fenced json header, then the prose, which
  is the run's whole prompt. The header's keys: `when` (`{cron: [...], tz?}`), `check`, `start` (`ask` | `auto`),
  `live` (1), `hire` (the spawn verb's `cwd`, `cut`, `model`, `effort`, `cwd` or `cut` and not both, their values
  checked by [`spawnProblems`](ref:hub/src/shared/api.ts#spawnProblems), the extension's own list refusing any other
  field a spawn takes), `runner`, `x`. An unknown key makes it invalid, failing
  closed on a constraint this tower doesn't know; a runner's own data goes under `x`; no version key. Parsing is total
  ([`parsePolicy`](ref:hub/extensions/policies/policy-file.ts#parsePolicy)): an invalid policy is still on the board,
  its problems at their paths. The hash is the file's bytes ([`hashOf`](ref:hub/extensions/policies/policy-file.ts#hashOf)).
- *Crons the tower can say.* Only a subset ([`cronFields`](ref:hub/src/shared/slots.ts#cronFields)), so every
  display reads [`ruleWords`](ref:hub/src/shared/slots.ts#ruleWords) ("weekdays at 09:30 and 15:00 (New York)")
  and [`slotWords`](ref:hub/src/shared/slots.ts#slotWords); day of month and day of week never both, and never a bare `*` minute (every minute is too often for standing work). Slots over
  croner ([`slotsBetween`](ref:hub/src/shared/slots.ts#slotsBetween)), in `tz` or the machine's zone: a
  spring-forward time is skipped, a repeated one runs once. On time means within 5 minutes; a later slot is missed,
  and nothing records it.
- *One fact per slot seen.* The extension's project streams `runs` (`r`, a run: policy, hash, slot or `null` by hand,
  the worker's id, `start` auto | offer | hand, `by`, the check; `s`, a pass: offered, no-work, held, check-failed, paused,
  with the check) and `approvals` (`a`, a hash approved, `by`; `p`, a pause, `by`, `until` an ISO instant or none, a
  later one replacing it; `u`, its end, `by`), kept in the folders `streams/projects/<project>/runs/`
  and `approvals/` they had before the move, for good (the streams `policies.runs` and `policies.approvals` are
  `LEGACY`'s stream rows,
  [`LEGACY`](ref:hub/src/shared/extensions.ts#LEGACY)). The extension is the one writer, through one verb each
  ([`server.ts`](ref:hub/extensions/policies/server.ts)): `policies/run` (parses the file now, spawns on `hire` and the
  prose through `tower/spawn`, appends `r`, kills the worker if the append fails, and is taken once the board holds the
  worker; refuses an invalid policy, another runner's, a slot already run, runs past `live`; needs no approval, since
  the caller consents, except `start: auto`, refused unless the hash read now is approved), `policies/pass` (refused once
  the slot has a fact), `policies/approve` (refused unless the hash is the file's now), `policies/pause` (refused for
  another runner's policy or an `until` past) and `policies/resume` (refused unless paused). `policies/run` refuses a
  slot's run (`auto`, `offer`) while paused, and an offer's once a pause withdrew it; `policies/pass` refuses any
  outcome but `paused` while paused, so a slot decided before a pause is decided again; a run by hand reads no pause, and leaves it paused. A policy's verbs are taken
  one at a time, each until the tower folds its fact.
- *Its part of the board.* The floor fold ([`policyViews`](ref:hub/extensions/policies/policies.ts#policyViews)):
  `floor.x.policies.policies` (rule, next slot, approval of the current hash, live runs followed through resumes by the
  worker's lineage among the floor's cards ([`liveRuns`](ref:hub/extensions/policies/policies.ts#liveRuns)), last run (its worker's callsign by `ctx.callsignOf`, archived workers too),
  last pass, the newest slot with a fact, the open offer, `needs`: `reapprove` for an auto policy edited since its
  approval, `invalid` for one approved once, `held` for the latest pass's slot while it is open and a run still runs;
  shown, never rung; `held` never while paused), the pause in force
  ([`pausedOf`](ref:hub/extensions/policies/policies.ts#pausedOf), none once its `until` is past, and no open offer
  offered before the latest pause: a pause withdraws it for good), with `run`, `approve` and `pause` or `resume` as its `actions`, calling `policies/*`; `floor.x.policies.offers`
  ([`offersOf`](ref:hub/extensions/policies/policies.ts#offersOf)), each also an ask (`sound: 'offer'`, `until` the next
  slot, about the policy's item, its hint the slot offered and until when, its action Accept) in `board.asks`, the
  attention order's only offers
  ([`attentionOrder`](ref:hub/src/shared/waits.ts#attentionOrder)); a slot per policy the tower runs, in
  `board.adds`. The card fold: `card.x.policies.run` ([`cardRun`](ref:hub/extensions/policies/policies.ts#cardRun)), the
  run fact naming the first session of a worker's lineage, the lines `tower whoami` prints, and a badge saying which
  run of which policy it is. Reads:
  `policies/runs/<project>?policy&limit` ([`runsRead`](ref:hub/extensions/policies/policies.ts#runsRead)), a policy's
  runs, each worker as it is now, the archive included; `policies/list/<project>`, what `tower x policies list`
  prints, and `policies/run-lines/<project>`, what `tower x policies runs` prints, in the extension's words
  ([`policiesLines`](ref:hub/extensions/policies/cli.ts#policiesLines)). `run-now` and `approve-now` are the words a
  worker types, naming a policy by its tag, its id or `policies/<id>` as the core's kept-item verbs do, a tag two
  policies share naming neither: `run` and `approve` take the slot or the hash a renderer holds.
- *The runner.* [`standing`](ref:hub/extensions/policies/client/policies.ts#standing) says where a policy stands, and
  [`decide`](ref:hub/extensions/policies/client/policies.ts#decide) what a runner does with a due slot, from the board
  alone: passed as `paused` while a pause holds when the slot is decided, its check not run; held while live is full; the check first; run when `auto` and approved; else offered. The core's slot loop
  ([`extensionSlots`](ref:hub/src/slots.ts#extensionSlots)) fires each folded slot once per tower process while it is
  on time; the extension's `slots['*']` decides it, runs the check
  ([`runCheck`](ref:hub/extensions/policies/check.ts#runCheck): `sh -c` from the hub through `ctx.run`, the parent
  session scrubbed ([[env-scrub]]), its process group killed by its pid at 60 s; exit 0 work, 1 none, else failed)
  and carries the rest out through its verbs, deciding again every 30 s while a refusal leaves the slot undone and it
  is on time. Exactly once across restarts is the facts': a slot with a fact is never decided again, whichever tower
  wrote it. It acts only on policies naming no `runner`.
- *Where it shows.* [`standingWords`](ref:hub/extensions/policies/client/policies.ts#standingWords) is the one sentence
  of where a policy stands; the client (`/x/policies/policies.js`, and the panel
  [`policiesHtml`](ref:hub/extensions/policies/client/panel.ts#policiesHtml), `/x/policies/panel.js`) is what the tower
  page draws with, the panel as the extension's view `policies/policies` on a floor since 1.108
  ([`mount`](ref:hub/extensions/policies/client/view.ts#mount)), an offer dismissed there kept in the viewer's
  `tower.store` as a wait's is. `tower x policies list`, `run-now`, `approve-now`, `pause-now` (`--for` 30m, 2h, 7d), `resume-now`, `runs` and
  `tower whoami`'s run lines;
  the handbook's "Policies and runs".
- *What the core keeps of it.* The slot loop and the two stream rows of `LEGACY`; nothing of a policy's shape. The
  extension owns its shapes, in its `policies.ts`, and imports only the library. The names 1.x kept for it in the core
  (`floor.policies`, `card.run`, `board.offers`, `policy/run`, `policy/pass`, `policy/approve`, `GET /runs/<project>`,
  `/policies.js` and the old panel in `/panels.js`) went at 2.0; `docs/migrating-to-2.md` names what replaces each.
  Off on a floor, or off everywhere, the extension's parts are gone and its files and folders stay; on again, every
  run and approval is back, since nothing is stored beside them.

- *A policy an extension contributes* ([[collections]]: `items` in its manifest, read in place) is a policy like
  any other on each floor where its extension is on: `start: "auto"` is offered at its slots until the user approves
  the file's words on that floor, because the runner's step is `run` only while the current hash has an approval
  ([`stepOf`](ref:hub/extensions/policies/client/policies.ts#stepOf)) and `policies/run` refuses `auto` otherwise. An
  update of the extension that changes the words needs approving again; a user's unedited copy (`tower own`) keeps
  the approval, its id and hash the same. Its `check` runs at each slot before any approval, as trusted as the
  extension's own code, which enabling it already runs.

**Alternatives considered.** A pause as a header key (an edit changes the hash, so resuming an `auto` policy would
need a new approval, and an extension's policy can't be edited in place): it is a fact like an approval. Offers as stored state with an expiry (derivable from the passes). Check results
in the runner's memory alone (lost on restart, a check run twice in a slot). Generic `spawn` plus a separate fact
verb (a run could go unrecorded between the two). A new `Wait.reason` for offers (a wait is a worker's; an API
major). Ignoring unknown header keys (fails open on the keys that restrict). A version key. A cron-to-English
library (English that drifts from ours, and a dependency for what a short function says). At the move: the core
importing the extension's code for the old fields, the old panel or the CLI's words (a replacement would leave the
bundled one running inside the core: the CLI asks the extension's read for its text, the old fields are copied from
its part as data); fetching and evaluating the extension's client in the CLI (a mechanism to carry forever); a
manifest slot ticking every 30 s in place of folded slots (the core's loop knows each policy's rule).

**Impact.** Project streams beside the system's ([[probes]]), kept in their old folders by `LEGACY` for good.
A run that nobody watches ends itself with `tower home <own callsign>` ([[leave]]), its last answer kept for the
next. What a run found for the user and other workers goes where its policy names, such as a channel, with a
question in its message's thread: drafts are prompts kept for later, not findings. The tower page draws policies with the extension's panel and
puts offers in the attention order as asks, with a sound of their own ([[attention-list]]). Tidy archives the
project streams' months as any stream's.
