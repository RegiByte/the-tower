---
{
  "type": "decision",
  "name": "An image in a prompt is pasted alone and taken before the rest is typed",
  "summary": "The tower types a prompt in pieces: an image path that is an attachment (a file a page uploaded, or one on a line of image paths) is pasted on its own, and nothing more is typed, nor Enter pressed, until the runtime's composer shows the image or the path back as text. A prompt holding an image ends once the composer is drawn empty, so the next one waits. A runtime that takes too long gets not_attached and no Enter, and the tower deletes what it typed of the prompt by Backspace until the composer is drawn empty, where the composer held nothing before.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-18",
  "reviewed": "2026-12-24",
  "refs": [
    "hub/src/shared/protocol.ts#promptPieces",
    "hub/src/shared/protocol.ts#imagePaste",
    "hub/src/tower/prompting.ts#typePrompt",
    "hub/src/tower/prompting.ts#attachImage",
    "hub/src/tower/prompting.ts#unsentPrompt",
    "hub/src/tower/prompting.ts#clearComposer",
    "hub/src/bridge/composer.ts#COMPOSER_CLEARED",
    "hub/src/tower/prompting.ts#pressSubmitOf",
    "hub/src/tower/prompting.ts#prompting",
    "hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer",
    "hub/src/bridge/normalize.ts#composerOf",
    "hub/src/bridge/events.ts#RuntimeReader",
    "hub/src/machine.ts#isUpload",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/extensions/chat/client/input.js",
    "hub/test/prompt-images.test.ts"
  ],
  "links": [
    { "to": "submit-at-prompt", "verb": "refines", "carries": "how submit and submit/at-prompt type a prompt, and the not_plain check on its first text" },
    { "to": "tower-server", "verb": "uses", "carries": "the screens' mirrors, read while a prompt is typed" },
    { "to": "renderer-api-contract", "verb": "refines", "carries": "the error code not_attached (API 2.102), the composer cleared after it (API 2.104)" }
  ]
}
---
**Problem.** A prompt sent from the phone with two images attached reached Claude without them, and they were attached
to the next prompt instead. The tower typed the whole prompt, the image paths among its pastes, and Enter within a
millisecond. Claude takes a pasted image path as an attachment asynchronously: it removes the path, reads the file,
and inserts `[Image #N]` at the caret once done. Enter had already submitted the text typed meanwhile, without the
paste that held the paths, which came back into the composer after. A large image took about a second; two prompts
sent back to back also mixed, the second's keys landing in the first while Claude still submitted it.

**Why.** Attach is a promise every composer outside the terminal makes ([[renderer-is-disposable]]): the core keeps
it, by observing the runtime rather than sleeping.

