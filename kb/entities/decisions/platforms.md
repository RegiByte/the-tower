---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "macOS, WSL 2, and Linux",
  "summary": "The tower runs on macOS, WSL 2, and plain Linux, with best-effort support for plain Linux. Platform records select process reads, install hints, desktop actions and thumbnail support. WSL and plain Linux share procps and /proc. Leftovers are orphaned when their parent is outside the host’s process tree.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-31",
  "refs": [
    "hub/src/platform.ts#Platform",
    "hub/src/platform.ts#detected",
    "hub/src/platform.ts#platform",
    "hub/src/platform.ts#startDesktop",
    "hub/src/platform.ts#lsofCwd",
    "hub/src/platform.ts#MACOS",
    "hub/src/tower/http-shown.ts#shownThumbnail",
    "hub/src/doctor.ts#supported",
    "hub/src/doctor.ts#readiness",
    "hub/src/machine.ts#scanProcesses",
    "hub/src/machine.ts#servesConfig",
    "hub/src/machine.ts#reveal",
    "hub/src/bridge/resources.ts#underHosts",
    "hub/src/bridge/resources.ts#resources",
    "hub/scripts/setup.ts",
    "hub/src/platform.ts#WSL",
    "hub/src/platform.ts#LINUX"
  ]
}
---
**Problem.** The Ubuntu CI server reached the process scan, which failed because platform detection rejected plain Linux. A few of the machine reads the tower makes differ between macOS and WSL 2, while everything else (PTYs,
Unix sockets, `lsof`, file watches) is the same: procps refuses `ps -E`, there is no `open`, a process's working
directory has a cheaper source under Linux, and an orphan is adopted by WSL's init relay, not pid 1.

**Why.** WSL 2 is how a Windows user runs Claude Code, and its Linux is close enough to the Mac's Unix that the
difference fits in a few fields. Plain Linux already has the same process tools as WSL, so the tower can support it on a best-effort basis and run those reads on the Linux CI runner.

**How.**

- **One record per platform** ([`Platform`](ref:hub/src/platform.ts#Platform)), selected by the host OS
  ([`detected`](ref:hub/src/platform.ts#detected)): macOS by `process.platform`, WSL by its kernel's release, which
  names Microsoft, and plain Linux otherwise on Linux. Its fields are the `ps` environment flag (`-E` on macOS, `e` on procps), a process's working
  directory (`lsof` on macOS, [`lsofCwd`](ref:hub/src/platform.ts#lsofCwd), the `/proc/<pid>/cwd` link on Linux and WSL, which
  needs no tool), the doctor's install fix
  for a missing tool (`xcode-select --install`, `sudo apt install <tool>`) and for an old git, and two desktop
  actions: opening a URL and revealing a file, `open` and `open -R` on macOS, Windows' `explorer.exe` under WSL with the
  path through `wslpath -w`. Explorer exits 1 even when it did what it was asked, so under WSL only a failure to start
  it is an error ([`startDesktop`](ref:hub/src/platform.ts#startDesktop)). Plain Linux uses `xdg-open` for URLs and opens the file’s containing directory for reveal. Both desktop openers report launch errors and return once started. If `xdg-open` is missing, the error names `xdg-utils` and the headless setup option.
- **Orphans from the tree** ([`underHosts`](ref:hub/src/bridge/resources.ts#underHosts)): a leftover is orphaned when
  its parent is not a host or a process under one. That holds whatever adopted it: launchd, systemd, WSL's init relay,
  or a subreaper. The environment can't tell this, because Apple platform binaries such as a session's shell hide it.
- **The doctor** ([`supported`](ref:hub/src/doctor.ts#supported)) names the platform, marks plain Linux as best effort, fails unsupported platforms, and checks
  `lsof`, which a Mac always has and a Linux may not.
- **Thumbnails** (`drawThumbnail`): macOS draws a shown image's thumbnail with `sips`, which it ships; Linux and WSL have no
  thumbnailer the tower can count on, so `thumbnail/<id>/<path>` answers `unavailable` there, saying why, and
  `tower/shown` draws the type label in its place, as for any thumbnail that fails to load. No dependency is added.
- **Chrome** (`chrome`): where headless pages (`tower look`, the repository's browser scripts) start Chrome unless
  `CHROME` names one: the app's binary on macOS, `google-chrome` on the PATH on Linux and WSL. Without it only those
  fail, so the doctor warns rather than fails.
- **Not covered:** `tower app` is a Mac app ([[macos-app]]). The panels still say Finder where a file is revealed.

**Alternatives considered.**

- *`if (process.platform === 'darwin')` at each call.* The differences end up spread over the machine's edge, and
  the next platform adds a branch to each.
- *Run CI on macOS.* Its runner costs roughly ten times the minutes and leaves plain Linux rejecting the scan.
- *Skip platform detection in tests.* A test-only switch would hide the scan failure and leave the actual Linux path untested.
- *`wslview` for the desktop actions.* It comes from a package a fresh distribution may not have. `explorer.exe` is
  always there when interop is on, and interop is what lets WSL start a Windows program at all.

**Impact.** Plain Linux support is best effort, not a guarantee. Report issues you find so they can be fixed.
On WSL, keep the checkout in the Linux filesystem (`~/…`), not under `/mnt/c`. The tower runs from
`/mnt/c`, but every file read crosses into Windows: the server's boot there takes longer than `test/server.test.ts`
waits for.
