/**
 * Mentions in a message's words: `@HERMES-43`, `@user` or `@<worker key>`, read as markdown reads them, so one in a code
 * span or a fence is only text. A mention addresses the worker it names when the message is sent (decision
 * `messaging-log`); a renderer draws it from the same tokens (`markdownMentions`), so what it draws as a mention is
 * what the desk read as one.
 */
import { Marked, type TokenizerAndRendererExtension, type Tokens } from 'marked'

/** A mention token: the word after its `@`, as written. */
export type MentionToken = Tokens.Generic & { type: 'mention'; raw: string; word: string }

/**
 * The word a mention names: `user`, a callsign (a name in capitals, a dash and its number, as callsigns are minted) or a
 * worker key (a session id). Capitals keep `@node-24` and `@vue-3` words.
 */
const MENTION = /^@(user|\d{8}-\d{6}-[0-9a-f]{4}|[A-Z][A-Z0-9_]*-\d+)(?![\w-])/

/** What ends a word: a mention starts only where the character before it doesn't continue one (`a@b.com`, `./@x`). */
const IN_WORD = /[\w@./\\-]/

/** Where the next mention could start in `src`: an `@` at the start of a word. */
const nextAt = (src: string) => {
  const found = /(?<![\w@./\\-])@/.exec(src)
  return found ? found.index : undefined
}

/**
 * The tokenizer every reading of a message's words uses. Marked hands it the text from where the last token ended, so
 * the character before the `@` is read from that token. A link's words are the link's: an `@` in them is no mention.
 */
export const mentionExtension: TokenizerAndRendererExtension = {
  name: 'mention',
  level: 'inline',
  start: nextAt,
  tokenizer(src, tokens): MentionToken | undefined {
    if (this.lexer.state.inLink) return undefined
    const before = tokens.at(-1)?.raw.at(-1)
    if (before !== undefined && IN_WORD.test(before)) return undefined
    const match = MENTION.exec(src)
    return match ? { type: 'mention', raw: match[0], word: match[1] } : undefined
  },
}

const reading = new Marked({ breaks: true, extensions: [mentionExtension] })

/** The words a text mentions, each once, in the order first written: `HERMES-43` for `@HERMES-43`. */
export const mentionsIn = (text: string): string[] => {
  const words: string[] = []
  reading.walkTokens(reading.lexer(text), (token) => {
    if (token.type === 'mention') words.push((token as MentionToken).word)
  })
  return [...new Set(words)]
}
