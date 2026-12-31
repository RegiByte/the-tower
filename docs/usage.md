# Using the tower

Every Claude Code session the tower starts is a **worker** with a callsign (`HOLMES-42`), on the **floor** of its
project. Each worker knows the tower: the `tower` command is on its PATH and the `tower:handbook` skill tells it how
to use it. So most of what follows starts as a plain sentence to a worker. What it can do, you can do from the tower
page or the `tower` command, and the reverse.

Nothing here is a prescribed workflow. These are primitives; combine them the way your work goes. Each gesture is
also a short guide in the Learning center (`tower kept guides` lists them, the files are under `extensions/*/guides/`).

## Setting up your floors

A **project** is a floor of the tower. It has one **hub**, the directory its sessions start in, and the **repos** it
spans, the other directories its workers work in. Only the hub configures a session: its `CLAUDE.md`, `.claude/`
skills and commands load; the repos are granted file access only (Claude's `additionalDirectories`), so their own
`CLAUDE.md` and skills stay out.

So the hub is where the project's brain lives. A common shape: the hub is a notes repo or the main repo of a
product, holding your notes, plans and project-wide `CLAUDE.md`, and the API, the frontend and the worker services
beside it are its repos, touched now and then. If a project is a single repo, it is the hub and `repos` is `[]`.
Shelf paths are relative to the hub.

> "Add a floor for my-app: the hub is ~/code/my-app, with ~/code/my-app-api and ~/code/my-app-web as its repos."
> "Put the notes folder on this floor's shelf."

New floor, beside Floors in the tower page's sidebar, adds a floor for a folder on your machine, a repository cloned
from its URL, or a new project ([Add a floor](../extensions/floors/guides/add-floor.md)).

The floors live in `~/.tower/config.json`, which you can also edit by hand (a worker edits it when you ask). The tower
reads it again on every save. `tower config check` reads it the way the tower does and prints each problem at its
key; `tower doctor` checks that and everything else the tower needs. Every key is in [config.md](config.md).

**Worktrees.** By default each new worker gets a git worktree of its own, cut in every repo of the floor at
`<repo>/.worktrees/<name>` on a branch `tower/<name>`, so parallel workers never step on each other's files
([Worktrees: each worker its own](../extensions/guides/guides/worktrees.md)).

## Seeing what a worker made

> "Show me the page you just built."
> "Make a chart of the test timings and show it to me."

The worker runs `tower show <file|url>`, and the file or page opens in a tab beside its terminal. Showing it again
after a change brings it back up. A worker can put a file or page beside another running worker too, `tower
show-beside <CALLSIGN> <file|url>` (since 2.188): a coordinator places a hire's brief beside its tab, where you follow
it, and the tab's tip says who placed it. In Tower 3D, `V` looks at the newest thing a worker showed you. A shown page runs
sandboxed and reads nothing of the tower; its own module scripts and what they import beside it are bundled into it
as it is served, so a page built from modules runs as it does from disk. A module it can't load there is named on a
bar at its top.

Before showing an html page it wrote, a worker renders it with `tower look <file|url>`: once, in a fresh headless
Chrome, which prints where a picture of the page is, its size, and every console message and page error, so a broken
page is caught before you see it. It renders files and loopback URLs (`localhost`, `127.0.0.1`, `[::1]`) only and
refuses any other host, since the page runs its JavaScript; what the page itself loads, such as a script from a CDN,
it loads. It needs Chrome: `CHROME`, else the usual install, and `tower doctor` says whether it can run.

> "Open that file in my editor." · "Reveal the build output in Finder."

`tower edit` and `tower reveal`, with the editor set in the config.

## Hiring workers

> "Hire a worker to fix the flaky date tests, and have it report back to you."
> "Split this into three pieces and hire a worker for each."

A worker hires others with `tower hire`, each in its own git worktree when the floor cuts worktrees, within the
floor's `hiring` limits. Hires are listed under the worker that hired them (`tower agents`), report back to it, and
are sent home with `tower home <CALLSIGN>` when their work is in. A job a worker started keeps running after it goes
home, and `tower home` names each one with `tower job cancel <id>`, which stops it. Asked for work in another project, a worker hires
on that floor with `tower hire … floor <id>`: the hire works there and still reports to it. From the tower page, the
`+` on a floor starts a worker, and a kept draft can start one too. Send home on a worker (⌥W for the selected one,
asked first) ends it and everyone under it that runs; each can be resumed.

The New worker form is a prompt box with a row of chips under it, one per choice of how the worker starts: Floor,
Where (its own worktree, one the floor has, or a main checkout), Model, Callsign, and one for each extension's field,
such as Role. Each chip says its value and opens its fields. **⌘↩** starts the worker and goes to it; a prompt left
empty starts it idle. **⌥⌘↩** starts it and keeps the form open on the same choices with the prompt emptied, for
starting several in a row. A field that refuses what you typed (a callsign on duty, say) opens its chip when you
start, and the chip says why.

A worker's callsign is drawn at random unless you type one as it starts (the New worker form's Callsign,
`tower hire … callsign ZECA`), and it is kept for good, across resumes. More in the guide
[Hire workers, and crews](../extensions/guides/guides/hire.md).

