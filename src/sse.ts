/**
 * The tower's event streams read outside a browser. A stream carries plain messages, each a JSON `data:` line, and
 * other blocks a reader passes over: the `retry:` line at its head and the `beat` event it sends while quiet
 * (src/tower/encoding.ts).
 */

/** The data of one block of an event stream when it is a plain message, `undefined` when it is anything else. */
export const messageData = (block: string): string | undefined => {
  const lines = block.split('\n')
  if (lines.some((line) => line.startsWith('event:'))) return undefined
  const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice('data:'.length).replace(/^ /, ''))
  return data.length ? data.join('\n') : undefined
}

/** Each plain message of the event stream `res` answered with as it arrives, parsed from JSON, until the stream ends. */
export async function* messages<T>(res: Response): AsyncGenerator<T> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  try {
    for (;;) {
      const end = text.indexOf('\n\n')
      if (end === -1) {
        const { value, done } = await reader.read()
        if (done) return
        text += value
        continue
      }
      const data = messageData(text.slice(0, end))
      text = text.slice(end + 2)
      if (data !== undefined) yield JSON.parse(data) as T
    }
  } finally {
    await reader.cancel()
  }
}

/** The first plain message of the event stream `res` answered with, `undefined` when it ends before one. */
export const firstMessage = async <T>(res: Response): Promise<T | undefined> => {
  for await (const msg of messages<T>(res)) return msg
  return undefined
}
