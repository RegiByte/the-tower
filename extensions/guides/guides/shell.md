# A shell in a worker's worktree

```json
{ "keywords": ["shell", "terminal", "worktree", "cmd j", "dock", "check", "git", "run tests"], "category": "Working with workers", "order": 22 }
```

Before a worker's work lands, you may want to look at it yourself: run the tests, try the app, read the diff in git. **⌘J** (or **⌃`**) opens a plain shell in the selected worker's directory, its worktree when it has one. If a shell is already open there, it goes to that one.

Shells dock as tabs under the worker's terminal. Press **⌘J** again in a shell to hide the dock and go back to the worker. The dock's **+** opens another shell, and each directory in a floor's sidebar has a shell button too.

Shells outlive the page. Close the tab or restart the tower, and the shell keeps running until you end it or it exits.

**Try it:** select a worker, press ⌘J and run `git status`.
