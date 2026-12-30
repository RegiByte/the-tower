# Chat

A plain text box at the foot of a worker's Brief, for sending it a prompt without typing into its terminal.

## What it adds

### The tower page

**The box under the worker's latest turn**, in its Brief. ⌘⏎ sends (Ctrl+Enter off macOS), and Enter is a new line.
Press the shortcut to switch both the Brief and Messages to Enter to send. Shift+Enter always adds a line.
The box clears once the prompt is sent, and the turn then shows in the Brief above it, read from the worker's log.

| Light | Dark |
| --- | --- |
| ![A worker's Brief with the chat box at its foot](shots/brief-light.png) | ![A worker's Brief with the chat box at its foot](shots/brief-dark.png) |

**Recall a prompt.** ↑ in the empty box brings back the last prompt you gave the worker, read from its log, and
each ↑ from the start of a prompt brought back steps to the one before; ↓ from its end steps forward, past the latest
to the empty box. Prompts other workers sent it, and the tower's notices, are left out. Anywhere else the arrows move
the caret as a text box does: through words you typed, through the lines of a prompt brought back, and in a prompt
you edited, which is then your draft. They never act while you compose text with an input method.

**Quote from the Brief.** Pick words in a prompt or an answer above and press Note (the quote mark): the passage
comes into the box at the caret, each line under `>`, and the caret waits under it. It is the `quote` extension's
Note, below.

**Mentions.** Type `@` and part of a callsign or of a word on the worker's badges (its role: `@reviewer`), or `#` and
part of a channel's name, and the box suggests them as
Messages' box does: picking one writes `@CALLSIGN` or `#channel` into the prompt, plain text the worker reads as
written and can pass to `tower m send` or `tower m read`.

**Attach** picks images or files (on a phone: a photo, the camera or Files). You can also paste or drop files.
Each temporary upload gets a marker like `[File 1]` at the caret. Remove the file or delete its marker to leave
it out. On Send, the marker becomes the path the worker reads. The operating system clears temporary files.
A file over the upload limit is refused and the line under the box says why.

**Send while it works, too.** While the worker works, Send types your prompt into its harness's own composer, and the
harness does what it does with a prompt typed mid-turn. The box's placeholder says which:
- Claude Code and opencode **queue** it until the turn's next step. It is listed above the box as **Queued** until the
  worker takes it in, and then it shows in the Brief where it entered.
- Codex puts it **into the running turn** at once.

The box sends nothing while the worker asks you something, while one of its harness's screens holds it, or while it
starts. At those times Send is off and the line under the box says why. The same goes for any harness that takes no
prompt mid-turn: there the box says the worker takes one when it is done.

| Light | Dark |
| --- | --- |
| ![A follow-up queued above the box, under a working worker](shots/queued-light.png) | ![A follow-up queued above the box, under a working worker](shots/queued-dark.png) |

When someone has typed into the worker's terminal and not sent it, the box won't add to that text. On Send, the line
under the box quotes what the terminal holds and offers **Clear it and send**, which deletes that text from the
terminal and sends yours, or a link to the terminal, where you can send that text instead. A key typed there and
deleted again, or one a screen of Claude's took, holds nothing: the tower reads the terminal's screen before it
refuses, and sends. While the worker works, only the link to the terminal is offered: clearing what it holds waits
until it sits at its prompt.

While the worker works, the line under the box offers **Stop its turn**: the tower presses the worker's interrupt key
(Esc, or twice on opencode) and says so once its log shows the turn ended. It is the card's `interrupt`, which a
card whose log the tower can't read to its end doesn't offer.

| Light | Dark |
| --- | --- |
| ![The box while the terminal holds unsent text](shots/holds-light.png) | ![The box while the terminal holds unsent text](shots/holds-dark.png) |

The tower checks again when the prompt arrives. If the worker started working or someone typed into its terminal in
between, the tower refuses the prompt. The text stays in the box with the tower's reason under it, so nothing you
typed is lost.

It sends a plain prompt with any attached images. It won't send text that starts with `/` or `!`, which Claude would
run as a slash or shell command, and it points you to the terminal for those. The tower page and the phone draw the box; Tower 3D,
The Week and the CLI draw no box.

## Turn it off

Chat is bundled and on. Hide the box for yourself with `layout["card.composer"].hidden: ["chat/input"]`, or turn it
off everywhere with `"extensions": { "chat": { "off": true } }`.

Before it was bundled it was an example to copy. A config entry still pointing at that copy is no longer needed:
`tower config check` says so, and the bundled one runs. Delete the entry. A copy of your own under another key,
still with the id `chat`, is refused until you give it an id of its own, with `provides: "chat"` to replace the bundled one, or delete it if it is a
copy.

## On a touch screen

The field's text is at least 16 px, so iOS doesn't zoom the page as it takes the focus; Send and Attach each have a 44 px touch target.
The shortcut is hidden. Return alone adds a line, even when Enter sends on the desktop.
Command or Control plus Enter still sends on a connected keyboard.

## How it works

The manifest declares one view, `chat/input`, on a card at `row` scale, with no server code. The tower page draws
that view in `card.composer`, the region at the foot of the Brief. The region grows with the box up to a cap and then
scrolls, so the view draws at its natural height. The view sends only when the card offers the `prompt` verb, and it
calls the verb's own call, `submit/at-prompt`. Each refusal comes back with a code (`not_at_prompt`,
`composer_holds`, `composer_unseen`, `moved`) and a message, and the view shows the message. After a `composer_holds`, it offers the card's
`clear-and-prompt` verb, whose call, `submit/after-clear`, clears the terminal's composer and sends the same prompt. The shared `tower-composer` handles the send shortcut, and
`/lib/mentions.js`'s `offerMentions` fills its `@` and `#` suggestions, ranked from the worker's floor. What you type is kept per worker in the view's state
(`tower.store`), so it survives a reload. The prompts ↑ recalls are read from the worker's conversations
(`tower.conversations`) when a recall starts, never kept.

## Taking a quote

The box takes a passage another view quotes to its worker, through a `CustomEvent` dispatched on the page's
`document`, named `chat:quote`, with `detail` `{ card, text }`: `card` is the worker's id, `text` the markdown to put
at the caret. The box drawn for that worker puts `text` there on lines of its own, focuses itself, and answers by
setting `detail.taken` to `true` while the event is dispatched. No answer means no box took it. The `quote`
extension's Note sends a passage of the Brief so. A box of your own with `provides: "chat"` takes quotes by answering
the same event.

## Make it yours

The view lives in one file, `client/input.js`, and draws with the design tokens, so it follows the light and dark
palettes. Copy the folder outside the checkout, give it an id of its own with `provides: "chat"`, and restyle it,
change its words, or give it more controls. It sends only through `submit/at-prompt`.

Its imports come from [the library](../../docs/extending/library.md#the-library) (`/lib/*.js`), so a copy loads at any path. To have your editor read them in a
copy, run [`tower types .`](../../docs/extending/library.md#types-outside-the-checkout) in it and write a `tsconfig.json` of
`{ "extends": "./.tower/tsconfig.json", "compilerOptions": { "allowJs": true } }`, and add `@types/node`.

## Pictures

`npm run tool:extension-shots -- extensions/chat` retakes them from [`shots.json`](shots.json).
