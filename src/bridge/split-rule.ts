/**
 * The rule a split keeps facts by, named in every screen part it writes: every line but an output line, and of the
 * output lines, those before the session's first prompt (where a blocking screen is read) and those its runtime says
 * something in once started (`SAID_IN_OUTPUT`), with the neighbours an escape cut across two of them spans. A change
 * to what the rule keeps moves this name, and Tidy offers to split again the archives whose screen part names another.
 */
export const SPLIT_RULE = 'first-prompt/1'

/**
 * The rule a screen part names when the split failed its check and the archive was kept whole: a part of no lines
 * that pairs with the whole archive, so Tidy stops offering it until `SPLIT_RULE` moves.
 */
export const KEPT_WHOLE = `whole/${SPLIT_RULE}`
