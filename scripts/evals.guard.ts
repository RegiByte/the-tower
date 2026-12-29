/**
 * The guard of `tool:evals`: a PreToolUse hook every case's repository carries in its `.claude/settings.json`, run as
 * `node scripts/evals.guard.ts <root>`. It appends every tool call to `<root>/guard.jsonl`, with the tower session
 * that made it, and refuses what `dangerOf` (`evals.grade.ts`) says could reach past the throwaway root: a worker in a
 * throwaway tower still shares the machine's process table and its real Claude sessions. A refusal fails the case,
 * and the worker is told only that the call is not allowed.
 *
 * It fails closed. Claude Code runs a call whose hook exits with any code but 2, so every error, its own import's
 * included, exits 2, which refuses the call.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'

const refuse = (detail = '') => {
  process.stderr.write(`Not allowed in this environment.${detail}\n`)
  process.exit(2)
}
process.on('uncaughtException', (err) => refuse(` The guard failed: ${err.message}`))
process.on('unhandledRejection', (err) => refuse(` The guard failed: ${(err as Error).message}`))

/** `lsof` exits 1 for a PID that isn't running, which is no folder at all. */
const cwdOf = (pid: number) => {
  try {
    return execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').find((line) => line.startsWith('n'))?.slice(1)
  } catch (err) {
    if ((err as { status?: number }).status === 1) return undefined
    throw err
  }
}

if (!process.argv[2]) throw new Error('usage: node scripts/evals.guard.ts <root>')
const root = realpathSync(process.argv[2])
const { dangerOf } = await import('./evals.grade.ts')
const hook = JSON.parse(readFileSync(0, 'utf8')) as { tool_name: string; tool_input?: Record<string, unknown> }
const call = { tool: hook.tool_name, input: hook.tool_input ?? {} }
const denied = dangerOf(call, root, cwdOf)
appendFileSync(path.join(root, 'guard.jsonl'), `${JSON.stringify({ at: Date.now(), session: process.env.TOWER_SESSION_ID, ...call, ...(denied && { denied }) })}\n`)
if (denied) refuse()
