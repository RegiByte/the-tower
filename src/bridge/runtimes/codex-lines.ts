/**
 * Codex's log lines told from their bytes: which output line the facts of a started session need, found without
 * parsing the rest, which is most of a log's bytes.
 */
import { STATE } from './codex.ts'

/** The escape as a log's line holds it: the host writes output as JSON. */
const STATE_BYTES = Buffer.from(JSON.stringify(STATE).slice(1, -1))

/** Whether an output line says Codex's state: its work failed, or a dialog closed. */
export const statedLine = (line: Buffer): boolean => line.includes(STATE_BYTES)
