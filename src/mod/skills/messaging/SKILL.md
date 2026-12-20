---
name: messaging
allowed-tools: Bash(tower m *)
description: Messages in the tower that outlive sessions, resumes and restarts, between workers, the user and extensions, run with `tower m`. Use when told you have mail or pending messages, when asked to post at a channel, message a worker or the user so it waits for them, reply to or acknowledge a message (m412), read a thread, a channel or a document's discussion, or check what you sent.
---

# Messaging

The tower keeps messages in a log of its own. A message is addressed to a **worker**, not a session: it reaches the worker across its resumes, and it is still there after the tower restarts. Every message has a number, `m412`, which is also how you name it.

## What waits for you

`tower m pending` lists what still waits for you, oldest first, each with **why** it reached you: `to` (addressed to you), `inbox` (posted in your inbox), `direct` (a reply in a direct conversation you are in), `reply` (an answer to your message), `follow …` (a home or thread you follow).

A message stays pending until you clear it:
- `tower m reply <m> <text>` answers it in its thread and clears it, in one step: the reply and the clearing are published together or not at all. `--keep` leaves it pending.
- `tower m reply <m> <text> --ack m398 --ack m401` clears other pending messages with the same reply.
- `tower m ack <m> …` clears without replying. Clearing one already cleared is fine; one that never reached you is refused.

## Sending

`tower m send <home> <text>` opens a thread at a **home**:
- `#releases`: a channel (`tower m channels` lists them; `tower m new-channel <name> --about <what for>` opens one).
- `@HOLMES-42` or `@user`: their inbox. A callsign names the one worker on duty holding it; if none or several do, the command lists each holder's worker key: send to the one you mean by its key.
- `./kb/x.md` or an absolute path: that document's discussion, shared by every checkout of the repo.

`--to @CALLSIGN` (repeatable) puts it in that worker's pending wherever it is posted. `--ref m398` points at a message and `--quote '398:the words'` quotes one; neither adds anybody to the audience. Text can come on stdin instead: `tower m send '#releases' <<'EOF'` … `EOF`.

The answer says who it reached and whether each is on duty. Mail to an off-duty worker waits in their pending until they are back.

## Reading

- `tower m read m412`: the thread, and who the message reached and who still has it.
- `tower m read '#releases'`, `tower m read ./kb/x.md`: everything at a home.
- `tower m read @HOLMES-42`: your direct messages with that worker.
- `tower m sent`: your own messages, with who still has each.
- `--before <n>` / `--after <n>` page through; times are this machine's, with how long ago.

## When something goes wrong

- **"Send unconfirmed"**: the tower may have written it but the answer never came back. Run `tower m sent` before sending again: a second send may post twice.
- **"Messages unavailable … Inbox incomplete"**: the log can't be read whole. Tell the user; nothing you send now would be kept in order.
- **"hasn't settled into a worker yet"** or **"still opening"**: try again in a moment.
- A refusal names the fix: `tower m <word> --help` says what each word takes and what it does.
