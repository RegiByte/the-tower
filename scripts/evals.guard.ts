/**
 * The guard of `tool:evals`: a PreToolUse hook every case's repository carries in its `.claude/settings.json`, run as
 * `node scripts/evals.guard.ts <root>`. It appends every tool call to `<root>/guard.jsonl`, with the tower session
 * that made it, and refuses what `dangerOf` (`evals.grade.ts`) says could reach past the throwaway root: a worker in a
 * throwaway tower still shares the machine's process table and its real Claude sessions. A refusal fails the case.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { dangerOf, type CwdOf } from './evals.grade.ts'

if (!process.argv[2]) throw new Error('usage: node scripts/evals.guard.ts <root>')
const root = realpathSync(process.argv[2])

/** `lsof` exits 1 for a PID that isn't running, which is no folder at all. */
const cwdOf: CwdOf = (pid) => {
  try {
    return execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').find((line) => line.startsWith('n'))?.slice(1)
  } catch (err) {
    if ((err as { status?: number }).status === 1) return undefined
    throw err
  }
}

const hook = JSON.parse(readFileSync(0, 'utf8')) as { tool_name: string; tool_input?: Record<string, unknown> }
const call = { tool: hook.tool_name, input: hook.tool_input ?? {} }
/** A guard that can't tell refuses: a hook that throws would let the call run. */
const denied = (() => {
  try {
    return dangerOf(call, root, cwdOf)
  } catch (err) {
    return `the guard failed: ${(err as Error).message}`
  }
})()
appendFileSync(path.join(root, 'guard.jsonl'), `${JSON.stringify({ at: Date.now(), session: process.env.TOWER_SESSION_ID, ...call, ...(denied && { denied }) })}\n`)
if (denied) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Not allowed in this environment.' } }))
}
