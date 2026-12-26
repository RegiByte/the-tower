const FIRST_MS = 1000
const LAST_MS = 30_000

/**
 * Reads again after a read that failed, waiting twice as long after each failure (1 s up to 30 s) until one lands.
 * A view whose live stream stayed open hears nothing when the network or the tower answers again: only a new fact
 * would read it, and none may come.
 */
export const retryReads = (read: () => void) => {
  let wait = FIRST_MS
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    failed: () => {
      clearTimeout(timer)
      timer = setTimeout(read, wait)
      wait = Math.min(wait * 2, LAST_MS)
    },
    landed: () => {
      clearTimeout(timer)
      wait = FIRST_MS
    },
    stop: () => clearTimeout(timer),
  }
}
