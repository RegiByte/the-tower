/** What the reviews extension does in the core's discard: a recovery note, each repo's branch and tip, left on the checkout's review round. */
import type { CheckoutTip } from '/lib/board.js'

/** The note a discard leaves on the checkout's thread: what each repo held, and how to get it back while git keeps it. */
export const discardNote = (name: string, tips: CheckoutTip[]): string =>
  [
    `Discarded the worktree ${name}: its work never landed. The branches the tower cut are deleted and their tips are on no branch, kept by git until it collects them (two weeks by default). To get one back, in its repo: \`git branch <name> <tip>\`.`,
    '',
    ...tips.flatMap((t) => [
      `- \`${t.dir}\`: ${t.branch ? `branch \`${t.branch}\`${t.base === undefined ? " (kept: the tower didn't cut it)" : ''}` : 'a detached HEAD'}, tip \`${t.tip}\`${t.dirty ? ` (${t.dirty} uncommitted ${t.dirty === 1 ? 'file' : 'files'} committed on top of \`${t.head}\`)` : ''}`,
      ...t.unpushed.map((c) => `  - ${c}`),
    ]),
  ].join('\n')
