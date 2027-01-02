---
{
  "reviewed": "2027-01-02",
  "type": "flow",
  "name": "Bring-up",
  "summary": "tower up starts the host, the terms daemon, the jobs daemon and the tower detached, each only if this system's own does not already answer where it serves, and records their pids, and says which daemons run from another checkout, and when a running daemon runs other code than its checkout holds now; tower down stops what it started. Either takes daemons by name.",
  "in": "tower",
  "involves": ["operator", "tower-cli", "host-daemon", "terms-daemon", "jobs-daemon", "tower-server"],
  "refs": [
    "hub/src/machine.ts#bringUp",
    "hub/src/machine.ts#bringAllUp",
    "hub/src/machine.ts#bringDown",
    "hub/src/machine.ts#bringAllDown",
    "hub/src/machine.ts#daemons",
    "hub/src/machine.ts#daemonsNamed",
    "hub/src/machine.ts#startedPid",
    "hub/src/shared/socket.ts#claimSocket",
    "hub/src/shared/model.ts#towerPort",
    "hub/src/machine.ts#runningCheckouts",
    "hub/src/checkouts.ts#notHere",
    "hub/src/machine.ts#staleCode",
    "hub/src/machine.ts#changedSince",
    "hub/scripts/sandbox.ts#current"
  ]
}
---
```mermaid
sequenceDiagram
  participant O as [[operator]]
  participant M as [[tower-cli]]
  participant H as [[host-daemon]]
  participant S as [[terms-daemon]]
  participant J as [[jobs-daemon]]
  participant T as [[tower-server]]
  O->>M: tower up [host|terms|jobs|tower...]
  M->>M: who holds each place? control.sock, terms.sock, jobs.sock, the tower's port
  alt something else holds one
    M-->>O: refuse, naming it: nothing starts
  end
  M->>H: control.sock answers?
  alt no
    M->>H: node --import tsx src/host/main.ts (detached, parent session scrubbed, logs to host.log, pid to host.pid)
    M->>H: poll until it answers, while its process runs (said on stderr past 15 s; fails, naming host.log, if it exits or after 3 min)
  end
  M->>S: the same with terms.sock, terms.log, terms.pid
  M->>J: the same with jobs.sock, jobs.log, jobs.pid
  M->>T: the same with the tower's port, tower.log, tower.pid
  M->>M: each running daemon's working directory against this checkout
  opt any runs elsewhere, or its checkout can't be read
    M-->>O: say so on stderr: up stops nothing, so it does not refuse
  end
  opt a daemon was already up
    M->>T: the tower: GET /board, its first message's served.id, against the same hash over its checkout now
    M->>M: host, terms, jobs: the files of their code written after their socket was made, except predicted stamp changes
    alt one differs
      M-->>O: say so on stderr, with the command that restarts it alone and what that ends: up restarts nothing
    end
  end
  O->>M: tower down [host|terms|jobs|tower...]
  M->>T: SIGTERM the pid in tower.pid, if it still runs src/tower/server.ts, then wait for it to exit
  T->>T: halt its resources in reverse (its extensions first, connections closed, ticks and watchers stopped), then exit
  M->>J: the same with jobs.pid: it stops its running jobs (TERM, then KILL after 5 s) and exits once their ends are logged
  M->>S: the same with terms.pid
  M->>H: the same with host.pid
```

