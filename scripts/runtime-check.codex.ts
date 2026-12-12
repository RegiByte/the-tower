/**
 * Codex's part of `scripts/runtime-check.ts`: its tested range, its config with Codex beside Claude, a session started
 * once its first hook or its composer says so, the local provider its failure scenarios run on
 * (`runtime-check.codex.fakes.ts`), and its report: the shared sections and the surfaces only Codex shows:
 * every session's hooks run trusted by the hashes the tower computes, so its hook review screen never shows, and the
 * tower tells a worker it killed.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { factsOf, killedByHost } from '../src/bridge/facts.ts'
import { releaseRange } from '../src/shared/claude.ts'
import { CODEX_TESTED } from '../src/shared/codex.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fakes } from './runtime-check.codex.fakes.ts'
import { LAUNCHES, MODEL, SCENARIOS, UNRECORDED, type CodexLaunch } from './runtime-check.codex.scenarios.ts'
import { chainCheck, checkLines, headLines, replayLines, replaysOf, scenarioLines, shapeLines, shapesAgainst, unrecordedLines, type Check } from './runtime-check.report.ts'
import type { Difference, Run, Runtime } from './runtime-check.scenario.ts'

const REPO = path.join(import.meta.dirname, '..')

/** What Codex draws when a hook it runs is not trusted: the hashes the tower passed no longer match its own. */
const HOOK_REVIEW = 'Hooks need review'

const heard = (log: SessionLog) => log.events.some((e) => e[1] === 'h' && !e[2].hook_event_name.startsWith('tower.'))

const reviewed = (log: SessionLog) => log.events.some((e) => e[1] === 'o' && e[2].includes(HOOK_REVIEW))

const readings = (recordings: Record<string, SessionLog>) => ({
  unheard: Object.entries(recordings).filter(([, log]) => !heard(log)).map(([name]) => name),
  reviewing: Object.entries(recordings).filter(([, log]) => reviewed(log)).map(([name]) => name),
  sentHome: recordings['sent-home'] && killedByHost(factsOf(recordings['sent-home'])),
})

const differences = (_run: Run, recordings: Record<string, SessionLog>): Difference[] => {
  const { unheard, reviewing, sentHome } = readings(recordings)
  return [
    ...unheard.map((name): Difference => [name, `${name} ran none of the tower's hooks`]),
    ...reviewing.map((name): Difference => [name, `${name} drew Codex's hook review screen: its hook hash changed`]),
    ...(sentHome === false ? [['sent-home', 'sent-home does not read as killed by the tower'] as Difference] : []),
  ]
}

const report: Runtime<CodexLaunch>['report'] = ({ run, recordings, baseline, fixture }) => {
  const range = { ...CODEX_TESTED, reads: releaseRange(CODEX_TESTED, run.release) }
  const failed = run.scenarios.filter((s) => s.error)
  const shapes = shapesAgainst(run, recordings, baseline)
  const replays = replaysOf(SCENARIOS, recordings, fixture)
  const { unheard, reviewing, sentHome } = readings(recordings)
  const checks: Check[] = [
    { surface: "the tower's hooks", ok: unheard.length === 0, says: unheard.length ? `never ran in ${unheard.join(', ')}` : 'ran in every session' },
    { surface: 'hook trust (`codexHookHash`)', ok: reviewing.length === 0, says: reviewing.length ? `"${HOOK_REVIEW}" drawn in ${reviewing.join(', ')}: port hook_hash again` : 'no session drew the hook review screen' },
    ...(sentHome === undefined ? [] : [{ surface: 'sent-home ending', ok: sentHome, says: sentHome ? 'reads as killed by the tower' : 'does not read as killed by the tower' }]),
    ...chainCheck(run),
  ]
  const clean = failed.length === 0 && shapes.unbased.length === 0 && shapes.changes.length === 0 && replays.every((r) => r.same) && checks.every((c) => c.ok)
  const markdown = [
    ...headLines({ word: 'Codex', run, recordings, baseline, range, clean, highest: 'CODEX_TESTED.highest' }),
    ...scenarioLines(run),
    ...shapeLines(shapes),
    ...replayLines(replays),
    ...checkLines(checks),
    `## Changelog ${run.release}`,
    'Read the release notes of every Codex release since the tested one for the surfaces `CODEX_SURFACES` lists (`src/shared/codex.ts`).',
    '',
    ...unrecordedLines(SCENARIOS, UNRECORDED),
  ].join('\n')
  return { markdown, clean }
}

/** Codex, 11 sessions on its fast model at low effort, on the user's own account, and 2 on the local fake provider, ~3 minutes a run. */
export const CODEX: Runtime<CodexLaunch> = {
  id: 'codex',
  word: 'Codex',
  tested: CODEX_TESTED,
  installed: () => execFileSync('codex', ['--version'], { encoding: 'utf8' }).trim().split(/\s/).at(-1)!,
  root: '/var/tmp/tower-codex-check',
  port: 4398,
  model: MODEL,
  baseline: path.join(REPO, 'test', 'codex-shapes.json'),
  plain: LAUNCHES.plain,
  launches: Object.values(LAUNCHES),
  scenarios: SCENARIOS,
  configOf: (launch) => ({ runtimes: { claude: { argv: ['claude'] }, codex: { argv: launch.argv } }, env: {} }),
  started: (live, _blocked, io) => io.waitForFirst(live.tail, [{ event: 'SessionStart' }, { status: 'idle' }], 0),
  subagent: () => false,
  conversation: (events) => {
    const started = events.find((e) => e[1] === 'h' && e[2].hook_event_name === 'SessionStart')
    return started && String((started[2] as { session_id?: unknown }).session_id)
  },
  services: fakes,
  differences,
  report,
}
