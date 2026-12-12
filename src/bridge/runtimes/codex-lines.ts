/**
 * Codex's log lines told from their bytes: which output line the facts of a started session need, found without
 * parsing the rest, which is most of a log's bytes.
 */
import { FAILED } from './codex.ts'

/** The escape as a log's line holds it: the host writes output as JSON. */
const FAILED_BYTES = Buffer.from(JSON.stringify(FAILED).slice(1, -1))

/** Whether an output line says Codex's work failed. */
export const failedLine = (line: Buffer): boolean => line.includes(FAILED_BYTES)
