---
{
  "reviewed": "2026-12-29",
  "type": "term",
  "name": "Conversation",
  "summary": "One of a runtime's conversations, known by the runtime's id for it (Claude's hook session_id, opencode's sessionID); a session holds one or more, a new one after each /clear or in-session /resume, each with its latest user prompt and the main loop's latest answer.",
  "in": "tower",
  "refs": [
    "hub/src/bridge/conversation.ts#Conversation",
    "hub/src/bridge/conversation.ts#USER_ORIGINS",
    "hub/src/bridge/runtimes/claude.ts#happeningOf",
    "hub/src/bridge/runtimes/opencode.ts"
  ]
}
---
Only prompts the user gave count, by the mod's `origin`: typed into Claude's composer (at the terminal, or by a worker
through the tower's `submit` or a hire's prompt, which type into the PTY) or sent through Remote Control. Harness
notifications, peers' messages and schedules do not. A compaction ends under the conversation it compacted (Claude's
`SessionStart` with `source: compact`), which is not a new conversation. A conversation is `saved` once a prompt is
accepted or when it was resumed: only a saved one can be resumed ([`latestSaved`](ref:hub/src/bridge/conversation.ts#latestSaved)).
