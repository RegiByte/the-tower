/**
 * The bundled client whose words the page draws. A user's extension can take over a bundled capability, and `/x/<cap>/`
 * then serves that extension's folder, which may hold no such file. The page goes on without what the file drew: a
 * file that exists and fails to load fails here, as any import does.
 */

import { clientOf } from '/lib/client.js'

/**
 * @typedef {typeof import('/x/drafts/drafts.js')} Drafts
 */

const drafts = await /** @type {typeof clientOf<Drafts>} */ (clientOf)('/x/drafts/drafts.js', { draftsOf: () => undefined, draftTitles: () => ({ title: () => '', prune: () => {} }) })

export const { DRAFTS, discard, draftPath, draftsOf, draftTitles, draftToStart, keepUnsent, titleOf } = drafts
