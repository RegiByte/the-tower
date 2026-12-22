/** A path on its own in prose, or a code span for a path containing spaces. Leave URLs and attachment destinations alone. */
export function* pathsIn(text: string) {
  const paths = /(?:^|[\s"'[(])(?:`((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\n`]+)`|((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\s`"'<>()[\]]+))/gu
  for (const match of text.matchAll(paths)) {
    if (match[0].startsWith('(') && text[match.index - 1] === ']') continue
    const word = match[1] ?? match[2].replace(/[.,:;!?]+$/, '')
    if (!word.endsWith('/') && !word.startsWith('//') && !word.includes('\0')) yield word
  }
}
