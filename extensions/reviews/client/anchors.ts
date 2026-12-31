/**
 * A note's anchors: how one reads, and the anchor of lines picked in a worker's Changes. The reviews extension's
 * client, served at `/x/reviews/anchors.js`.
 */
import type { Lines } from '/lib/board.js'
import type { Anchor } from './reviews.ts'

/** Where an anchor is, as a note writes it: `repo:path:from-to`. */
export const anchorWhere = (a: Pick<Anchor, 'repo' | 'path' | 'from' | 'to'>) => `${a.repo}:${a.path}:${a.from === a.to ? a.from : `${a.from}-${a.to}`}`

/** The anchor of lines picked in a worker's Changes. */
export const linesAnchor = ({ repo, path, from, to, quote }: Lines): Anchor => ({ repo, path, from, to, ...(quote && { quote }) })