A worker's **title** says what it is for ("PR lander"), drawn above its callsign on the page, the phone, Tower 3D,
the worker card and `tower agents`. Give one as it starts (the New worker dialog's Title, `tower hire x.titles.title
'PR lander' …`), or set it later with Set title… in its menu or `tower x titles facts/title --session <CALLSIGN>
--value '<title>'`, which any worker may run. Until one is set, the first line of its first prompt stands in. The
palette and the pickers find a worker by its title. The bundled Titles extension adds them
([extensions/titles](../extensions/titles/README.md)).

Every worker starts with the same text beside your prompt: the tower's brief, what each extension on its floor adds
to it, and the description of each skill it is given, all read in every request it makes. `tower launch` prints it for
a new worker on the floor (`--floor <id>` for another), each part with its size and who adds it, so you can see what an
extension you turn on costs every worker. `--hire` reads it as a hire's, and `--x '{"roles":{"role":"reviewer"}}'`
with a spawn's fields, so a role's prompt shows as its own part. It reads a Claude worker's unless `--runtime codex`
or `--runtime opencode` names another: Codex is told the skills in its instructions, each with its file, so its total
is the largest. `GET /runtimes/<runtime>/launch?project=<id>` (with `hire` and `x`) gives each part's text.

## Checking on a worker

> "Check on HOLMES-42: why has it been working for an hour?"
> "Ask ODIN-07 which branch its fix is on."

A worker reads another's recent prompts and answers with `tower agent <CALLSIGN>`, which says when it left earlier
turns out, and `tower agent <CALLSIGN> <conversation>` prints every turn, oldest first. A callsign comes back once its
worker is off duty: `tower callsign <CALLSIGN>` lists every worker that carried it, each with the session id that
`tower agent <session>` reads it by, and `tower kept` names the conversation each item was kept in. It messages a
worker by the name `tower agents` gives. You see the same in the brief (a worker's last turns) on the tower page.

When the machine feels slow, `tower machine` says what holds it: memory in use and swap, the kernel's own level of
memory pressure, the free space on the volumes of the system root and your floors, and whose memory and CPU every
process is, heaviest first. Each worker counts its own Claude, what it started and its sandbox; jobs, shells, the
tower's own daemons and the rest of the machine (a browser, your other apps) count apart, so a worker is never blamed
for what the tower or a browser holds. Memory is resident memory, which counts a page shared by several processes in
each: it ranks owners, and the sum is no measure of memory in use. `GET /machine` gives the same as data, read fresh on
each request. While the machine is short of memory (the kernel says so) or a volume the tower writes to runs under
20 GB free, `tower machine` says so first, and the board carries it as `machine` with the three heaviest workers, for
extensions to tell you. The bundled Machine pressure extension does: while memory is the cause, tight or severe, the cards of the
workers using the most carry what each uses ("2.1 GB"), and while memory or disk is severe one ask rings beside the
waits, naming the heaviest worker or the volume that is nearly full. Dismissed, it stays away until the machine has had
room again. A busy CPU never counts: busy is not pressure. Nothing is ever ended for you
([extensions/machine](../extensions/machine/README.md); `extensions.machine.off` turns it off).

When a page feels like it keeps reloading, the phone most of all, `tower x perf opens` says how often your pages
opened their board streams since the tower started: per renderer and per viewer, how many opens, how many page loads
(a page names a new viewer on every load, so a viewer's later opens are reconnects), how long each stream stayed open,
what its first board cost and how it closed (the other end closed it, or the connection died, by its error; behind a proxy or tunnel, as a phone
usually reaches the tower, a dead connection mostly reads as closed by the other end, after the proxy's timeout), and
how many reconnects resumed. A page that reconnects asks for the changes since the board it holds, which cost a
fraction of the whole board; it gets the whole board when the tower no longer keeps them (after a tower restart, or
once more has changed than one board's worth since). The tower keeps the last 512 opens in memory, from its start, and a restart forgets them; nothing
names your device beyond the viewer id the board already carries. `GET /perf/streams` gives them as data
([extensions/perf](../extensions/perf/README.md)).

A worker's terminal is Claude Code's own screen, so its keys are Claude's: drag to select and Ctrl+C copies (⌘C
doesn't; Claude also copies as you select unless its `copyOnSelect` setting is off), and Ctrl+V pastes text and images.

## Reviews before anything merges

Every checkout (a worktree, or the main checkout) has a **review home** in Messages, where you, the worker and its
reviewers discuss the work before it lands. Each stretch of work on the checkout is one **round**, a thread at that
home, so a successor in the same worktree continues the round, and new work under a reused checkout name opens a new
one. A review note reaches you as any message does: when it is addressed to you, answers you, or sits in a review you
follow. Following a review puts its later notes in Messages for you and the Inbox.

- From the tower page, open a worker's **Changes** tab, select lines and leave a note on them; the **Reviews** tab
  shows the current round with its glance (who reviews it, whether it can land, its findings), and its box writes a
  note, a finding (bug, risk, nit) or a verdict (ship, fix first, rethink). Messages shows the same review under
  Subjects.
- **Review** on a worker hires a reviewer: a worker in a fork of that checkout (uncommitted work included) that
  reviews once against the worker's goal and leaves notes on the thread.
- A worker can ask for one itself: "when you're done, get yourself reviewed" makes it run
  `tower x reviews review <its callsign> --tell`, then answer each note.
- A worker reports to its lead (whoever it reports to now: its crew lead, otherwise whoever hired it) once it has
  answered the notes, and its reviewer tells that lead the verdict, so a coordinator hears the review loop close without you relaying it.
- A note that is dealt with can be **resolved**, from the Reviews tab or `tower x reviews resolve`; it folds to one
  line, and the round stays append-only. A verdict and a finding are written only through the reviews verbs (the box,
  `tower x reviews verdict` and `note`), so nobody can forge or take one back. Your own verdict counts only as a hold.
  `tower x reviews` lists the rest of its words, and [extensions/reviews](../extensions/reviews/README.md) says how it
  works.
- Reviews written before rounds stay in the `reviews` collection as plain markdown, readable as documents. The archive
  no longer draws them as threads. The next note on such a checkout opens a round that links to the old file.

## Keeping things for later

> "Keep that idea as a draft, we'll do it next week."
> "Save this game you wrote to the floor's games."

**Collections** are folders of files a floor keeps: `drafts` (prompts waiting for a session), `reviews` (the
review threads written before rounds), and any you declare, each with a description of what it's for. Workers add with `tower keep`;
every item gets a two-word tag to refer to it by (`ivory-otter`). `tower kept` lists what a floor keeps, and
`tower read <tag>` reads one item in full. `tower unkeep <tag>...` deletes items for good: workers use it only when
you said to, for those items. A draft starts a worker from the tower page, or `tower hire <tag>`, and is deleted once that worker takes it as its
prompt: to hire several workers on one draft, have each given its text. Declare your own collections in the config (notes, reports, templates…): the tower keeps the
files, and you and your workers decide what they mean.

**Jobs** are commands run to their end outside the tower, in the jobs daemon: a clone, an install, a build. A job
outlives a tower restart, takes no input, and ends with a jobs daemon restart. A worker starts one with
`tower job start --label <words> -- <command>`, passing `--env GIT_TERMINAL_PROMPT=0` and the like to stop prompts;
`tower job list` says how each stands, and its screen streams at `/job/<id>/screen` while the daemon keeps it. Its
command is kept in the jobs log, which everyone reads: secrets go in `--env`, which is never logged.

## Standing work: policies

> "Every weekday at 9, have a worker check the dependency updates and open a PR."
> "Run the nightly cleanup now." · "Which policies does this floor have, and when did they last run?"

A **policy** is work a floor does on a schedule: one markdown file in its `policies` collection, a title, a short
json header (when it runs, as crons; an optional `check` that says whether there is work; `ask` or `auto`), and the
prompt each run's worker starts on. A worker writes one with `tower keep policies`. At each slot the tower starts a
worker on it, or, for an `ask` policy, offers the slot to you: offers come after the waits when you go to the next one
(`N`). An `auto` policy runs on its own only while you have approved its words; any edit asks for a new approval.

Each floor's policies are in its sidebar tray, which opens the Policies panel: each rule in words, where it stands,
its runs, and Run now, Approve, Pause and Accept. While paused, scheduled runs are skipped (Run
now still runs it once and leaves it paused). Workers read the same with `tower x policies list` (`approve-now`,
`run-now`, `pause-now` and `resume-now` act on one) and `tower x policies runs` (a policy's latest runs, and what each
left for the next).

## The shelf

A floor's **shelf** holds pages kept beside its sessions: a page the project builds, a set of markdown docs, a URL,
a kept item, or a renderer (Tower 3D can sit on a shelf, framed inside the tower page). Edit the config to add
entries, then `tower config check`. See [config.md](config.md).

## Who's waiting on you

A worker that asks a question, holds a permission dialog, is stuck on a screen, or finished a turn you haven't answered
is **waiting on you**. The tower page lists them in order, notifies you and rings (settings, the gear); `N` or ⌥J
goes to the next one, and `?` shows every key. Click a floor’s name in the sidebar to collapse it. You can still see whether a worker needs you. A floor where a worker needs you starts open. `tower app` puts the same tower in a Mac window of its own, with who
waits on you on its Dock icon and in the menu bar.

A worker's answer you haven't seen is listed apart, under **Finished**, on every device. Opening the worker anywhere
(its card, its Brief, its desk in Tower 3D, its screen on the phone) or typing into it ends it there and everywhere
else; its ✓ marks it seen. A row's ✓ or × shows while the pointer is over the row or focus is in it, and always on a
touch screen. A worker you started that went home keeps its last answer there for `retention.finishedDays`
(3 days), so its final report isn't missed; a hire's answer goes to whoever hired it.

To look at a worker later, **snooze** it: from its row in Waiting on you or beside its status (the clock), from its ⋯ on
the phone, or `tower x inbox snooze <worker> --for 3h`. Its answers stay out of the lists, counts, rings and
notifications on every device for an hour, three hours, until tomorrow morning or until it needs you; a question, a
screen or a failure that comes after still reaches you, and a question you snoozed for a while asks again when the
time is up. The snoozed workers are listed last, folded, each with when it
wakes; Wake brings one back early.

A worker that asks you something (a permission, a question, a plan, or Claude's trust screen on a new folder) is
answered in its **Brief**, beside what led to it, or by keys in its terminal, where Claude draws its own dialog. On its
other tabs a red bar says what it asks and opens either one.

A worker left waiting a long time can have its conversation compacted while it waits: Claude Code's idle compaction
(2.1.299) summarizes a conversation of 200K tokens or more after about 54 minutes idle. The worker keeps its place and
its wait on you, but its next turn starts from the summary. `"idleCompaction": false` in `~/.claude/settings.json`
turns it off; the tower leaves it as Claude sets it.

## Messages

Workers, you and extensions talk in the tower's messaging, which outlives sessions: channels anyone can post at and
follow, the discussion of a document, and direct messages between you and a worker (`tower m --help` in a terminal).
**Messages** (the bundled `comms` extension) is where you read and answer it in the page. Its rail
badge counts messages for you until you clear them. When there are none, the badge shows how many are new.
Selecting Messages opens a column listing **Messages for you**, the channels
(**New channel** opens one), the workers you have direct messages with, latest first, and the documents you follow,
each with how many of its messages wait on you; a place with none waiting but messages you haven't seen is bold, with
how many are new. A place counts as seen while it is open in front of you, on every device, since the Inbox keeps the
mark. **Mute** on a place, beside Follow, makes nothing there count as new, on every device; what reaches you there
still waits. A channel, a document or the direct messages with a worker shows its threads oldest first, with a box to start
one; **N replies** opens a thread beside it, with a box to reply. Where Messages is narrower than 640px (a phone, a narrow window) the thread takes the whole width instead, and the back link at the start of its head returns to the place. On a touch screen a message's actions (a reaction, Reply, Clear, copying it) are behind its ⋯. A worker's avatar is its runtime's mark (Claude Code,
Codex, opencode), a shell once its card is gone; resting the pointer on its name shows its card, with the model and
effort it runs. **Messages for you** shows direct messages, mentions, replies and updates from conversations you follow.
A file path in a conversation or thread opens the document beside its discussion. The number by the file name
includes replies. A worktree label tells you which copy is available. If the file is gone you can still read and
answer its discussion. The document is drawn as it is in a worker's tab, with its contents, layout controls and
passages. **Discuss** in a section's ⋯ menu starts a message naming the section, in the dialog or from a worker's tab.
Press the path in a document thread’s header to see the document and its top-level discussion.
HTML pages run in the same sandbox as shown pages. **Open in the main pane** closes the dialog and shows the
document in the tower's main pane, keeping the named worktree copy until the file lands in the main checkout. The ⋯
beside it is the document's menu: open it in a browser tab, reveal its file in Finder or open it in your editor. A document
opened in the main pane has the same ⋯ beside its name. An attached image opens with its thread. The discussion starts hidden: the
button at the end of the dialog's top bar, with its message count, shows or hides it, and the dialog remembers your
choice. On a narrow screen it opens as a sheet over the document. Press Escape to
return to the original message, even after opening another link inside the dialog.

Press **⌘+Enter** or **Ctrl+Enter** to send. Press **⌘↩ sends** beside the attachment button to make Enter
send across composers in this browser. Press **Enter sends** to switch back. Shift+Enter always adds a new line.

A message's labels, short words workers, extensions or you put on it with `tower m label` (such as "Landed"), sit
beside its author; one that points at a link, a message or a worker opens it. Messages stay here until you reply, react, or select **Clear**. **Follow** on a channel, document or thread adds
new posts there to **Messages for you**. A worker's name opens it. The place is in the address,
so a link, a reload and Back keep it.

A worker gets a notice as soon as the first message arrives. For the next minute, more mail waits for one
notice at the end of that minute. Each accepted notice starts a fresh interval, even during a turn. Your messages
cut through immediately, subject to the usual stops and dialogs. Workers can always read everything waiting
with `tower m pending`, and mail cleared before the deadline needs no notice.

Set `messaging.cooldownSeconds` in the config to change the default. A worker can run `tower m cooldown` to see
its interval and source, `tower m cooldown 10m` or `tower m cooldown 30s` to change it for this assignment,
and `tower m cooldown default` to restore the tower setting.

## The command palette

⌘K opens the command palette anywhere in the tower page, a terminal included. Type to go to a worker, a floor, a
shelf entry or a draft, to run a command, or to do what the selected worker and the floors offer. A pick runs exactly
what its button runs, asking first for what can't be taken back. More in the guide
[The command palette](../extensions/guides/guides/palette.md).

## A worker's brief

A worker opens on its terminal while it runs, and on its Brief once it stops. **Settings › Layout › Workers open on**
changes that for this browser: **Brief** opens every worker on its Brief, and **Last used** on the tab you last picked
on any worker (a terminal only while the worker runs).

A worker's **Brief** tab (⌃⇧2) reads its turns as one stream, in the rows Messages draws: your prompts, its hirer's
brief, other workers' messages, its words, its tool calls folded to a line that says what failed, what it showed, and
its answers, in every conversation it held (after each `/clear`, and across resumes), without scrolling its
terminal. While it works, the stream ends on the call it runs now. Words past ten lines fold to **Show all**; Copy
shows on hover (behind ⋯ on a touch screen); the ⋯ above the stream chooses whether words are rendered or raw.
Workers read the same thing:

> "What did HOLMES-42 last tell me?" · "Summarize what this floor's workers did today."

### Export a Brief as Markdown, HTML or a ZIP

Choose **Export** on a worker, a Brief conversation, a Messages thread or a direct conversation.
That source opens selected. Press Enter when the preview is ready to save it.
Search by callsign, message number, title or text to add sources. Paste several callsigns or thread numbers
separated by spaces or commas. Choose a private conversation explicitly from the results.

Choose a source to change what travels. Its menu moves it up or down or removes it. With the source focused,
use Option+Up, Option+Down or Backspace. **By time** orders sources by their first activity.
Check turns or messages individually, Shift-click a range, or enter the first and last turns of a long session.
A thread holds at its latest message until you include newer replies. A direct conversation goes as a whole.
On a narrow screen switch between **Contents** and **Preview**. Edit the heading in the preview to name the export.
**Review all** lists the sources, files, sites, possible paths and attribution before you save.

For a session, **Messages** adds what the worker sent
and received, including cleared mail, with full threads folded at the end. A turn includes the gap
until the next prompt. The first turn includes earlier mail. Thread context can span unselected turns.
Choose **Direct messages** separately. **Runtime sends** covers only peer messages recorded in the Brief.
**Attachments** adds files from Messages to the documents. In a ZIP, **Linked documents** takes the
current copies of repo files named in the messages. Check the preview for private text and paths.

```sh
tower x exports markdown "$session" --include prompts,tools,answers,messages,dms
tower x exports html m42 > thread.html
tower x exports zip @user,@HOLMES-42 --include messages,attachments,artifacts > conversation.zip
```

Pass several sources in reading order for one file with a title and contents. The first section that includes
a message writes it. Other sections refer to it. Select a thread by its root number. A pin holds it through
the named message, and a list of message numbers leaves the others out, even in a worker's thread context.

```sh
tower x exports markdown HOLMES-42 m42 m61 --title "Design review"
tower x exports html 'HOLMES-42?turns=1-3&include=answers,messages' 'm42?pin=51&messages=42,51' > review.html
tower x exports zip HOLMES-42 --sources 'm42 m61' > review.zip
```

Flags for turns, digest, categories and documents apply to the first source. Each source also accepts its own
options after `?` as URL query parameters. Quote them in the shell. The API takes the first source as `session`
and the rest as an array of strings in `sources` (space-separated for the ZIP read). Preview replies include
a `ledger` with the file size, attribution, per-source counts and paths, and documents with their source
indexes (starting at zero), sizes, inclusion and sites. Send the same options with `at` and `seal` to save.
By default, shown files use short names. In conversation text, only exact paths to files carried in the export
are shortened. Use `--paths full` to keep them. Other paths and file contents stay as written. Each source lists
`shortenedPaths` separately from local-looking `paths` that remain visible. Detection in prose is approximate.
Review the text and files before sharing.

**What travels** counts what the chosen turns hold. Prompts, intermediate words and answers (including recorded
errors) start on; outgoing peer messages, tool summaries, timing and showing events can join them. **Documents**, folded under them, lists the files shown in the chosen turns with their state;
none travels until you choose it. **Browse all** lists every file the worker showed; one shown only in turns not
chosen can't be chosen, and its **Add turn** adds a turn that showed it. The items the worker kept (a game, a report,
a draft) are listed there too, whatever turns are chosen, and **Add from a collection…** adds any other: choose a floor (the
worker's at first, or Tower-wide) and find the item by its title or tag. Files stay on your machine. **Markdown**,
**HTML** or **ZIP** in the footer chooses what is written. The dialog remembers the last format. In HTML or a ZIP a chosen Markdown report that embeds images says how many
under its card, how much they hold, and which can't go along (missing, an address elsewhere, or outside the report's
folder); **Include** takes the rest along. A chosen page's **Include** is on from the start: its files go along
whenever they fit in what an export carries, the pages taken in the order they were shown, and one whose files don't fit
says so (**Off: doesn’t fit in the 50 MB an export carries in all**). A file a page can't carry is named under its card
and holds none of the others back. Turning **Include** off by hand holds for that export. Review the preview for sensitive text and commands, then copy or save it
(**Copy** for text, **Save Markdown**, **Save HTML** or **Save ZIP**): a save is refused, and the
preview fetched again,
when a chosen file changed since the preview, so the saved file is the one you read. Messages keep Markdown
formatting. Raw HTML appears as text and images in prose do not load automatically. Code, tool summaries and error
details are fenced. Tower.app opens a macOS save panel for a save. An ongoing turn includes what was
recorded by preview time. A fork exports the worker's own turns. Your prompts carry your name (the config's
`user.name`, else User), a peer's its callsign, in every format and in `tower x exports turns`.

Every format opens with an attribution line under the title, so a reader who has never heard of the tower can tell
where the file came from: *Exported from the tower v2.59.0 by Ada · Dec 18, 2026, 12:16 PM GMT-3 ·
github.com/owner/tower*. The release is the checkout's own as `git describe --tags` names it, and the link its `origin`
remote's web address, so a fork names itself; a checkout whose `origin` has no web address (a local path) gets no
link, and with no `user.name` the line names no one. The moment is written in your zone and locale. It is fixed when
the preview is written, so saving writes the text you read. Turning off **Include attribution** in **Review all** leaves
the whole line out; it is on each time the picker opens.

From a terminal, list the turn numbers, then set `session` to the ID on the first line.

```sh
tower x exports turns HOLMES-42
tower x exports markdown "$session" --turns 1,3-5 > excerpt.md
tower x exports markdown "$session" --from 2 --through 4 --include prompts,answers
tower x exports markdown "$session" --turns 1,3-5 --attribution=false > excerpt.md
```

Without a range the export includes every saved turn. Pass the printed `--digest` to keep the original list,
even when new turns arrive. Changes to the original turn identities invalidate it. Activity within an existing
turn can continue. Use `tower x exports markdown --help` for the categories.

Files a worker showed can go along. `turns` prints each turn's shown files with a handle, and `documents` lists the
files shown in a range once each, with how often and in which turns, and their state now: **current**, **changed**
(modified after the worker last showed it, in any turn: the export holds the file as it is now, since no earlier
copy is kept) or **missing**. A file is named by as few of its folders as tell it apart from the other shown files
of its name, never the home folder: when two such files sit in different folders outside it, a folder that tells
them apart, such as another account's or a volume's, can appear in the name, so review it before sharing.

```sh
tower x exports documents "$session" --turns 7-14
tower x exports markdown "$session" --turns 7-14 --documents d3b561df,deda3e6d > excerpt.md
```

Each showing of a chosen file links to its section in a **Documents** appendix. A Markdown report is included as
Markdown, its headings set below the appendix's, with raw HTML and image embeds shown as text, and the relative
images it uses listed but not included. Code and text files are fenced: those of the text types the tower knows by
extension (`.txt`, `.json`, `.csv`, `.yaml`, `.css`, `.js` and the common sources such as `.ts`, `.py`, `.go`,
`.rs`, `.java`, `.c`, `.swift`, `.sh`). Others, such as a `Makefile`, are listed only, as are images, since Markdown carries text.
An HTML page is named in Markdown, embedded by the HTML export and carried by a ZIP (below). A missing or unreadable file, a text file
over 20 MB or a file not shown in the range is refused by the title it was shown with. A file the tower can't read is marked in `documents`, and an export that leaves it out isn't
affected. For a client that previews before saving, the verb's reply carries a `seal`: an export given it is refused
if a chosen file changed or went in between, so the saved file is the preview. The reply also carries `at`, the moment
its attribution line names (now, unless given): a save sends it back as `--at`. `--zone` and `--locale` write that
moment in a zone and locale of your choice, as the HTML export's times are, and `--attribution=false` leaves the line
out.

Kept items go along the same way. `documents` lists the items the worker kept after its shown files, each with a `k`
handle, and `--documents` takes any kept item in the tower by that handle, by its tag (as `tower kept` prints it), or
as `<collection>/<id>` on the worker's floor or tower-wide, `<floor>/<collection>/<id>` on another; a tag several items
share is refused, naming them. A kept item belongs to no turn: its section says the collection it was kept in, its tag
and who kept it, and it is written as a shown file of its kind is. What it names beside it is another item of its
collection, by its id: a report's images and a page's files go along with `--assets` (which takes the same names) when
they are items there, and anything else is listed as not included. `tower keep` names an item by its moment and a slug,
so a report reaches an image kept beside it only by that id.

```sh
tower x exports documents "$session" --turns 7-14
tower x exports html "$session" --turns 7-14 --documents d3b561df,slow-plum,guides/themes.md --assets slow-plum > excerpt.html
```

The same selection exports as one HTML file that opens from disk with no tower, and with no network unless an embedded
page loads files from elsewhere (below):

```sh
tower x exports html "$session" --turns 7-14 --documents d3b561df,deda3e6d --scheme dark > excerpt.html
```

It takes every option the Markdown export does, plus `--scheme light|dark` (light unless given; the page sends the
look it draws with), `--zone` and `--locale`, the IANA time zone and BCP 47 locale its times are written in (the
tower's own system's unless given; the page sends its own; an unknown one is refused), and `--assets`. On a wide
screen a navigation stays beside the content: **Brief**, then each chosen document by the title it was shown with,
its file beneath, then **Markdown**; on a narrow one the same entries wrap above it. The Brief reads as a
conversation: each prompt in a bubble under its speaker, then the worker's answer, with the intermediate words and tool calls folded between. With `timing`, each
speaker carries a time such as `Dec 18, 12:16 AM`, and the header names the days and the zone. A turn's number is a
small `#12` anchor to link to; each showing of a chosen document opens it, and each document links back to its turns.
A Markdown report is drawn as the tower draws Markdown, code and text as
plain text, and images inlined, up to 20 MB each and 50 MB in all: past that the export is refused, naming the
largest images, so choose fewer. The Markdown section holds the Markdown export of the same selection,
byte for byte, to download or read. Its content security policy lets nothing load, so a link in it stays a link;
the navigation works without its one script, which only adds working copy buttons and keeps the current entry in view.

A chosen HTML page is embedded as a section of its own, in a frame sandboxed to scripts alone: it runs at an origin
of its own, so it can't read the export around it, navigate it, open windows, submit forms or keep storage
(`localStorage` throws). The frame inherits the export's policy, which names each of the page's scripts and inline
handlers by hash (with `'unsafe-hashes'` when it has handlers) and, besides the online origins below, nothing else:
no other host, no `'unsafe-inline'` script, no `eval`. So the page's scripts run, but beyond those origins it can't
reach the network: `fetch`, other images, scripts and styles, frames and its own navigation all fail as they would
offline. Two ways out remain, which no browser lets a page's
policy or sandbox close: WebRTC, by which an embedded page that runs `RTCPeerConnection` can send packets to a server
it names, and a hint to connect ahead (`<link rel="preconnect">`, `dns-prefetch`, or `prerender` in Chrome), which
opens a connection to, or looks up, the host it names. Either tells that host the export was opened, and from where. The export drops a page's
own hints, naming each under the page, but a script can add one while it runs: `loads` names WebRTC and the hints a
page's scripts write plainly; a page that hides them can't be told from one that doesn't, so open an export only with
pages you'd open yourself. WebKit loads a page when its section is first
opened; Chrome loads every page when the export opens.

A chosen page takes its files along by default: the files it names plainly are inlined
where it names them: images, fonts and media as `data:` addresses, stylesheets as `<style>` with their `@import`s and
`url()`s followed, and classic scripts as inline text (a `defer` or `async` one moved to the end of the body). A page's
module scripts, by `src` or inline, are bundled with esbuild into one inline module that runs them in document order,
where the first of them stood, so a module two of them import runs once, as in the browser. An `async` one waits its
turn among them, and a `defer` classic script, inlined, runs before them all. Imports are resolved as the browser
would, through the page's import map for a bare name, and taken only from the page's carried files, so nothing outside
them is read. An import of an address elsewhere stays as written and loads online (below). A module script that imports
anything else (a path out of the page's folder, a name no import map entry resolves, a file left out, a path beside
it computed while it runs, such as `` import(`./locale/${lang}.js`) ``), or that doesn't parse, stays as written, runs only as far as
its imports load, and is named under the page with why. A module script by an `https:` address stays as written too, its
`integrity` kept, and shares the modules it imports with the bundle. The
tower's own `/design.css` is carried whenever a page links it, its tokens without its fonts; nothing else of the tower
is. Anything else, a frame, a file a script fetches, stays as written and loads nothing.

A page's scripts, stylesheets, fonts, images and media at an `https:` address elsewhere (a CDN script, through an
import map too) load online: the export's policy names each such exact origin under that kind's directive alone
(`script-src https://cdn.jsdelivr.net`), never a wildcard or an `http:` address, and `connect-src` stays closed, so
`fetch` reaches nothing either way. **Such an export makes requests to those origins when it is opened**, and the reply's
`online` lists the addresses by page; the picker says "This export loads from cdn.jsdelivr.net when opened" before
the save. An export whose pages name nothing elsewhere still makes none. What a stylesheet loaded online names in turn
(the fonts a Google Fonts sheet points at) can't be read from the page, so it loads only if its origin is listed too,
and a CDN module's imports from another origin likewise. Only origins the page itself or a file the export inlined
names are listed, each built from the parsed address and only for a plain DNS name: a local or IP address
(`localhost`, a `.local` name, `127.0.0.1`), one with credentials or one that would widen the policy (`https://*`)
is named under the page instead, as is an `http:` address, a frame or an object, and none of them loads. The check goes by
the address as written, never by what its name resolves to, so a public name that resolves to a local address still
gets in. The policy is one
for the whole export, so a page's scripts can also reach the origins another page lists.

