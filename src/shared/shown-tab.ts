import type { Card } from '../bridge/board.ts'
import { mediaTypeOf } from './media.ts'
import { shownSubject } from './subjects.ts'
import { hashOf } from './views.ts'
import { shownHref } from './worker-details.ts'

/**
 * Where a showing opens in a browser tab of its own: a markdown file in the doc renderer, `/r/doc/`, drawn by
 * `tower/document` on the showing's subject as the page draws it, the read that serves the file the location's one
 * arg, for the tab to link it once the showing has left the board; anything else at its own address (`shownHref`).
 * @since 2.54
 */
export const shownTabHref = (c: Card, s: Card['shown'][number]): string =>
  s.kind === 'file' && mediaTypeOf(s.target) === 'text/markdown'
    ? `/r/doc/${hashOf({ view: 'tower/document', subject: shownSubject(c, s).key, args: [shownHref(s).slice(1)] })}`
    : shownHref(s)
