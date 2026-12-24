type Act<T> = () => T | Promise<T>

/** Acts run one after another per key, each once the one before it settled, whatever it answered. */
export const queue = () => {
  const running = new Map<string, Promise<unknown>>()
  return <T>(key: string, act: Act<T>): Promise<T> => {
    const run = (running.get(key) ?? Promise.resolve()).then(act)
    const settled = run.catch(() => undefined)
    running.set(key, settled)
    void settled.then(() => running.get(key) === settled && running.delete(key))
    return run
  }
}

/** One queue shared by all acts submitted to it. */
export const serial = () => {
  const run = queue()
  return <T>(act: Act<T>) => run('all', act)
}
