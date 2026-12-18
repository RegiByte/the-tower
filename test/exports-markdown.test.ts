import assert from 'node:assert/strict'
import { test } from 'node:test'
import { markdownHtml } from '/lib/markdown.js'
import { message, reportBlocks } from '../extensions/exports/markdown.ts'

const report = (text: string) => reportBlocks([], message(text)).join('\n\n')

test('a report\'s headings in a quote or a list item move down with the rest, code left alone', () => {
  const text = '# Top\n\n> ## Quoted\n> text\n>\n> > # Deep\n\n- item\n\n  ### Listed\n\n  ```\n  # code\n  ```\n- [x] task\n  ## Task\n\n10. ## Ten\n\n- plain\n- list\n'
  assert.equal(report(text), '#### Top\n\n> ##### Quoted\n> text\n>\n> > #### Deep\n\n- item\n\n  ###### Listed\n\n  ```\n  # code\n  ```\n- [x] task\n  ##### Task\n\n10. ##### Ten\n\n- plain\n- list')
  assert.equal(report('-\t# Tab\n\tmore\n'), '-\t#### Tab\n    more')
})

test('each text\'s link references resolve within it alone, code and footnotes left as written', () => {
  const first = message('See [one][1], [Two][] and [three].\n\n> [1]: https://a.example/\n\n[two]: https://a.example/2\n[Three]: https://a.example/3\n\n`[1]` and [^1]\n\n[^1]: a note\n')
  const second = message('See [two][1].\n\n[1]: https://b.example/\n')
  const prefix = /\[(r[0-9a-f]{6}-)1\]/.exec(first)![1]
  assert.equal(first, `See [one][${prefix}1], [Two][${prefix}Two] and [three][${prefix}three].\n\n> [${prefix}1]: https://a.example/\n\n[${prefix}two]: https://a.example/2\n[${prefix}Three]: https://a.example/3\n\n\`[1]\` and [^1]\n\n[^1]: a note`)
  assert.notEqual(/\[(r[0-9a-f]{6}-)1\]/.exec(second)![1], prefix)
  assert.equal(message('Just [1] here.'), 'Just [1] here.')
})

test('a reference is written in full wherever marked reads no definition: a line inside a paragraph, after an escaped bracket', () => {
  const drawn = (text: string) => markdownHtml(message(text)).replace(/ target="_blank" rel="noopener noreferrer"/g, '')
  assert.equal(drawn('Intro line\n[1]: not a def here\n\n[1]: https://a.example/').trim(), '<p>Intro line<br><a href="https://a.example/">1</a>: not a def here</p>')
  assert.equal(drawn('foo\\][1] bar\n\n[1]: https://a.example/').trim(), '<p>foo]<a href="https://a.example/">1</a> bar</p>')
})

test('a link\'s <…> destination is read as written and checked as a plain one; any other < stays escaped', () => {
  assert.equal(message('[x](<a b.md>)'), '[x](<a b.md>)')
  assert.match(markdownHtml(message('[x](<a b.md>)')), /<a href="a b.md"/)
  assert.equal(markdownHtml(message('[y](<javascript:alert(1)>)')).trim(), markdownHtml(message('[y](javascript:alert(1))')).trim())
  assert.equal(message('[d][1]\n\n[1]: <c d.md>').endsWith(': <c d.md>'), true)
  assert.equal(message('foo](<img src=x onerror=alert(1)>)'), 'foo](&lt;img src=x onerror=alert(1)>)')
})
