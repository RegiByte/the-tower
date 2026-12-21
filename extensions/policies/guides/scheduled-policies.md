# Put work on a schedule: scheduled policies

```json
{ "keywords": ["policy", "policies", "schedule", "scheduled", "cron", "recurring", "every day", "automation", "task"], "category": "Scheduled policies", "order": 70 }
```

A **scheduled policy** is work a floor does on a schedule: every weekday at 9, every hour, every Sunday night. At each time, the tower starts a worker on it. Ask a worker to write one:

> "Every weekday at 9, have a worker check the dependency updates and open a PR."

Save the schedule and instructions in the floor's **policies** collection. Each policy has a title, a schedule and a prompt.

A policy runs in one of two ways:

- **ask**: at each time it waits on you, like a worker does (**N** reaches it), and starts only when you accept;
- **auto**: it starts by itself, but only once you have approved its words. Any edit asks for a new approval.

Each floor's **Policies** tray in the sidebar opens the Policies panel: each policy in words, where it stands, its last runs, and **Run now**, **Approve**, **Pause** and **Accept**. While paused, scheduled runs are skipped.

You can ask a worker too: "Which scheduled policies does this floor have, and when did they last run?"

**Each run can read the runs before it.** The tower records every run with its worker, so a run can see what earlier runs did. The command is:

```
tower x policies runs
```

It lists the policy's latest runs, newest first (five unless told `--limit <n>`, twenty at most): each with its worker, what it showed and its latest answer. `tower agent <CALLSIGN>` reads one run in full. Every run is already told to read them before it starts and to end with what the next run needs to know. Say in the policy what to use them for, such as context, insights or not repeating itself. For example, a policy's prose can say:

> "Run `tower x policies runs` first, and report only the bugs no earlier run reported."
