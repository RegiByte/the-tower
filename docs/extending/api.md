# The API

Everything a renderer can do is an HTTP route on `http://127.0.0.1:<port>`:

- **Verbs**: `POST /<verb>` with a JSON body: `spawn`, `resume`, `submit`, `keys`, `kill`, `collection/create`,
  `tidy`, the config verbs (`config/add`, `config/append`, `config/set`, `config/remove`, with `GET /config`: one checked
  edit each, `docs/config.md`) and the rest,
  and the extensions' verbs by their names (`reviews/append`). Every POST carries the header `origin: http://127.0.0.1:<port>`; without it
  the tower answers 403, its guard against other web pages.
- **Prompts**: `submit` types after whatever the worker's composer holds and is queued while Claude
  works; it is refused (`not_at_prompt`) while the worker asks the user something or waits on one of Claude's
  screens, where the text would answer it. `submit/at-prompt` submits only while the worker sits at its prompt (idle,
  done, failed or watching) with nothing in its composer, which the card offers as its `prompt` verb. It refuses
  `not_plain` for text opening with `/` or `!` (Claude's composer runs it as a command or a shell line: the message names the
  worker's terminal), `not_at_prompt` or `composer_holds` as the call arrives, and `moved` when the worker moved while the text was typed:
  Enter is not pressed, and the text waits in the composer. A composer for people calls this one.
- **Answering a waiting worker** (2.63): a worker blocked on a dialog is a `board.waiting` entry whose `ask` says what
  it asks (`permission`, `question`, `plan`) and whose `call` names the tool call; `/conversations/<id>/tool/<call>`
  reads what it asks as `ask` (2.64), one shape for every runtime, whose `t` is the wait's `ask`: a permission
  `{t: 'permission', tool, touches: {t: 'command' | 'path' | 'url' | 'pattern' | 'input', value}, description?}`
  (`input`: the whole input as JSON, for a tool whose input names none of the others), a question
  tool `{t: 'question', questions: [{header?, text, options: [{label, description?}], many, typed}]}` (`many`: it
  takes several answers; `typed`: it offers an answer of one's own), a plan `{t: 'plan', plan}` (its markdown). A
  renderer draws from it and never reads a runtime's own input fields. A question or plan whose input holds none has no
  `ask`: only its terminal can answer it. `POST /ask/answer {id, call, answer}`
  answers it by keys into its dialog, as its user would at its terminal, the answer an intent: `{t: 'allow'}`,
  `{t: 'deny', reason?}`, `{t: 'pick', answers: [{labels, other?}]}` (one per question, in the order asked, labels as
  the ask's options name them), `{t: 'approve', mode: 'auto' | 'manual'}`, `{t: 'revise', feedback}`. Typed text is
  one line with no control characters. Each key is chosen from the screen read again, and the key that sends is pressed
  only once the screen shows the answer and the worker still waits on `call`. Refused, with what was typed undone:
  `moved` (it no longer waits on that call), `not_shown` (its screen doesn't draw the dialog in full: widen its
  terminal), `no_option` (no option the answer names; the message lists those offered), `not_offered` (an answer its
  runtime can't give by keys, such as a reason with an opencode denial), `mismatch` (the screen doesn't come to show
  the answer). "Always allow" is left to the terminal. `POST /ask/trust {id}` trusts the folder on Claude's trust
  screen, refused `moved` unless the worker is blocked on it: its default is to exit, so a blind Enter quits the worker.
- **Which page the user is at**: a page names itself and its renderer on its board stream,
  `GET /board?viewer=<id>&renderer=<name>` (its own id, 8 to 64 letters, digits and dashes, new on every load), and
  calls `POST /viewer/active {viewer}` when it gains focus and as the user acts. The board's `viewers.active` is the
  viewer the user acted on last among those whose stream is open, and `viewers.last.<renderer>` the one of that
  renderer: one page, across every machine reading the tower, for what only one should do (play a sound, speak). The
  tower holds them in memory and never logs them. `tower.js` does all of it for a page, as `tower.viewer`.
- **Which worker a page has selected** (1.172): a page says it with `tower.select(id)`, its session id or `null` for
  none (`POST /viewer/selected {viewer, id}`; `tower.js` says it again whenever the board doesn't carry it, as after a
  tower restart). The board's `viewers.selected` maps each viewer to the worker it has selected, a viewer with none
  left out, and forgets a viewer when its board stream closes. The tower page says the worker its main pane is on, so
  the worker the user has selected there is `board.viewers.selected?.[board.viewers.last?.page]`: undefined when
  nothing is selected or no tower page is open, and with two open, the one the user acted on last. It is undefined
  too while no tower page has been acted on since the tower started (`last` comes from `viewer/active` alone, and
  after a restart only the page with focus says it): a consumer that wants an answer then can take the one entry of
  `viewers.selected` when it holds exactly one, which today is a tower page's, since no other renderer says a selection.
- **Reads**: `GET /board` (SSE: `{v, board}`, again on every change), `GET /board/changes` (SSE: `/board`'s first event, then `{v, served, change}` per change, a whole board again starting the chain over), `/renderers`, `/stats`, `/changes/<id>` (`?scope=all`, the default, `uncommitted` or a commit; once the worker's worktree is gone, the commits of the branch cut under its name, while git keeps it: 2.78),
  `/conversations/<id>` (each turn with Claude's `steps`: its words, its tool calls and the messages it sent), `/conversations/<id>/<conversation>` (one
  conversation, every turn) and `/conversations/<id>/tool/<call>` (one tool call: its input, its permission check, how
  it ended), `/archive/<project>`, `/collection/<project>/<collection>/<item>`, `/titles/collection/<project>/<collection>`
  and `/titles/shelf/<project>/<n>` (each file's title, its first line after the title and when it last changed, read from
  the files, to list and search them: 2.71), `/titles/shown/<id>` (the same of each file a worker showed) and
  `/thumbnail/<id>/<path>` (an image a worker showed as a PNG at most 480 px on its longer side, drawn once and cached:
  2.78; macOS only, elsewhere it answers `unavailable`: draw the type label, or read `/shown/<id><path>`), the bundled
  extensions' reads
  (`/reviews/history/<project>`, `/quota/reads`, and `/policies/runs/<project>?policy&limit`, a policy's runs, newest
  first, each with its worker as it is now), `/landing?project&branch` (what
  landing changed on a branch: each commit landed as an edited copy, with `git range-diff`), `/origins`, `/patterns` (what users found doing with the tower, one story each, from the checkout's `docs/patterns/`), `/extensions` (the extensions the tower runs, none yet, and its resources as braided orders them: layers, start and halt order, dependents, and the graph as Mermaid text; the chain around each verb or hook, each hook's answerers, and the verbs the core's composites call). `/stats?from&to&bucket&project` (epoch ms, `bucket` `hour` or `day`) answers `Stats`
  (its type in `/lib/stats.js`): a summary, a series per bucket and spend by hour of the day, for all and per project, each
  session's share of the window by its id (turns, spend, its longest turn and wait), the weekly budget, and the
  weekly limit as last read in the window (`weekly`), and the points of it used outside the tower in the window (`outside`: claude.ai, the desktop app, another machine, as the quota probe saw it climb while no session worked; the budget's `outside` is this week's, and what 1% buys leaves it out). `/archive/<project>` answers the floor's cards the board leaves out, the board's `Card` shape, so the
  workers of any past window are the board's cards and the archive's together.
- **Streams**: a session's screen, an interactive terminal, a shell (`screen/<id>`, `terminal/<id>`, `shell/<id>`),
  and the version of a file a read serves (`version/<read>`, such as `version/shown/<id>/<path>`), multiplexed on one
  connection, `GET /mux`. `tower.versions(read, fn)` hands `fn` `{t: 'version', modifiedAt}` as the watch begins and
  each time the file at that path changes, written in place or replaced by a rename, `modifiedAt` null while it is
  gone: draw the read again on each. The tower watches the file's folder only while someone listens (2.9).
- **Errors** are data: `{t: 'error', code, message}`. Branch on `code` (`invalid`, `not_found`, `refused`,
  `unavailable`, `not_at_prompt`…), never on `message`.

`GET /schema` serves every verb's input and reply, and the error, as JSON Schema, and every GET route as a read
(`reads`, keyed by name: its `path` with named params like `/screen/{id}`, its `kind`, `json`, `stream`, `page` or
`schema`, and its `query` as JSON Schema when it takes one), and every core verb's stages as `flows`
([Flows](extensions.md#extensions)): a renderer or a script in any
language learns the contract from the tower. `tower api` lists the verbs and the json reads, one line
each, and `tower api <name>` prints one's schema (a read's reply is typed in the module its route's line names). Every route is listed in the header of `src/tower/http.ts`.

The version is `major.minor`, the same on the board, `/schema` and `/tower.js`. An addition an older client reads past
moves the minor; a rename, a removal or a changed meaning moves the major, with a line in the release's notes saying
what to do. The tower makes a best effort to avoid majors.

**View state** (marks, a remembered tab, a viewer's preference) goes in `tower.store`: `tower.store.set(key, value)`,
`await tower.store.get(key)`. It lives in the viewer's browser under keys every page shares, the tower page
included, so the files you mark viewed in one renderer are viewed in the next; `tower.store.on((key) => …)` hears each
key the page sets, a page it relays included, and (API 2.32, a page outside a frame) each key another window of the viewer's sets. `tower.remember` and `tower.recall`
keep one value for the page alone.

**The viewer's appearance** is `tower.prefs`: the scheme, the text, heading and code faces (any face installed on the
viewer's computer, by name), the terminal's font size, motion, contrast, whether waits flash and text size. `tower.js` keeps
it in the viewer's browser, shared by every tab and every page of theirs, and puts it on your page's root before it
paints: `data-scheme`, `data-motion`, `data-contrast`, `data-waits` (since 1.168: `flash` when the viewer wants what waits
on them to flash, as the tower page's sidebar and skyline and Tower 3D's lamps do), the `--ui`, `--display` and
`--mono` stacks, and `--scale`, the root's font size as a factor of the browser's, which every rem size follows. A page that
links `/design.css` and draws with its variables follows it with no code. Read it with `tower.prefs.get()`, hear
changes with `tower.prefs.on(fn)`, change it with `tower.prefs.set({ mono: 'Fira Code' })`. A document you draw in a
frame without scripts takes it as `<html ${tower.prefs.attributes()}>`. A terminal takes its face and size from it with
`terminalFont` of `/lib/terminal.js`. Offer its settings with `prefSections` and `wirePrefs` of `/lib/settings.js`: a setting the tower adds
later reaches your popover with nothing to wire.

The settings sections of `/lib/settings.js` draw each choice as a `<tower-choice>`, which importing `/lib/settings.js`
defines for you. The choice carries the section's mark (`data-ring-choice`) and says the viewer's
choice in `valuechange`'s `detail.value`, which `wirePrefs` already listens for. Each item still carries the mark with
its own value (`data-ring-choice="once"`), so a click wiring written for the buttons the sections drew before reads a
press, but a choice made with the arrow keys fires no click: listen for `valuechange` to take keyboard choices. `choice`,
which drew one of those buttons, is deprecated until 3.0 in favour of `choiceHtml` of `/lib/elements.js`.

Which store, then: the **config** holds intent, the same in every browser (projects, the editor, the user's name); a
renderer's **`settings`** in the config hold that renderer's own art or behaviour (Tower 3D's cats); **`tower.prefs`**
holds how the viewer likes to read, across renderers; **`tower.store`** holds view state (marks, a remembered tab).

**Scripts and cron jobs are clients too.** Anything running as you may call every verb:

```sh
B=http://127.0.0.1:4317
curl -s -XPOST $B/spawn -H "origin: $B" -H 'content-type: application/json' \
  -d '{"project":"my-app","prompt":"Run the test suite and list the tests that fail."}'
curl -sN -m 2 $B/board | grep -m1 '^data:'      # the board, once: /board is a stream that never ends
```
