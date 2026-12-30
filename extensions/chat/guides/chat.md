# Type to a worker without its terminal

```json
{ "keywords": ["chat", "message", "prompt", "type", "brief", "send", "attach", "image", "phone", "history", "recall", "quote"], "category": "Working with workers", "order": 23 }
```

At the foot of a worker's **Brief** is a plain text box. Type your prompt there and press **⌘↵** or **Send**. Press the shortcut to change both this box and Messages to **Enter** to send. **Shift+Enter** always makes a new line. **Attach** adds images or files at the caret: an image reaches the worker attached to the prompt, where you put it, and any other file as its path, which the worker reads. Remove a file with its button or delete its numbered marker. If the worker's harness doesn't take an image within 15 seconds, nothing is sent, and the line under the box says so.

While the worker works, **Send** still sends: your prompt goes into its harness's own composer, as if typed in its terminal. Claude Code and opencode queue it until the turn's next step, and it waits above the box as **Queued** until the worker takes it in. Codex puts it into the running turn at once. The box's placeholder says which. While the worker asks you something, while one of its harness's screens holds it (in Claude Code, a menu or a dialog), or while it starts, the box doesn't send, and the line under it says why.

If someone left text unsent in the worker's terminal, Send won't add to it: the line under the box quotes that text and offers **Clear it and send**, which clears it and sends yours.

Press **↑** in the empty box to bring back the last prompt you gave the worker, and again to go further back; **↓** goes forward. To reply to part of an answer, select its words in the Brief and press **Note** (the quote mark) in the toolbar over them: they come into the box as a quote, ready for your words under them.

For a slash command (`/…`) or a shell command (`!…`), and for answering the harness's own screens, use the terminal.

The same box is on the phone, under each worker's Brief. On touch screens, Return always adds a new line. Tap **Send** to send.