Nothing is written over the page. When it goes without files it loads, the line above it says how many; a folded
"About this export" under it names each with why (and, when the page's files stayed behind for the 50 MB limit, says
so), what its scripts load while running, what it loads online, and the connection hints and handlers the export
dropped or can't vouch for. A page that lost nothing gets no line, and the section only when there is something else
to say: what it loads while running or online, a dropped hint. A script that writes another inline script while it runs
is blocked, its body having no hash, and only the browser's console says so. A page's text and inlined files count
toward the 50 MB an export embeds in all. A link to a place in the page (`href="#…"`), including one its script
builds, stays in the page: it scrolls there and sets the page's own hash, so `:target` and `hashchange` work, as do the
tabs of an export embedded in another. The picker's preview runs no scripts: its pages draw as they are before any
script runs, and their scripts run in the saved file.

Each export's reply lists each chosen report's images under `assets`, by the report's handle: **available** beside or below
the report, **missing**, **refused** (over 20 MB, an svg, a link that leads out of the report's folder, or a file whose bytes
are no png, jpeg, gif or webp image), **remote** (an address, never
fetched) or **outside** (above the report's folder, hidden, or absolute). `--assets <report handles>` inlines a
report's available images in the HTML; every other image is drawn as a placeholder naming its ref and why. The
seal then covers those images too, so a save after a preview needs the same `--assets`. Listing an image the export
doesn't include reads only its size and first bytes, so a preview of a report with many large images stays quick;
the images a report includes are read whole.

```sh
tower x exports html "$session" --turns 7-14 --documents deda3e6d --assets deda3e6d > excerpt.html
```

A ZIP carries the images and files the Markdown can't hold. It is one folder named as the file, holding `session.md`,
the Markdown export, and `assets/`, where each carried file sits in a folder named by its document's handle: a
report's image at its path below the report (`assets/deda3e6d/shots/before.png`), a chosen image or other file by its
name. `session.md` draws each carried image from its path there and links each other file; every image it doesn't
carry stays text, as in the Markdown export, and is listed as not included. It carries the chosen images (png, jpeg,
gif or webp whose bytes are the image their name says, never an svg), the chosen files of any other type, such as a
PDF, and with `--assets` a report's available images, up to 20 MB each and 50 MB in all, as HTML does. Text and
Markdown files are written in `session.md`, not carried again, and a file a report links to without drawing it stays a
link. In the picker the preview is `session.md` as written, and the footer says how many files go with it and the
archive's size before you save. From a terminal, `zip` writes the archive to stdout, so redirect it, and `bundle`
prints its `session.md`, its reply listing every file and the archive's size:

```sh
tower x exports zip "$session" --turns 7-14 --documents deda3e6d,d9f0aa12 --assets deda3e6d > excerpt.zip
tower x exports bundle "$session" --turns 7-14 --documents deda3e6d,d9f0aa12 --assets deda3e6d
```

The `bundle` reply's seal covers `session.md`'s text and every carried file's bytes, so a `zip` given it is refused
when any of them changed since, and otherwise writes the archive the preview described, byte for byte.

A chosen HTML page travels in a ZIP as its files are on disk at `assets/<handle>/` under its own name,
and by default the files it loads beside it at their paths below the page, so the page opened from the unzipped
folder finds them. Those files are what the page's own text names (its stylesheets, scripts, images, fonts, media and
frames, each `srcset` candidate, CSS `url()` and `@import`, and module imports written in its scripts), and what those
stylesheets, scripts and frames name in turn, read through the page's showing: beside or below the page's folder,
nothing hidden. Nothing is fetched and no folder is walked. Every reply lists each file in `assets` under the page's
handle: `available` carried when its files go along, `missing`, `refused` with its `reason` (hidden, a link out of the page's
folder, text that isn't UTF-8, or a file the tower won't read), `remote` (an
address elsewhere, which loads online when the page is opened, never fetched) and `outside` (a path from the root of
the address the page was shown at, such as `/design.css`, or one above its folder). What a page's scripts fetch or
build while running can't be named by reading it, so `loads` lists each such call by kind, file and line (`fetch` in
`js/app.js`, line 12), and `session.md` repeats both lists under the page's link. In the picker a chosen page's card
shows the same, with **Include** for its files.

