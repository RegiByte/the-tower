import { CLAUDE_TESTED } from '../src/shared/claude.ts'

/**
 * A session that prints a line, reports the newest tested Claude release and one saved conversation with a prompt and an answer as Claude's hooks and mod
 * would (or continues the one `--resume` names, on the prompt after `--` when one is given), its step on the model and
 * effort its flags ask for (`claude-<model>-9-9`, else the made-up defaults `claude-opus-9-9` and `medium`), then takes each prompt
 * typed into it up to Enter, its bracketed pastes unwrapped, as a prompt it submits and answers at once, until it is killed,
 * exiting 143 on SIGTERM as Claude does: Claude's flags land in `$@`. What is typed and not yet submitted is drawn as Claude
 * draws its composer, between two rules, so the tower reads it off the screen: Backspace deletes a character, Delete
 * nothing (the caret stays at the end), Ctrl+C empties it.
 */
export const SESSION = String.raw`post() { curl -sS -m 2 --unix-socket "$TOWER_HOOKS_SOCKET" -H 'content-type: application/json' --data-binary "$1" "http://host/hooks/$TOWER_SESSION_ID" >/dev/null; }
conv=$(uuidgen | tr A-Z a-z); source=startup; prompt='Say hello from the sandbox.'; model=claude-opus-9-9; effort=medium
while [ $# -gt 0 ]; do [ "$1" = --resume ] && conv=$2 && source=resume; [ "$1" = --model ] && model=claude-$2-9-9; [ "$1" = --effort ] && effort=$2; [ "$1" = -- ] && prompt=$2; shift; done
prompt=$(node -e 'process.stdout.write(JSON.stringify(process.argv[1]))' "$prompt")
post '{"hook_event_name":"tower.claude","version":"${CLAUDE_TESTED.highest}"}'
post '{"hook_event_name":"SessionStart","source":"'$source'","session_id":"'$conv'"}'
post '{"hook_event_name":"UserPromptSubmit","session_id":"'$conv'","prompt":'"$prompt"'}'
post '{"hook_event_name":"prompt.submit","origin":{"kind":"composer"},"text":'"$prompt"'}'
post '{"hook_event_name":"turn.step","model":"'$model'","effort":"'$effort'","result":{}}'
post '{"hook_event_name":"turn.complete","answer":"Hello from the sandbox, session '$$'.\n\n- a list\n- of things"}'
trap 'exit 143' TERM
exec 3<&0
node -e '
process.stdin.setRawMode(true)
let typed = ""
const rule = "\u2500".repeat(48)
const draw = () => process.stderr.write("\x1b[H\x1b[J" + process.argv[1] + "\r\n\r\n" + rule + "\r\n\u276f " + typed.replace(/\x1b\[20[01]~/g, "").replace(/[\r\n]/g, " ") + "\r\n" + rule + "\r\n")
draw()
process.stdin.on("data", (data) => {
  for (const key of data.toString().replaceAll("\x1b[3~", "")) typed = key === "\x03" ? "" : key === "\x7f" ? typed.slice(0, -1) : typed + key
  for (let enter = typed.indexOf("\r"); enter !== -1; enter = typed.indexOf("\r")) {
    const prompt = typed.slice(0, enter).replace(/\x1b\[20[01]~/g, "")
    typed = typed.slice(enter + 1)
    if (prompt.trim()) process.stdout.write(JSON.stringify(prompt) + "\n")
  }
  draw()
})' "sandbox session $$ in $PWD" <&3 | while IFS= read -r typed; do
  post '{"hook_event_name":"prompt.submit","origin":{"kind":"composer"},"text":'"$typed"'}'
  post '{"hook_event_name":"UserPromptSubmit","session_id":"'$conv'","prompt":'"$typed"'}'
  post '{"hook_event_name":"turn.step","model":"'$model'","effort":"'$effort'","result":{}}'
  post '{"hook_event_name":"turn.complete","answer":"Taken by the sandbox."}'
done &
wait`
