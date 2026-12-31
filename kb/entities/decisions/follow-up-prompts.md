---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "A follow-up typed while a worker works goes into its runtime's own queue, checked against the composer",
  "summary": "submit/follow-up types a prompt into a working worker's composer only when it holds nothing the tower didn't write, and the runtime does what it does with Enter mid-turn, declared once in its reader as midTurn: Claude Code and opencode queue it until the turn's next step, Codex steers it into the running turn, a runtime declaring none is refused. At its prompt it sends as submit/at-prompt, closing the race with a turn's end. The tower keeps no queue: card.queued is derived from the log, by id where the runtime names its queue (opencode), inferred at the next tool result or the turn opened on it where it doesn't (Claude).",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/tower/prompting.ts#submitFollowUp",
    "hub/src/tower/prompting.ts#composerReady",
    "hub/src/tower/prompting.ts#typeChecked",
    "hub/src/tower/prompting.ts#stillTakes",
    "hub/src/bridge/events.ts#MidTurn",
    "hub/src/bridge/events.ts#RuntimeReader",
    "hub/src/bridge/normalize.ts#midTurnOf",
    "hub/src/bridge/runtimes/claude.ts#claudeMidTurn",
    "hub/src/bridge/runtimes/codex.ts#codexMidTurn",
    "hub/src/bridge/runtimes/opencode.ts#opencodeMidTurn",
    "hub/src/bridge/queued.ts",
    "hub/src/bridge/queued.ts#waits",
    "hub/src/bridge/queued.ts#taken",
    "hub/src/bridge/facts.ts#Facts",
    "hub/src/bridge/turns.ts#turnsByConversation",
    "hub/src/bridge/board.ts#Card",
    "hub/src/bridge/verbs.ts#cardVerbs",
    "hub/src/bridge/board.ts#BoardRuntime",
    "hub/src/bridge/normalize.ts#runtimeMidTurn",
    "hub/extensions/chat/client/input.js",
    "hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer",
    "hub/src/shared/api.ts#VERBS",
    "hub/src/cli-verbs.ts#CLI_VERBS",
    "hub/test/follow-up.test.ts",
    "hub/test/fixtures/follow-up-tool.jsonl",
    "hub/test/fixtures/follow-up-queued.jsonl",
    "hub/scripts/runtime-check.claude.scenarios.ts#SCENARIOS"
  ],
  "links": [
    { "to": "submit-at-prompt", "verb": "refines", "carries": "the composer check and the check again before Enter, while the worker works" },
    { "to": "runtime-normalizers", "verb": "refines", "carries": "what Enter does mid-turn, declared beside the runtime's normalizer, composer and interrupt keys" },
    { "to": "messaging-wakes", "verb": "uses", "carries": "a notice waits in the same runtime queue, which orders it against typed prompts" },
    { "to": "worker-prompts", "verb": "uses", "carries": "a worker's follow-up named as tower.prompt just before Enter" },
    { "to": "renderer-api-contract", "verb": "refines", "carries": "the verb submit/follow-up, the card verb follow-up and card.queued" }
  ]
}
---
**Problem.** A composer outside the terminal refused any prompt while the worker worked, though the terminal beside
it takes one: Claude Code queues it ("Queued · ctrl+x ctrl+s to send now"), opencode puts it in its inbox, Codex puts
it into the running turn. `submit` already typed into that queue, but after whatever someone half typed in the
terminal, and the Brief drew a Claude prompt still in its queue as if the model had read it.

**Why.** [[renderer-is-disposable]]: which runtime takes what mid-turn is a fact about the runtime, so the core declares
it and every composer reads the card's verbs. The runtime owns its queue: a queue the tower kept would be state to
store and to keep in step with the runtime's own, and would deliver later than the runtime does.