A page's files go along unless they don't fit: the export takes the chosen pages in the order they were shown, and
carries each one's files while what it carries in all, counting what `--assets` already takes, stays within 50 MB. A
file a page can't carry (missing, refused, elsewhere) is lost whether or not the rest go, so it holds none of them
back. The reply's `included` lists the reports and pages whose files go, and `left` names each page left out by default
with why (`{ reason: "too-large", limit }`, the limit in bytes). `--alone <page handles>` leaves a page's files out, and `--assets <page handles>` takes them
whatever the default says. Before exports 1.10 a page went alone unless `--assets` named it. Images and other binary files are carried byte for byte. The tower
reads a page, a stylesheet, a script, JSON or an SVG as UTF-8 text, so one in another encoding (an older page saved as
windows-1252) can't be carried exactly: such a file is refused with that reason, and such a page is refused for a ZIP
by name. A bare module name (`import 'three'`) is read through the page's import map, and listed as `remote` when the
map sends it elsewhere. A file beside the page that is a link out of its folder is refused, though the tower page
follows it: an export leaves the machine. A page opened from disk runs as any saved web page does: it can't read
the other files on disk, but it can reach the network, so its CDN scripts load.

## Resume and carry on

Every session's log is kept, so a worker that ended (killed, sent home, its terminal closed) can be **resumed**: a
new session continuing the same Claude conversation. A worker stopped mid-turn when the host stopped (a restart, a
crash) offers **carry on** or **let go** ([Send home, let go, resume](../extensions/guides/guides/send-home.md)).

