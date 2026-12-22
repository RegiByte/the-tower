/**
 * Emoji data: writes `extensions/comms/client/emoji.json`, the emoji Messages offers to react with past its fixed picks,
 * each with the name and keywords its search matches. Read from Unicode's emoji-test.txt (the emoji, their order and
 * groups, their short names) and CLDR's English annotations (their keywords), both under the Unicode License.
 *
 *   npm run tool:emoji-data                 fetches both and writes the file
 *   npm run tool:emoji-data -- <test.txt> <annotations.json>   reads them from disk instead
 *
 * Only fully-qualified emoji up to `NEWEST` are kept, so every one draws on the systems the tower runs on, and no skin
 * tone variants: a reaction is a symbol, and the base one stands for all. A country's flag is named by its country, with
 * `flag` among its keywords, since CLDR annotates no flags. The file is a list of groups, each its name
 * and its emoji as `[emoji, name, keywords]`, the keywords those the name doesn't already hold, joined by spaces.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const TEST_URL = 'https://unicode.org/Public/emoji/latest/emoji-test.txt'
const ANNOTATIONS_URL = 'https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-full/annotations/en/annotations.json'
const OUT = path.join(import.meta.dirname, '..', 'extensions', 'comms', 'client', 'emoji.json')

/** The newest emoji version kept: what macOS 14.4 and iOS 17.4 draw. */
const NEWEST = 15.1

/** Groups left out: the skin tone and hair parts, which are no emoji of their own. */
const LEFT_OUT = new Set(['Component'])

/** The groups' names as the picker shows them. */
const GROUP_NAMES: Record<string, string> = { 'Smileys & Emotion': 'Smileys and emotion', 'People & Body': 'People', 'Animals & Nature': 'Animals and nature', 'Food & Drink': 'Food and drink', 'Travel & Places': 'Travel and places', Activities: 'Activities', Objects: 'Objects', Symbols: 'Symbols', Flags: 'Flags' }

const SKIN_TONE = /[\u{1F3FB}-\u{1F3FF}]/u

type Annotations = { annotations: { annotations: Record<string, { default?: string[]; tts?: string[] }> } }

const read = async (file: string | undefined, url: string) => (file ? readFileSync(file, 'utf8') : await fetch(url).then((res) => (res.ok ? res.text() : Promise.reject(new Error(`${url}: ${res.status}`)))))

const [testFile, annotationsFile] = process.argv.slice(2)
const test = await read(testFile, TEST_URL)
const keywords = (JSON.parse(await read(annotationsFile, ANNOTATIONS_URL)) as Annotations).annotations.annotations

const groups: [string, [string, string, string][]][] = []
let group: string | undefined
for (const line of test.split('\n')) {
  const named = /^# group: (.+)$/.exec(line)
  if (named) {
    group = named[1]!
    if (!LEFT_OUT.has(group)) groups.push([GROUP_NAMES[group] ?? group, []])
    continue
  }
  const entry = /^[0-9A-F ]+; fully-qualified\s+# (\S+) E(\d+\.\d+) (.+)$/.exec(line)
  if (!entry || !group || LEFT_OUT.has(group)) continue
  const [, emoji, version, name] = entry as unknown as [string, string, string, string]
  if (Number(version) > NEWEST || SKIN_TONE.test(emoji)) continue
  const shown = name.replace(/^flag: /, '')
  const words = new Set(shown.toLowerCase().split(/[\s:,]+/))
  const more = [...(shown === name ? [] : ['flag']), ...((keywords[emoji] ?? keywords[emoji.replace(/\uFE0F/g, '')])?.default ?? [])]
  const extra = [...new Set(more.flatMap((k) => k.toLowerCase().split(/\s+/)))].filter((k) => k && k !== '|' && !words.has(k))
  groups.at(-1)![1].push([emoji, shown, extra.join(' ')])
}

writeFileSync(OUT, `${JSON.stringify(groups)}\n`)
console.log(`${path.relative(process.cwd(), OUT)}: ${groups.reduce((n, [, es]) => n + es.length, 0)} emoji in ${groups.length} groups`)
