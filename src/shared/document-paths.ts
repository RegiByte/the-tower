/** The absolute path of each image markdown draws in `text` (`![words](/a/b.png)`, `![words](</a b.png>)`), as written. */
export const imagePathsIn = (text: string): string[] =>
  [...text.matchAll(/!\[(?:\\.|[^\\\]\n])*\]\(\s*(?:<(\/[^>\n\0]+)>|(\/[^\s)\0]+))/g)].map((match) => match[1] ?? match[2]!)

/** A path on its own in prose, or a code span for a path containing spaces. Leave URLs and attachment destinations alone. */
export function* pathsIn(text: string) {
  const paths = /(?:^|[\s"'[(])(?:`((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\n`]+)`|((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\s`"'<>()[\]]+))/gu
  for (const match of text.matchAll(paths)) {
    if (match[0].startsWith('(') && text[match.index - 1] === ']') continue
    const word = match[1] ?? match[2].replace(/[.,:;!?]+$/, '')
    if (!word.endsWith('/') && !word.startsWith('//') && !word.includes('\0')) yield word
  }
}