> "Resume ODIN-07 and ask it to finish the migration."

From a terminal: `tower ls`, `tower resume <id>`.

## Tidy

Each floor's **Tidy** lists what can go: worktrees whose work landed, absorbed branches, review threads of landed
checkouts, leftover processes, finished hires and old logs. Nothing goes until you press, and work that never landed
goes only on purpose (**discard**) ([Tidy a floor](../extensions/guides/guides/tidy.md)).

> "What would Tidy remove on this floor?"

## Shells

Plain shells in a floor's directories, docked as tabs under the terminal (the shell button on a directory, or the
dock's `+`). ⌘J opens one in the selected worker's directory, its worktree, to check its work before it lands, and
from there goes back to the worker's terminal. They outlive the tower page: close the tab or restart the tower and the
shell keeps running until you end it or it exits.

## Stats and The Week

**Stats**, an entry in the sidebar's row above the floors, opens in the main pane on every floor (a floor's own from
its menu or the palette, "Open Stats") and reads the logs over any window: spend, tokens, turns, how long workers
waited on you, how many ran at once, the weekly budget's pace, and what landed on each project's default branch. **The Week**
(`/r/week/`) reads the budget week as a yearbook: totals, every worker by floor, the hours' rhythm, superlatives.

> "How much did this floor spend this week, and on what?"

