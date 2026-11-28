/** The document a browser module runs in; declared here since the library's generic modules know no DOM. */
declare const document: { baseURI: string }

/**
 * The module the tower serves at `path`, imported by its whole address, resolved against the document's base: a
 * classic script framed at an opaque origin has `about:blank` as `import()`'s base in Chrome, and a `srcdoc` frame's
 * `location.href` is `about:srcdoc`, while the document's base URL is its page's real one in both.
 */
export const importServed = (path: string): Promise<Record<string, unknown>> => import(new URL(path, document.baseURI).href)
