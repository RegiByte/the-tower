# Start a worker from a draft

```json
{ "keywords": ["draft", "drafts", "prompt", "later", "start", "send", "editor", "tray"], "category": "Keeping things", "order": 51 }
```

A **draft** is a prompt kept for later. Each floor's sidebar has a **Drafts** tray with the newest ones, and its **+** (or the pencil on the floor's sign) starts a new one.

A draft opens in an editor in the main pane. Its first line names it. It saves as you stop typing, or at once with **⌘S**.

When it is ready:

- **Start session** (**⌘↵**) opens the New worker form with the draft as its prompt. The draft is deleted once the worker takes it as its prompt; edited meanwhile, it stays.
- **Send to worker…** types it into a worker that is already running and submits it, then deletes the draft.

A prompt typed into the New worker form that you close without starting is kept as a draft, so nothing you wrote is lost. The palette (⌘K) finds drafts by their title.

A worker can start others from a draft with `tower hire <tag>`. The draft goes once the first one takes it, so to start several on the same draft, ask for each to be given its text.
