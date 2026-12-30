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
 *   npm run check -- --from <n>
 *
 * Resumes at step `n`, the number a failure names, skipping the steps before it: for a failure that isn't the commit's
 * own, such as a flake or a busy machine, since a fix committed moves HEAD. It resumes only when an earlier run
 * passed every one of them on the commit HEAD is now, with a clean tree then and now. Otherwise it says why and runs
 * every step from the first. The record of what passed is kept in this checkout's git folder (`git rev-parse
 * --git-path check-progress.json`): a cache, safe to delete. CI runs every step.
 *
 * The kb step checks that HEAD contains its base. Here the base is the merge-base of HEAD and `origin/main` as the
 * check starts (`KB_BASE`), not `origin/main` itself, which a fetch anywhere on the machine moves when a pull request
 * lands mid-run. A branch behind main still passes here: `tool:land` rebases it and runs this check again, and CI
 * verifies the pull request's merge commit.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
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

const git = (...args: string[]) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim()

/** The steps an earlier run passed in a row from the first, and the commit it ran on. */
type Progress = { head: string; passed: number }

const PROGRESS = path.resolve(REPO, git('rev-parse', '--git-path', 'check-progress.json'))

const readProgress = (): Progress | undefined => {
  let text: string
  try {
    text = readFileSync(PROGRESS, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw err
  }
  try {
    return JSON.parse(text)
  } catch (err) {
    throw new Error(`${PROGRESS} holds no record the check wrote: delete it, then run the check again`, { cause: err })
  }
}

/** The step to start at: `from` when the record shows every step before it passed on `head`, else the first, and why. */
const startAt = (from: number, head: string, clean: boolean, progress: Progress | undefined): { start: number; why?: string } => {
  if (!clean) return { start: 1, why: 'the tree has uncommitted changes' }
  if (!progress) return { start: 1, why: 'no earlier run is recorded' }
  if (progress.head !== head) return { start: 1, why: `the steps passed on ${progress.head.slice(0, 10)}, and HEAD is ${head.slice(0, 10)} now` }
  if (progress.passed < from - 1) return { start: 1, why: `only steps 1 to ${progress.passed} passed on this commit` }
  return { start: from }
}

const steps = checkJobSteps(readFileSync(CI, 'utf8'))
const { values } = parseArgs({ options: { from: { type: 'string' } } })
const from = values.from === undefined ? 1 : Number(values.from)
if (!Number.isInteger(from) || from < 1 || from > steps.length) {
  console.error(`--from takes a step number from 1 to ${steps.length}, as a failure names it`)
  process.exit(1)
}
const head = git('rev-parse', 'HEAD')
/** Whether the tree is as committed, at the commit the run started on: what a step that passes is recorded against. */
const steady = () => git('status', '--porcelain') === '' && git('rev-parse', 'HEAD') === head
const { start, why } = from === 1 ? { start: 1 } : startAt(from, head, steady(), readProgress())
if (why) console.log(`check: starting from step 1, not ${from}: ${why}`)
else if (start > 1) console.log(`check: resuming at step ${start}: steps 1 to ${start - 1} passed on ${head.slice(0, 10)}`)

const record = (passed: number) => writeFileSync(PROGRESS, JSON.stringify({ head, passed } satisfies Progress))
/**
 * A step is recorded only if the tree was steady before it ran and after it passed, and every step before it was. A
 * step run on edits made mid-run, or after HEAD moved, passed on other content than the commit's.
 */
let recording = steady()

process.env.KB_BASE = git('merge-base', 'HEAD', 'origin/main')
if (recording) record(start - 1)
for (const [i, step] of steps.entries()) {
  if (i + 1 < start) continue
  console.log(`\n[${i + 1}/${steps.length}] ${step.name}\n$ ${step.run}`)
  recording &&= steady()
  const result = spawnSync(step.run, { cwd: REPO, shell: true, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`\ncheck failed at step ${i + 1}/${steps.length}: ${step.name}\n$ ${step.run}\nA failure that isn't the commit's own (a flake, a busy machine) reruns from this step: npm run check -- --from ${i + 1}`)
    process.exit(result.status ?? 1)
  }
  recording &&= steady()
  if (recording) record(i + 1)
}
console.log(`\ncheck: all ${steps.length} steps passed`)
