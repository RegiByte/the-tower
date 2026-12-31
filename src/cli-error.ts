/**
 * How the `tower` command fails. An expected failure (a usage slip, a name that isn't there, a refusal) is a
 * `CliError` or a `ConfigError`, printed as one line with its fix; anything else is a bug and keeps its stack.
 */
import { ConfigError } from './shared/model.ts'

/** A failure the command expects, its `fix` the one thing to do about it when there is one. */
export class CliError extends Error {
  readonly fix?: string

  constructor(message: string, fix?: string) {
    super(message)
    this.fix = fix
  }
}

/** A fetch the operating system refused before it left: a sandbox around this command (Codex's, by default) forbids the connection. */
export const isSandboxed = (err: { cause?: { code?: string } }): boolean => err.cause?.code === 'EPERM'

/** What a command says when a sandbox refused its connection to the tower at `url`. */
export const sandboxRefused = (url: string): CliError =>
  new CliError(
    `A sandbox around this command refused its connection to the tower at ${url} (EPERM): the tower may well be running`,
    'run the command outside the sandbox (an escalated run). On Codex, a command that is `tower …` alone runs outside it by `prefix_rule(pattern=["tower"], decision="allow")` in ~/.codex/rules/default.rules; a `tower` another program starts still runs inside it',
  )

const CONFIG_FIX = '`tower config check` lists every problem in the config'

/** Prints an expected failure as one line and exits 1; rethrows any other. */
export const reported = (err: unknown): void => {
  if (!(err instanceof CliError || err instanceof ConfigError)) throw err
  const fix = err instanceof CliError ? err.fix : CONFIG_FIX
  console.error(`tower: ${err.message}${fix ? `\n  → ${fix}` : ''}`)
  process.exitCode = 1
}
