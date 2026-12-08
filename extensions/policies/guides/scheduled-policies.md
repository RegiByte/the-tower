# Put work on a schedule: scheduled policies

```json
{ "keywords": ["policy", "policies", "schedule", "scheduled", "cron", "recurring", "every day", "automation", "task"], "category": "Scheduled policies", "order": 70 }
```

A **scheduled policy** is work a floor does on a schedule: every weekday at 9, every hour, every Sunday night. At each time, the tower starts a worker on it. Ask a worker to write one:

> "Every weekday at 9, have a worker check the dependency updates and open a PR."

It keeps one markdown file in the floor's **policies** collection: a title, when it runs, and the prompt each run starts on.

A policy runs in one of two ways:

- **ask**: at each time it waits on you, like a worker does (**N** reaches it), and starts only when you accept;
- **auto**: it starts by itself, but only once you have approved its words. Any edit asks for a new approval.

Each floor's **Policies** tray in the sidebar opens the Policies panel: each policy in words, where it stands, its last runs, and **Run now**, **Approve** and **Accept**.

You can ask a worker too: "Which scheduled policies does this floor have, and when did they last run?"

Each time a policy runs, it's session ID is recorded on a stream file the tower keeps, you can use this to your advantage by telling workers to check the latest runs for context, insights, deduplication, etc. 

E.g in a policy MD file "Check the latest runs for the bugs we reported already, report only new ones."