---
{
  "reviewed": "2026-12-31",
  "type": "term",
  "name": "Absorbed",
  "summary": "The tower's meaning of merged: a branch whose changes are already in its base, or in origin's default, because merging it would change nothing (merge-tree of base and branch equals the base's tree) or each of its commits landed there as an equal patch (`git patch-id`, a rebased or cherry-picked copy).",
  "in": "tower",
  "refs": [
    "hub/src/worktrees.ts#landing",
    "hub/src/worktrees.ts#landingIn",
    "hub/src/worktrees.ts#marksOf",
    "hub/src/worktrees.ts#againstOf",
    "hub/src/worktrees.ts#exposureOf",
    "hub/src/bridge/checkouts.ts#landedAs",
    "hub/src/worktrees.ts#deleteAbsorbed",
    "hub/src/worktrees.ts#deleteLanded"
  ]
}
---
An absorbed branch is one the tower may delete ([[tower-cuts-worktrees]]); so is a [[carried]] one, by its own press,
and work at risk only by [[discard]]. Tidy deletes by absorbed alone. The base the check runs against
([`againstOf`](ref:hub/src/worktrees.ts#againstOf)) is the recorded one while it exists, else origin's default, where
an integration branch deleted on origin after it merged has usually landed.

A branch absorbed into origin's default is absorbed whatever its base says
([`landingIn`](ref:hub/src/worktrees.ts#landingIn)). A stacked branch, cut from another worker's branch, is checked
against that branch while origin keeps it, and origin keeps a merged branch until someone deletes it, so its work would
otherwise never read as landed once all of it is in the default. Nothing unlanded reads absorbed by this: every patch
is in the default. Only absorbed widens; [[carried]] is still read against the base alone, and `against` still names the
base the check began from. `into` names origin's default when the branch was absorbed there instead, and a landed
checkout says it landed on `into` before its base ([`landedAs`](ref:hub/src/bridge/checkouts.ts#landedAs)).

A fork ([[reviewer]]) starts from a snapshot of another checkout, which is that checkout's work, so
[`exposureOf`](ref:hub/src/worktrees.ts#exposureOf) counts as its own only commits beyond the snapshot (`towerFork`)
that are on no remote: with none, it is absorbed whatever its base says.

A copy landed with conflicts resolved, amended or renumbered is a different patch, so it is not absorbed; it may be
[[carried]].
