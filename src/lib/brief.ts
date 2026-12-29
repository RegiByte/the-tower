/** The library's `/lib/brief.js`: a worker's brief. */
export {
  /** @provisional */ boardFaces,
  briefCss,
  briefHtml,
  briefKey,
  /** @provisional */ briefMarkdownHtml,
  /** @provisional */ briefShowHtml,
  /** @provisional */ briefTalk,
  /** @provisional */ briefUnansweredHtml,
  /** @provisional */ briefWithHtml,
  expandedSaid,
  /** @provisional */ FOLD_LINES,
  foldedBriefHtml,
  /** @provisional */ measureFolds,
  /** @provisional */ measureNewFolds,
  openFolds,
  openTools,
  /** @provisional */ RESUMED_IDLE,
  /** @provisional */ resumedIdle,
  saidKeys,
  saidText,
  saidWhat,
  /** @provisional */ sessionLabel,
  /** @provisional */ sessionWhen,
  /** @provisional */ settleEntries,
  shownFrom,
  /** @provisional */ tickSince,
  toolCallHtml,
  toolCallSettled,
  withWhole,
  withWholesRead,
} from '../shared/brief.ts'
export {
  briefNewCss,
  briefNewHtml,
  followExecutors,
  FOLLOWING,
  followHandlers,
  watchFollow,
} from '../shared/brief-follow.ts'
export type {
  Follow,
  FollowEffect,
  FollowEvent,
} from '../shared/brief-follow.ts'
export type {
  Brief,
} from '../bridge/turns.ts'
export type {
  /** @provisional */ BriefShow,
  /** @provisional */ BriefView,
} from '../shared/brief.ts'
export type {
  /** @provisional */ BriefMessages,
} from '../shared/brief-messages.ts'
export type {
  /** @provisional */ Author,
} from '../shared/brief-stream.ts'
export type {
  BriefMarkdown,
} from '../shared/viewer.ts'
