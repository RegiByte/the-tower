/**
 * Check: everything CI runs, in dependency list order, stopping at the first step that fails and naming it.
 *
 *   npm run check
 *
 * The steps are read from the jobs in `check.needs` of `.github/workflows/ci.yml`: every step that is a `run:` command and
 * has no `if:` (the install, `npm ci`, is skipped: run it first in a fresh worktree). A step added to those jobs runs here
 * with no change to this script. What CI does only for a pull request, and the Swift typecheck of `apps/macos`
 * (`xcrun swiftc -typecheck -swift-version 5 apps/macos/Sources/*.swift`, which CI runs on a Mac only when that
 * folder changed), is not run: run the Swift one yourself after such a change. Nor is the `lib-ui` job, which CI lets
 * fail: a step here stops the check, so it would block what CI only warns about (`npm run tool:lib-ui -- chrome`).
 *
 * The step that proves the tree is as committed fails while you have uncommitted work: commit, then run the check.
 *
 * The kb step checks that HEAD contains its base. Here the base is the merge-base of HEAD and `origin/main` as the
 * check starts (`KB_BASE`), not `origin/main` itself, which a fetch anywhere on the machine moves when a pull request
 * lands mid-run. A branch behind main still passes here: `tool:land` rebases it and runs this check again, and CI
 * verifies the pull request's merge commit.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'

const REPO = path.join(import.meta.dirname, '..')
const CI = path.join(REPO, '.github/workflows/ci.yml')

type Step = { name: string; run: string }

const checkJobSteps = (yaml: string): Step[] => {
  const { jobs } = parse(yaml)
  const checks: string[] = jobs.check.needs
  return checks.flatMap(job => {
    const steps: Partial<Step & { if: unknown }>[] = jobs[job].steps
    return steps.flatMap(step => {
      const { run, name } = step
      if (!run || 'if' in step || run === 'npm ci') return []
      return [{ name: name ?? run, run }]
    })
  })
}

const steps = checkJobSteps(readFileSync(CI, 'utf8'))
const base = execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], { cwd: REPO, encoding: 'utf8' }).trim()
process.env.KB_BASE = base
for (const [i, step] of steps.entries()) {
  console.log(`\n[${i + 1}/${steps.length}] ${step.name}\n$ ${step.run}`)
  const result = spawnSync(step.run, { cwd: REPO, shell: true, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`\ncheck failed at step ${i + 1}/${steps.length}: ${step.name}\n$ ${step.run}`)
    process.exit(result.status ?? 1)
  }
}
console.log(`\ncheck: all ${steps.length} steps passed`)
