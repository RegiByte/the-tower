# Hire workers, and crews

```json
{ "keywords": ["hire", "crew", "coordinator", "report", "delegate", "parallel", "callsign", "name", "split"], "category": "Crews", "order": 30 }
```

A worker can **hire** other workers. Ask it in plain words:

> "Hire a worker to fix the flaky date tests, and have it report back to you."
> "Split this into three pieces and hire a worker for each."

Each hire gets its own git worktree when the floor cuts them, and **reports to** the worker that hired it. The sidebar draws them as a **crew** tree, under their hirer. That makes one worker a coordinator: you talk to it, and it hands out the work, reads its hires' answers and sends them home when their work is in. The floor's `hiring` settings limit how deep crews go and how many hires run at once.

A worker asked for work in another project hires on that floor. The hire works there and still reports back.

**Naming a worker.** A callsign is drawn at random unless you type one: the **Callsign** field in the New worker form, or "hire one called ZECA". A name typed without a number gets one (`ZECA-63`). A callsign stays with its worker for good, across resumes. Attempting to give a worker a callsign that is actively being used fails with an error the agent can act on.

**Try it:** ask a worker to hire a helper to look into something small, then watch the crew appear under it.
