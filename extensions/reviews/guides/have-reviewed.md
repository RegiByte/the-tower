# Have a worker's work reviewed

```json
{ "keywords": ["review", "reviewer", "hire", "check", "verdict", "second opinion", "before merge"], "category": "Reviews", "order": 61 }
```

**Review** on a worker (its button, its ⋯ menu or the palette) hires a **reviewer**: a new worker on a copy of that worker's checkout, its uncommitted work included. It reviews the work once, against what the worker was asked to do, and leaves its findings and a verdict (ship, fix first or rethink) on the checkout's review round, where a landing reads them.

A worker can ask for one itself. Tell it:

> "When you're done, get yourself reviewed, then answer the notes."

It hires the reviewer, answers each note, and reports when it's done. If a coordinator hired it, the reviewer tells that coordinator its verdict, so the review loop closes without you passing messages along. A reviewer you hire without asking it to tell the worker brings its notes to you first: pass them on with Send.