**How.**
- [`promptPieces`](ref:hub/src/shared/protocol.ts#promptPieces) cuts the prompt into text and images. An absolute
  path ending in png, jpg, jpeg, gif or webp is an image when a page uploaded it
  ([`isUpload`](ref:hub/src/machine.ts#isUpload)), wherever it stands, as a terminal pastes a file dragged in, or
  when it stands on a line made only of image paths, which Claude reads as attachments from any paste. Any other path
  stays text, so a worker naming a screenshot in a sentence still gives its path.
- [`typePrompt`](ref:hub/src/tower/prompting.ts#typePrompt) types the text as before and each image path as a paste
  of its own. For a runtime whose reader draws its composer
  ([`composerOf`](ref:hub/src/bridge/normalize.ts#composerOf), Claude's
  [`readClaudeComposer`](ref:hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer): the rows between the
  screen's last two rules), [`attachImage`](ref:hub/src/tower/prompting.ts#attachImage) reads the composer off the
  session's screen mirror before the paste, then polls it until it shows an image numbered past any it showed
  before (Claude numbers a session's images in order, so this holds when a tall composer, capped and scrolled to its
  caret, drops an earlier image out of view), or the path once more as
  text than the composer held or the prompt typed before it (the mirror may not have drawn that text yet), which Claude keeps for a file it can't read as an image (a missing file, bytes no decoder takes): that prompt
  is sent with the path, as the terminal would send it. Recorded on Claude 2.1.349: a slow image is drawn nowhere
  while it is read, never as its path.
- Past 15 s it answers `not_attached` and Enter is not pressed. A composer not on the screen is `not_attached` too.
- [`unsentPrompt`](ref:hub/src/tower/prompting.ts#unsentPrompt) then deletes what the tower typed of the prompt, so
  a prompt sent again starts on the composer as the tower found it. It clears only a composer the fold read as empty
  when the prompt started ([[submit-at-prompt]]'s `heldSince`, which `submit/at-prompt` refuses on; `submit`
  types after what the composer holds), that nobody typed into since (the fold's count of typed input, the tower's
  own writes included), and that still has focus. [`clearComposer`](ref:hub/src/tower/prompting.ts#clearComposer)
  presses nothing unless the screen draws the composer (keys would reach whatever covers it), then types one
  Backspace per character the tower typed, an image's path counted whole, and waits until the screen
  draws the composer empty: Backspace deletes an `[Image #N]` in one press and does nothing in an empty composer,
  so presses past what it holds are harmless, and it neither interrupts a turn nor arms an exit. Once drawn empty,
  with Claude no longer reading a pasted file (the composer's `pasting`, the line under it reading `Pasting…`), the
  tower logs [`tower.composer-cleared`](ref:hub/src/bridge/composer.ts#COMPOSER_CLEARED), which the fold reads as an
  empty composer. Otherwise the message says what waits: the user's text with the tower's after it, the composer
  covered by a dialog, text Backspace didn't delete, or an image Claude still reads and may yet put in the composer
  (recorded: a file read after the clear lands as `[Image #N]`), in which case no fact is logged: the fold keeps
  reading the composer as holding text, so the next `submit/at-prompt` reads the screen and refuses while the late
  image sits there ([[submit-at-prompt]]).
- [`pressSubmitOf`](ref:hub/src/tower/prompting.ts#pressSubmitOf): after Enter on a prompt holding an image, the verb
  answers once the composer is drawn empty (Claude read the images again and took the prompt) or not drawn at all
  (the turn opened on a dialog), or after the same 15 s. Prompts to one session are typed one at a time ([`prompting`](ref:hub/src/tower/prompting.ts#prompting)), so
  the next starts on an empty composer.
- `submit/at-prompt` checks `not_plain` on the prompt's first text piece: one opening with an attached image opens
  with `[Image #1]` in the composer, not a command. The chat box ([`input.js`](ref:hub/extensions/chat/client/input.js))
  reads its text the same way, leading image paths left out.

**Codex and opencode.** Both take a path pasted alone as an image before the next key (Codex 0.179.0 draws
`[Image #N]`, opencode 2.4.5 `[Image N]`), a large one included, and neither reads an image out of a paste that holds
other text. Their readers draw no composer, so nothing is waited on; the pieces still paste each attached image alone,
so an upload mid-sentence is an attachment there too. Once, an opencode Enter sent a millisecond after an 18 MB image
was dropped; three more tries didn't repeat it.

**Alternatives considered.**
- *A fixed pause after each image*: too short on a slow machine or a large image, wasted on a small one, and it never
  says when it failed.
- *A hook fact*: Claude raises none for a paste; `UserPromptSubmit` comes after Enter, too late to hold it.
- *Counting `[Image #N]` over the whole screen*: the transcript above shows earlier prompts' images, which scroll
  away as the composer grows.
- *Every image path pasted alone, whatever stands around it*: a worker's prompt naming a file in a sentence would
  lose the path the model may need.
- *Refusing a prompt whose image Claude won't read*: the terminal sends it with the path as text, and the model can
  still read the file.
- *Clearing with Ctrl+C*: the fold already reads it as emptying the composer, but on an empty composer it arms
  Claude's exit, and with a turn running (`watching`, `submit` while working) it interrupts it. Esc twice opens the
  rewind menu on an empty composer, and Ctrl+U deletes one line only.
- *Clearing whatever the composer holds*: `submit` types after the user's half-typed text, and nothing on the screen
  tells it from the tower's.

**Impact.** A prompt with images takes as long as its runtime reads them (about 0.3 s for a small one, 1 s for 18 MB
on Claude 2.1.349) before Enter. A Claude release that draws its composer or `[Image #N]` differently turns every
attachment into `not_attached` after 15 s, never a prompt without its images, and the tower clears what it typed
of each, so the user sends it again from an empty composer. Codex and opencode draw no composer to the tower, never
time out, and are never cleared. The test replays a recorded session's
composer.
