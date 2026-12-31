---
{
  "reviewed": "2026-12-31",
  "type": "term",
  "name": "Checkout",
  "summary": "Where a worker's files are, across every dir of its project: a worktree's name, or main for the main checkouts. Review threads, forks and a card's checkout are all named by it.",
  "in": "tower",
  "refs": [
    "hub/src/shared/repos.ts#MAIN_CHECKOUT",
    "hub/src/shared/model.ts#worktreeName",
    "hub/src/shared/repos.ts#checkoutDirs",
    "hub/extensions/reviews/client/reviews.ts#threadId"
  ]
}
---
A session's checkout is derived from its cwd ([`worktreeName`](ref:hub/src/shared/model.ts#worktreeName)): the
[[worktree]] it is in, else `main`, a name a cut or fork refuses ([`refuseMain`](ref:hub/src/worktrees.ts#refuseMain)).
[`checkoutDirs`](ref:hub/src/shared/repos.ts#checkoutDirs) gives its directories, one per repo of the project. Each
checkout's review lives at its subject home, one round per generation of work, the newest root since its branch was
created ([[review-rounds]]), so a reused name opens a new round and inherits nothing ([[discard]]). Where its work stands (live, landed or gone) is the core's
[`checkoutState`](ref:hub/src/bridge/checkouts.ts#checkoutState), read from git. A fork is a new worktree started from a snapshot of a checkout ([[reviewer]]).