**How.**
- Each runtime's reader declares [`midTurn`](ref:hub/src/bridge/events.ts#MidTurn): `queue` (Claude Code, opencode),
  `steer` (Codex), or `none`. Recorded live: Claude 2.1.349 logs a prompt typed mid-turn as it queues it and reads it
  at the turn's next step, moving a foreground command to the background to reach one; opencode logs both its inbox's
  enqueueing and its delivery; Codex 0.180.0's next model request reads it.
- [`submitFollowUp`](ref:hub/src/tower/prompting.ts#submitFollowUp) types only into a composer that holds nothing the
  tower didn't write ([`composerReady`](ref:hub/src/tower/prompting.ts#composerReady), the same check as at the
  prompt: the fold's hint, then the screen where the runtime draws its composer), refuses `not_at_prompt` while the
  worker asks, waits on a screen or runs a runtime declaring `none`, and presses Enter only while the worker still
  takes a typed prompt and nobody else typed ([`stillTakes`](ref:hub/src/tower/prompting.ts#stillTakes)). Claude's
  composer draws a dim hint while a prompt waits ("Press up to edit queued messages"), which its
  [reader](ref:hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer) reads as empty.
- At its prompt the verb sends as `submit/at-prompt` does. That is why one verb and not two: a caller reads the card
  working, the turn ends, the call arrives; with two verbs the caller would be refused and have to send again.
- The card offers `follow-up` at its prompt and while it works on a runtime whose `midTurn` isn't `none`
  ([`cardVerbs`](ref:hub/src/bridge/verbs.ts#cardVerbs)); `tower follow-up` is the workers' word for it.
- **Queued is derived** ([`queued.ts`](ref:hub/src/bridge/queued.ts)). Where the runtime names its queue (opencode's
  inbox id) both ends are facts. Claude logs no delivery, so it is inferred: taken at the main loop's next tool
  result, or by the turn Claude opens once a turn ends, which names the last prompt it takes. That inference is wrong
  if Claude delivers a queued prompt elsewhere (inside a subagent's loop), opens a turn on other text, or the user pulls
  the prompt back with Up: it then reads queued until the next tool result or a turn naming it. The facts fold keeps
  them (`queued`), the card shows them while it runs (`card.queued`), and the Brief opens each prompt's turn where it
  is delivered ([`turnsByConversation`](ref:hub/src/bridge/turns.ts#turnsByConversation)).
- **The chat** ([`input.js`](ref:hub/extensions/chat/client/input.js)) sends by `prompt` at its prompt and by `follow-up`
  while it works, and says which from `board.runtimes[id].capabilities.midTurn`
  ([`BoardRuntime`](ref:hub/src/bridge/board.ts#BoardRuntime), the one capability published, because the wording
  branches on it): a follow-up "reads it at its next step" where the runtime queues, "goes into its running turn now"
  where it steers, never called queued there. `card.queued` is listed above the box, each prompt until it is taken in.
  A runtime declaring `none` gets the old line: it takes a prompt when it is done. One view in the Brief's
  `card.composer` region, so the page, the phone and Tower 3D draw it alike.
- **Ordering.** A typed prompt and a messaging notice both wait in the runtime's own queue, which orders them; the tower
  holds and reorders neither, and the log records the order they entered. Recorded on Claude 2.1.349: every typed
  prompt it holds runs before a notice, even one typed after the notice reached it.

**Alternatives considered.**
- *A queue the tower keeps, the prompt sent at the worker's next prompt.* Stored state, delivered a turn late, and two
  renderers would race to send it.
- *A per-runtime branch in the chat.* The capability belongs to the runtime; the card's verbs carry it to every
  composer.
- *A Send now beside each queued prompt, by Claude's own chord (Ctrl+X Ctrl+S).* Recorded on 2.1.349, the chord aborts
  the running turn and opens one on the queued prompt, as Esc does with a prompt queued: the interrupt verb already
  does that, and a tool call ends the wait on its own.

**Impact.** A composer can send while a worker works on every runtime the tower runs. A runtime added later declares
`midTurn`, and a fixture records what it does.
