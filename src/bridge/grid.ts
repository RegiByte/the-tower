/**
 * A screen as its rows of text, with each character's style beside it (`styles[i]` is `text[i]`'s): what reading a
 * dialog off the screen needs, a highlight being a style. A style is a key, equal for equal styles: the foreground and
 * background (`-` default, `p<n>` a palette colour, `r<hex>` a true one) and the flags (`i` inverse, `b` bold, `d` dim).
 */
export type ScreenGrid = { cols: number; rows: { text: string; styles: string[] }[] }
