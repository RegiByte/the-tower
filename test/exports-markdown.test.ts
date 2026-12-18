import assert from 'node:assert/strict'
import { test } from 'node:test'
import { message, reportBlocks } from '../extensions/exports/markdown.ts'

const report = (text: string) => reportBlocks([], message(text)).join('\n\n')

test('a report\'s headings in a quote or a list item move down with the rest, code left alone', () => {
  const text = '# Top\n\n> ## Quoted\n> text\n>\n> > # Deep\n\n- item\n\n  ### Listed\n\n  ```\n  # code\n  ```\n- [x] task\n  ## Task\n\n10. ## Ten\n\n- plain\n- list\n'
  assert.equal(report(text), '#### Top\n\n> ##### Quoted\n> text\n>\n> > #### Deep\n\n- item\n\n  ###### Listed\n\n  ```\n  # code\n  ```\n- [x] task\n  ##### Task\n\n10. ##### Ten\n\n- plain\n- list')
})
