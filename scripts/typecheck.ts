/**
 * Run the projects in parallel and print each project's diagnostics together.
 *
 *   npm run typecheck
 *   tsx scripts/typecheck.ts . tsconfig.client.json
 */
import { execFile } from 'node:child_process'
import { withoutParentSession } from '../src/shared/env.ts'

const env = withoutParentSession(process.env)
for (const project of process.argv.slice(2)) {
  execFile('tsc', ['-p', project], { env, maxBuffer: Infinity }, (error, stdout, stderr) => {
    if (error) process.exitCode = 1
    const output = stdout + stderr || error?.message
    if (output) console.error(`[tsc -p ${project}]\n${output.trimEnd()}`)
  })
}