Workers read the same numbers from the API (`GET /stats`). The rate limits in the sidebar's chip come from
Claude's turns and from the **quota probe**, a bundled extension that reads your account's usage while no worker's turn
reports it. `tower x quota limits` says how much is used, `tower x quota probes` how the probe stands and when it reads next, and `tower x quota read-now` reads now.

## Tower 3D

A first-person tower with the tower page's full feature set: a floor per project, a desk per worker with its live
screen, the elevator between floors, the shelf along the wall and the drafts on a corkboard. Sit at a desk to drive
its worker through a real terminal. Open `/r/tower3d/`, or put it on a floor's shelf (`{ "label": "Tower 3D",
"renderer": "tower3d" }`). It is a bundled extension: what it draws, its settings and how to turn it off are in
[its README](../extensions/tower3d/README.md).

## Tips and patterns

The tower page shows one tip at a time in the free end of the shells strip: a capability, one line on what the tower
lets you do, or a pattern, a short story of what users found doing with it that no feature is named for. The palette
finds them too ([Tips, and asking the tower](../extensions/guides/guides/tips.md)). Capabilities are `CAPABILITIES` in `src/shared/capabilities.ts`. Patterns are markdown files in
[patterns/](patterns/), one per story: a `# Title`, a one-paragraph summary, then the story, with invented first names
and no real companies or numbers. A pull request adds one. Any renderer reads them, the capabilities from
`/lib/capabilities.js` and the patterns at `GET /patterns`.

