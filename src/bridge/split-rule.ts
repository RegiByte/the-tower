/**
 * The rule a split keeps facts by, named in every screen part it writes: every line but an output line, and of the
 * output lines, those before the session's first prompt (where a blocking screen is read) and those its runtime says
 * something in once started (`SAID_IN_OUTPUT`), with the neighbours an escape cut across two of them spans. A change
 * to what the rule keeps moves this name, and Tidy offers to split again the archives whose screen part names another.
 */
export const SPLIT_RULE = 'first-prompt/1'