- Each daemon names where it serves and who holds it ([`daemons`](ref:hub/src/machine.ts#daemons)). A socket lives
  in the system root, so it is held by this system's daemon when it answers. The tower's port (the config's `port`,
  [`towerPort`](ref:hub/src/shared/model.ts#towerPort), [[port-in-config]]) is held by this system's tower when the
  process listening on it runs the tower's server with this system's config in its environment (`ps -E`, `ps e` on Linux and WSL); anything
  else there is something else, and [`bringAllUp`](ref:hub/src/machine.ts#bringAllUp) refuses before starting
  anything. It also refuses a daemon whose place is free while its pid file names this system's daemon still running
  ([`startedPid`](ref:hub/src/machine.ts#startedPid)): a tower started before the config's port changed, which
  `tower down` stops and `tower doctor` fails on.
- `tower up` waits for a daemon it started for as long as that process runs ([`bringUp`](ref:hub/src/machine.ts#bringUp)),
  past 15 s saying on stderr that it still starts, and fails naming its log as soon as it exits without answering. The
  tower answers only once it has read every session log, and the first start after an update that changes the fold's
  code folds each of them again, which on a long history outlasts any fixed wait; a fixed one called a tower doing
  that dead, and the next `tower up` would then refuse it as running without answering. One that still runs without
  answering after 3 minutes, far above such a fold, fails naming its pid and log, so `tower update` and setup, which
  run it unattended, never wait forever.
- A daemon claims its socket path on start: it refuses one that answers or is too long for a socket, and removes one
  left by a dead process ([`claimSocket`](ref:hub/src/shared/socket.ts#claimSocket)).
- Names pick daemons ([`daemonsNamed`](ref:hub/src/machine.ts#daemonsNamed)); with none, all four. `tower down tower
  && tower up tower` restarts the tower alone, the host and every session untouched. Bare `tower down` ends every
  session, so while a live one is mid-turn the command names who would be cut off and stops nothing unless given
  `--force`; naming a daemon, the host included, is asking for that one and is not refused.
- `tower down` signals only the pid in this system's pid file, and only while that process still runs the daemon's
  script with this system's config, since pids are reused and every system runs the same scripts
  ([`bringDown`](ref:hub/src/machine.ts#bringDown)). A daemon answering without a pid file was started by hand
  (`npm run host`, `npm run tower`): `tower down` refuses it, stops the others and exits 1
  ([`bringAllDown`](ref:hub/src/machine.ts#bringAllDown)). Stopping the host ends every session (`hostStopped`,
  resumable); stopping terms ends every shell; stopping jobs ends every running job ([[jobs-daemon]]).
- The tower answers on its port once its core has started, and says `tower up` in its log once its extensions have
  too ([[extensions]]): `tower up` may return while an extension is still starting, and `tower extensions` says how
  each stands. An extension that fails to start fails alone.
- Each daemon reads its code once, as it starts: a commit, a rebase, an update or a build in its checkout afterwards
  leaves it running the code before. For each daemon `tower up` did not just start, it compares the running code with
  the daemon's checkout now ([`staleCode`](ref:hub/src/machine.ts#staleCode)): the tower by the id it publishes as
  `served.id` ([[stale-page]]) against the same hash over the checkout; the host, terms and jobs, which have no id, by
  the files their code is built from (esbuild's import graph) written after they made their socket
  ([`changedSince`](ref:hub/src/machine.ts#changedSince), which `tower update` uses too, [[releases]]). When it starts
  one of those three, `bringUp` caches hashes of files with pending stamps as the release would write them. A file
  written during startup gets no prediction. A later write matching that start's prediction is skipped. A manual
  start or a deleted cache leaves the time check alone. It says each
  stale one on stderr, naming `tower down <name> && tower up <name>` and what that ends (every session, shell or
  running job; the tower none). It restarts nothing: the real system is the user's to restart. `served.id` covers
  `renderers/` too, so a renderer-only change is said as well, which is true of the pages the tower serves. The files'
  times can name a file touched without a change; that costs a restart, never a missed one.
- `npm run setup` ends with the same bring-up ([[setup]]), and the sandbox brings its own system up and down through
  it. The sandbox's `up` restarts each of its daemons that the same comparison finds stale, against the checkout the
  script runs from ([`current`](ref:hub/scripts/sandbox.ts#current)), and says which, why and what that ended: a
  sandbox is throwaway, and a daemon running old code there vouches for code it does not run.