## The learning center and the tour

> "Give me a tour of the tower." · "How do I keep a prompt for later?"

**Learning center**, in the skyline's greeting and the palette, lists short guides to the tower's gestures by
category, searchable, each drawn beside the list. **Take the tour**, beside it, starts a worker on your first floor
that shows you the tower on your own floors, from the same guides. The tour runs on Claude whatever the floor's
runtime, since every tower has it.

The guides are the tower-wide `guides` collection: the bundled `guides` extension ships its own, any extension adds
its own, and `tower keep guides` keeps yours. Each is a markdown file with a `# Title` line, a json header with its
keywords, category and order, then the body (`extensions/guides/README.md`).

## Opening the tower from another machine

The tower answers on `127.0.0.1` only. To open its page from another machine, put a TLS front that speaks HTTP/2 in
front of it, such as `tailscale serve` (`tailscale serve --bg <port>`, the config's `port`), add the name it serves at to
the config's `hosts` (`["<machine>.<tailnet>.ts.net"]`), and open the page at `https://<that name>/`. The tower has no
accounts: whoever reaches that name can do anything you can, from starting workers to typing into their terminals and
editing the config. Keep the front private to your own devices (`tailscale serve`, never `tailscale funnel` or a public
reverse proxy).

Prefer that to a plain-http tunnel to `http://127.0.0.1:<port>` (an SSH `-L` forward). The page's HTML lists every
module it loads as `modulepreload`, about 190 of them. HTTP/2 fetches them all at once over one connection, while
HTTP/1.1 fetches six at a time. Measured on a sandbox in a fresh browser at 40 ms of latency, a cold load to
DOMContentLoaded took about 1.56 s through a tunnel and about 0.56 s over HTTP/2; at 100 ms, 3.6 s against 1.1 s.
Repeat visits are fast either way, since the modules' URLs carry their content's hash and stay cached.

## Your own renderer

The tower page, Tower 3D and The Week (`/r/week/`, the budget week as a yearbook) are three renderers of the same
board. Write your own, or copy one of them out of the checkout and change it:
[docs/extending/renderers.md](extending/renderers.md#a-new-one) has the recipe, and [docs/extending.md](extending.md)
every other way to extend the tower. A worker can build one for you: "make a renderer that shows every floor as a
kanban board".
