/**
 * Titles' one command: Set title opens `titles/form` on the worker in the region over the page, where the title is
 * typed and saved through the fact's door. The title on the card is the tower's projection of that fact.
 */

/** @param {{ target: import('/lib/board.js').Subject, kit: import('/lib/view.js').CommandKit }} ctx */
export const set = ({ target, kit }) => kit.display(target, { view: 'titles/form' })
