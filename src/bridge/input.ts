/**
 * Input a viewer's terminal sends without anyone typing: SGR mouse reports (every move, with any-motion
 * tracking on), focus in/out, and answers to Claude's terminal queries (primary and secondary device
 * attributes, kitty keyboard flags, cursor position, DCS replies such as XTVERSION, and OSC replies such as
 * the background colour, OSC 11, ended by BEL or ST). A bare `ESC ]` is Alt+], a key: an OSC reply has its
 * terminator.
 */
const UNTYPED = /^\x1b(\[<\d+;\d+;\d+[Mm]|\[[IO]|\[[?>][\d;]*[cu]|\[\d+;\d+R|P|\][^\x07\x1b]*(\x07|\x1b\\))/

/** Keys and pastes: something a person did at the keyboard. */
export const isTyped = (input: string): boolean => !UNTYPED.test(input)
