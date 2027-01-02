# The library's names

Every name of [the library](library.md), types included, with the module to import it from and what it is: the first
sentence of its JSDoc, which `tower types` writes into the declarations whole.

<!-- names: written by `npm run served:update` from the JSDoc of each name -->
| Name | Module | What it is |
|---|---|---|
| `Action` | `/lib/extension.js` | What an extension offers to do on a subject: one of its verbs with its call, or a command a renderer runs. |
| `actionId` | `/lib/layout.js` | The id an action is pinned, hidden and seen by (decision `region-overflow`): a command's `<cap>/<command>`, a verb's own qualified name. |
| `actionRegion` | `/lib/layout.js` | A region of what extensions add on `subject`, in the `wrap` form: the actions `of.holds` takes, in the layout's order (`drawnActions`), drawn as buttons (`addedButtonHtml`) and redrawn on each `update`: into the element the view marked to hold them (`data-holds="actions"`) when `el` has one, the rest of `el` being the view's own, else into `el`, which then holds nothing else. |
| `ActionRegionOf` | `/lib/layout.js` | What a region of actions reads as it draws: the board, its layout entry as the viewer has it, and what it holds. |
| `actionsHtml` | `/lib/view.js` | Actions on a subject as buttons. |
| `actionWords` | `/lib/layout.js` | An action in words: its own, as its fold gave them; else its verb's, as its provider's manifest says them, or its command's; its name when it has none. |
| `actsHtml` | `/lib/view.js` | The controls of the renderer holding a view, each its icon, else its label, a press on each read by its `data-act`. |
| `Added` | `/lib/extension.js` | A contribution as the board carries it: tagged with the capability that made it. |
| `ADDED` | `/lib/history.js` | An entry the renderer added, before the screen it stands for keeps anything. |
| `addedActions` | `/lib/layout.js` | What extensions offer on `subject`: their folds' actions, in fold order, then the commands offered on its kind. |
| `addedButtonHtml` | `/lib/layout.js` | One action as a button, `classes` among its classes (each after a space) and `more` among its attributes (each after a space): what its press runs is on it as `data-added`, `{ subject, action }`, with the key of the subject it runs on; its words are the board's (`actionWords`), a destructive one drawn `danger`. |
| `addedCommandOf` | `/lib/keys.js` | The command an extension's chord runs, `<cap>/<name>`, for a key press with `focus` where it is, by `keys`. |
| `AddedHue` | `/lib/extension.js` | A card's hue, with the capability that adds it. |
| `AddedLine` | `/lib/extension.js` | A line an extension adds to a subject, with the capability that adds it. |
| `AddedTidy` | `/lib/extension.js` | A tidy entry, with the capability that adds it. |
| `addedTidyOf` | `/lib/cards.js` | The tidy entries extensions contribute to a floor, in fold order: Tidy lists them after the core's, and Tidy all applies them. |
| `ago` | `/lib/words.js` | A time gone by: `42s`, `4m 05s`, `3h 07m`, `2d`. |
| `alertsBody` | `/lib/settings.js` | Browser notifications: the state in words, and the button that asks while the browser hasn't. |
| `alertsSection` | `/lib/settings.js` | Browser notifications, as a section of the popover (`alertsBody`). |
| `allFloorsRow` | `/lib/view.js` | The row standing for every floor, keyed empty, for a list that filters by floor. |
| `Answer` | `/lib/answer.js` | An answer, as `ask/answer` takes it. |
| `answerCss` | `/lib/answer.js` | The form's look, from the design's tokens, what a permission writes included (`writesCss`); a plan is drawn with `markdownCss`. |
| `AnswerForm` | `/lib/answer.js` | The form, running: `follow` it the worker and its entry of `board.waiting` on every board, whether the form shows or not; `focus` its start, as a viewer opens it; `state` is what it is on, `none` once nothing is left to answer here. |
| `answerIn` | `/lib/answer.js` | Runs the form in `root`, whose children are the form's alone. |
| `Answering` | `/lib/answer.js` | The form: on nothing (`followed` once it was told of a worker), or on a wait. |
| `AnswerIo` | `/lib/answer.js` | What the form needs of its renderer: the tower it reads calls from and answers through, and `terminal`, the worker's terminal as it is named where the viewer is ("its terminal"), said wherever only it can answer. |
| `answerKind` | `/lib/answer.js` | What the form answers for a worker, `undefined` when only its terminal does: Claude's sign-in, an ask that names no call, one whose call doesn't say what it asks, or a worker that waits on nothing. |
| `AnswerKind` | `/lib/answer.js` | What the form answers: Claude's trust screen, or the ask a wait carries. |
| `apiError` | `/lib/extension.js` | An error as the API answers it. |
| `ApiError` | `/lib/extension.js` | An error's shape, checked: its type is what the API answers, branch on `code`, show `message`. |
| `archivedCard` | `/lib/cards.js` | A worker by id in the archives held, those being read again among them. |
| `archivedWorker` | `/lib/cards.js` | The latest life of the worker `key` names (`workerKeyOf`) in the archives held. |
| `archiveKey` | `/lib/cards.js` | What a renderer holding a floor's archive watches: the archive moved when this did. |
| `ArchiveReads` | `/lib/cards.js` | The floors' archives a viewer reads, as held reads (`Reads` of `/lib/machine.js`): a slot per floor, named by its project, read at the floor's `archiveKey`. |
| `archivesMoved` | `/lib/cards.js` | The archives held whose floor's archive moved since they were read, wanted again as `board` stands. |
| `ArchiveSource` | `/lib/cards.js` | What a page reads past workers through: the floor's archive by project (`tower.archive`). |
| `archivesSettled` | `/lib/cards.js` | Whether every floor's archive that holds workers was read, or failed to be, as `board` stands. |
| `archiveWant` | `/lib/cards.js` | The read of a floor's archive as `board` stands. |
| `ask` | `/lib/chrome.js` | Asks `text` (a question, then what it means after a blank line, as the shared asks are written) with `verb` on the button that goes ahead; answers whether it was pressed. |
| `Ask` | `/lib/extension.js` | Something asking for the user, in the attention order beside the waits. |
| `AskCall` | `/lib/board.js` | A tool call as the ask about it, in one shape for every runtime, which its reader fills from the call's own input: a `permission` to run `tool`, with what it touches, what it `writes` when it edits or writes a file, and the runtime's own `description` of the call when it gives one; a `question` tool's questions; a `plan`'s markdown. |
| `asking` | `/lib/chrome.js` | Whether `ask` is waiting for an answer: keys stay with its dialog. |
| `AskOpens` | `/lib/extension.js` | Where going to an ask leads, when that is a view and not the ask's subject: a view by its id, and the core subject's key to open it on, the board with none. |
| `AskOption` | `/lib/board.js` | An option of a question: its label, and its description where it says more than the label. |
| `AskQuestion` | `/lib/board.js` | One question of a question ask: its `header`, its `text` and its options in the order asked; `many`: it takes several answers; `typed`: it offers an answer of one's own. |
| `asksYou` | `/lib/cards.js` | What a worker asks you, after its name: `asks you 3 questions`, `asks you to approve a plan`; `undefined` for a permission, which its tool says. |
| `askTransitions` | `/lib/cards.js` | The asks that began and the asks that ended between two boards, as `transitions` reads waits. |
| `attachHtml` | `/lib/view.js` | A field's attach button: it picks files (on a phone, its photos, its camera or its files) whose paths go in the field (`wireAttach`). |
| `Attended` | `/lib/cards.js` | What asks for you: a worker's wait, or an extension's ask (`board.asks`), a policy's slot offered among them. |
| `AttendEffect` | `/lib/attend.js` | `announce` a sentence to a polite live region; `notify` the viewer of what began, and `unnotify` once it is over or dismissed; `sound` a ring; `mark` the user's mark of keys dismissed (`marks/dismiss`); `see` the user's mark of a worker seen up to its turns (`marks/seen`); `keep` a field of the viewer's record; the reminder is the timer `remind`. |
| `AttendEvent` | `/lib/attend.js` | What moves attention: a board arriving or lost, the viewer's record or window changing, a wait dismissed, a worker looked at. |
| `attending` | `/lib/attend.js` | Attention before any board, the viewer looking at no worker, their window as `eye` says. |
| `Attending` | `/lib/attend.js` | The board the last transitions were read against (none until the first, which is silent: what waited when the renderer opened is not news), the keys the user dismissed (the board's `dismissed`, with those dismissed here that the board doesn't carry yet), their ring setting (as their `Viewer` record keeps it), whether the tower stopped answering, which only `lost` says: a board seen again while it is lost is the one it held, and what the viewer looks at: whether their window has their eye, and the worker their view is on (`at`, if any); `saw`, the key of the finished answer last marked seen here, so a board that doesn't carry the mark yet asks no other. |
| `attendNext` | `/lib/attend.js` | The state after `e`, and what it calls for beside it. |
| `AttendOut` | `/lib/attend.js` | What a step calls for beside the next state, which the step returns apart. |
| `Attention` | `/lib/board.js` | How loudly a worker asks for you, the one thing every renderer colours: the status word keeps the fact. |
| `ATTENTION_MEANS` | `/lib/cards.js` | What puts a worker in each attention, for a count's tooltip and a legend. |
| `ATTENTION_NAME` | `/lib/cards.js` | A worker's attention in a word, as a count of workers or a legend names it. |
| `attentionKeys` | `/lib/cards.js` | The keys a dismissal of what is on `board` takes: its waits', its finished workers', its asks', its stranded workers'. |
| `attentionOrder` | `/lib/cards.js` | Everything asking for you that a viewer heeds, in the order to go to them: the workers' waits, then the extensions' asks, the policies' offers among them. |
| `Author` | `/lib/brief.js` | Who a run is by: the user, the worker the brief is of, or another worker by its callsign. |
| `backFrom` | `/lib/history.js` | What Back does from `entry`: steps back to the entry before it while the renderer added this one (a sheet's entry among them, so the sheet closes), and leaves for the renderer's home on the entry it opened on. |
| `Badge` | `/lib/extension.js` | A word shown beside a subject: `href` a page it links to. |
| `badgeCss` | `/lib/view.js` | An extension's `.badge` beside a subject, toned by an attention class (`.ready`, `.needs`, …), and a row of a subject's `.badges`: in `panelsCss`, and alone for a view or an element that draws badges and no panel. |
| `badgeGlyphOf` | `/lib/layout.js` | The glyph a badge names, drawn with it in its ink; none when it names none. |
| `badgeHtml` | `/lib/layout.js` | A badge as html (`badgeHtmlWith`, no attributes of its own). |
| `badgeHtmlWith` | `/lib/layout.js` | A badge as html, with `attrs` among its attributes: a link when it has `href`, its glyph before its label when it names one, toned by its tone's class; `.badge` of `panelsCss` draws it. |
| `badgesHtml` | `/lib/view.js` | A subject's badges: a link when one has `href`. |
| `badgesOf` | `/lib/layout.js` | The badges extensions show beside `subject`: on a card, each exemption a launch contributor gave its worker, so no limit is lifted unseen; then what folds add, most severe first (`rankedBadges`). |
| `BadKey` | `/lib/board.js` | Why a key doesn't read, and what to write instead. |
| `bare` | `/lib/modules.js` | Whether a module specifier is bare: no relative or absolute path and no address, so only an import map resolves it. |
| `base` | `/lib/words.js` | A path's last part. |
| `base64Of` | `/lib/view.js` | A file's bytes, base64, as `upload` and `collection/create` take them. |
| `BLOCKED_TEXT` | `/lib/cards.js` | What a screen that blocks a worker asks of you. |
| `Board` | `/lib/board.js` | The whole system as one value: the floors with their workers, what waits on the user, and what each can be asked to do. |
| `BoardAsk` | `/lib/extension.js` | An ask as the board carries it: its `key` qualified by its capability, `<cap>:<key>`, and its actions tagged. |
| `BoardAskCall` | `/lib/board.js` | An ask as the board carries it on a wait (`Wait.asked`): a permission's `writes` said by its lines, every other part as the call's read gives it. |
| `BoardError` | `/lib/client.js` | Why a renderer has no live board: the tower can't build it, `config` until the user fixes the config, `internal` for a failure of its own; or `disconnected`, told by `/tower.js` (never by the tower) while the tower doesn't answer. |
| `boardErrorHtml` | `/lib/cards.js` | A board error as every renderer shows it over the last board it drew: its title, what it says and, while the tower is lost, since when that board stands. |
| `boardErrorTitle` | `/lib/cards.js` | What a renderer heads a board error with: the tower lost, or the board it can't build. |
| `boardFaces` | `/lib/brief.js` | Each author's avatar as the board says it: the user's figure; a worker's runtime mark and its lamp, the worker the brief is of by its card `c`, another by its callsign's current card (a shell without a lamp once the board holds none). |
| `BoardMail` | `/lib/board.js` | A message pending for the user: `id`, `m<n>`, and `m` its number; `at`, when it was written (epoch ms); `author`, its author's worker key (`w`, the user's or an extension's when none is a worker) and name; `text`, its first line, cut at `MAIL_PREVIEW` characters: `messaging/thread` reads the whole. |
| `BoardPane` | `/lib/keys.js` | A worker's tab with a place among the panes: `command`, what opens it; `name`, for the panes a hash's short form calls by one. |
| `boardSubject` | `/lib/board.js` | The board as a subject. |
| `Body` | `/lib/modules.js` | The text of a `<script>` or `<style>`: its tag, where the text starts, and where its end tag starts (the text's end when it has none). |
| `branchLine` | `/lib/cards.js` | The branch a worker works on, `⎇ tower/hugin-02`; `''` in a main checkout. |
| `Brief` | `/lib/brief.js` | A saved conversation with its last turns, oldest first, and the session that holds it; `earlier`, whether it holds turns before them (@since 1.133), read whole at `conversations/<id>/<conversation>`. |
| `briefCss` | `/lib/brief.js` | Scoped under `.brief-view`, the bar's parts (`briefWithHtml`, `briefUnansweredHtml`) under `.brief-bar`; reads the design's tokens from `/design.css`, `look.css` draws `.worker-face`, and `markdownCss` sets the words. |
| `briefHtml` | `/lib/brief.js` | The brief with every earlier session's conversations drawn, its fold open or closed. |
| `briefKey` | `/lib/brief.js` | What a worker's brief is read at: its status, when its runtime was last heard from, its conversations and what extensions add to them. |
| `BriefMarkdown` | `/lib/brief.js` | How a viewer reads prompts and answers: markdown rendered, or the text as written. |
| `briefMarkdownHtml` | `/lib/brief.js` | The ⋯ menu's choice of how words are drawn: rendered or raw. |
| `BriefMessages` | `/lib/brief.js` | A worker's messages, as the brief reads them: the activity read's messages and names, and the key of the worker the brief is of (`workerKeyOf`), which tells what it sent from what reached it. |
| `briefNewCss` | `/lib/brief.js` | The "N new" button's look: bottom centre of the box holding the scroller, 44 px tall on a coarse pointer. |
| `briefNewHtml` | `/lib/brief.js` | The "N new" button, hidden while `n` is 0: drawn over the bottom of the brief's scroller, in a positioned box around it; a press is `jump`. |
| `BriefShow` | `/lib/brief.js` | What a brief draws: everything, or only the messages to and from the worker. |
| `briefShowHtml` | `/lib/brief.js` | The bar's choice of what the brief draws: everything, or only its messages. |
| `briefTalk` | `/lib/brief.js` | What a brief's bar says of its messages, as `foldedBriefHtml` draws it: the participants, the most messages first (`participantsOf`, all of them whatever the viewer chose), and how many messages drawn wait on the worker, each a row with a `[data-waiting]` line, which the bar's jump reaches. |
| `briefUnansweredHtml` | `/lib/brief.js` | The bar's count of messages the worker hasn't answered, pressed to go to the next (`data-brief-unanswered`). |
| `BriefView` | `/lib/brief.js` | A brief: `said` sets markdown as html, safe in any element (`markdownHtml`); `promptBy` names the hirer whose prompt opened a conversation of the session the brief was read for; `open` holds the earlier sessions unfolded and `expanded` the long words shown in full, by key; `markdown` the viewer's choice, rendered unless given; `working` whether the worker works on the brief's latest prompt now (the worker's status), drawn as what it does now. |
| `briefWithHtml` | `/lib/brief.js` | The participants of a brief's messages, each a button that draws only the messages with it (`data-brief-with`), pressed while it does; past the first four, "N more" shows the rest (`data-brief-with-more`, `all`). |
| `brokenExtensions` | `/lib/extensions-panel.js` | The extensions that should run and don't: refused or failed. |
| `bundleGraph` | `/lib/modules.js` | A page's module scripts bundled as one graph, so that a module two of them import runs once, as it does in the browser. |
| `Bus` | `/lib/view.js` | The viewer subjects a renderer page holds (decision `ui-model`): what its views drew that the board never carries, a brief's prompts and answers, a document's sections, each published under the subject it is of. |
| `busOf` | `/lib/layout.js` | A renderer page's one bus: a map of keys to subjects, and listeners. |
| `byMonth` | `/lib/view.js` | The rows cut where the month changes, in their order: a list sorted by date groups by month. |
| `Call` | `/lib/extension.js` | A request as the board offers it: the verb and every field the board knows; the renderer adds the user's. |
| `CallCtx` | `/lib/extension.js` | What a verb's or read's handler gets: the ctx, whose calls carry the handler's caller with its verb in `within`. |
| `callOf` | `/lib/board.js` | The call of a verb a card, conversation or floor offers right now, none while it isn't offered. |
| `can` | `/lib/board.js` | Whether a card, conversation or floor offers a verb right now: the board decides, renderers only draw. |
| `CAPABILITIES` | `/lib/capabilities.js` | What the tower can do, each in a sentence, with the command or verb that does it. |
| `Capability` | `/lib/capabilities.js` | One thing the tower can do: `text` says it, `command` or `verb` does it. |
| `Card` | `/lib/board.js` | A worker as the board shows it: who it is, what it does now, and what can be done to it (`actions`). |
| `CardShown` | `/lib/board.js` | A thing a worker showed, with when (`at`, epoch ms) and the session that showed it. |
| `cardsOf` | `/lib/board.js` | Every worker the board holds, floor by floor. |
| `cardSubject` | `/lib/board.js` | A worker's card. |
| `carriedLine` | `/lib/cards.js` | How work landed as copies, summed over the repos that carry it: `3 on origin/main, 1 edited when it landed`. |
| `Change` | `/lib/board.js` | What moved in one value: replaced whole (`{ to }`, as a key or an item that is new is), an object's `keys` changed or `gone`, or a list's `items` changed by id, with the new `order` of ids when they moved. |
| `changedBoard` | `/lib/board.js` | `board` with `c` applied, sharing every part `c` doesn't name. |
| `changedFiles` | `/lib/changes.js` | Every changed file of `repos`, each with its repo. |
| `CHANGES_POLL_MS` | `/lib/changes.js` | A worker's Changes are read again every `CHANGES_POLL_MS` while followed: Claude edits through scripts as often as through its edit tools. |
| `changesBody` | `/lib/settings.js` | Whether Changes draws its file tree beside the diffs, the same choice as the Files button in its head. |
| `ChangesEvent` | `/lib/changes.js` | `follow` names the worker whose Changes or Reviews are open, or none, on every draw. |
| `changesFailure` | `/lib/changes.js` | Why a worker's Changes couldn't be read, while none is held under the scope it compares. |
| `changesHandlers` | `/lib/changes.js` | The machine of a viewer's Changes, for `loop` of `/lib/machine.js`: a renderer runs it with its executors and `timers()`. |
| `changesOf` | `/lib/changes.js` | A worker's Changes as last read under the scope it compares now. |
| `changesPath` | `/lib/changes.js` | The read of a worker's Changes under a scope. |
| `ChangesRead` | `/lib/changes.js` | A worker's Changes as last read, at `at` (ms), with the viewer's marks. |
| `ChangesScope` | `/lib/changes.js` | What the Changes compare, the `scope` of `changes/<id>`: everything since the base, what isn't committed, or a commit's hash, that commit's own changes. |
| `changesSection` | `/lib/settings.js` | Changes' file tree, as a section of the popover (`changesBody`). |
| `checkedSetting` | `/lib/settings.js` | What a field's text does to `setting`, checked by its property in the whole settings schema, so the form takes only what the config's parse takes. |
| `CheckedSetting` | `/lib/settings.js` | What a field's text does to its setting: sets it to a value, takes it out of the config, or is refused, saying why. |
| `checkoutDirs` | `/lib/files.js` | The dirs of a checkout of a project, one per project dir: its main checkouts, or the worktree `checkout` of each. |
| `CheckoutFile` | `/lib/board.js` | A file in a worker's checkout, as a renderer holds it: its repo (named as an anchor names it, `repoName` of `/lib/files.js`), its path in the repo, its absolute path where it has one (`file`, for Finder and the editor), where its content is read (`text`, a read path), its media type, and where in it to show first, a link's `#fragment`. |
| `checkoutLanded` | `/lib/board.js` | Whether a checkout's work has landed, so nothing more comes of it there: a worktree's when no worktree of that name is in use or holds work, and every branch cut under the name is absorbed into its base; `main`'s when no worker runs there and every main checkout was read, clean and level with its upstream. |
| `checkoutsOn` | `/lib/board.js` | What a floor of the board reads its checkouts' states from. |
| `CheckoutsRead` | `/lib/board.js` | What a checkout's state is read from: a floor's worktrees and kept branches, and its main checkouts once every dir is read. |
| `checkoutState` | `/lib/board.js` | A checkout's `CheckoutState`, by what git reads of its floor (every checkout is live until every dir is read). |
| `CheckoutState` | `/lib/board.js` | Where a checkout's work stands. |
| `CheckoutTip` | `/lib/board.js` | Where a checkout stands in one repo: its branch, its commits and what they leave unpushed. |
| `choice` | `/lib/settings.js` | One choice of a segmented control: `attr` its data attribute, its value `value`; its look is `settingsCss`' `.seg`. |
| `Choice` | `/lib/elements.js` | What a `<tower-choice>` draws: its options, the value chosen, its accessible name, and `attrs`, more attributes of the page's own (a `data-` mark its wiring finds it by) written as given, already escaped. |
| `choiceHtml` | `/lib/elements.js` | A `<tower-choice>`: one value among a few, the value kept by its `valuechange` written back as `value`. |
| `ChoiceOption` | `/lib/elements.js` | An option of a `<tower-choice>`: its value, its words, a mark drawn before them (`icon`, an svg's html), its tip, and `data`, each key written on its item as a `data-<key>` attribute for a page whose wiring reads a pressed item. |
| `chooseSnooze` | `/lib/view.js` | Opens `menu` under `anchor` with what it offers on the worker `id` of `board` at `now` (`snoozeItems`), and resolves to the value chosen, `undefined` once it closes with none. |
| `chordLabel` | `/lib/keys.js` | A chord as a Mac names it: `⌥↓`, `⌘B`, `Esc`. |
| `claimDrawnLinks` | `/lib/view.js` | Draws the links in `root`, a document a worker showed or a shelf keeps, that extensions claim, as Messages draws a message's: named as the extension names them, their first badge after them. |
| `clearCopyStatus` | `/lib/view.js` | Clears the inline clipboard result when its control changes context. |
| `clientOf` | `/lib/client.js` | The extension client at `url`, or `without` when the tower serves no such file: another extension may provide the capability, and `/x/<cap>/` then serves its folder, which may hold no such file. |
| `CLIPPED_LINES` | `/lib/diff.js` | The lines of what a permission writes shown until it is opened whole. |
| `clockAt` | `/lib/words.js` | A moment on the wall clock: `22:00` today, `Sun 22:00` another day. |
| `closableNoticer` | `/lib/chrome.js` | Turns `stack` into one that holds notices the reader closes: each ends in a × that closes it and calls `closed`, while its action's button leaves it standing, as a notice's does. |
| `closedIn` | `/lib/spawn.js` | The event a shell's owner dispatches once the shell closed, however it closed: with the prompt it held. |
| `closeHtml` | `/lib/view.js` | The close of a view in the main pane, back to the skyline, with the chords of the keymap's `home`: `data-home`. |
| `closeOnBackdrop` | `/lib/chrome.js` | A press that begins and ends on `dialog`'s backdrop closes it. |
| `closePopoversOnFramePress` | `/lib/chrome.js` | Closes `win`'s open popovers on a press inside one of its frames, as light dismiss does on a press anywhere else: a press in a frame never reaches the page, but focus moving into the frame blurs the window, even in WebKit, which runs no listener in a frame that can't run scripts. |
| `closingSheet` | `/lib/history.js` | What closing the sheet open over `entry` does: steps back off the sheet's own entry, or, where the sheet's entry isn't the renderer's own, writes it without the sheet. |
| `collectionTrayHtml` | `/lib/view.js` | A collection unfolded: its label with `actions` (a renderer's own buttons, such as a new draft), what it is for, and a row per item, newest first. |
| `Combobox` | `/lib/elements.js` | What a `<tower-combobox>` draws: its options, the value chosen (none when absent) and its words. |
| `comboboxHtml` | `/lib/elements.js` | A `<tower-combobox>`: a text box filtering `options` to choose one, the value kept by its `valuechange` written back as `value`. |
| `ComboboxOption` | `/lib/elements.js` | An option of a `<tower-combobox>`: one to choose, a named group of them, or a line between them. |
| `CommandKit` | `/lib/view.js` | What a renderer lends a command as `ctx.kit`. |
| `CommandLimits` | `/lib/board.js` | One `argv` command's account limits, an entry of `board.limits`. |
| `commandName` | `/lib/words.js` | A command line with its program by name alone: `/opt/x/bin/node server.js` → `node server.js`. |
| `commandOf` | `/lib/keys.js` | The command a key press runs with `focus` where it is, by `keys` (`board.keys`). |
| `COMMANDS` | `/lib/keys.js` | Every command a key can run, with its words and its default chords. |
| `componentsLayer` | `/lib/view.js` | The CSS of shared components a view or a renderer draws (`panelsCss`, `itemsCss`, `markdownCss`), in the design's cascade layer with the rest of them: under the renderer's own sheet, which may restyle them, and under the view's own rules. |
| `composerSubject` | `/lib/board.js` | A composer as a renderer draws it, a viewer subject, never on the board: the draft it writes (`draft`), and `to`, the key of what it writes to (a worker's card, a thread, a direct conversation, a floor for a new worker), its parent. |
| `composerTools` | `/lib/view.js` | Mounts the `composer.tools` region in `composer`, on its `draft`, writing to the subject keyed `to`, through `kit`'s `region`. |
| `Config` | `/lib/extension.js` | The whole system's configuration. |
| `ContextChange` | `/lib/board.js` | The percent of its context window a session used from `at` (epoch ms), as its runtime last measured it. |
| `contrastOf` | `/lib/design.js` | The WCAG contrast ratio of two `#rrggbb` colours, 1 to 21. |
| `contributionRegions` | `/lib/view.js` | Create one contributions fill per renderer. |
| `contributionsCss` | `/lib/view.js` | The rules for a contributions fill and its overflow menu. |
| `ContributionsDeps` | `/lib/view.js` | What the renderer supplies to draw and run contributions. |
| `conversationSubject` | `/lib/board.js` | One of a card's conversations, handed with the card it is on and its floor. |
| `copyLabel` | `/lib/view.js` | The qualifier for a document outside the hub. |
| `copyTelling` | `/lib/view.js` | Puts `text` on the clipboard and toasts the outcome: `Copied <what>`, or why it wasn't. |
| `copyText` | `/lib/view.js` | Puts `text` on the clipboard, settling when it is there and rejecting with what to do when the browser refuses. |
| `copyWithStatus` | `/lib/view.js` | Copies text and briefly reports the result in an inline live region. |
| `crewFoldsOf` | `/lib/board.js` | `crewFold` for every worker of `cards`, indexed once. |
| `crewsOf` | `/lib/board.js` | Everyone under any worker of `cards` (`crewOf`), each worker's hires indexed once. |
| `crewTreeIn` | `/lib/board.js` | A floor's crews as a renderer lists them: each worker on duty that reports to nobody on duty, however high, heads one, the heads in the viewer's `order` of worker keys (`workerKeyOf`, kept as `Viewer.crewsOrder`), those it doesn't name after, by first start; everyone under a head follows at its depth, on duty or not, by first start. |
| `cronFields` | `/lib/time.js` | A cron's fields, or why the tower can't say it in words. |
| `cronProblem` | `/lib/time.js` | Why a cron isn't one the tower can say in words, or nothing when it is. |
| `current` | `/lib/cards.js` | The conversation a resume continues: the latest one Claude saved. |
| `cutLine` | `/lib/spawn.js` | A cut's worktree in words, as a spawn's reply tells it. |
| `cutWhole` | `/lib/cards.js` | `text` cut to at most `max` characters on a whole word, ending in "…" when it was cut. |
| `DaemonVerb` | `/lib/cards.js` | A verb that needs a daemon running (`whyNot` says why it can't run now). |
| `dateInName` | `/lib/view.js` | A date written in a file's name (`2026-12-04-notes.md`), as local midnight: what a dated log was written for. |
| `dayHeading` | `/lib/words.js` | A moment's day as a heading says it: `Today`, `Yesterday`, else its weekday and date. |
| `dayKey` | `/lib/words.js` | A moment's local day as a key: two moments of one day share it. |
| `dayLabel` | `/lib/stats.js` | A day as a column names it, the weekday and the day of the month: `Sat 26`. |
| `dayTitle` | `/lib/stats.js` | A day as a title names it: `Sat, Dec 26`. |
| `declaredLayout` | `/lib/layout.js` | The layout a renderer declares, `declared` (its `renderer.json`'s), over what started extensions say of it: at the bottom, each view and command hidden in the regions it opts out of (`optsOut`, @since 2.84), then the defaults they give the regions they declare. |
| `DEFAULT_KEYS` | `/lib/keys.js` | Every command at its default chords. |
| `defaultLimits` | `/lib/board.js` | The default command's limits: the only ones in single-command mode. |
| `defaultWhere` | `/lib/spawn.js` | Where a worker starts unless told: its own worktree when the floor cuts by default and can cut now, else the hub. |
| `deletable` | `/lib/view.js` | Whether the user may delete an item through `collection/delete`: the tower refuses an item an extension contributes, and an owned collection's items are deleted only through their owner. |
| `deleteAsk` | `/lib/view.js` | What a renderer asks before deleting an item: deleting is the user's, and a deleted item is gone for good. |
| `designCss` | `/lib/design.js` | The stylesheet every tower page links first: the order of its cascade layers, the faces, and in the design's layer every token as a `--` variable and the shared components. |
| `detailsOf` | `/lib/cards.js` | What a worker's header keeps out of sight until asked, as label and value: only what is known. |
| `dialogLabel` | `/lib/layout.js` | The title of a region over the page (`board.dialog`) holding `view` on `subject`: the view's label, and on a worker its callsign after it, so a dialog about one worker names it ("Export HYPATIA-08"). |
| `DiffFile` | `/lib/changes.js` | A changed file of a repo, as git's diff has it. |
| `DiffLayout` | `/lib/changes.js` | How the Changes panel draws a file's diff: one column of lines, or the old side and the new side by side. |
| `DiffLine` | `/lib/diff.js` | A line of a diff: the same in both texts, or in one alone. |
| `directSubject` | `/lib/board.js` | The user's direct conversation with a worker by its stable key. |
| `discardAsk` | `/lib/cards.js` | What a discard asks before it runs: what it throws away, and that its tips are noted. |
| `discardedLine` | `/lib/cards.js` | What was discarded and where its last commits were recorded. |
| `DISMISS_ASK_TITLE` | `/lib/cards.js` | The tip of an ask's dismiss. |
| `DISMISS_OFFER_TITLE` | `/lib/cards.js` | The tip of an offer's dismiss. |
| `DISMISS_TITLE` | `/lib/cards.js` | The tip of a wait's dismiss. |
| `DISMISSED_KEY` | `/lib/viewer.js` | Where `tower.store` kept the waits a viewer dismissed, unread since 2.194: the board's `dismissed` holds them. |
| `dismissedOn` | `/lib/cards.js` | What is out of the user's way as `Heed` takes it: what they dismissed (`board.dismissed`) and what a snooze holds back (`snoozedKeys`, @since 2.195). |
| `dismissing` | `/lib/cards.js` | The dismissed keys to store once `key` (a wait's or an ask's) is dismissed too: those that are over drop out. |
| `displayed` | `/lib/layout.js` | Where display puts `subject` (§9 of the UI model): up its chain, itself first, to the nearest level whose main view hosts the level below as a tab, else `subject` itself when a main view is on it, else the nearest level up its chain with a main view that `shows` the level below; that view mounted on that level, the tab opened, on the subject it shows when it hosts it (`shows`). |
| `DisplayOpts` | `/lib/view.js` | How `display` shows a subject: by `view` when given; `options`, handed to that view where a region over the page opens it (`board.dialog`), as it mounts or, when it is open already, to its `options` (`tower/settings` opens at `{ tab }`). |
| `distinctNames` | `/lib/words.js` | Each of `paths`, in order, named by its last part, or, while another of them has the same last part, by as many of its last parts as tell the two apart: `index.html` and `notes.md` stay as they are, two `index.html` become `hazy-river/index.html` and `curly-wren/index.html`. |
| `DocColumn` | `/lib/viewer.js` | Where a document's column sits within its frame. |
| `DocSide` | `/lib/viewer.js` | The side of a document drawn by sections that its contents or its gutter sits on. |
| `documentCss` | `/lib/design.js` | A rendered markdown document in a frame of its own (a shelf's file, a brief): the page links `/design.css` too. |
| `documentHtml` | `/lib/markdown.js` | A markdown file served at `url` as html for a frame without scripts: raw HTML kept as written, markdown links `safeHref`, relative images read beside it. |
| `DocumentLink` | `/lib/view.js` | A document named in prose, its copy and the size of its discussion. |
| `documentsBody` | `/lib/settings.js` | The sides a document drawn by sections keeps its contents and its gutter on, each a choice marked `data-doc-contents-side` or `data-doc-gutter-side`. |
| `documentSubject` | `/lib/board.js` | A document across checkouts, by its discussion home. |
| `domId` | `/lib/morph.js` | An element's id, by which the morph finds it again: `<place>:<key>`. |
| `Draft` | `/lib/board.js` | A draft a composer writes, by where it is kept: `kept`, in `tower.store` under `key`, which outlives its composer, its value the draft's text or an object holding it as `text`; `open`, only while its composer is open, `key` naming it among open composers alone. |
| `drawCount` | `/lib/view.js` | Draws a region's ranked items in the `count` form: the pinned and the first `k` of the rest, in rank, and the others counted. |
| `drawerHtml` | `/lib/elements.js` | A `<tower-drawer>` titled `label`, coming from `side`; fill its `body` once it is in the page. |
| `DrawerSide` | `/lib/elements.js` | The edge a `<tower-drawer>` comes from. |
| `drawnActions` | `/lib/layout.js` | What a region draws of `actions` under its layout `entry`, ranked (`rankedActions`): less those it hides, its pins first, and in the menu only (`LayoutEntry.onScreen`), its pins alone. |
| `drawnEntry` | `/lib/layout.js` | The entry a region is drawn by: in the menu only, its `lines` and `actions` budgets are 0, so of those only what is pinned is drawn, in any form. |
| `drawnHue` | `/lib/view.js` | A hue as the document's theme draws it now, `#rrggbb`: fitted to every surface a worker's card sits on at the contrast a mark that isn't text needs. |
| `drawnHueText` | `/lib/view.js` | A hue as text in the document's theme now, `#rrggbb`: fitted to every surface a worker's card sits on at the contrast text needs, so a worker's title in its colour reads in every theme and scheme. |
| `drawnTitle` | `/lib/cards.js` | A head's title as every surface draws it: cut at `titleChars` on a whole word, ending in "…", whether it was set or derived. |
| `drawPanel` | `/lib/view.js` | Puts `html` in `el` when it differs from what `el` shows, then sets each text box to the renderer's text for it: the box that had focus keeps it, and its caret, and a control that had focus keeps it (`keepingFocus`). |
| `duration` | `/lib/stats.js` | A duration in seconds, in the unit that reads best. |
| `dutyOrderIn` | `/lib/board.js` | Workers on duty in the order every renderer steps through them: the top floor first, each floor's crews in the viewer's `order` (`crewTreeIn`). |
| `EditedRow` | `/lib/cards.js` | A worktree or kept branch whose work landed as copies, some edited: what it is, how it landed, the `landing` read that shows what landing changed, and the call that removes it. |
| `editedRowAction` | `/lib/cards.js` | The removal verb and checkout name for a single edited landing. |
| `editedRows` | `/lib/cards.js` | A floor's worktrees and kept branches whose work landed edited, each with what removes it. |
| `entity` | `/lib/modules.js` | An attribute's value as the browser reads it: the common named references and every numeric one decoded. |
| `Entry` | `/lib/palette.js` | One line of the palette. |
| `entryOf` | `/lib/history.js` | The tower's record in a history entry's `state`, undefined in an entry nothing has marked yet. |
| `esc` | `/lib/words.js` | Text escaped for html, in an element or a quoted attribute. |
| `Executors` | `/lib/machine.js` | One executor per effect type but `state`, which the loop applies. |
| `exemptionsOf` | `/lib/layout.js` | A card's exemptions as badges: drawn with its identity and never tucked, so no lifted limit goes unseen. |
| `expandedSaid` | `/lib/brief.js` | The long words others said to the worker shown in full in a drawn brief, by key: those the viewer showed all of. |
| `EXTENSION_ATTENTION` | `/lib/cards.js` | An extension's state coloured by how much it asks of you: one that should run and doesn't is broken. |
| `extensionAnchor` | `/lib/extensions-panel.js` | The id of an extension's entry in the full panel. |
| `extensionLine` | `/lib/cards.js` | An extension in a short line: `Pulse 1.0 · running`, its errors counted. |
| `extensionProblemsCss` | `/lib/view.js` | An extension's `.extension-problems`, as `extensionProblemsHtml` draws them: each problem toned by its level with its fix under it, its notes folded under a muted `<summary>`. |
| `extensionProblemsHtml` | `/lib/extensions-panel.js` | An extension's problems in full, each with its fix: errors and warnings in a list, then its notes folded under them, opened by a press on how many there are, and how many the board left out. |
| `extensionsAttention` | `/lib/extensions-panel.js` | The loudest attention of the extensions, for a lamp that stands for all of them. |
| `extensionsInOrder` | `/lib/extensions-panel.js` | The extensions in the order the panel lists them: broken first, then restarting or not started, the rest as the board has them. |
| `extensionsListHtml` | `/lib/extensions-panel.js` | The short list: each extension in a line, its problems under it without their fixes, each row a button to its entry, its id `domId('ext', id)`. |
| `extensionsPanelHtml` | `/lib/extensions-panel.js` | The full panel: every extension, broken first. |
| `extensionsSummary` | `/lib/extensions-panel.js` | The extensions in a few words: `7 extensions`, or how many of them are broken. |
| `extensionTitle` | `/lib/cards.js` | An extension in full: who it is, what it provides, where it is off, and every problem. |
| `extraUsageAmounts` | `/lib/cards.js` | Extra usage spent of its monthly limit: `$12 of $1,000`. |
| `extraUsageLine` | `/lib/cards.js` | Extra usage in a line: `extra usage · $12 of $1,000 this month`, or that its limit is spent. |
| `faceInstalled` | `/lib/settings.js` | Whether a face is installed (or loaded by the page): text set in it measures otherwise than in each generic face alone. |
| `failedHtml` | `/lib/view.js` | A read that failed, in place of what it would have drawn: what couldn't be read and why, and the control that reads it again (`again`, its data attribute). |
| `failRead` | `/lib/machine.js` | The read `n` of `slot` failed: what was held before stays, and a later read's slot is left alone. |
| `failureAt` | `/lib/machine.js` | Why a slot's read failed, while it holds nothing read at `key`. |
| `failureOf` | `/lib/machine.js` | Why a slot's read failed, while it holds nothing. |
| `fenceText` | `/lib/markdown.js` | The code of the fence a `data-copy-code` button sits in, as written. |
| `Field` | `/lib/board.js` | One field of one subject: the capability that contributed it, its member's name and schema, its label (the schema's `title`, else its name) and its value, with who wrote it and when when its contributor recorded that. |
| `fieldColumn` | `/lib/board.js` | A field's column, its label qualified by its capability: `Priority · triage`. |
| `FIELDS_MARK` | `/lib/board.js` | The keyword that marks a fold's `x` property as a map of fields by subject key. |
| `fieldsAt` | `/lib/board.js` | The fields of one subject, as `fieldsOf` reads them, its key read in any spelling `subjectKey` takes: a map holds each key as its subject's key is written (`keyOf`). |
| `FieldSchema` | `/lib/board.js` | A JSON Schema as `/schema` serves a shape. |
| `fieldsOf` | `/lib/board.js` | Every field the board holds, by the shapes `/schema` serves (`shapes`, or each capability's from `/schema/shapes/<cap>`): one per member of each entry of every marked map, in the shapes' order then the map's. |
| `fileButtonsHtml` | `/lib/view.js` | Quiet buttons that show a file or folder in Finder and open it in the user's editor, at `line` when given. |
| `fileCall` | `/lib/view.js` | The call a click on a `data-reveal` or `data-edit` element makes: none when the click was elsewhere. |
| `fileKey` | `/lib/changes.js` | A changed file's key: its repo's directory and its path. |
| `fileSpansHtml` | `/lib/view.js` | `fileButtonsHtml` for a place inside another button, such as a tab, where a button may not sit: the same controls as spans. |
| `fileSubject` | `/lib/board.js` | A file of a worker's checkout, handed with its card and floor: a viewer subject, never on the board. |
| `fill` | `/lib/layout.js` | How many of `widths` (rank order) a region draws in place in `room`, the menu control taking `menu` when any is left out: fewer than `was` as soon as they don't fit; more than `was` only with `margin` to spare, so a region at the edge doesn't flicker. |
| `fillOf` | `/lib/cards.js` | A meter uses ink through `hot` and the broken colour above it. |
| `findCard` | `/lib/board.js` | The worker whose session is `id`, where the board holds it. |
| `finishedTransitions` | `/lib/cards.js` | The finished workers that began and those that ended between two boards, as `transitions` reads waits. |
| `FinishedWait` | `/lib/board.js` | A finished worker's entry of `Board.finished`: a `done` wait, and the turns of it the user hasn't seen. |
| `FIT_MARGIN` | `/lib/view.js` | The px a region must have to spare before it draws one more item in place, so a region at its edge doesn't flicker. |
| `fitColour` | `/lib/design.js` | `hex` as drawn on `surface` so it reaches `min` contrast: its hue kept, its OKLCH lightness moved away from the surface (darker on light paper, lighter on dark) one step at a time, its chroma eased as it moves so it stays in gamut. |
| `Floor` | `/lib/board.js` | A project as a floor: its config, shelf included, its sessions' cards, its collections, and the tower's worktrees and kept branches in its repos. |
| `FloorBranch` | `/lib/board.js` | A branch kept with no worktree, as its floor lists it. |
| `FloorCollection` | `/lib/board.js` | One of a floor's collections, every project's and its own, with the files it holds in id order. |
| `FloorItem` | `/lib/board.js` | An item of a floor's collection, as the board lists it. |
| `floorPickCss` | `/lib/view.js` | The row's look, from the design's tokens: a full-width control, the floor's colour beside its name. |
| `floorPickHtml` | `/lib/view.js` | The row naming the floor chosen, `none` said while none is ("All floors" for a filter, "Pick a floor" for a choice still to make). |
| `floorRows` | `/lib/view.js` | Floors as rows of the list: the ones with workers on duty first, each saying how many, every run in the board's order. |
| `FloorSet` | `/lib/settings.js` | A floor that sets a key of its own, over the system's: what it sets, and where in the config. |
| `floorSets` | `/lib/settings.js` | The keys each floor of `config` sets of its own for extension `id`, over the system's, by key. |
| `floorSettingsOf` | `/lib/board.js` | The settings of the extension providing `cap` on one floor: its own where it sets any, else the system's. |
| `floorSheet` | `/lib/view.js` | The sheet floors are picked in: a `<tower-drawer>` appended to `host` (the renderer has defined it, importing `/lib-ui/drawer.js`), holding a search box over the floors' rows (`mountItemList`). |
| `floorSubject` | `/lib/board.js` | A floor as a subject. |
| `FloorWorktree` | `/lib/board.js` | A worktree of a floor: its repos as git read them, who works in it, and what can be done to it. |
| `FOLD_LINES` | `/lib/brief.js` | Words past this many rendered lines fold to their start until the viewer shows them all (`measureFolds`), drawn this many lines high. |
| `FoldCtx` | `/lib/extension.js` | What a fold gets beside its subject: `board`, the core's, frozen; `settings`, the floor's (the system's for the board's and a subject on no floor); `own`, its stores on the subject's floor, as `StartCtx.own` reads them: each stream's reduce state (a project stream's on that floor; system streams alone for the board), each collection's parsed items (none for the board), and on a card its facts over the worker's lineage. |
| `foldedBriefHtml` | `/lib/brief.js` | The brief with each earlier session folded closed drawn as its separator alone, its conversations only once opened: a long lineage would otherwise hold every earlier turn in the document, paid for on each draw and restyle. |
| `foldTrayHtml` | `/lib/view.js` | A tray's button that unfolds its part under the row. |
| `Follow` | `/lib/brief.js` | Where a viewer reads a drawn brief: following its end, which each draw and anything growing in it keeps in view, or reading above it, the end let go, counting the messages drawn since (prompts and every message an agent or a peer wrote, never tool calls). |
| `FollowEffect` | `/lib/brief.js` | What following calls for. |
| `FollowEvent` | `/lib/brief.js` | What moves a brief's following of its end. |
| `followExecutors` | `/lib/brief.js` | What a brief's machine calls for, done on `scroller` and its "N new" button `pill` (`briefNewHtml`). |
| `followHandlers` | `/lib/brief.js` | The machine of a brief's following of its end, for `loop` of `/lib/machine.js`. |
| `FOLLOWING` | `/lib/brief.js` | A brief not drawn yet: it follows its end once drawn. |
| `Found` | `/lib/view.js` | Where a marked passage's words are in the frame now: `times`, how many times they are drawn (0 when they are gone), and, where the view reads source lines, the first line of each; the one lit is the one whose first line is the passage's own, else the first. |
| `frameCommandOf` | `/lib/keys.js` | The command a key pressed in a framed page runs: a global one alone, so no frame starts a session or types into a terminal. |
| `frameLook` | `/lib/design.js` | The frame look of the page `tower` serves. |
| `FrameLook` | `/lib/design.js` | How a document drawn in a frame looks like the page around it: `root`, its root element's attributes (the viewer's appearance, `tower.prefs.attributes`), and `links`, the stylesheets it links: the design's tokens, then the renderer's themes as this screen draws them (`tower.theme`), its choice of theme included. |
| `FromPage` | `/lib/client.js` | What a page framed by the tower posts to it. |
| `gapBeside` | `/lib/view.js` | The gap `el` brings to the row it is drawn in: that of the nearest box holding it, past `display: contents` slots. |
| `GIST_ICON` | `/lib/view.js` | The icon a gist's kind draws before its words, for `GIST_MARK`'s text marks (`/lib/cards.js`). |
| `GIST_MARK` | `/lib/cards.js` | The mark before a gist, by its kind. |
| `gistLine` | `/lib/cards.js` | The gist as plain text. |
| `gistLineHtml` | `/lib/cards.js` | The escaped gist as HTML, with a muted prefix on a prompt shown outside a working turn. |
| `gistOf` | `/lib/cards.js` | A worker in one line, what matters most of it now (`Gist`); none while there is nothing to say. |
| `gistRepeatsHead` | `/lib/cards.js` | Whether a card's gist only repeats its head: the gist is its prompt, and the head that prompt's opening line, so the card leaves the gist out. |
| `Glyph` | `/lib/layout.js` | A command's glyph: one of the core's icons by name (`ICON` of `/lib/view.js`), or an SVG its extension serves at `href`. |
| `glyphHtml` | `/lib/layout.js` | A glyph as html: a core icon inline, an extension's SVG as a mask in the ink around it (`.glyph` of `/design.css`). |
| `glyphOf` | `/lib/layout.js` | The glyph an action's command or verb names in its manifest, while its extension runs; none when it names none. |
| `goneBases` | `/lib/cards.js` | Per repo whose recorded base is gone on origin: what its absorbed check ran against instead. |
| `goneHome` | `/lib/board.js` | A worker gone home from a crew: off duty, and nobody under it on duty, so drawing it holds no one up. |
| `goneHomeLine` | `/lib/board.js` | How many of a crew went home, in words: `3 gone home`. |
| `Handlers` | `/lib/machine.js` | One handler per event type: a missing one is a type error. |
| `hashOf` | `/lib/layout.js` | The hash naming `location`, by its grammar: `#v/<cap>/<name>[/<key>[/<arg>…]][;<cap>/<name>[/<key>[/<shows>[/<arg>…]]]]`, every key and arg one encoded segment, so `;` never appears in one; a renderer framed, `#r/<name>[/<its own hash>]` (since 2.114). |
| `Head` | `/lib/cards.js` | A worker's head: `title`, what it is for; `from`, an extension's title contribution (`set`, by the capability `cap`, `by` who set it when known) or the opening line of its first prompt (`prompt`). |
| `headHueOf` | `/lib/cards.js` | A card's hue as its worker's head draws it (the page's worker head, which Tower 3D's desk mounts, and the phone's worker header): only when its extension asks for the head too (`head`), since an identity colour is for telling cards apart in a list; none otherwise, and the head is the theme's. |
| `HeadItem` | `/lib/layout.js` | An item of a head's fill order. |
| `headName` | `/lib/cards.js` | A worker's accessible name: its title then its callsign, or its callsign alone. |
| `headOf` | `/lib/cards.js` | A worker's head, its title set or else from its first prompt; none for a worker with neither, whose card is as before. |
| `headRanked` | `/lib/layout.js` | A head's fill order: the severe badges, the pinned actions, the other badges, the other actions. |
| `headSource` | `/lib/cards.js` | Where a head's title came from, in words, for its tip after the title: who set it (`nameOf` a worker's session, its callsign), or that it is its first prompt's. |
| `headTip` | `/lib/cards.js` | A head's tip: the whole title, then where it came from. |
| `Heed` | `/lib/cards.js` | What one viewer did about the waits on the board, keyed by `Wait.key`: `dismissed`, out of their way until the worker's next wait (the board's `dismissed`, the user's marks, so every renderer on every device agrees: `dismissedOn`), and `visited`, gone to in this round of `nextWait` (kept by each renderer). |
| `heededAsks` | `/lib/cards.js` | The asks of extensions a viewer hasn't dismissed, oldest first. |
| `heededWaits` | `/lib/cards.js` | The waits a viewer hasn't dismissed, in the board's order: a `done` wait only while the board holds it finished (`board.finished`), unseen. |
| `heldActions` | `/lib/cards.js` | The actions a region holding `holds` draws, as `landing` places them: a command where it holds commands, a verb where it holds verbs. |
| `heldButtonHtml` | `/lib/cards.js` | An inert button whose tip explains why a daemon verb is unavailable. |
| `heldHandlers` | `/lib/machine.js` | The machine of plain held reads: a renderer's loop runs it with an executor for each `ReadEffect`. |
| `heldIn` | `/lib/layout.js` | The element inside `el` a view marked to hold `what` (`data-holds`: `badges`, `lines`, `actions`, `tabs` or `views`), in the same view as `el`; none where it marked none, and a fill then draws in `el` itself. |
| `heldSubjectHome` | `/lib/board.js` | The subject a message written at `home` is about, when `home` is a subject home and `board` holds its subject (a checkout's review while git knows the checkout): what a message pending for the user opens wherever it is drawn. |
| `heldWhy` | `/lib/cards.js` | Why a lost connection or an unavailable daemon holds a verb back, or `undefined` when it can run. |
| `highlightCss` | `/lib/view.js` | The syntax colours of highlighted code under `scope`, a selector. |
| `highlightLines` | `/lib/view.js` | Lines of code in a fence language, as html with their syntax marked: one pass over them all. |
| `hireBlocked` | `/lib/spawn.js` | Why a hire using the floor's default cannot start in its own worktree, or `undefined` if it can proceed. |
| `hiresBy` | `/lib/board.js` | Each worker's hires by first start, `cards` indexed once: the lookup `hiresOf` makes per worker, linear over a floor's workers. |
| `hiring` | `/lib/spawn.js` | The new-worker form `make` runs in its shell, given `io`, with `hire` to lend commands: it opens the form on an editable prompt, on a floor or asking for one, and routes the starts it makes through `startedBehind`, each said to its `started`, so the renderer stays where it is. |
| `HistoryEntry` | `/lib/history.js` | One entry as the tower keeps it. |
| `HistoryWindow` | `/lib/history.js` | The window parts a place stands on: `globalThis` in a page, a fake in a test. |
| `Hold` | `/lib/layout.js` | What a region can hold. |
| `holds` | `/lib/cards.js` | Whether a wait holds its worker until the user acts: a screen, a question or a failure, never an answer. |
| `HOST_ATTENTION` | `/lib/cards.js` | How loudly the host's state asks for you, in the attention colours: an outdated host wants a restart some time, a host down now. |
| `HOST_MEANS` | `/lib/cards.js` | What each state of the host means for the sessions, and what to do about it. |
| `HOST_NAME` | `/lib/cards.js` | Each state of the host in two words. |
| `HostDeps` | `/lib/view.js` | What a view host reads from its renderer. |
| `Hosted` | `/lib/view.js` | A view as `mountView` mounted it, for its renderer to update, hide and close. |
| `hostState` | `/lib/cards.js` | How the host stands: up, up on older code, or down. |
| `hours` | `/lib/stats.js` | Hours in words: `1.5 h`. |
| `Hue` | `/lib/extension.js` | A worker's identity colour on its card: `hue`, one of the design's named hues or `#rrggbb`, which each renderer fits to its theme (`hueOn`, `hueTextOn`); `look`, its title in the colour (`title`, since 2.203) or that and a pastel wash over the card (`wash`), which a card that needs the user never draws. |
| `HUE_CSS` | `/lib/cards.js` | The rules a renderer adds for hues. |
| `huedTextHtml` | `/lib/view.js` | `text` in a worker's colour, as its title or its callsign is drawn where nothing around it carries the hue: fitted to the theme as text (`drawnHueText`). |
| `HueName` | `/lib/design.js` | One of `HUES`' names, or any colour as `#rrggbb`. |
| `hueOf` | `/lib/cards.js` | A card's hue: the first extension's in fold order to add one; none when no extension colours it. |
| `hueOn` | `/lib/design.js` | A hue as drawn over every surface in `surfaces` (a card's panel and its selected panel-2), at `MARK_CONTRAST` on each: a name resolves to its colour, then the colour is fitted to each surface in turn. |
| `hueProperties` | `/lib/view.js` | The custom properties a hued element carries: `--hue`, the hue as the document's theme draws it, `--hue-text`, as text (since 2.203), and `--hue-h` and `--hue-c`, its wash's angle and chroma (`washOf`). |
| `HueProperty` | `/lib/view.js` | The custom properties `hueProperties` sets. |
| `HUES` | `/lib/design.js` | The named hues an identity colour may be, each the `#rrggbb` it starts from: like any other colour, fitted to the surface it is drawn on. |
| `hueStyle` | `/lib/view.js` | The style attribute a hued element carries (`hueProperties`); nothing without a hue. |
| `hueTextOn` | `/lib/design.js` | A hue as text drawn over every surface in `surfaces`, at `TEXT_CONTRAST` on each and on what lies over them: a worker's title in its colour. |
| `ICON` | `/lib/view.js` | The icons every renderer draws for the same things, as inline SVG in `currentColor`. |
| `iconButtonsHtml` | `/lib/view.js` | Actions as buttons showing their glyph alone, their label when they name none, labelled by it for assistive tech. |
| `IconName` | `/lib/view.js` | The name of one of `ICON`'s icons. |
| `imagePath` | `/lib/markdown.js` | Where a markdown page served at `url` reads a relative image from, a path of the tower's; none for an absolute or remote one. |
| `importsOf` | `/lib/modules.js` | An import map's `imports` as written, or none when it isn't one: a map that doesn't parse resolves nothing. |
| `inlineRef` | `/lib/board.js` | An inline reference to `key`, in a message's words: its label as markdown link words, its key as the link. |
| `insertPlace` | `/lib/view.js` | Where text a composer's tool hands over for `draft` goes (decision `composer-tools`): into the draft it was started in, never into whatever composer has the focus now. |
| `InsertPlace` | `/lib/view.js` | Where handed-over text goes: at the caret of the open composer `at`, into the kept draft `key`, or nowhere. |
| `inTurns` | `/lib/view.js` | A queue per key: `step` for `key` starts once every step begun for that key before it has settled, so two inserts into one draft, a tool streaming its words, each read what the one before wrote. |
| `isAddedId` | `/lib/keys.js` | Whether `id` names an extension's command or view, `<cap>/<name>`, beside the keymap's own ids. |
| `isApiError` | `/lib/extension.js` | Whether a reply is an `ApiError`: what an extension's handler answers to refuse. |
| `isAsk` | `/lib/cards.js` | Whether what waits is an extension's ask, not a worker. |
| `isBadKey` | `/lib/board.js` | Whether a read key is refused. |
| `isCommand` | `/lib/layout.js` | A command's action, tagged with the capability whose client module runs it. |
| `isDrawn` | `/lib/view.js` | Whether `el` can be seen now, or the nearest element holding it that has a box can: a `display: contents` slot has none. |
| `isFolded` | `/lib/changes.js` | A file shows folded once viewed; a fold or unfold of the viewer's own turns that around. |
| `isFresh` | `/lib/layout.js` | Whether `id` is new to the viewer: an extension declares it (`offered`) and `seen` doesn't hold it. |
| `isHue` | `/lib/design.js` | Whether `value` is a hue a card can carry: one of `HUES`' names or `#rrggbb`. |
| `isModule` | `/lib/modules.js` | Whether a script's attributes make it a module script. |
| `isOnScreen` | `/lib/layout.js` | Whether a region's buttons are on screen under `entry` (`LayoutEntry.onScreen`). |
| `isSharedHome` | `/lib/board.js` | Whether `home` is shared by every reader, so anyone can follow it and mark it seen: a channel, a document, a path or a subject home of `kinds`; never an inbox, a thread or the direct messages with a worker. |
| `isSubjectHome` | `/lib/board.js` | Whether `key` is a subject home: a key of one of `kinds` that reads, naming its subject whole, with no `#place`, in its kind's form: where its subjects sit, then its entry. |
| `isZone` | `/lib/time.js` | Whether a zone is one the tower's clock reads: an IANA zone, like Europe/Lisbon. |
| `itemFile` | `/lib/view.js` | The file of an item on disk, for Finder and the editor. |
| `itemGroupsHtml` | `/lib/view.js` | The rows matching `query`, by month, `open` the key of the row shown; `empty` said when none match. |
| `itemKey` | `/lib/board.js` | The key of a floor's collection's item. |
| `itemKind` | `/lib/view.js` | What a kept item is, by its name's ending. |
| `itemListCss` | `/lib/view.js` | The look of an item list (`mountItemList`), from the design's tokens: the search box stays put, the rows scroll under sticky month headings. |
| `itemPath` | `/lib/view.js` | Where an item's content is read from, and served from on its own at the tower's origin (sandboxed). |
| `ItemsChange` | `/lib/board.js` | A change of a list whose items have an `id`: each item in `items` changed or new, and `order` the list's ids when they moved. |
| `itemsCss` | `/lib/view.js` | The rows' and trays' look, from the design's tokens. |
| `itemSubject` | `/lib/board.js` | An item of a floor's collection, handed with its floor and collection, its text's read path and its type. |
| `itemTextHtml` | `/lib/view.js` | The item's text as html safe in any element: markdown through `markdownHtml`, anything else as written. |
| `itemTitles` | `/lib/words.js` | Each of a collection's items' titles as of its `modifiedAt`, its text read again when that changes: the board carries no content. |
| `Job` | `/lib/board.js` | A job as renderers and extensions read it: its facts and its state, its end flattened. |
| `jobsLeftBy` | `/lib/board.js` | The jobs `leavers` started that still run, from any session of their lineage: a job outlives its owner going home, so whoever sends it home is told what goes on. |
| `JobStream` | `/lib/terminal.js` | A snapshot of the job's screen, then its output, resizes and end as they happen; a job already ended sends its end right after the snapshot. |
| `keeping` | `/lib/history.js` | `entry` with `kept`, what its screen's parts keep of themselves, over what they kept before. |
| `keepingFileTop` | `/lib/changes.js` | Runs `write`, which folds or unfolds the file `key` in the Changes panel `el` (its caret), and, when the reader was inside that file's diff, scrolls the file back to its header: the next file follows it, where the scroll alone would leave the reader as far down as the fold took away. |
| `keepingFocus` | `/lib/view.js` | Runs `write`, which may replace the html inside `el`, and gives focus back to the control that had it: itself when `write` put it back in `el` (a view's host the redraw moved), else the one element of the same tag and the same attributes naming what it does (`data-` ones but a tip, a time or a hold, an `href`, a `popovertarget`), so a keyboard keeps its place through a redraw. |
| `keepingTyped` | `/lib/settings.js` | Runs `write`, which draws the settings into `el` (`morphPanel`), and keeps the text and caret of the pref field the viewer is typing in, whatever the html now says of its pref: another window changing the same pref doesn't take what they typed. |
| `keepingViewedFileTop` | `/lib/changes.js` | `keepingFileTop` for a Viewed box ticked, which folds the file: while the file tree is drawn beside the diffs, the file always comes to the top, the next one right after it. |
| `keepShownTabs` | `/lib/view.js` | Keeps a `.tab-row`'s `.shown-tabs` where the viewer left it through a redraw, scrolls a showing newly selected into view, marks the edges past which more showings hide (`more-before`, `more-after`) and turns a mouse wheel over it sideways. |
| `keptBranchHtml` | `/lib/cards.js` | A row showing a kept branch's name and state (merged, landed with edits, or kept). |
| `keptBranchLines` | `/lib/cards.js` | A kept branch's repos, one line each: its base, what only it holds, and whether its work is in. |
| `KeptBy` | `/lib/board.js` | The worker that kept an item (`tower keep`), in the conversation it was in. |
| `keptFile` | `/lib/view.js` | An item's own file in its collection, for Finder and the editor: none for an item an extension contributes, which is read in place from the extension's folder. |
| `keptFolder` | `/lib/view.js` | A collection's folder, for Finder and the editor: none until it holds an item of its own, since the first write makes it, and its contributed items are read from their extensions' folders. |
| `keptLine` | `/lib/cards.js` | The branches a worktree or branch verb kept, each with why, to follow its line: `; tower/x in /repo: kept, …`. |
| `keptOf` | `/lib/view.js` | The project, collection and item a `keptKey` names. |
| `keptTitles` | `/lib/view.js` | Every collection's item titles, each as of its `modifiedAt` (`itemTitles`): a markdown or text item's first line, an html item's `<title>`, else its tag. |
| `keptTrayTitles` | `/lib/view.js` | An item's title as every collection's are titled (`keptTitles`): its text's first line or `<title>`, else its tag. |
| `keptWholeLine` | `/lib/cards.js` | The floor's archives kept whole, in a line beside Tidy's rows and not one to press: `text` counts them, `tip` names each and why its split failed its check. |
| `keptWith` | `/lib/view.js` | A kept draft's value with `text` added at its end: the text itself where nothing was kept, the kept text and `text` where it is a string, and the same object with its `text` grown where it holds one. |
| `keyedTip` | `/lib/view.js` | A control's tip saying what it does with the chords of the keymap's command `id`, and those chords as its `aria-keyshortcuts`. |
| `keymapSheetHtml` | `/lib/keys.js` | The keymap's keys as a sheet, grouped, each row a command's chords and what it does with where it works; unbound commands are left out. |
| `keyOf` | `/lib/board.js` | The key that names `subject` (a key as its constructor spells it) at `place`: its rest percent-encoded where a URL needs it, a `lines:` key's own range kept. |
| `keyOfHref` | `/lib/board.js` | The key an inline reference's link names, or undefined for a link of another scheme. |
| `KeyPress` | `/lib/keys.js` | The parts of a keydown a chord depends on. |
| `Keys` | `/lib/keys.js` | Each command id with its chords, as written in a canonical form (`chordOf`). |
| `KeysChange` | `/lib/board.js` | An object's change: each key in `keys` changed as its node says, each in `gone` removed. |
| `keysHint` | `/lib/keys.js` | A command's chords as a tip names them, saying where a global chord without ⌥, ⌃ or ⌘ fires: `⌘B`, `Esc outside a terminal or a text field`, `⌥J · N, N outside a terminal or a text field`. |
| `keyshortcuts` | `/lib/keys.js` | A command's chords as `aria-keyshortcuts` takes them: `Alt+ArrowDown Meta+B`. |
| `keysLabel` | `/lib/keys.js` | A command's chords as a Mac names them, ` · ` between: what a tooltip or a key cap shows. |
| `KILL_COST` | `/lib/cards.js` | What killing a worker costs, in words. |
| `killShellAsk` | `/lib/cards.js` | What a renderer asks before killing a shell. |
| `Kit` | `/lib/view.js` | What a renderer lends a view: a terminal mounted with its xterm, font, scheme and keymap; `region`, one of the renderer's regions inside the view, on `subject`, filled the renderer's way and run by its presses; `run` a keymap command or an extension's `<cap>/<name>` on a subject or the one in focus; `display` a subject, or its key; `go` to a location; `bus`, the page's viewer subjects (@since 1.118); a toast; a confirm whose button says `verb`; `href`, the hash of the renderer's page that displays a subject, or goes to a location, when a link takes the page there, for a link in a frame where nothing runs (@since 1.121); `showing`, told by a view that shows a subject below its own (a file its Files tab opened), which the renderer's location then names, so a reload or a link lands on it (@since 1.124); `location`, where the renderer is now, read-only, for a view that marks what is open (a tray's row), told again through `update` as it changes (@since 1.125); `spawn`, the renderer's new-worker form on the floor `on` is or is of (a subject with text to prompt with: on that text) for a view that keeps its place: the id of the worker it started, which the renderer awaits as it arrives, or nothing once it closed without one or the view closed first (the renderer then goes to the worker), or when `on` is of no floor on the board; a form already open is brought back, answering nothing (@since 1.146); `run('spawn', on)` opens the same form and goes to the worker; `now`, the renderer's clock, in ms since the epoch, which a view stamps what it reads with, so a renderer whose clock is pinned (a fixture, a page opened at an instant) shows how long ago it read the same on every load (@since 2.8); `displays`, whether `display` with the same arguments would show the subject here, for a view that offers a way somewhere only where the renderer has it (a worker's terminal: a phone has none) (@since 2.67); `menuArea`, a subject's markup made the place its menu opens (a right-click, the context-menu key on what is focused in it, a long press), `place` naming where it is drawn, lent by a renderer that draws subject menus (@since 2.188); `menuButton`, the ⋯ that opens the subject menu for `key` on a press or the keyboard, named `label`, `place` naming where it is drawn, lent by the same renderers (@since 2.190); `close`, closing the region over the page that holds the view (`board.dialog`), for a view that finishes what it was opened for (a form saved), lent only to a view that region holds (@since 2.193). |
| `KitMember` | `/lib/layout.js` | A member of the kit a renderer lends the views it hosts. |
| `labelledSubjects` | `/lib/view.js` | The subjects a message's links were claimed as that their extension says something of: each a label of the message. |
| `lampOf` | `/lib/cards.js` | The classes a worker's lamp, pill or row takes: its attention, and `watching` while something it started can wake it, a quiet lamp that breathes. |
| `landedByRecord` | `/lib/board.js` | Where a checkout's work stands once a record kept elsewhere says it landed (a thread Tidy filed): landed, unless its worktree is still there to say otherwise. |
| `LandedState` | `/lib/board.js` | A checkout whose work has landed. |
| `landingButtonHtml` | `/lib/cards.js` | A button that opens the range-diff between each edited commit and its landed copy. |
| `landingHtml` | `/lib/cards.js` | What landing changed, as html: per repo, each commit landed edited with its copy, and `git range-diff` between them. |
| `LandingRead` | `/lib/board.js` | What landing changed on a branch: per repo holding it, the base it landed on and each commit that landed edited, with its copy and `git range-diff` between them. |
| `landRead` | `/lib/machine.js` | The read `n` of `slot` landed with `value`; one a later read replaced is dropped. |
| `langOf` | `/lib/files.js` | The fence language of a quote from `path`: its extension's, or none. |
| `Lasted` | `/lib/stats.js` | Something that lasted `seconds` from `at` (epoch ms). |
| `LaunchParts` | `/lib/extension.js` | What a launch contributor adds, as intents the session's runtime places. |
| `LaunchRequest` | `/lib/extension.js` | What a launch contributor is asked about: a spawn, a resume, or a fork (a resume as a new worker). |
| `Layout` | `/lib/layout.js` | An arrangement of a renderer's regions, by region id. |
| `layoutBelow` | `/lib/layout.js` | The layers under the viewer's: the extensions' defaults, the renderer's own and the config's. |
| `LayoutEntry` | `/lib/layout.js` | How one region is arranged: `order` the views first, in this order; `hidden` those not offered there; `open` the tab a tabs region opens on; `options` each view's own settings there. |
| `layoutKey` | `/lib/layout.js` | Where `tower.store` keeps the viewer's own layout of renderer `name`'s regions: the top layer `layoutOf` lays. |
| `layoutOf` | `/lib/layout.js` | The layout a renderer draws by, three layers each over the one before: its own (`renderer.json`), the config's, the viewer's (`tower.store`'s `layout.<renderer>`). |
| `layoutWith` | `/lib/layout.js` | The layout `renderer` draws by, the viewer's layer `stored` over the rest. |
| `Left` | `/lib/modules.js` | Why a module script is left as written: it imports what the caller won't give it, or it couldn't be bundled; with the files its graph reached, which it alone needs. |
| `leftoversOf` | `/lib/cards.js` | What a floor's workers left running, each process with its worker: the oldest worker first, then by pid. |
| `LET_GO_MEANS` | `/lib/cards.js` | What letting a stranded worker go means, said before it is done. |
| `letGoAsk` | `/lib/cards.js` | What a renderer asks before letting a worker go, and tells once it is done. |
| `letGoneLine` | `/lib/cards.js` | What is said once a worker was let go. |
| `LIMIT_HOT` | `/lib/cards.js` | Rate limit usage above this percentage takes the broken colour. |
| `LIMITS_STALE_MS` | `/lib/cards.js` | A rate-limit reading refreshes only while some session runs a turn: past this age it may have moved. |
| `limitsFromTitle` | `/lib/cards.js` | Whose reading the board's limits are, for the line that says how old they are. |
| `limitsOf` | `/lib/board.js` | A named command's limits; none for a name `argv` doesn't hold. |
| `limitsSubject` | `/lib/board.js` | One command's limits, an entry of `board.limits`, a child of the board: `limits:<command>`, or `limits` alone in a single-command system. |
| `lineDiff` | `/lib/diff.js` | The lines from `before` to `after`, through their longest common subsequence of lines, past the lines both start and end with. |
| `lineId` | `/lib/layout.js` | The id an extension's lines are pinned and hidden by: its capability, so they rank as one. |
| `LinePick` | `/lib/changes.js` | Picked rows of one file's diff, `from` where the pick started and `to` where it ends, either way round, within one hunk, at the version of the file's diff `hash` names: rows count only in that version. |
| `Lines` | `/lib/board.js` | Lines of a file a worker changed, as a renderer holds them: a viewer subject of the card. |
| `linesAt` | `/lib/board.js` | The lines a `lines` key names, read from the key alone (a location hands a view its key): its card, repo, path and range. |
| `linesOf` | `/lib/diff.js` | A text's lines; a final newline ends the last line rather than starting an empty one. |
| `linesSubject` | `/lib/board.js` | Lines of a worker's changes, handed with its card and floor: a viewer subject, never on the board. |
| `lineWidth` | `/lib/view.js` | The width `el` takes laid out on one line: a flex row the sum of its boxes, the gaps between them and its own edges, any other box its width as drawn. |
| `linkedFile` | `/lib/board.js` | The file of the same checkout that `href`, a link relative to `from` (`relativeHref` of `/lib/markdown.js`), names: its path resolved against `from`'s folder, read beside it, its type by its name, and its `#fragment`. |
| `linkReferences` | `/lib/view.js` | Link resolved references in rendered Markdown. |
| `linksIn` | `/lib/view.js` | `links` for the words of one message: each opens only a message or channel `referencedIn` reads in `text`, so what a reader draws as a link is what the tower's reads count as a mention. |
| `linkSubjects` | `/lib/view.js` | The inline references in a message's rendered words (the spans `markdownHtml` draws for its `tower:` links), each drawn as what it names: a link with its kind's icon that opens it at its place; struck and followed by "gone" when what it names went away; its words alone when its key doesn't read or nothing here knows its kind. |
| `Listbox` | `/lib/elements.js` | What a `<tower-listbox>` draws: its entries, the values chosen, its accessible name, whether several can be chosen, and `attrs`, more attributes of the page's own written as given, already escaped. |
| `ListboxEntry` | `/lib/elements.js` | An entry of a `<tower-listbox>`: an option, its words (what typing finds, and what it shows without `html`) and the markup it shows instead, written as given; or a heading naming the options after it, up to the next. |
| `listboxHtml` | `/lib/elements.js` | A `<tower-listbox>`: options that stay in view, the values kept by its `valuechange` written back as `value`. |
| `listed` | `/lib/time.js` | `a`, `a and b`, `a, b and c`. |
| `Listener` | `/lib/machine.js` | What `Loop.subscribe` calls with each event handled and the effects its handler returned. |
| `ListRow` | `/lib/view.js` | One row: `key` what a press on it names, `meta` what it is called besides its title (a kept item's tag and keeper, a file's name), `at` its date in epoch ms, `undefined` for a row with none; `area`, what makes the row's markup the place its subject's menu opens, as a renderer's `kit.menuArea` does (@since 2.188). |
| `livePick` | `/lib/changes.js` | The pick while its file's diff is still the version it was picked on; a read that changed the file drops it. |
| `loadTerminalFont` | `/lib/terminal.js` | Loads the face, regular and bold, before a terminal measures its cells: xterm measures once, as it opens or its font changes. |
| `Location` | `/lib/view.js` | Where a renderer is: the view in its main region and the subject it is on, by key; `pane`, the tab open in that view's tabs region; `args`, the view's own (a shelf entry's file). |
| `locationOf` | `/lib/layout.js` | The location `hash` names (`location.hash`, with or without its `#`): by the grammar `hashOf` writes, or a worker's short form (`cardForm`), which `board` resolves where it names a showing by its target. |
| `loop` | `/lib/machine.js` | Runs a machine from `state`. |
| `Loop` | `/lib/machine.js` | A machine running: its state now, events dispatched into it, and who follows them. |
| `loudest` | `/lib/cards.js` | What a count of workers is coloured by: the loudest of their attentions, in the order waits are gone to; none of none. |
| `MachineRead` | `/lib/extension.js` | The machine's memory, volumes and owners from GET /machine. |
| `MAIN_CHECKOUT` | `/lib/files.js` | A checkout is a worktree name across every dir of a project, or `main` for the main checkouts, as `git worktree list` names them: what review threads are kept for. |
| `mainUnreadHtml` | `/lib/cards.js` | The main checkout at `dir` said as unread, with what git said, when git couldn't read it. |
| `mapped` | `/lib/modules.js` | Where an import map sends a bare module specifier, as the browser resolves it: its exact entry, else the longest entry ending in `/` that it starts with; undefined when none does. |
| `Mark` | `/lib/extension.js` | A mark on lines a worker changed, drawn beside them wherever its Changes are: `repo` named as the Changes name it (the main checkout's folder), `path` from the repo's root, lines `line` to `to` as the file counts them now, `label` what it reads (`n3`), `hint` what it says on hover. |
| `MARK_CONTRAST` | `/lib/design.js` | The contrast a mark that isn't text needs on its surface (WCAG 1.4.11), as a field's edge or a focus ring has. |
| `MarkdownBlock` | `/lib/markdown.js` | A block of markdown as plain words, for a renderer that sets the text itself (on a canvas): a heading by its depth, a paragraph with the images it holds by `href` as written, a quote, a code block as written, a list's items, its `start` as the list says it. |
| `markdownBlocks` | `/lib/markdown.js` | `text`'s blocks in reading order, as `MarkdownBlock` says them. |
| `markdownBody` | `/lib/settings.js` | How the brief draws prompts and answers: markdown rendered, or as written. |
| `markdownCss` | `/lib/markdown.js` | `markdownHtml` drawn inside an element of class `md`, at any width; reads the design's tokens from `/design.css`. |
| `markdownHtml` | `/lib/markdown.js` | Words nobody vetted as html safe in any element: raw HTML escaped, links `safeHref` opening a tab of their own, remote images as links to them. |
| `markdownKept` | `/lib/markdown.js` | A text as `markdownHtml` draws it, a pure function of the text, kept for the texts this page drew most lately. |
| `markdownLined` | `/lib/markdown.js` | A text as `markdownKept` draws it, each top-level block after a mark naming the source lines it was written on, so the lines of what is picked in it can be read back (`sourceLinesIn`, `/lib/view.js`). |
| `markdownMentions` | `/lib/markdown.js` | A message's words as `markdownHtml` draws them, each mention as `mention` draws it: an `@` starting a word outside code and links and naming a callsign, `user` or a worker key, which messaging reads as an address. |
| `markdownMentionsLined` | `/lib/markdown.js` | A message's words as `markdownMentions` draws them, each top-level block after a mark naming the source lines it was written on, as `markdownLined` marks them. |
| `markdownSection` | `/lib/settings.js` | How the brief draws prompts and answers, as a section of the popover (`markdownBody`). |
| `marksOf` | `/lib/layout.js` | The marks extensions put on the lines the worker of `card` changed, in fold order. |
| `marksToggled` | `/lib/changes.js` | A repo's marks with `f`'s flipped, keeping only files still changed: what to store under its `viewedKey`. |
| `measureFolds` | `/lib/brief.js` | Folds the words drawn in `root` past `FOLD_LINES` rendered lines, saying how many lines they hold: run when the stream's width changes, since lines are counted as drawn, and when something in the words changes their height outside a draw (a picture loading); after each draw, `measureNewFolds`. |
| `measureNewFolds` | `/lib/brief.js` | Folds the words drawn in `root` that no measure has counted as they read now, past `FOLD_LINES` rendered lines: run after each draw, so a draw counts only the words it brought or changed, and `measureFolds` when the stream's width changes. |
| `mediaTypeOf` | `/lib/files.js` | The media type of the file at `path`, by its extension. |
| `MentionOffer` | `/lib/mentions.js` | A menu `offerMentions` fills. |
| `MentionPlace` | `/lib/mentions.js` | Where a composer writes, as mentions rank by it: its floor (a worker on duty there ranks high), who follows it, its recent messages, and the messages of the thread it answers, empty for a new thread or a prompt. |
| `mentionsIn` | `/lib/markdown.js` | The words a text mentions, each once, in the order first written: `HERMES-43` for `@HERMES-43`. |
| `MentionSource` | `/lib/mentions.js` | What `offerMentions` reads as it fills a menu: the tower, the board and the place as they stand now. |
| `MENU_LINE_IDS` | `/lib/palette.js` | The ids of a subject's own menu lines, the same on every subject of its kind, by kind: what a region beside the subject can pin of its menu besides extensions' actions. |
| `MenuContext` | `/lib/palette.js` | What the renderer adds to the board: what it has open, the web page of each dir's origin (`GET /origins`), and the viewer subjects its views hold by key (the page's bus, `held` @since 2.190), for a subject never on the board. |
| `MenuGroup` | `/lib/palette.js` | A run of lines, named by `label`: the subject's verbs first, then what it holds. |
| `menuHtml` | `/lib/elements.js` | A `<tower-menu>` of its own, with the id `id`, which its owner fills and opens with `openAt`. |
| `menuItemOf` | `/lib/palette.js` | A line of `subjectMenu` as `<tower-menu>`'s data: a tick where it says what is open, its icon before its label, its hint under it. |
| `MenuLine` | `/lib/palette.js` | One line: its `id`, unique in the menu; `open`, on what can be open, whether the renderer has it open (a tick), absent on a line that does something; `icon`, the face it is drawn with where it is pinned beside its subject, its label when it has none (`icon` @since 2.20). |
| `MenuPick` | `/lib/palette.js` | What picking a line of a subject's menu does, tagged by `t`: a verb the board offers, an extension's action, a view opened or a place gone to, as the palette's entries do; or one of the menu's own. |
| `MenuPin` | `/lib/palette.js` | A line a region can draw beside the menu's subject, by the id the layout pins it by. |
| `menuPins` | `/lib/palette.js` | The lines of `m` a region holding `holds` can draw, each once, by the id its layout pins it by: an extension's action by its own id (`actionId`) where the region holds its kind, any other line by the line's id. |
| `MenuSub` | `/lib/palette.js` | Lines under one name, drawn as a submenu. |
| `messageFields` | `/lib/board.js` | The fields of a message's own blocks: one per member of each block the read rules `checked`, its schema the one its place declares, served as `<cap>/message.<at>`, with the implementation that wrote it and the message's time. |
| `messageReferences` | `/lib/view.js` | Message numbers (`m412`) in rendered text outside links and code, with their offsets. |
| `messageSubject` | `/lib/board.js` | A message of the tower's messaging as a renderer draws it, a viewer subject, never on the board, a child of its thread: its number `n`, its thread's `root`, its `home` and its author's key, and its words as written, markdown, as its `body`, so what reads a subject's text reads them. |
| `mixOklab` | `/lib/design.js` | `color-mix(in oklab, a percent%, b)` of two `#rrggbb` colours, for surfaces that can't take CSS (canvas, WebGL). |
| `modelName` | `/lib/words.js` | `claude-haiku-4-5-20251001` → `haiku 4.5` |
| `modeText` | `/lib/terminal.js` | How a view holds the PTY, in words. |
| `moduleEntries` | `/lib/modules.js` | The module scripts of a page that run (`moduleScripts`), in document order, a `src` as the browser reads it, trimmed. |
| `ModuleEntry` | `/lib/modules.js` | A module script of a page: one it names by `src`, or an inline one. |
| `ModuleGraph` | `/lib/modules.js` | A page's module scripts bundled: the scripts that run, by their place among the entries, as one module that imports them in order, and the files it read; and each script left as written, with why. |
| `ModulePlace` | `/lib/modules.js` | Where a reference a module makes leads, as the caller reaches its files: a `file` it reads by the id given, an address elsewhere left as written to load `online`, or `refused`, with the caller's reason. |
| `moduleScripts` | `/lib/modules.js` | The module scripts of a page that run, in document order, as `tagsOf` reads them: none inside a `<template>`, a `<noscript>` or a `<textarea>`, whose scripts never run. |
| `ModuleSource` | `/lib/modules.js` | How a bundle reaches a page's files: `place` resolves a reference made by the page (`from` null) or by a file it placed before, by its id; `read` gives a placed file's text, and fails that script's bundle when it throws, its message said as it is; `name` is what a placed file is called wherever the bundle says it (its comments, esbuild's messages), one name per file, which only the caller knows to keep free of what it shouldn't show. |
| `MonthGroup` | `/lib/view.js` | A run of rows of one month, in the order given; `month` is empty for undated rows. |
| `morph` | `/lib/morph.js` | Makes `root`'s children what `html` describes, changing only what differs. |
| `morphPanel` | `/lib/view.js` | Morphs `html` into `el` when it differs from what `el` shows (`morph`): every node the html still describes stays itself, so a text box keeps its text, its caret and its focus, a control keeps its focus, and what scrolls keeps where it was. |
| `Mount` | `/lib/view.js` | A view's module's export: mounts the view into `host`, the renderer's element, which the view draws only inside. |
| `Mounted` | `/lib/view.js` | A mounted view. |
| `mountItemList` | `/lib/view.js` | The list mounted in `host`: a search box labelled by `label` (the collection's name) over the rows, filtered as the user types. |
| `mountKeptTray` | `/lib/view.js` | A collection as a tray in a floor's row of them, the shape of `tower/tray` and of an extension's tray for its own collection: its count, unfolding to its newest items (`collectionPeekHtml`), the one the renderer has open marked, then a way to every item in `tower/collection`. |
| `mountTermView` | `/lib/terminal.js` | Opens a view of a PTY's stream in `host`, which it fits and watches for resizes, until `close`. |
| `mountTermViewUnfocused` | `/lib/terminal.js` | Opens a view of a PTY's stream in `host` as `mountTermView` does, the terminal taking focus only as the viewer gives it: a press in it, or the renderer's `term()?.focus()` once they ask to type. |
| `Move` | `/lib/cards.js` | A way of moving between workers: to the one before, the one after, or the next that waits. |
| `MOVE_COMMAND` | `/lib/keys.js` | The command each move between workers runs (`neighbours`' `prev`, `next` and `waiting`). |
| `nameIn` | `/lib/cards.js` | A callsign's name, its number left out. |
| `needsCount` | `/lib/cards.js` | How many things need the user: the one count every renderer shows for "needs you". |
| `neighboursIn` | `/lib/cards.js` | `neighbours`, stepping through the floors' crews in the viewer's `order` of worker keys (`dutyOrderIn`). |
| `nextAttended` | `/lib/cards.js` | `nextWait` over `attentionOrder` from where the viewer is: the worker `here.id`, whose waits and the asks about it count as visited, and the view `here.at` open in the main pane, where each ask that opens there counts the same way. |
| `nextSlot` | `/lib/time.js` | A rule's first slot after `at`. |
| `NO_HUE` | `/lib/view.js` | The same properties, emptied: what an element that drew a hue sets once its card has none. |
| `NO_KIT` | `/lib/layout.js` | The kit of a renderer that lends a command nothing: every member fails, naming itself. |
| `noChanges` | `/lib/changes.js` | No worker's changes read yet. |
| `noLongerOffered` | `/lib/board.js` | What a press tells when it lands after the board stopped offering its verb on `name`'s thing. |
| `noReads` | `/lib/machine.js` | Nothing read yet. |
| `Notice` | `/lib/chrome.js` | A notice: a toast that stays while what it tells goes on (Listening, with Stop), standing in the stack above the toasts that leave, until `close`. |
| `noticer` | `/lib/chrome.js` | Turns `stack`, the element `toaster` was given, into a stack that holds notices too, answering the function that opens one. |
| `noun` | `/lib/words.js` | A word for a count of `n` of it, plural but for one: `note`, `notes`. |
| `offDutyVerb` | `/lib/cards.js` | What the `send-home` command does to the selected worker: its Send home while it offers one, else its Let go, so one chord takes any worker off duty. |
| `offeredCall` | `/lib/board.js` | The call of a verb `thing`, called `name`, offers right now; throws `noLongerOffered` once it doesn't. |
| `offeredIds` | `/lib/layout.js` | Every verb and command id an extension on the board declares, whatever its state: what can be new to a viewer. |
| `offeredIn` | `/lib/layout.js` | The views `region` offers on `subject`: those on it (`viewOn`), at the region's scale, needing only what `kit` lends, asking for it by name when it is opt-in (`Region.optIn`, since 2.35), not hidden there, on a floor their extension is on. |
| `OfferedSetting` | `/lib/settings.js` | A marked property of a settings schema, as the form draws it. |
| `offeredSettings` | `/lib/settings.js` | The properties `schema` (an extension's `settings`) marks with `x-settings`, in its order, and why a mark can't be drawn: one naming no tab of the dialog, or on a property the form has no field for (an object, an array). |
| `offerMentions` | `/lib/mentions.js` | Fills a `<tower-trigger-menu chars="@ #">` (or a `<tower-composer chars="@ #">`'s) with the workers and channels a composer suggests, as it takes the focus and as its list opens. |
| `ON_DUTY_MEANS` | `/lib/cards.js` | Counts of workers by attention are over the workers on duty (`Card.onDuty`). |
| `ON_TIME_MS` | `/lib/time.js` | How late a slot may still be started or offered: a later one is missed, and no fact records it. |
| `onDisk` | `/lib/cards.js` | A path the config names relative to a hub, as it is on disk. |
| `onTimeSlot` | `/lib/time.js` | The slot due at `now`: the latest at or before it, while it is on time. |
| `openable` | `/lib/layout.js` | The views a region holding commands on `subject` draws as "Open <label>": each on its kind that the main region offers, accepting its type when it bears one, and none already on screen for it: not `picked`, the one drawing it, nor `beside`, the view hosting the region or a tab on the same subject. |
| `Openable` | `/lib/palette.js` | A view a renderer offers to open on a subject, as "Open <label>" in `group` (where it opens), about the floor `project` when it has one. |
| `OpenComposer` | `/lib/view.js` | A composer open on the page, as the choice reads it: the draft it writes and whether the focus is inside it. |
| `Opened` | `/lib/palette.js` | A view the renderer has open on a subject, by the view's id and the subject's key: its main view and its tab. |
| `OPENED` | `/lib/history.js` | The entry a renderer opened on, as it marks it: not its own. |
| `openFolds` | `/lib/brief.js` | The earlier sessions unfolded in a drawn brief, by id. |
| `openingLine` | `/lib/cards.js` | The opening line of a prompt: its first non-empty line with its heading marks and markdown removed, cut at `OPENING_CHARS`. |
| `openItemOf` | `/lib/view.js` | The id of the item of `collection` on the floor `project` that a location is on, if it is on one. |
| `openTools` | `/lib/brief.js` | The tool calls, runs of them and messages folded to a line a viewer opened in a drawn brief, by key. |
| `OpenWith` | `/lib/layout.js` | A choice "Open with…" offers on a subject bearing a type: `view`, a view on its kind that accepts the type at `pane` scale; `picked`, whether it is the user's pick for the type. |
| `openWithCall` | `/lib/palette.js` | The config write an "Open with" pick makes, against the board it was picked on: `config/add` of the first pick for its type, `config/set` of another while the key still holds the one read, `config/remove` of the user's pick to leave the tower's; none when there is nothing to change. |
| `openWithChoices` | `/lib/layout.js` | What "Open with…" offers on `subject`: every view on its kind that draws its type at `pane` scale, on its floor, in `viewsOf` order; none for a subject bearing no type, or with fewer than two to choose between. |
| `OpenWithPick` | `/lib/palette.js` | Files of `type` opened in `view` from now on, on every renderer: the config's `openWith.<type>` written; `view` undefined removes the user's pick, leaving the tower's. |
| `optedBadges` | `/lib/layout.js` | The badges folds add beside `subject` that the opt-in region `region` draws: those of the extensions whose fold on its kind names the region in its `optsInto`, ranked as `rankedBadges` ranks them. |
| `ordered` | `/lib/layout.js` | `views` in a region's layout `order`, the rest after in their own. |
| `orderMoving` | `/lib/board.js` | The viewer's `order` with the crew headed by the worker keyed `key` moved before the head keyed `before`, or to the end of its floor when `before` is unset: its floor's heads in their new order, then the keys `order` holds for workers on other floors still on the board. |
| `originIcon` | `/lib/view.js` | A remote's icon (`originIconName`). |
| `otherScheme` | `/lib/design.js` | The scheme a toggle will draw given the one currently on screen. |
| `Overflow` | `/lib/layout.js` | A form a full region is drawn in: the rest behind a menu, a count, wrapped, or scrolled. |
| `overflowOf` | `/lib/layout.js` | The form `region` is drawn in under `entry`: the layout's when the region offers it, else its default. |
| `pace` | `/lib/cards.js` | The pace of the weekly budget at `now`, from `day`, the account's spend since the day's start (the board's `today.budget.day`). |
| `Pace` | `/lib/cards.js` | Whether the day's spending lasts: `perDay`, the even daily spend that spends what is left exactly at the reset (all of it in the reset's last day), and `runsOutAt` (epoch ms), when what is left runs out at today's rate, only when that is before the reset. |
| `paceLine` | `/lib/cards.js` | A limit's pace in words: `61% of the week gone, 34 points under pace`. |
| `paceWords` | `/lib/cards.js` | The budget's pace in words: what to spend a day to last, and when it runs out at today's rate, if before the reset. |
| `pageSource` | `/lib/view.js` | The page's own selection inside `within`, an element of the page drawing text a view publishes as subjects (Messages' messages): `at` says what a range is a pick of, the subject whose text holds it all and where it is there, or none for a range across two or outside any. |
| `paintOnce` | `/lib/view.js` | Writes `html` into `el` only when it changed, so a focused or hovered control in it survives a board. |
| `pairLineOf` | `/lib/cards.js` | How a worker's work stands to others': `reviews`, the callsign whose work it reviews, else the checkout its worktree was forked from; and who hired it, when that isn't whose work it reviews. |
| `PaletteContext` | `/lib/palette.js` | What the palette is drawn from: the board, the worker selected, the capabilities, the entry ids the viewer picked, the latest first, the waits the user dismissed (`dismissedOn(board)` of `/lib/cards.js`, or the attention machine's `dismissed`), and a kept item's title as the renderer has read it (`itemTitle`, `keptTitles`' of `/lib/view.js`, @since 2.85), with which the palette lists the items of every collection that asks for it (`palette`). |
| `paletteEntries` | `/lib/palette.js` | Every entry the palette can show from where the viewer stands, before ranking. |
| `PaletteGroup` | `/lib/palette.js` | A group of the palette's entries, under its heading. |
| `palettes` | `/lib/design.js` | The tower's visual language as data: one source for every renderer. |
| `Pane` | `/lib/view.js` | A tab of a view's tabs region, as a location names it: its view and the subject it is on; `shows`, the key of a subject below that one the tab shows (a file in a worker's Files tab), and `args`, where in it (a link's fragment). |
| `PANE_FIT` | `/lib/view.js` | How a view fits the pane holding it, declared on the view's element: the pane lends how far its content sits from its edges as `--pane-pad` (unlent, as in a dialog, `var(--sp-xl)`), and from it come `--fit-hair`, a border that vanishes when flush, `--fit-inner`, a corner never rounder than the gap, and `--fit-outer`, a corner that takes the pane's radius where it meets the pane. |
| `panelsCss` | `/lib/view.js` | The panels' look, under `.changes-panel`, `.stats-panel`, `.extensions-panel` and `.extensions-list`: the renderer places and sizes the element they're painted in. |
| `PANES` | `/lib/keys.js` | The commands that open a worker's tab, each with its view and name: every table of panes derives from these. |
| `PaneScope` | `/lib/view.js` | The location owning a worker's current pane and receiving its tab picks. |
| `paneSheetHtml` | `/lib/keys.js` | The keymap's sheet with a row for each of `panes` the keymap has none for, after its own panes: `panes` from `panesOf`. |
| `paneShows` | `/lib/layout.js` | What a tab hosting `subject` below its own shows, as its pane names it: its key, and where in it, its `fragment`. |
| `panesOf` | `/lib/keys.js` | Every pane on the board: those of the keymap, whether or not they are bound or their view runs, then each view of a started extension that is a worker's tab (`on` holds `card`, `scales` holds `pane`) with a chord bound in `keys`. |
| `parentOf` | `/lib/board.js` | The key of the subject `subject` belongs to: a floor's, a settings tab's and a command's limits' the board, a card's, a collection's and a shelf entry's its floor, a conversation's, a showing's and lines' its card, an item's its collection, a said's its conversation, a section's and a passage's the document it is part of, a composer's what it writes to (@since 2.201), an own kind's the subject it was found in. |
| `Part` | `/lib/extension.js` | What one fold returns for one subject: its own part `x`, and what it adds to the subject and the board. |
| `Passage` | `/lib/board.js` | Text picked in a file a renderer draws, as a renderer holds it: `of`, the key of the showing or item it is in; `card`, the worker that showed it, and `file`, the file's real path, for a showing of a file; `quote`, the words picked as the frame draws them; `from` and `to`, its source lines, where the file drawn says them (`linesPicked`, `textLines`); `place`, the heading it is under, where the frame says it rather than its lines (a framed html page's pick report). |
| `passageKey` | `/lib/view.js` | Offers a key from the focused frame to its open passage toolbar. |
| `passageSubject` | `/lib/board.js` | Text picked in a document, a viewer subject of the showing or item it is in, never on the board: its words as its `body`, typed `text/plain`, so what reads a subject's text reads them. |
| `passEscapeOut` | `/lib/chrome.js` | Passes an Escape pressed in `frame`, a frame of this page's origin, on from the frame's element, so a dialog or popover holding the frame hears it as it does with focus anywhere else in it: a key pressed in a frame never reaches the page. |
| `pastCount` | `/lib/cards.js` | How many past workers a floor has, its archive's among them, before the archive is read. |
| `PastCrew` | `/lib/cards.js` | A past worker and its crew, the workers under it, drawn after it and each the same way (`pastCrews`). |
| `pastCrews` | `/lib/cards.js` | A floor's past workers (`pastOf`) by crew: each worker that reports to none of them heads one, its hires under it and their hires under them, in the order they were hired, as a crew on duty reads. |
| `pastMatching` | `/lib/cards.js` | The past workers that match `words`, in their crews' order: a worker that doesn't match leaves its place to its crew, so a matching hire is drawn under the nearest worker it reports to, at any depth, that matches too. |
| `PastReads` | `/lib/cards.js` | A page's reads of the floors' archives, where it finds the workers the board left out, one per source: the page, a worker's hover card and a view of the same page share what was read. |
| `pastReadsOf` | `/lib/cards.js` | The past reads of `source` (`PastReads`), started on first use, shared by every client made from it. |
| `pastSize` | `/lib/cards.js` | How many past workers crews hold, every depth counted: a hirer on duty is not one. |
| `Pattern` | `/lib/capabilities.js` | A pattern's `id` is its file's name without `.md`; `story` is markdown. |
| `Pick` | `/lib/palette.js` | What picking an entry does: a keymap command, a verb a thing on the board offers, an extension's action, going somewhere, the patterns sheet, or a capability shown. |
| `pickable` | `/lib/elements.js` | Search results for tower-picker. |
| `picked` | `/lib/changes.js` | The pick after a click on a line number (`data-pick`): extended within its hunk, dropped when its one line is clicked again. |
| `Picked` | `/lib/view.js` | What a pick says of itself: all of a passage but whose and where the file is, which the subject drawn says. |
| `pickedFor` | `/lib/layout.js` | The view the user picked to open files of `type` in (`board.openWith`), among `views`: none while they picked none, or `views` lacks it. |
| `PickGroup` | `/lib/elements.js` | One named group in display order, with an optional explanation even when empty. |
| `PickOption` | `/lib/elements.js` | A picker row. |
| `pickPassages` | `/lib/view.js` | Follows what `source` says is picked in `frame`, a framed file or an element of the page, as passages of the subject the source names, with what acts on the one held (`passage.acts`) in a `<tower-popover>` appended to `host` and opened in the top layer at the passage: over its first line, where it starts, or under it where there is no room above. |
| `PickResults` | `/lib/elements.js` | Ordered groups and a notice for the search box. |
| `PickSources` | `/lib/elements.js` | Board, messaging results and context a host supplies for one search. |
| `pickView` | `/lib/layout.js` | The view that draws `subject` among those a region offers (`offered`, in `viewsOf` order), by `order`, the region's layout order. |
| `pinsForLines` | `/lib/view.js` | The lines a worker's row or head can pin, one per contributing capability. |
| `Place` | `/lib/history.js` | A renderer's place in the tab's history, as `placeIn` makes it. |
| `Placed` | `/lib/view.js` | Where a view is mounted: its region's scale, its options, `showing` (`kit.showing`), its location's `args`, and `kept`, what it kept of itself when the viewer last left it there (`Mounted.kept`), handed as `ctx.kept`. |
| `placedEntries` | `/lib/layout.js` | The entries a region that opens its views elsewhere (`Region.opens`) draws in place, and those behind its menu (decision `region-overflow`): the views it offers, the pinned first in their pinned order, then the rest in the region's order. |
| `placedKey` | `/lib/palette.js` | The payload of a ⋯ that opens the subject menu for `key` drawn at `place`, a region's own: the menu asks the page what that place adds (`beside`). |
| `PlacedRegion` | `/lib/view.js` | A region of contributions as each frame reads it: `prepare` writes what must be drawn before it is measured, `read` reads it and answers the write that follows, which answers the actions new to the viewer it drew in place while the window has focus; `remeasure` forgets what it measured, its room or the type having changed, and reads it next frame. |
| `placeIn` | `/lib/history.js` | A renderer's place in history, over the window `win`. |
| `placements` | `/lib/layout.js` | The contributions a renderer can show, grouped by region before a subject is selected. |
| `placeOnOpen` | `/lib/chrome.js` | A popover that stands by `anchor()` each time it opens, hidden until it does. |
| `placeParts` | `/lib/cards.js` | Where a worker works: its floor, then its branch in a worktree (`branch`, which holds `branchLine`) or its folder off the hub (`text`). |
| `placeWords` | `/lib/board.js` | Where a place is, in words: `line 11`, `lines 3–5`, a heading by its slug's words; a `lines:` key's own range as lines. |
| `Placing` | `/lib/view.js` | Everything display reads to place a subject: the board, every view, the regions declared, the layout and the kit. |
| `plain` | `/lib/words.js` | Markdown on one line: emphasis and code marks only get in the way. |
| `playScore` | `/lib/settings.js` | A sound's score played on `audio`, each note fading out under a second after it starts. |
| `pluginUnloadedFlagHtml` | `/lib/cards.js` | A worker's own flag for a tower mod that didn't load: `undefined` while it loaded. |
| `pluginUnloadedHtml` | `/lib/cards.js` | The live workers whose tower mod didn't load, a line per runtime with the reason on hover. |
| `pluginUnloadedLine` | `/lib/cards.js` | A worker whose tower mod didn't load, in a few words: the likeliest cause is a runtime older than the tested range. |
| `pluginUnloadedTitle` | `/lib/cards.js` | Why a worker is flagged for its tower mod, and where to look. |
| `plural` | `/lib/words.js` | A count with its word: `1 note`, `3 notes`. |
| `popoverButtonHtml` | `/lib/elements.js` | The page's own `button` html made the button that opens the `<tower-popover>` with the id `id`. |
| `popoverHtml` | `/lib/elements.js` | A `<tower-popover>` with the id `id`, named `label`, opening beside its button at `place`; fill its `body` once it is in the page. |
| `PopoverPlace` | `/lib/elements.js` | Where a `<tower-popover>` opens beside its button: the side, then how it lines up along it. |
| `prefsBody` | `/lib/settings.js` | The settings of `tower.prefs` named by `keys`, in `PREF_SECTIONS`' order, as one body; `installed` as `prefSections`'. |
| `prefSections` | `/lib/settings.js` | The viewer's appearance, a section each of `PREF_SECTIONS`; `installed` says whether a face is on this computer (`faceInstalled`). |
| `Press` | `/lib/view.js` | A press, as `pressingAs` holds it in flight: `key` names what it asks, so a second press of the same key while it is in flight is ignored; `marks` selects the elements drawn busy meanwhile. |
| `pressing` | `/lib/view.js` | Runs `request` for a press of `control`, as `pressingAs` runs it (`pressOf`): the pressed control, one drawn again in its place meanwhile, and one elsewhere asking the same thing are busy until it settles. |
| `pressingAs` | `/lib/view.js` | Runs `request` for `press`. |
| `pressOf` | `/lib/view.js` | A press of `control`: keyed by its identity (`identityOf`), marking every control of that identity. |
| `pressTrayHtml` | `/lib/view.js` | A tray's button that opens a view. |
| `previewContributions` | `/lib/extension.js` | What a manifest would contribute before installation, with its defaults and the skill names read beside it. |
| `projectOfKey` | `/lib/board.js` | The floor a subject key is on, as the board holds it now; none for the board's and one the board no longer holds. |
| `projectTones` | `/lib/design.js` | A project's tones in a scheme from its `#rrggbb` colour, as `projectMix` gives them to pages through `color-mix`. |
| `Provenance` | `/lib/board.js` | A field's provenance as its contributor recorded it: the implementation and version that wrote it (`triage-pro@1.2`), and the epoch ms of the fact it took. |
| `PROVENANCE` | `/lib/board.js` | The member of an entry of a fields map that says who wrote each of its fields and when: `{ "<member>": { writer, at } }`. |
| `pushOnLinks` | `/lib/history.js` | Turns a press on a link to a hash of this page under `root` into `place.push`, so the screen left is saved before the viewer moves: a link the browser followed itself would change the entry before anything could be saved on it. |
| `RAIL_PLACES_KEY` | `/lib/layout.js` | @deprecated 2.116: read by nothing, since each host keeps its places apart: use `railPlacesKey(host)`. |
| `RAIL_REGION` | `/lib/layout.js` | The region a renderer declares to host the rail (`railHost`). |
| `railCurrent` | `/lib/layout.js` | The entry a location of the host names: a renderer framed names its own, a view of a surface's extension names that surface, anything else Floors. |
| `railEntries` | `/lib/layout.js` | The rail's entries in `host` (`railHost`), Floors first, then the surfaces and the renderers, in the layout's `order` of `board.rail` less its `hidden` (the host's own layout, the config's and the viewer's, as `layoutOf` merged them). |
| `RailEntry` | `/lib/layout.js` | An entry of the rail: `id` its key in the layout's `order` and `hidden` and in the places kept (`floors`, a surface's view id, `renderer:<name>`); `tally`, the view whose `tab` export, on the board, says its badge. |
| `railHome` | `/lib/layout.js` | The hash an entry opens at in the host when it keeps no place: the skyline, a surface's home, a renderer where it opens. |
| `railHost` | `/lib/layout.js` | The renderer that hosts the rail drawn in renderer `here`: `here` itself when it declares `board.rail`, else the default renderer when it does, else the first that does. |
| `RailPlaces` | `/lib/layout.js` | The places kept, by entry id. |
| `railPlacesKey` | `/lib/layout.js` | Where `tower.store` keeps each entry's last place in the host `name`, a hash by entry id: view state, safe to lose. |
| `Ranked` | `/lib/layout.js` | An action as a region ranks it: the action, its id and whether the layout pins it. |
| `rankedActions` | `/lib/layout.js` | `actions` as a region draws them under its layout `entry`: less the hidden, the pinned first in `pinned`'s order, then the rest in board order. |
| `rankedBadges` | `/lib/layout.js` | The badges folds add beside `subject`, most severe first, in board order within a tone. |
| `rankedLines` | `/lib/layout.js` | The lines extensions add to the worker of `card` under its layout `entry`: less the hidden, pinned capabilities first, then fold order. |
| `rankingOf` | `/lib/palette.js` | What ranking reads from where the viewer stands. |
| `rankPalette` | `/lib/palette.js` | The entries in groups for `query`: with nothing typed, the opening groups and the catalog; else each entry that matches, by score within its group, the groups by their best entry, Learn's capped. |
| `rankSpawnPick` | `/lib/palette.js` | `spawnPickEntries` for `query`: with nothing typed, one group, the selected worker's floor first, then those picked lately, the latest first, then the rest in the board's order; else ranked as the palette ranks. |
| `RateLimit` | `/lib/board.js` | One of an account's limits: its window (`kind`), the percent used and when it starts again. |
| `RateLimitsReading` | `/lib/extension.js` | A reading of kind `tower/rate-limits`: other members of its fact are its provider's. |
| `reachesServers` | `/lib/cards.js` | Whether a page served at `hostname` (`location.hostname`) reaches a worker's servers (`serverUrl`). |
| `READ_BYTES_LIMIT` | `/lib/extension.js` | The most `ctx.read` answers of a file that isn't text, in bytes: 20 MB, the most the user lets an export take from one file. |
| `ReadBytes` | `/lib/extension.js` | A file a core read serves, of a type that isn't text, as `ctx.read` answers it: its media type and its bytes, for a file of at most `READ_BYTES_LIMIT`. |
| `readChanges` | `/lib/changes.js` | Reads a worker's Changes under a scope, with the viewer's marks on each repo: what the executor of the Changes' `read` (`reading`) reads. |
| `ReadEffect` | `/lib/machine.js` | `read` asks the executor to read `slot` at `key` and dispatch `got` or `failed` with `n`; `draw` follows a read that landed or failed. |
| `ReadEvent` | `/lib/machine.js` | What moves held reads: a slot wanted at a key or read again, and a read landing or failing. |
| `reading` | `/lib/machine.js` | The executor of `read`: what `read` resolves to lands, why it rejects fails. |
| `readmeHtml` | `/lib/markdown.js` | An unvetted README as HTML safe in any element of class `md`, with soft breaks flowing as spaces and explicit hard breaks preserved. |
| `readmeRefs` | `/lib/markdown.js` | Every address a README names, as written, in the order it names them: its images (markdown and raw HTML) and its links, as `readmeHtml` hands them to its `refs`. |
| `ReadmeRefs` | `/lib/markdown.js` | Where a README's images and links go, as its caller resolves each `href` as written: an image drawn from `src`, or shown as a link to `href` (a remote image the user keeps unloaded), or as its words alone (`undefined`, such as a file it names that isn't there); a link followed at the address returned, or its words alone. |
| `Reads` | `/lib/machine.js` | Every slot's read, by slot, and the number the last read started took. |
| `readsText` | `/lib/view.js` | Whether a renderer reads the item's text to show it. |
| `readViewer` | `/lib/viewer.js` | The viewer's record as `get` (`tower.store.get`) answers each key: `null` or `undefined` for one never kept. |
| `reapAsk` | `/lib/cards.js` | What a renderer asks before ending everything a worker left running. |
| `Reduce` | `/lib/extension.js` | A stream's fold: `step` takes each fact in order, from `init`. |
| `reducedMotion` | `/lib/viewer.js` | Whether the page moves less: as the viewer set it on the root (`data-motion`), or else as the system does. |
| `REF_SCHEME` | `/lib/board.js` | The scheme an inline reference's link carries. |
| `referenceCss` | `/lib/view.js` | Nested rules for reference links and document buttons. |
| `referencedIn` | `/lib/view.js` | The message numbers and channel names a message's words name where a reader links them: `m412` and `#releases` in its prose (`proseOf`), outside code, fences and links, each once in the order first written. |
| `RefLinks` | `/lib/view.js` | A link's attributes to what a reference in a message's words names: a channel by its name, a message by its number; none for one that names nothing the user can open. |
| `refreshRead` | `/lib/machine.js` | Reads `slot` at `key` now, holding what it holds until the read lands. |
| `refusalSaid` | `/lib/answer.js` | A refusal of `ask/answer` or `ask/trust` in words, by its code: what can be done where the viewer is. |
| `Region` | `/lib/layout.js` | A place a renderer draws for subjects of one kind. |
| `RegionHandle` | `/lib/view.js` | A region a view asked the kit for: `update` with its subject as it stands; one holding views is handed `show`, a subject below its own, true when a view in it took it (a tabs region opens that view's tab), `visible`, whether the view holding it is seen, which it passes to the views it shows (@since 1.111), and `options`, the options it was asked with as they stand now (@since 1.113). |
| `RegionOptions` | `/lib/view.js` | What a view asks a region for beside its subject: one holding views takes each view's options by view id, laid over the layout's; one holding contributions takes `omit`, the commands (`<cap>/<name>`) it leaves out. |
| `regionsOf` | `/lib/layout.js` | Every region `renderer` draws: its own, then those of the started extensions. |
| `relativeHref` | `/lib/markdown.js` | Whether a link or an image names a path relative to the document it is in: no scheme, no leading slash, no lone `#fragment`. |
| `Renderer` | `/lib/board.js` | A renderer as the tower serves it: `available` while its entry exists, which for a built renderer means it was built; what its `renderer.json` declares (`Declared`, since 1.101) when it has one for its entry, or `problem`, why that file declares nothing; `configLayout`, the config's `layout` for it (since 1.104), `{}` when it sets none; `layoutProblems`, what is wrong with that layout against the regions it and the extensions that would start declare, when it declares regions (since 1.138): a region with a failing key is drawn by its default. |
| `RENDERER_VIEW` | `/lib/layout.js` | The core's view of a `renderer` subject: the renderer framed, at the hash its location's one arg holds. |
| `rendererGlyphOf` | `/lib/layout.js` | The glyph a renderer's `renderer.json` names: one of the core's icons, or an SVG below its root; none when it names none. |
| `rendererLayer` | `/lib/view.js` | A renderer's own CSS in its cascade layer: over the design and the tower's elements, under views' styles and themes, as the tower page's own sheet is. |
| `rendererLocation` | `/lib/layout.js` | The location of the renderer `name` framed at its own `hash` (without its `#`), `''` for where it opens. |
| `renderersHtml` | `/lib/cards.js` | The way to the listed renderers: this one named, a built one a link, one not built named with why. |
| `rendererSubject` | `/lib/board.js` | A renderer the tower serves, as `GET /renderers` lists it: a viewer subject, a child of the board, `renderer:<name>`, which the core's `tower/renderer` draws framed. |
| `rendererUrl` | `/lib/cards.js` | Where a declared renderer is served. |
| `replacingView` | `/lib/layout.js` | The view a renderer opens where it offers core view `id` as a place to go: the one view of a started extension that replaces it (`replaces`), else `id` itself. |
| `Replies` | `/lib/extension.js` | Each command's reply. |
| `RepoChanges` | `/lib/changes.js` | One repo's changes. |
| `repoName` | `/lib/files.js` | A repo as the Changes pane and anchors name it: the folder of its main checkout, also for its worktrees. |
| `resetLine` | `/lib/cards.js` | `resets in 1h 12m`, `resets Sun 22:00`, or `reset since` the reading. |
| `resetWhen` | `/lib/cards.js` | When a limit resets: `in 1h 12m` within a day, `Sun 22:00` further off; undefined once it has passed. |
| `resumeAfterSendHome` | `/lib/cards.js` | The resume call for a worker just sent home or the reason it is unavailable. |
| `resumeAllAsk` | `/lib/cards.js` | What a renderer asks before resuming every stranded worker of a floor (`strandedOf`), naming each and how it resumes. |
| `RESUMED_IDLE` | `/lib/brief.js` | What a viewer reads beside a `resumedIdle` session: `mark` short, `means` in full. |
| `resumedIdle` | `/lib/brief.js` | Whether a worker's session `n` (from 1) was a resume given no prompt of its own: its conversations hold only the turns it resumed, and its last screen reprints them. |
| `resumesRow` | `/lib/cards.js` | The session a worker's conversation came from, as label and value, its start in `when`'s words: its own earlier session when the callsign carried over; none when it resumes nothing. |
| `resumeStranded` | `/lib/cards.js` | Resumes each of `stranded` in turn through `run`, past any that fails, carrying on the cut-off; answers what to tell the user. |
| `Ring` | `/lib/cards.js` | How often a viewer wants a wait rung: once as it begins, again every `REMIND_MS` while it waits unwatched, or never. |
| `risky` | `/lib/cards.js` | How many worktrees a floor holds that would lose work if removed, git can't read, or whose folder is gone. |
| `rowsMatching` | `/lib/view.js` | The rows whose title, first line and meta hold every word of `query`, any case. |
| `ruleWords` | `/lib/time.js` | A rule in words, every cron of it, or its period (`every 5 minutes`): `weekdays at 09:30 and 15:00 (New York)`, `hourly on the hour from 08:00 to 19:00 on weekdays`. |
| `runActionOn` | `/lib/layout.js` | Runs the action extensions offer on `on` by its id, `<cap>/<name>`, as a press of its button does: a destructive one confirmed first (`kit.confirm`), a command through `runCommandWith` with `kit`, a verb as the tower's call. |
| `runAdded` | `/lib/layout.js` | Runs an extension action for a press, confirming destructive actions and marking accepted ones seen. |
| `runCommandWith` | `/lib/layout.js` | Runs a client command on `subject` with what the renderer running it lends (`kit`, since 1.104): imports its module from `/x/<cap>/` and calls its export with the tower, the board, `target`, the subject, the action's `args` and the kit. |
| `RunResult` | `/lib/extension.js` | A command `ctx.run` ran to its end: `exit` its code, `null` when a signal ended it (`signal`); `timedOut` when the tower killed it at its timeout. |
| `runtimeIcon` | `/lib/view.js` | A worker's face by the runtime it runs (`Card.runtime`): its runtime's mark, or a shell for a runtime the tower doesn't name. |
| `runVerb` | `/lib/board.js` | Calls a verb an extension offers, with its call: no subject needed, the call holds what it acts on. |
| `Said` | `/lib/mentions.js` | A message as far as mentions rank by it: who wrote it, by worker key, and when. |
| `saidKeys` | `/lib/brief.js` | The keys of a brief's prompts and every message written on the way and as its answers, in reading order: never a tool call. |
| `saidSubject` | `/lib/board.js` | A prompt or an answer as a renderer draws it, a child of its conversation: a viewer subject, never on the board. |
| `saidText` | `/lib/brief.js` | The text of a prompt, answer or step of a brief by its key, as written. |
| `saidWhat` | `/lib/brief.js` | What a prompt, answer or step of a brief is, in words, by its key: "the prompt", "the message", the agent's words by `agent`, its runtime's label. |
| `satellitesOf` | `/lib/cards.js` | The worker's subagents to draw at `now`: those running, and those that ended a turn under `SUBAGENT_FADE_MS` ago, oldest first. |
| `sawAll` | `/lib/viewer.js` | `seen` with `ids` added, or `undefined` when it holds them all already, so a renderer writes only on a change. |
| `sayAnswering` | `/lib/view.js` | Says that the view in `host` shows, or no longer shows, where its worker is answered: a bubbling `answering` event, its `detail` whether it does. |
| `Scale` | `/lib/layout.js` | The room a view is drawn in, from a `chip` to a `pane`. |
| `Scheme` | `/lib/design.js` | A colour scheme: `light` or `dark`. |
| `scopeOf` | `/lib/changes.js` | The scope a worker's changes are read at: `all` until the viewer picks another. |
| `screenBody` | `/lib/settings.js` | Each group's buttons on screen or in the menu only, the rows of `screenSection`. |
| `ScreenGroup` | `/lib/settings.js` | A group of a renderer's buttons, a region it labels: on screen, or in the menu only. |
| `screenGroups` | `/lib/layout.js` | Each region the renderer labels that isn't a stack of views, its buttons on screen or in the menu only (`LayoutEntry.onScreen`). |
| `screenSection` | `/lib/settings.js` | Each group's buttons on screen or in the menu only (`LayoutEntry.onScreen`), a choice marked `data-on-screen` inside its row's `data-screen-region`. |
| `scriptSafe` | `/lib/modules.js` | Text for inside a `<script>`: no end tag and no comment opener the parser would read there. |
| `section` | `/lib/settings.js` | One section of the settings popover: a title, what it is about, and its body. |
| `SectionChoice` | `/lib/settings.js` | A section the sidebar could draw: its view, its label and how it is drawn now. |
| `sectionChoices` | `/lib/layout.js` | The sections `region` could draw on the board, the hidden ones included, each open, folded or off as `layout` says. |
| `sectionLabels` | `/lib/markdown.js` | What each section's row in a gutter reads, naming exactly one section: its heading; for section 0, the heading it opens with (a title above the headings it is split at), else "Before the first heading", or "The whole document" when it is the only one. |
| `sectionRegions` | `/lib/layout.js` | The regions whose sections a viewer opens, folds or turns off: a labelled stack of views (arity `all`) drawn in place, not one that asks views in by name (`optIn`) nor one whose entries open elsewhere (`opens`). |
| `sectionsBody` | `/lib/settings.js` | Each section open, folded or off, the rows of `sidebarSection`. |
| `sectionsHtml` | `/lib/markdown.js` | Each section of a markdown file served at `url` as html for a frame without scripts, as `documentHtml` draws the whole, in `sectionsOf`'s order. |
| `sectionsOf` | `/lib/markdown.js` | A document's sections, as `split` cuts it: each one's place, heading and markdown. |
| `SectionState` | `/lib/settings.js` | How a section of the sidebar is drawn for the viewer: open, folded to its heading, or off. |
| `sectionSubject` | `/lib/board.js` | A section of a document a renderer draws (`sectionsOf` of `/lib/markdown.js`), a child of the subject whose document it is part of (`of`, a showing or an item), with its heading (section 0's title), its markdown and the document's type. |
| `sectionViews` | `/lib/layout.js` | The views a region of arity `all` draws, each as a section of its own (`board.sections`): those it offers on the board, in its layout's `order`, the rest after in their own. |
| `seenCall` | `/lib/cards.js` | The call that marks the worker on `card` seen up to its turns, when `board` holds it finished: a renderer makes it as the user opens the worker, on any device. |
| `seenMarker` | `/lib/viewer.js` | What marks actions seen by the viewer for a renderer: `keep`, told the whole `seen` when any of them was new to them. |
| `seenOf` | `/lib/viewer.js` | What the viewer has seen: `kept`, their record's `seen`, or everything `offered` (`offeredIds(board)`) while nothing was ever kept, so a fresh tower, or a window whose store keeps nothing, shows nothing as new. |
| `sendHome` | `/lib/view.js` | Asks before sending the worker and its running crew home, deepest first. |
| `sendHomeAsk` | `/lib/cards.js` | What a renderer asks before sending `c` home with `sent`, those its `send-home` calls end, naming who is mid-turn. |
| `sendTarget` | `/lib/board.js` | Who Send reaches on a checkout's thread: the worker the viewer `picked`, else the most recently active in the checkout. |
| `sendTargets` | `/lib/board.js` | Who a checkout's review notes can be sent to: the workers on duty in that checkout, the most recently active first, then the floor's other workers on duty by start. |
| `sentHome` | `/lib/board.js` | Those `send-home` ends: the worker and everyone under it that it kills, each a card, the worker first; none once it no longer offers `send-home`. |
| `SERVERS_UNREACHED` | `/lib/cards.js` | Why a page that doesn't reach a worker's servers offers none to open. |
| `ServerTimings` | `/lib/extension.js` | Recent server timings from GET /perf. |
| `serverUrl` | `/lib/cards.js` | A server a running worker listens on is framed at the machine's `localhost`, which reaches it on IPv4 or IPv6, and only from a page served on that machine's loopback too: elsewhere (the phone through the network) `localhost` is the viewing device, and an https page frames no http one. |
| `sessionIo` | `/lib/terminal.js` | A worker's terminal through the tower, for `mountTermView`: the session `id`'s stream, its size and keys, the files dropped on it and the paths written in it, read from `cwd`. |
| `sessionLabel` | `/lib/brief.js` | "session 2 of 3 · Oct 6, 21:40" |
| `SessionRef` | `/lib/board.js` | A session by id, with the callsign of the worker it ran as. |
| `SessionShare` | `/lib/stats.js` | One session's part of the window, counted as the summary counts them: its main loop's turns that started in it and their hours, its spend, its longest such turn and its longest wait on the user answered in it (from its `Stop`). |
| `SessionTimeline` | `/lib/board.js` | One session of a worker's lineage over its log: each status it entered, as the card's `status` and `enteredAt` read while it ran, and each change of its context use, oldest first. |
| `sessionWhen` | `/lib/brief.js` | A session's start as "Oct 6, 21:40", in the viewer's time zone. |
| `SettingChoice` | `/lib/settings.js` | One value a setting takes among a few: the value, the word on it, and what choosing it does. |
| `SETTINGS_TABS` | `/lib/board.js` | The tabs of the settings dialog (`tower/settings`), each the place of its region `settings.<tab>`. |
| `settingsCss` | `/lib/settings.js` | The popover's look, under `.settings-pop` (the popover element) and `.settings` (its content). |
| `settingsFormCss` | `/lib/settings.js` | The look of the rows, under `.settings` (`settingsCss`). |
| `settingsFormHtml` | `/lib/settings.js` | The rows of an extension's settings `offered`, each control holding its system value from `values`, `floors` those a floor sets of its own by key, `why` a field's refusal by key: what an extension's own view draws too, inside a section (`section` of `/lib/settings.js`). |
| `settingsHtml` | `/lib/settings.js` | The popover's content: the sections a renderer offers, in order. |
| `settingsOf` | `/lib/board.js` | The settings of the extension providing `cap`, as they stand on the system. |
| `settingsSubject` | `/lib/board.js` | A tab of the settings dialog, the subject its region (`settings.<tab>`) is on, a child of the board: the views a dialog of settings draws as its sections are on it, and read which tab they are in from it. |
| `SettingsTab` | `/lib/board.js` | A tab of the settings dialog. |
| `settingUnset` | `/lib/settings.js` | The config verb that takes extension `id`'s `key` out of the system's settings, as `config` holds it now: `config/remove` from the value it holds, or none when it holds none. |
| `settingWrite` | `/lib/settings.js` | The config verb that sets extension `id`'s `key` on the system to `value`, as `config` holds it now: `config/set` from the value it holds, else `config/add`, which makes the objects on the way. |
| `settledHtml` | `/lib/view.js` | Where work that no longer goes on stands, said once at the top of a panel: nothing beside it takes a note. |
| `settleEntries` | `/lib/brief.js` | Lets the browser skip the entries drawn in `root` while they are out of view, each once it has been laid out at its real size: run after each draw. |
| `shapesLoader` | `/lib/board.js` | A loader of the shapes the board's running extensions declare, through `get` (`tower.get`): each call gives every running capability's shapes, merged as `/schema`'s `shapes` holds them, and fetches only those whose `shapesFingerprint` moved since it last did, so restarting one extension refetches that one alone. |
| `SHELF_ICON` | `/lib/view.js` | A shelf entry's icon by its kind. |
| `ShelfEntry` | `/lib/board.js` | Something kept on a project's shelf, to read or use beside its sessions: a page the project builds (`html`), a set of markdown files (`md`, a glob, in name order or `desc`), a web page shown in place (`url`), such as a local server's UI, or one opened in a new tab (`link`), for pages that refuse to be framed, such as claude.ai artifacts, a declared renderer framed as a page (`renderer`, its name), or an item of one of the project's collections (`item`, `<collection>/<id>`, the id its file name): a markdown item is read like an `md` entry's file, any other is framed like an `html` entry's page, alone. |
| `shelfKind` | `/lib/cards.js` | How a shelf entry is drawn and opened: an `item` entry is read as markdown when it is one, framed as a page otherwise. |
| `shelfPage` | `/lib/cards.js` | The page an `html` or `item` entry frames, as its `/shelf/<project>/<n>/<file>` names it. |
| `shelfPaths` | `/lib/cards.js` | The files an entry's head offers on disk, for Finder and the editor: the file a page or an item shows (Reveal in Finder shows its folder), or the folder of a markdown glob. |
| `ShelfSelf` | `/lib/client.js` | The shelf entry a page was opened from: the `n`th entry of `project`'s shelf. |
| `shelfSource` | `/lib/cards.js` | Where an entry's content comes from, as the config names it: a path, a glob, a URL, a renderer's or an item's. |
| `SHELL_SCROLLBACK` | `/lib/terminal.js` | Lines of history a shell's screen keeps above its rows, sent with every snapshot. |
| `shellIo` | `/lib/terminal.js` | A shell's terminal through the tower, as `sessionIo` is a worker's, the lines it keeps the viewer's to scroll. |
| `ShellPlace` | `/lib/spawn.js` | A directory a shell can start in: a floor's hub or repo, or a repo of one of its worktrees. |
| `shellPlaces` | `/lib/spawn.js` | Where a new shell can start, floor by floor, `first`'s floor ahead of the rest (the one in view): each floor that offers `shell`, its hub and repos, then each worktree's repos. |
| `ShellStream` | `/lib/terminal.js` | A snapshot of the shell's screen, then its output, resizes and exit as they happen. |
| `shellWhere` | `/lib/cards.js` | Where a shell runs, by its floor's name: the hub alone, any other directory by its base name after. |
| `shownFrom` | `/lib/brief.js` | The session a showing came from while its worker has run as more than one: `mark` short ("s1"), `label` in full ("session 1 of 2 · Oct 6, 21:40"). |
| `shownHref` | `/lib/cards.js` | Where the showing is served: a file through the tower, by the session that showed it; a page at its own address. |
| `shownKey` | `/lib/cards.js` | One showing of a target: showing it again is a new one, so closing one leaves the next of the same target open. |
| `shownOf` | `/lib/layout.js` | The subject a pane `shows`, as the location names it, for the tab's view's `show`: its key, and `value` holding only its `fragment`. |
| `shownSubject` | `/lib/board.js` | Something a worker showed, by the moment it showed it, handed with its card and floor: a file with its text's read path and its type by its name, an address (a url or a link) with itself as its body and `ADDRESS_TYPE` (@since 1.115). |
| `shownTabHref` | `/lib/layout.js` | Where a showing opens in a browser tab of its own: a markdown file in the doc renderer, `/r/doc/`, drawn by `tower/document` on the showing's subject as the page draws it, the read that serves the file the location's one arg, for the tab to link it once the showing has left the board; anything else at its own address (`shownHref`). |
| `shownTitle` | `/lib/cards.js` | What a worker showed, named: its own title, else the file's name or the page's host. |
| `shownTitles` | `/lib/cards.js` | How a list of showings names each of them: as `shownTitle` does, but a file with no title of its own is named by its folder too while another such file in `list` has the same name (`distinctNames`). |
| `showServerCall` | `/lib/cards.js` | The call that puts a running worker's server, at `port`, beside it: the `show` verb, named by its program. |
| `sidebarSection` | `/lib/settings.js` | Each section of the sidebar open, folded or off on this screen, a choice marked `data-section-state` inside its row's `data-section-view` (`LayoutEntry.folded` and `hidden`). |
| `Sky` | `/lib/design.js` | The colours of the sky at one time of day. |
| `skyAt` | `/lib/design.js` | The sky at `hours` (0 ≤ hours < 24), between the two keyframes around it. |
| `Slot` | `/lib/extension.js` | A slot as its handler gets it: the slot's `name`, `at` (epoch ms), the floor of a `project`-scoped slot, and `key`, the subject a fold's slot is for. |
| `slotsBetween` | `/lib/time.js` | A rule's slots after `from` and up to `to` (epoch ms), oldest first: the union of its crons', or its period's multiples. |
| `slotWords` | `/lib/time.js` | A slot in words, on the wall clock of its rule's zone: `today 15:00`, `tomorrow 09:30`, `Fri 17:00`, `Oct 14 09:30`, and the zone's city when it isn't the reader's: `Fri 17:00 São Paulo`. |
| `SNOOZE_CHOICES` | `/lib/cards.js` | The choices in the order every renderer offers them, each with its label. |
| `snoozeCall` | `/lib/cards.js` | The call that snoozes the worker on `card` with `choice`, made at `now`. |
| `SnoozeChoice` | `/lib/cards.js` | How long a snooze lasts: an hour, three, till the next morning, or until the worker needs the user. |
| `snoozedKeys` | `/lib/cards.js` | The keys a snooze holds back on `board` (`board.snoozed`): of each snoozed worker, its answer (its `done` wait and its `finished` entry), and, under a snooze with a time, a wait that holds it or its stranding when that began by the time it was snoozed, so a snoozed question waits till later. |
| `SnoozedWorker` | `/lib/board.js` | A worker the user snoozed, as `Board.snoozed` holds it: `id`, its latest card; `at`, when it was snoozed (epoch ms); `until`, when it wakes, none while it waits to need the user. |
| `snoozeHeadHtml` | `/lib/cards.js` | What a worker's head says of snoozing it, beside its status: until when it is snoozed, which wakes it when pressed; else a snooze that opens the menu of how long (`chooseSnooze`), on a worker a snooze means something for. |
| `snoozeItems` | `/lib/cards.js` | What a snooze menu offers on the worker `id` of `board` at `now`: each choice, the time it wakes as its hint, after waking it on a worker snoozed, whom a new snooze takes from now. |
| `SnoozeMenu` | `/lib/view.js` | A `<tower-menu>` (`/lib-ui/menu.js`) a renderer holds for snoozing. |
| `snoozeOf` | `/lib/cards.js` | The snooze of the worker `id` standing on `board`, if it has one. |
| `snoozeSaid` | `/lib/cards.js` | How a snooze is said: `until 17:40`, `until Wed 9:00`, or `until it needs you`. |
| `snoozeUntil` | `/lib/cards.js` | When a snooze chosen at `now` wakes the worker (epoch ms): none for `needs`, which waits until it needs the user. |
| `Sound` | `/lib/cards.js` | A question to answer (a screen, a tool, a failure to look at) rings apart from an answer to read, and both apart from a policy's slot offered: no worker waits on that one yet. |
| `soundBody` | `/lib/settings.js` | How often a wait rings, and each sound to hear. |
| `SOUNDS` | `/lib/cards.js` | Each sound as a score every renderer plays its own way: notes in Hz, one after another `step` seconds apart. |
| `soundSection` | `/lib/settings.js` | How often a wait rings and its sounds, as a section of the popover (`soundBody`). |
| `SourceLines` | `/lib/view.js` | The lines of the source a top-level block was written on, first and last, from 1, as a mark before its html says them. |
| `sourceLinesIn` | `/lib/view.js` | The source lines `range` spans, read from the marks before each block inside `root` (`linesPicked`): those `sectionsHtml` writes in a document, and `markdownLined` and `markdownMentionsLined` in a message. |
| `sourcesHtml` | `/lib/view.js` | A message's sources, what it was written from, as a quiet row under its words: each by its kind's icon and name, its place, else where it is (the whole of both in its tip and accessible name), and the words it quotes folded under their cut first line, or, for lines of a file (since 2.207), drawn whole as code with each line's number. |
| `span` | `/lib/words.js` | A span to the minute: `<1m`, `40m`, `1h 12m`, `3d`. |
| `spanned` | `/lib/changes.js` | The pick of a drag from one line number (`data-pick`) to another of the same file, within the first line's hunk. |
| `spawnCall` | `/lib/spawn.js` | The request a form sends: a cut, or a start in the directory picked. |
| `spawnDefaults` | `/lib/spawn.js` | The form as it opens, and as a quick hire sends it: everything left to its default. |
| `SpawnEvent` | `/lib/spawn.js` | What moves the new-worker form. |
| `SpawnForm` | `/lib/spawn.js` | The new-worker form's values, named as its fields are. |
| `spawnIn` | `/lib/spawn.js` | Runs the new-worker form in `shell`, opened by dispatching `open`. |
| `Spawning` | `/lib/spawn.js` | The dialog: closed, filled in on a floor (`error`, why the last Start failed), or starting a worker while the tower answers (`shown`: still open; a second Esc closes it whatever the page asks; `stay`: it opens again on the same choices once the worker starts, @since 2.193). |
| `spawnPickEntries` | `/lib/palette.js` | The floors a worker can start on, each an entry that opens the new-worker form there: what the keymap's `spawn-pick` lists. |
| `spawnProblems` | `/lib/extension.js` | What is wrong with the spawn fields given, each problem at its path (`cut.name`): any field a spawn takes passes, and none is required. |
| `SpawnShell` | `/lib/spawn.js` | Where the form is drawn and shown: a modal dialog on a fine pointer, a sheet on a phone. |
| `spawnSource` | `/lib/spawn.js` | `on` as the form opens on it, its text read now; `undefined` for a subject with no text to prompt with (a floor, a worker, an image), on which the form opens empty. |
| `SpawnSource` | `/lib/spawn.js` | What the form is opened on: a subject's key, the version its `text` was read at when it has one, and how the form names it. |
| `spotSelector` | `/lib/changes.js` | The element a spot scrolls to: its line number, else its file. |
| `Start` | `/lib/extension.js` | The default export of an extension's server module. |
| `StartCtx` | `/lib/extension.js` | What `start` gets: who it is, its settings, timers and a log the tower clears and closes at halt, the board, and the calls. |
| `startedFrom` | `/lib/spawn.js` | A source as `spawn` and `spawn/unsent` take it: the subject and its version. |
| `StateEffect` | `/lib/machine.js` | The machine's next state. |
| `stateWith` | `/lib/history.js` | `state` holding `entry` as the tower's record, every other key of it kept. |
| `Stats` | `/lib/stats.js` | The system's numbers over a span of time (`/stats`), by bucket, and by floor and session. |
| `STATS_ALL` | `/lib/stats.js` | The Stats panel's tab that covers every project. |
| `statsHtml` | `/lib/stats.js` | Stats over a range, with a tab per scope the renderer offers: tiles, charts and spreads. |
| `statsQuery` | `/lib/stats.js` | The `/stats` query of a range ending now: every project's, so the All tab can stack them. |
| `StatsRange` | `/lib/stats.js` | How far back the Stats panel reads: today by hour, or the last 7 or 30 local days by day. |
| `Status` | `/lib/board.js` | What a worker does now. |
| `StatusChange` | `/lib/board.js` | The status a session entered, when (epoch ms): `blocked` names the screen a `blocked` session shows. |
| `statusLegendHtml` | `/lib/cards.js` | A legend of the counts by status, as two cells a row (a chip, then its meaning) for a grid of two columns. |
| `statusName` | `/lib/cards.js` | A stranded worker is `lost` (broken: it never logged an exit) or `stopped` (quiet: with the host, or killed from outside the tower), as its colour says, until the user lets it go, `mid-turn` when it was cut off (`cutOff`). |
| `statusTitle` | `/lib/cards.js` | What a worker's status says on hover. |
| `statusWord` | `/lib/cards.js` | A worker's status in a word or two, for a row that has no room for more: a stranded worker is `stranded`, its `statusName` on hover. |
| `stepped` | `/lib/machine.js` | A step's effects with the state it left, for a handler to return; a step that calls for nothing changed nothing. |
| `stoppedTurnLine` | `/lib/cards.js` | What is said once a worker's running turn was stopped (its card's `interrupt`). |
| `Stranded` | `/lib/cards.js` | A worker on duty stranded while nobody meant it to, that holds no wait of `needs`: `key`, `stranded:<id>`, names it. |
| `strandedKey` | `/lib/cards.js` | The key a stranded worker is dismissed by. |
| `strandedOf` | `/lib/cards.js` | A floor's stranded workers, waiting to be resumed or let go, the first started first. |
| `StreamFact` | `/lib/extension.js` | A fact at its moment, epoch ms, with its code, and its `writer` (@since 2.209): absent on a line written before writers were stamped, whose writer is unknown. |
| `StreamMsg` | `/lib/client.js` | What a watch hands its callback: a stream's messages, or the error that ended it. |
| `StreamOpens` | `/lib/extension.js` | The board streams opened since the tower started, from GET /perf/streams. |
| `SUBAGENT_FADE_MS` | `/lib/cards.js` | How long a subagent stays drawn once its loop ended a turn: it leaves, it isn't kept. |
| `subagentTitle` | `/lib/cards.js` | A subagent on hover: its type, its task, its model, how long it ran once it ended, its tokens and how it ended. |
| `Subject` | `/lib/board.js` | A subject of the board, anything extensions fold and contribute to and commands run on (decision `extensions`): its `kind`, its `key` on `board.adds`, the floor it is on, and `value`, what a fold is handed. |
| `SUBJECT_MENU` | `/lib/elements.js` | The id of the one subject menu a page holds: every subject's area and button open it. |
| `subjectAreaHtml` | `/lib/elements.js` | A subject's own markup, `html`, made the place its menu opens: a right-click, the context-menu key on what is focused in it, or a long press opens the subject menu for `key` (a subject key, `card:<id>`) at the pointer. |
| `subjectAt` | `/lib/board.js` | The subject `key` names on the board now, as its constructor names it: a card, a conversation, a showing, an item, a collection, a shelf entry, a document by home (@since 2.161) or checkout-qualified key (@since 2.164), a floor, a command's limits (@since 2.84), the board, or an entry of a running extension's own kind. |
| `subjectBadgeHtml` | `/lib/view.js` | What the extension owning a claimed link's kind says of it, after the link: its first badge as a lamp in the badge's tone as text on paper, so the lamp holds 3:1 in every theme, and its label in quiet words. |
| `subjectButtonHtml` | `/lib/elements.js` | The ⋯ button that opens the subject menu for `key` from a press or the keyboard, named `label`; its id is `domId(<place>/menu, key)`. |
| `subjectHtml` | `/lib/elements.js` | A subject's markup, `row`, as an area at `place` with its ⋯ button, named `label`, drawn at its end. |
| `subjectKey` | `/lib/board.js` | A subject key read, or why it doesn't: a kind the grammar has, what follows its colon in that kind's shape, and a place in a place's shape. |
| `SubjectKey` | `/lib/board.js` | A subject key read: the key as written, its `kind`, the `subject` it names as the board and the subject constructors spell it (decoded), and its `place` where it has one. |
| `subjectLabelHtml` | `/lib/view.js` | A claimed link as a label of its message, derived as the message is drawn, so it follows the subject as it changes: its name and its first badge's words, as a worker reading the message sees them (`acme/widgets#412 merged`), in that badge's tone, opening the link; the badge's hint is its tip. |
| `subjectLampHtml` | `/lib/view.js` | The lamp of `subjectBadgeHtml` alone, for a link in a message, whose labels say the badge's words (`subjectLabelHtml`). |
| `subjectMenu` | `/lib/palette.js` | The menu of the subject `key` names (`floor:<project>`, `card:<id>`, `shown:<card>/<at>`, a kept item's `item.<collection>:<project>/<id>`, a floor's collection's `collection:<project>/<id>`, @since 2.188, a document's `doc:<project>/<repo>/<path>` or its copy's `doc-copy:<checkout>/<project>/<repo>/<path>`, @since 2.190) as the board holds it now: its verbs, each run with the call the board offers; then what it holds: a floor its archive, collections, shelf, repos (a shell, the editor and the web page of each) and what extensions offer on it; a worker its branch and id to copy (@since 2.%NEXT:tower%), its showings, earlier conversations and extensions' actions, its processes one verb; a showing a browser tab, its worker's tab and extensions' actions; a kept item its file, a browser tab, deleting it and extensions' actions; a collection every item, its folder and extensions' actions; a document a browser tab, its file and extensions' actions; a message the renderer holds (`message:<n>`, `ctx.held`, @since 2.190) its markdown copied and extensions' actions; a checkout file the renderer holds (`file:<card>/<repo>/<path>`, `ctx.held`, @since 2.209) its file in Finder and the editor, its path copied, "Open with" and extensions' actions. |
| `SubjectMenu` | `/lib/palette.js` | A subject's menu: what it is called, and its groups, each with something in it. |
| `subjectMenuHtml` | `/lib/elements.js` | The page's subject menu, drawn once: its owner fills it for the subject it opens for, on `payloadchange`. |
| `subjectMenus` | `/lib/palette.js` | Wire the renderer's one `subjectMenuHtml()` element outside anything that redraws. |
| `SubjectMenusDeps` | `/lib/palette.js` | What the renderer lends its subject menu, read when it opens or a pinned line runs. |
| `subsectionsOf` | `/lib/markdown.js` | A document's sub-sections, by the parse that cuts its sections, in source order: one for each top-level heading deeper than the level it is split at, but the one section 0 opens with, which titles it and is its part already. |
| `subsectionSubject` | `/lib/board.js` | A sub-section of a document a renderer draws (`subsectionsOf` of `/lib/markdown.js`): a heading below the level its sections are cut at, with what it heads, a child of the subject whose document it is part of, beside its sections. |
| `swatchHtml` | `/lib/view.js` | A hue's square, before a title or a callsign: hidden from assistive technology, since the name beside it says who it is. |
| `Tab` | `/lib/view.js` | A view's `tab` export. |
| `tabRegions` | `/lib/view.js` | A view host's tabs fill. |
| `tabRegionsCss` | `/lib/view.js` | The worker tab row, showing controls, overflow forms and panels. |
| `TabRegionsDeps` | `/lib/view.js` | A renderer's readers and handlers for the worker tab row. |
| `tabsHtml` | `/lib/elements.js` | A `<tower-tabs>` with the id `id`, named `label`, showing the tab `value` (the first when null); fill each panel by `panel(value)` once it is in the page. |
| `TabsTab` | `/lib/elements.js` | A tab of a `<tower-tabs>`. |
| `TabWords` | `/lib/view.js` | What a view's tab says beside its label in a tabs region: a tally (`text`, its own `tip`, `tone` `unseen` drawn louder) and the tab's tip (`hint`, over the view's words). |
| `Tag` | `/lib/modules.js` | A start tag as written: where it starts and ends in the page's text, and whether it closes itself (`/>`). |
| `tagOf` | `/lib/words.js` | A collection item's tag: two words hashed (FNV-1a) from its id, `copper-heron`. |
| `tagsOf` | `/lib/modules.js` | A page's start tags, each with its attributes, outside comments; the text of each `<script>` and `<style>`, which is read as text, not as tags, so a `<!--` in a script is the script's; and `markup`, the page with its comments and those texts blanked, where an end tag found is one the parser reads as markup. |
| `TermFont` | `/lib/terminal.js` | A terminal's face and its size in px. |
| `terminalFont` | `/lib/terminal.js` | The face as the root's `--mono` resolves it (tower.js puts the viewer's pick before the shipped face), at the size they drive at. |
| `TerminalMsg` | `/lib/client.js` | The screen stream as an interactive terminal opens it: its snapshot says how many other terminals are open on the session. |
| `terminalTheme` | `/lib/design.js` | The terminal's theme in a scheme as the design defines it, for surfaces that read no CSS (a canvas). |
| `TermMode` | `/lib/terminal.js` | How the view holds the PTY, for the renderer to say. |
| `TermView` | `/lib/terminal.js` | The view: waiting for its snapshot, following the PTY at a font that fits, holding the PTY at the size it set, or a PTY that no longer runs, read-only. |
| `TermViewHandle` | `/lib/terminal.js` | A terminal as `mountTermView` mounted it, for its renderer to focus, recolour and close. |
| `TermViewIo` | `/lib/terminal.js` | What a view needs of its renderer. |
| `TEXT_CONTRAST` | `/lib/design.js` | The contrast text needs on its surface (WCAG 1.4.3), which every text tier of a theme reaches. |
| `textOf` | `/lib/board.js` | A subject's text: its `body`, or what its read path `text` reads. |
| `ThemeApi` | `/lib/client.js` | `tower.theme`: which base theme this renderer draws, the viewer's choice on this screen over the config's. |
| `ThemePick` | `/lib/client.js` | A theme as a choice names it: the id of one an extension offers the renderer (`board.offeredThemes`), or `null` for the renderer's own look. |
| `threadHome` | `/lib/view.js` | The place a thread belongs to, by its root, as Messages names places: its home, except a direct message's, which lives in an inbox and belongs to the direct messages with the worker on the other side, `@<worker key>`, as messaging pairs them: a thread in the user's inbox with the worker its root is from or to, one in a worker's inbox that the worker opened. |
| `threadKinds` | `/lib/board.js` | The own kinds whose subjects are homes: each started extension's that declares `threads`. |
| `ThreadKinds` | `/lib/board.js` | The own kinds, `<cap>.<kind>`, whose subjects are homes, each with where its subjects sit (`in`). |
| `threadSubject` | `/lib/board.js` | A messaging thread by its root message number. |
| `THUMBNAIL_TYPES` | `/lib/files.js` | The image types the tower draws a thumbnail of (`thumbnail/<id>/<path>`): what `sips` reads among `MEDIA_TYPES`. |
| `tickSince` | `/lib/brief.js` | Ticks the live timers drawn in `root` to `now`. |
| `tidiedLine` | `/lib/cards.js` | What Tidy did, in a line. |
| `tidyAllAsk` | `/lib/cards.js` | What is asked before a floor is tidied whole: every row, and what is done to it. |
| `TidyEntry` | `/lib/extension.js` | Something a floor's Tidy would do for an extension, by `key`: listed with the core's, applied by its owner. |
| `tidyLine` | `/lib/cards.js` | A floor's Tidy in a line, before the press: `Tidy: 4 leftovers, 2 finished hires, 1 landed thread`. |
| `TidyPlan` | `/lib/board.js` | A floor's Tidy, as listed: the removable worktrees and absorbed kept branches by name, the processes and workers to end (`prunable`), and the logs to archive (`oldLogs`): the floor's sessions', and the closed months (`oldStreams`) of the floor's own streams and of the system's, which every floor's Tidy lists, and the archives to split in two (`unsplitLogs`) and whose screen recording to trim to its last frame (`oldScreens`). |
| `TidyRow` | `/lib/cards.js` | Each thing a floor's Tidy would do, as a row: what it is, what happens to it, and the call that does only that, the floor's plan cut down to this row (`POST /tidy` applies any part of the plan as listed). |
| `tidyRowAsk` | `/lib/cards.js` | What a renderer asks before doing one of Tidy's rows, or all of them. |
| `tidyRowHtml` | `/lib/cards.js` | A Tidy or edited landing row whose `.wt`, `.n` and `.st` classes the renderer styles. |
| `tidyRows` | `/lib/cards.js` | Each of the floor's Tidy rows: the core's, then each extension entry of `added` (`addedTidyOf`), applied by its extension. |
| `timeOfDay` | `/lib/words.js` | A moment's time of day in the viewer's locale: `5:48 PM`. |
| `TimerEffect` | `/lib/machine.js` | Fires `fire` once after `ms`, in place of any timer running under `id`; `timer/cancel` stops the one under `id`. |
| `timers` | `/lib/machine.js` | The executors of `TimerEffect`s, each loop its own. |
| `Tip` | `/lib/capabilities.js` | A capability or a pattern as a renderer shows it; `tipKey` names it among both, as a dismissal keeps it. |
| `tipAt` | `/lib/capabilities.js` | The tip showing at `now` for a viewer whose page drew `seed` as it loaded: the next one every `TIP_MS`. |
| `tipKey` | `/lib/capabilities.js` | The key a tip is dismissed by. |
| `tipsBody` | `/lib/settings.js` | Whether tips show, and the tips dismissed for good brought back. |
| `tipsOf` | `/lib/capabilities.js` | Capabilities and patterns as one list, a pattern after every three capabilities, those `dismissed` (by `tipKey`) left out. |
| `tipsSection` | `/lib/settings.js` | Whether tips show, as a section of the popover (`tipsBody`). |
| `TITLE_CHARS` | `/lib/cards.js` | The longest title a surface draws, in characters, on a floor where the titles extension's `length` says none. |
| `titleChars` | `/lib/cards.js` | The longest title a surface draws on `floor`, in characters: the titles extension's `length`, the same that Set title… takes, else `TITLE_CHARS`. |
| `titleIn` | `/lib/words.js` | A markdown or text item's first line, an html item's `<title>`: what the user would call it. |
| `toaster` | `/lib/chrome.js` | Turns `stack`, an empty element of the page, into its toasts, answering the function that shows one. |
| `toastsCss` | `/lib/chrome.js` | The stack's look, from the design's tokens. |
| `toggleLine` | `/lib/extensions-panel.js` | What turning an extension off (`off`) or on would do, in a sentence, from `extensions/preview/toggle`'s answer: the others that stop or start, turned off those that keep running without it (an `unmet` note on `wants.<provides>` gained), and turned on why it would not start itself. |
| `toolbarButtonHtml` | `/lib/elements.js` | The page's own `button` html made a button of a `<tower-toolbar>`. |
| `toolbarHtml` | `/lib/elements.js` | A `<tower-toolbar>` named `label`: put its buttons in its `body` once it is in the page, each through `toolbarButtonHtml`. |
| `toolCallHtml` | `/lib/brief.js` | A tool call read (`tool/<id>/<call>`): each field of its input as given, the check it met, and how it ended. |
| `toolCallSettled` | `/lib/brief.js` | Whether a tool call read is how it ended, to keep for every draw after: one still running is read again when opened. |
| `toolHtml` | `/lib/cards.js` | A tool's name in bold followed by its target, both escaped. |
| `Touches` | `/lib/board.js` | What a permission is about: the command it runs, the path, url or pattern it reads or writes, or, for a tool whose input names none of them (an MCP tool's), its whole `input` as indented JSON. |
| `Tower` | `/lib/client.js` | `window.tower`, from `/tower.js`. |
| `TOWER_WIDE` | `/lib/board.js` | The folder under the collections root that holds the tower-wide collections, those of no one floor. |
| `TowerIo` | `/lib/terminal.js` | What a terminal does through the tower, of what it asks (`TermViewIo`): the rest is the renderer's. |
| `transitions` | `/lib/cards.js` | The waits that began and the waits that ended between two boards. |
| `traysInOrder` | `/lib/view.js` | A floor's collections as its trays are laid out: by `order`, the lowest first, those with none after, as the board lists them. |
| `TriggerCall` | `/lib/extension.js` | A call a trigger asks for: a verb by its qualified name, and its input. |
| `type` | `/lib/design.js` | The three faces, each a font stack: `display` for headings and names, `ui` for text, `mono` for code. |
| `typeAtCaret` | `/lib/view.js` | Types `text` into `field` over its selection, a space apart from the text around it, the caret after it: as a terminal takes a file's path pasted in. |
| `typedInto` | `/lib/keys.js` | Whether the key press `e` went to something that takes typing: a text field, a select, or editable content such as an element's contenteditable surface. |
| `Unresolved` | `/lib/modules.js` | An import left as written: its specifier, the file that wrote it (null for the page's inline module), and why: a bare name no import map entry maps, or the caller's refusal. |
| `Unresumable` | `/lib/board.js` | Why a past worker can't be resumed where it ran: its cwd is no longer one of its floor's folders (`outside`: the floor's dirs moved, or it left the config), or it is a worktree whose folder is gone and that a resume can't restore (`gone`: `restoreOf` says why). |
| `UNRESUMABLE_NAME` | `/lib/cards.js` | Why a past worker can't be resumed, in a word or two: history, said quietly. |
| `UNRESUMABLE_TITLE` | `/lib/cards.js` | Why a past worker can't be resumed, in full, for a tip. |
| `untestedFlagHtml` | `/lib/cards.js` | A worker's own flag beside its stats: `undefined` while its runtime's release is tested or unknown. |
| `untestedHtml` | `/lib/cards.js` | That line with its reason on hover, a span per runtime. |
| `Upload` | `/lib/view.js` | What uploads a file's bytes, base64, and answers the path it was copied to: a renderer's call to `upload`. |
| `uploadAll` | `/lib/view.js` | The paths `files` were copied to, uploaded one by one; refused whole, before any is read, when one is over the bound, the error naming it. |
| `uploadRefusal` | `/lib/view.js` | Why a file of `size` bytes can't be uploaded, or `undefined` when it can. |
| `usableConfigLayout` | `/lib/layout.js` | The config's layout for a renderer as it draws by it, the layer `layoutOf` takes as `configured`: `configLayout` less each region a `fail` among `layoutProblems` is about, a problem whose key names one of that region's fields. |
| `usd` | `/lib/stats.js` | Dollars, cents below $100. |
| `valueAt` | `/lib/machine.js` | The value a slot holds as read at `key`. |
| `valueOf` | `/lib/machine.js` | The value a slot holds, read at any key. |
| `Verb` | `/lib/extension.js` | A command of the API, by name. |
| `VerbAction` | `/lib/extension.js` | A verb offered on a subject with its input (`call`), qualified: `pulse/ping`. |
| `verbHint` | `/lib/cards.js` | A verb's hint for the worker whose card offers it: a resume of one whose worktree is gone says it recuts it. |
| `verbIcon` | `/lib/cards.js` | A verb's icon as html (`ICON`), for a verb whose words name one. |
| `verbLabel` | `/lib/cards.js` | A verb's label, as a button says it. |
| `Verbs` | `/lib/extension.js` | Each command's input. |
| `View` | `/lib/view.js` | A view as a renderer offers it: `id` `<cap>/<name>`, the kinds it mounts `on` and those it `shows`, the media types it `accepts`, the `scales` it draws at, the kit members it `needs`, the regions it declares inside it. |
| `ViewAct` | `/lib/view.js` | A control of the renderer holding a view, in the view's head, drawn as its `icon` (an `ICON` name) or else its label. |
| `viewCss` | `/lib/view.js` | The look of a main pane's view: the view's element a column, its head and body. |
| `ViewCtx` | `/lib/view.js` | What a view is handed as it mounts. |
| `viewDialog` | `/lib/view.js` | The region over the page (`board.dialog`), drawn in the `<tower-dialog>` that names it: one view at a time, the one display asked for, mounted as it opens, updated with each board and closed with the dialog, however it closes, or once its subject leaves the board. |
| `Viewer` | `/lib/viewer.js` | What a viewer keeps, alike in every renderer: what they dismissed, how they read, what they have seen. |
| `VIEWER_DEFAULT` | `/lib/viewer.js` | What a viewer's record says while they have kept nothing. |
| `VIEWER_KEYS` | `/lib/viewer.js` | Where `tower.store` keeps each field of a viewer's record. |
| `viewGlyphOf` | `/lib/layout.js` | The glyph a view's words name: one of the core's icons, or an SVG its extension serves; none when they name none. |
| `viewHost` | `/lib/view.js` | A view host (decision `ui-model`): what mounts views for a renderer, the page's and any sibling's. |
| `ViewHost` | `/lib/view.js` | What `viewHost` makes: views mounted, regions filled, and what tabs say. |
| `viewLayer` | `/lib/view.js` | `css` in the cascade layer every view's style shares, over the renderer's own sheet and under themes: what a view writes in its `<style>` when it doesn't use `viewCss`. |
| `viewOn` | `/lib/layout.js` | Whether a view's `on` holds `subject`: its kind, `item.*` for any collection's item, `collection.<id>` for that one collection. |
| `viewsOf` | `/lib/layout.js` | Every view: the core's, then each started extension's, in the board's order. |
| `Wait` | `/lib/board.js` | One wait of one worker. |
| `WAIT_SAID` | `/lib/cards.js` | Why a worker waits on you, as a screen reader says it. |
| `WAITING_MEANS` | `/lib/cards.js` | What counts as waiting on you, in words, for a tip. |
| `WAITING_NAME` | `/lib/cards.js` | The count of what needs you on the board but the extensions' asks, by `waitsOnYouOf`. |
| `waitingCards` | `/lib/cards.js` | Who waits on you, in the order to go to them. |
| `WaitsOnYou` | `/lib/cards.js` | What waits on the user, as every renderer counts and draws it. |
| `waitsOnYouOf` | `/lib/cards.js` | What waits on the user on `board`, what they dismissed and what a snooze holds back left out. |
| `WAKE` | `/lib/cards.js` | The value of a snooze menu's item that wakes the worker. |
| `wakeCall` | `/lib/cards.js` | The call that wakes the worker on `card`. |
| `washes` | `/lib/cards.js` | Whether a card draws its hue's wash: its extension asks for one, and the card isn't waiting on the user's answer. |
| `washing` | `/lib/cards.js` | Whether the board draws washes: a card carries a hue whose look is `wash`. |
| `washOf` | `/lib/design.js` | A hue's wash as OKLCH channels, for a card to take over its own background: `h`, the hue's angle in degrees, and `c`, a little of its chroma. |
| `watchedIn` | `/lib/attend.js` | The worker `a`'s viewer watches. |
| `watchFollow` | `/lib/brief.js` | Feeds a brief's machine the facts of `scroller`, the element that scrolls it: each scroll, and each change of size of the scroller or of what it holds, however it was drawn (morphed, or replaced whole). |
| `watchPickDrag` | `/lib/changes.js` | Wires a drag across the line numbers under `el`: `drag` is called with the line pressed and each other line of its file the pointer moves onto, `drop` when the button is let go after one. |
| `watchTips` | `/lib/chrome.js` | Shows each `data-tip` of `doc` in one tooltip. |
| `weekElapsed` | `/lib/cards.js` | How much of a weekly limit's window has passed, in percent: spending at an even pace, `percentUsed` would sit here. |
| `WEEKLY` | `/lib/stats.js` | The `kind` of an account's weekly rate limit. |
| `when` | `/lib/words.js` | A moment in the viewer's locale: `Oct 6, 21:40`. |
| `Where` | `/lib/modules.js` | Where a bundle failed, for the caller to name in its own words: the file by its id (null for the page's inline module) and the line, when esbuild says one. |
| `whereLineOf` | `/lib/cards.js` | Where a worker works, short: its floor, then its branch in a worktree or its folder off the hub, and `pairLineOf`. |
| `whereParts` | `/lib/cards.js` | Where a worker works, as the parts `whereLineOf` joins: `placeParts`, then `pairLineOf`, when known. |
| `whyNot` | `/lib/cards.js` | Why a verb can't run now because a daemon it needs is down, as a sentence: a renderer draws the verb disabled with it in place of leaving it out. |
| `wireAttach` | `/lib/view.js` | Runs the attach button `attachHtml` drew in `root`: the files picked go up through `upload`, its status saying so while they go, and each batch's paths to `take` as it is through. |
| `wirePrefs` | `/lib/settings.js` | Every setting `prefSections` draws in `el`: a choice on its `valuechange`, a face on its combobox's `valuechange` as Enter or a pick chooses, never as its box is emptied (Enter on the empty box is the shipped face), a field once its text differs from what it held when it took focus or last set its pref, on Enter, on leaving it and on `change` (a size's steppers). |
| `wireSpawn` | `/lib/spawn.js` | Runs the new-worker form in a modal `dialog` (`spawnIn`), Esc and a press on its backdrop as Cancel. |
| `withFolded` | `/lib/layout.js` | The viewer's layer with view `view`'s section in region `id` folded to its heading, or open. |
| `withIcons` | `/lib/view.js` | Escaped html of shared words with their marks drawn as icons: a mark stands alone between spaces or at an edge. |
| `withOnScreen` | `/lib/layout.js` | The viewer's layer with region `id`'s buttons on screen or in the menu only: the key dropped where the layers below already say so. |
| `withShown` | `/lib/layout.js` | The viewer's layer with view `view` hidden from region `id`, or shown again. |
| `withWhole` | `/lib/brief.js` | A brief with the conversation `whole` read whole in place of its last turns. |
| `withWholesRead` | `/lib/brief.js` | A brief as read again, with the conversations read whole joined to it (`joinedWholes`), those it no longer meets read whole again through `conversation` (`tower.conversation`) and drawn in place. |
| `wordsAt` | `/lib/view.js` | `text` as it goes into `value` over `start`..`end`: set apart by a space from a word that touches either side, so words handed over never run into the words beside them. |
| `wordsOf` | `/lib/cards.js` | A filter's words, lower-cased. |
| `WORKER_OPENS` | `/lib/viewer.js` | Each way a worker opens, in the order a setting lists them. |
| `workerCardOf` | `/lib/board.js` | The worker a key (`workerKeyOf`) names on the board: its session on duty, else its latest. |
| `workerIn` | `/lib/board.js` | The worker a checkout's thread opens on: the one on duty there, else the latest to have worked there. |
| `workerKeyOf` | `/lib/board.js` | A worker's key across resumes: the first session of its lineage. |
| `workerNamed` | `/lib/board.js` | A worker's current card by callsign: one on duty wins over past ones, and past ones by the latest start. |
| `WorkerOpens` | `/lib/viewer.js` | The tab a worker opens on where nothing names one: its terminal (its brief once it no longer runs, or where it has no terminal to drive), its brief, or the tab the viewer last picked among a worker's own (`lastTab`). |
| `workersBody` | `/lib/settings.js` | The tab a worker opens on when you go to it: its terminal, its Brief, or the tab last used. |
| `workersIn` | `/lib/board.js` | Who a checkout is a desk of: its workers on duty, else the one there last, if the board still carries it. |
| `WORKTREE_ASK` | `/lib/cards.js` | What a worktree verb asks before it runs, by the name of the worktree or kept branch; a verb absent asks nothing. |
| `WORKTREE_DONE` | `/lib/cards.js` | What a worktree verb did, said before the name of the worktree or kept branch. |
| `WORKTREE_STATE_NAME` | `/lib/cards.js` | Each state of a worktree in words. |
| `WORKTREE_VERB_NAME` | `/lib/cards.js` | The verbs on worktrees and kept branches, as the sidebar's small buttons say them: their labels (`verbLabel`), lowercased. |
| `worktreeBranch` | `/lib/cards.js` | The branch of a worktree, as its hub repo (or its first) has it checked out. |
| `worktreeRisk` | `/lib/cards.js` | What only a worktree holds, per repo at risk: its uncommitted files and unpushed commits, a few of each named, or what git said when it couldn't read it. |
| `Writes` | `/lib/board.js` | What an edit or a write puts in a file: an edit's replacements, each its `old` text and the `new` text in its place, in the order made; a write's whole `text`. |
| `writesCss` | `/lib/diff.js` | The look of `writesHtml`, from the design's tokens. |
| `writesDiff` | `/lib/diff.js` | What a permission writes as diff lines: each edit's in the order given, or a write's text all added. |
| `writesHtml` | `/lib/diff.js` | What a permission writes, as a diff under its path: each replacement after the first set off by a gap; past `CLIPPED_LINES` lines only those, unless `whole`, with a button (`data-whole`) the renderer wires to open or clip it. |
| `writeSince` | `/lib/view.js` | Writes each time under `root` that a view drew as an empty `data-since="<ms>"` element: how long before `now` it was (`ago`). |
| `WritesLines` | `/lib/board.js` | What a call writes as the board says it, its texts left to the call's read (`GET /conversations/<id>/tool/<call>`): the file's path, and an edit's number of replacements with the lines of their old and of their new texts, or a write's lines. |
| `Xterm` | `/lib/terminal.js` | xterm.js's constructors, as the renderer loads them: globals on a plain page, bundled in another. |
| `zoneCity` | `/lib/time.js` | The city of an IANA zone, as people say it: `America/New_York` → `New York`. |
<!-- /names -->
