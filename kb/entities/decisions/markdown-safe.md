---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Markdown is drawn through one shared module, safe by construction for unvetted words",
  "summary": "Every renderer draws markdown through markdown.ts: markdownHtml for Claude's answers, prompts and workers' words (raw HTML escaped, links only http(s), mailto or relative, images only the tower's own), safe in any element; documentHtml for a shown, shelved or kept file, raw HTML kept as written for a frame without scripts, its markdown links held to safeHref; the frame contains a document's raw HTML; inside a document frame the renderer holds what it made by reference and hears nothing (WebKit calls no listener in a document that can't run scripts): it writes where each link goes as it draws, by one rule, empties what could hold a document of its own, follows the frame's scroll from the page, and draws a section's commands in a gutter beside the frame, never in it.",
  "in": "tower-core",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/shared/markdown.ts",
    "hub/src/shared/markdown.ts#markdownHtml",
    "hub/src/shared/markdown.ts#markdownKept",
    "hub/src/shared/markdown.ts#markdownMentions",
    "hub/src/shared/markdown.ts#documentHtml",
    "hub/src/shared/markdown.ts#readmeHtml",
    "hub/src/shared/markdown.ts#readmeRefs",
    "hub/src/shared/markdown.ts#safeHref",
    "hub/src/shared/markdown.ts#imagePath",
    "hub/src/shared/markdown.ts#relativeHref",
    "hub/src/shared/subjects.ts#linkedFile",
    "hub/src/tower/served.ts#libraryUrls",
    "hub/test/markdown.test.ts",
    "hub/src/shared/view-frame.ts#writeLinks",
    "hub/src/shared/view-frame.ts#writeImageLinks",
    "hub/src/shared/view-frame.ts#linkTo",
    "hub/src/shared/view-frame.ts#contain",
    "hub/src/shared/view-frame.ts#DOCUMENT_SANDBOX",
    "hub/src/shared/view-frame.ts#scrollToFragment",
    "hub/renderers/page/page.js#linkHash",
    "hub/scripts/webkit.ts",
    "hub/src/views/document.ts#mount",
    "hub/src/shared/view-sections.ts#followSections",
    "hub/src/shared/markdown.ts#sectionsHtml",
    "hub/src/views/link.ts#mount",
    "hub/src/views/brief.ts#mount",
    "hub/extensions/tower3d/renderer/src/ui.ts#docHtml",
    "hub/extensions/tower3d/renderer/src/md-page.ts#mdPage",
    "hub/extensions/tower3d/renderer/src/showing.ts",
    "hub/src/shared/picks.ts"
  ],
  "links": [
    { "to": "renderer-shared-modules", "verb": "extends", "carries": "markdown.ts" },
    { "to": "brief-turns", "verb": "uses", "carries": "markdownHtml as the tower page's said" },
    { "to": "agent-show", "verb": "uses", "carries": "documentHtml for a shown markdown file" },
    { "to": "renderer-api-contract", "verb": "follows", "carries": "a served module added" }
  ]
}
---
**Problem.** Claude's answers, prompts and workers' words carry markdown a web page Claude read may have written:
raw HTML (a `<style>` that restyles the page, an `<img>` beacon, an `onerror`) and `javascript:` links. The brief's
frame is `allow-same-origin` with the tower, whose API spawns sessions, so a script that ran there, or html put
inline by a renderer, would be code execution as the tower. Documents a worker shows or a shelf keeps are the user's
own files and may use raw HTML on purpose.

**Why.** Claude's words are not vetted: a web page Claude read can put anything in them. A guarantee held by an
attribute at every call site is not held by anything a test can check. A renderer written from `docs/extending.md`
would reach for a markdown library's `parse` and draw it inline.

**How.** [`markdown.ts`](ref:hub/src/shared/markdown.ts), whose names the library serves as `/lib/markdown.js`, holds its own `Marked`
instances (none mutates marked's global) and two functions:
- [`markdownHtml`](ref:hub/src/shared/markdown.ts#markdownHtml), for words nobody vetted: the `html` renderer returns
  the raw HTML escaped (a block one as a paragraph), the `text` renderer escapes every text (marked calls what follows a
  raw `<code>`, `<kbd>`, `<pre>` or `<script>` escaped already, in later blocks too), the `link` renderer keeps a link only when
  [`safeHref`](ref:hub/src/shared/markdown.ts#safeHref) allows it and otherwise draws its words, and the `image`
  renderer keeps only an image that resolves to the tower's own origin (a path), drawing any other as a link to it.
  Markdown syntax emits only a fixed set of tags, so with raw HTML escaped and URLs allowlisted the output is safe by
  construction, in any element. [`markdownKept`](ref:hub/src/shared/markdown.ts#markdownKept) is the
  same function remembered for the texts the page drew most lately: a brief at work is drawn on every event, its
  words mostly the same, and the page's Brief and Tower 3D's logbook draw through it. [`markdownMentions`](ref:hub/src/shared/markdown.ts#markdownMentions)
  draws a message's words the same way, each mention as its caller's html: the caller escapes what it puts in, as
  Messages does with the names it draws.
- [`documentHtml`](ref:hub/src/shared/markdown.ts#documentHtml), for a file a worker showed or a shelf keeps: raw HTML
  stays (the user's documents may use it), relative images are read beside the file
  ([`imagePath`](ref:hub/src/shared/markdown.ts#imagePath)), and markdown links obey
  `safeHref`. Raw HTML is kept as written, a `javascript:` anchor or a `<script>` included: containing it is the
  frame's job, without `allow-scripts`, and the test pins that `documentHtml` does not.
- [`readmeHtml`](ref:hub/src/shared/markdown.ts#readmeHtml), for an extension's README shown before any review: soft
  breaks flow as spaces, explicit hard breaks remain, and a short list of the raw HTML a README on a forge opens with is kept (`p` and headings by
  `align`, `img`, `a`, `picture` and `source`, `br`, `b`, `kbd`, `details` and `summary`, `sub` and `sup`), each with
  only the attributes it allows, entities decoded before a value is checked and escaped as checked; every other tag
  shows as its text and a comment is dropped. Each kept tag left open is closed at the end and a closing tag that closes
  nothing is dropped, so the html is safe beside other html; the tag scan is linear, an attribute name holding no `<`. Every image and link goes where the caller's `ReadmeRefs` resolves it
  (drawn, a link to it, or its words), and `readmeRefs` lists the addresses it names, so the caller serves only those.
- `safeHref` resolves a href against a placeholder origin and allows `http:`, `https:` and `mailto:`; a relative path
  resolves to `http:`. The href written is the string checked, escaped, so an entity (`&#106;avascript:`) reaches the
  browser as the text it was checked as.
- No document frame runs scripts. Each frame the tower page writes a document into (a shown or kept markdown or text
  file, [`tower/text`](ref:hub/src/views/text.ts#mount); the page asking to open a link,
  [`tower/link`](ref:hub/src/views/link.ts#mount); a shelf file) is
  `allow-same-origin` without `allow-scripts`, so the renderer reaches its document and geometry: beside
  `allow-same-origin`, a script there would run as the tower. A `javascript:` link it carries runs nowhere, in the
  frame or in the tab `allow-popups-to-escape-sandbox` opens (checked in Chrome).
- *Nothing is heard in a document frame.* WebKit (Safari, and Tower.app's WKWebView) calls no event listener in a
  document whose frame can't run scripts, even one the page's own script added; Chrome calls them. So page code never
  relies on a listener inside one: what the view needs from the document it writes as data when it draws, or reads
  from the page's side. Observers the page creates (`ResizeObserver`, `IntersectionObserver`) are the page's and
  run in both. The one listener left, the keymap's on a document frame's keys ([[keymap]]), works in Chrome alone:
  in WebKit, a chord pressed with the focus in a document stays the document's until a click outside it gives the
  page its keys back. `tool:webkit` ([`webkit.ts`](ref:hub/scripts/webkit.ts)) drives a WKWebView with real clicks
  and keys to check this, since `drive` is Chrome only.
- Briefs and review notes in every renderer use `markdownHtml` as their `said` ([[brief-turns]]); shown, shelf and
  kept docs use `documentHtml` in the tower page (`tower/document`, [[ui-model]]); Tower 3D draws a kept item's
  markdown with `markdownHtml`, and a shown or shelf document with `documentHtml` in a frame where no script runs,
  `allow-same-origin` like the page's document frames so the panel keeps where it was scrolled when the file is drawn
  again ([`docHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#docHtml)). `/marked.js` is served outside the
  contract. Tower 3D typesets a shown page on canvas from
  [`markdownBlocks`](ref:hub/src/shared/markdown.ts#markdownBlocks): the page's blocks as plain words in the library's own
  shape (headings, paragraphs with their images, quotes, code, lists), so marked's tokens stay inside `markdown.ts` and
  Tower 3D bundles no second marked.
- *The binding rule.* A document's raw HTML can hold elements that mimic the renderer's (a
  `<button data-action>`, a fake heading or section). So inside a document frame the renderer holds the elements it
  creates by reference, never delegates an event by selector and never finds one of its own by selector.
  [`tower/document`](ref:hub/src/views/document.ts#mount) makes each section's element with the frame's document
  (`contentDocument.createElement`) and fills it there from [`sectionsHtml`](ref:hub/src/shared/markdown.ts#sectionsHtml),
  never on a node of the page's own document, where an `onerror` in the raw HTML would run as the tower; a frame that
  navigated itself away holds a document the renderer didn't write, and nothing is bound there.
- *Containment* ([`contain`](ref:hub/src/shared/view-frame.ts#contain)). Before a document's part joins the frame's
  document, a nested `iframe` or `frame` loses its `src` and `srcdoc`, an `object` its `data`, an `embed` its `src`,
  and a `<base>` or `<meta http-equiv>` is removed: a nested frame would take the document frame's sandbox (top
  navigation included) with links no rule wrote, a base would move where every link resolves, and a meta refresh
  would navigate the frame away. Raw HTML otherwise stays as written.
- *The section menus* ([[ui-model]]). Nothing of the renderer's that paints or takes a click lives in a document
  frame: a section's ⋯, which opens what acts on it (`section.acts`), is drawn over the frame in the page's own
  document, kept level with its section's first block ([`followSections`](ref:hub/src/shared/view-sections.ts#followSections):
  each animation frame while the view is seen it reads the frame's `scrollY`, and when that or the body's size changed
  reads every anchor and writes every ⋯; once the scroll rests it fires a bubbling `kept`, since a link pressed in the
  frame leaves unheard, and a frame put back where it was read is held there through its first layouts,
  [`holdScroll`](ref:hub/src/shared/view-frame.ts#holdScroll)), so a file's CSS, SVG, top layer or `inert` can't cover, move or click
  through one: an iframe paints only inside its own box, and the ⋯ is painted over it. The only thing the view writes
  into the frame for it is room: a section with a ⋯ inside the column's text has its first block padded clear of it.
  Document frames keep `documentHtml`'s full fidelity, author CSS included. A menu acts on the section whose key and
  body come from the source the view holds, headed with that section's heading from the source; the document's
  contents, beside the frame or in a popover, are drawn in the page too, each entry going to its section's held anchor
  or to a heading found inside that anchor by the source mark written before it, never by a selector over the
  document. The residual risk is misalignment (a file's CSS moving its headings, an inner scroller of its own, an
  offset changing with no resize or scroll of the frame): a ⋯ beside the wrong text, whose menu still names the
  section it acts on.
- *Picks are read from the page* ([[passage-picks]]). Text the user selects in a document is read from the page
  on the same animation frame as the section menus' ⋯, through `contentDocument.getSelection()`. It is lit by a highlight the
  page registers on the frame's window, not by an element written into the document, and what acts on it is drawn
  in a box in the page's own document over the frame. [`sectionsHtml`](ref:hub/src/shared/markdown.ts#sectionsHtml)
  writes a comment naming each top-level block's source lines before its html, which draws nothing.
- *Links are data* ([`writeLinks`](ref:hub/src/shared/view-frame.ts#writeLinks), one rule,
  [`linkTo`](ref:hub/src/shared/view-frame.ts#linkTo)), in a document drawn by sections (`tower/document`,
  [`drawSections`](ref:hub/src/shared/view-sections.ts#drawSections)). As the view draws a document it writes each `a` and `area` (an SVG
  link's `xlink:href` read as its href) where it goes, so pressing one needs nothing heard: a `#fragment` naming an
  element (headings get their GitHub slug as an id) stays in the frame, written as `about:srcdoc#…` since a srcdoc
  resolves a bare `#` against the page's address; a link the view places itself takes the page to one of its
  locations by the hash the kit's `href` gives, `target="_top"` with the page's address written whole (refused in a
  renderer that lends no `href`): a file of the shelf entry by the shelf's location on it, or, in a file of a
  worker's checkout, a path relative to it
  ([`relativeHref`](ref:hub/src/shared/markdown.ts#relativeHref)) resolved in its repo
  ([`linkedFile`](ref:hub/src/shared/subjects.ts#linkedFile)) by the hash `kit.href` gives that `file`
  ([`linkHash`](ref:hub/renderers/page/page.js#linkHash), [[ui-model]]); a link `safeHref` allows opens a tab of its
  own (`_blank`), unless it is relative, which no other document can place (a frame's document is the page's, so a
  relative link would resolve against the page's address, a tower error); any other loses its href, its title naming
  it and why. The frame is sandboxed with `allow-top-navigation-by-user-activation`
  ([`DOCUMENT_SANDBOX`](ref:hub/src/shared/view-frame.ts#DOCUMENT_SANDBOX)): still no script runs, and only a click takes
  the page anywhere. Every link's target is written by the rule and nested frames are emptied, so the page goes only
  to its own address; in Tower.app a web address in the main frame opens in the default browser anyway. The page's other document frames
  (`tower/text`, `tower/link`) and Tower 3D's are sandboxed without top navigation and write no links: a
  `<base target="_blank">` opens each link in a tab of its own. Tower 3D's hold a policy that runs no script
  ([`mdPage`](ref:hub/extensions/tower3d/renderer/src/md-page.ts#mdPage)), so a raw `javascript:` link opens nothing: the
  tab would leave the sandbox with the tower's origin, and WebKit asks for one where Chrome refuses
  ([`mount`](ref:hub/src/views/text.ts#mount), [`docHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#docHtml)).
- *An image opens alone* ([`writeImageLinks`](ref:hub/src/shared/view-frame.ts#writeImageLinks)). In a document drawn
  by sections, each image the tower serves that no link holds is made a link, by the same rule: to the page location
  the kit's `href` gives `tower/image` on the document's subject with the image's read as its arg, `target="_top"`, so
  a tap or a click opens it alone, zoomable, and Back returns to the document. A renderer lending no `href` leaves
  images as they are.
- [`markdown.test.ts`](ref:hub/test/markdown.test.ts) runs the payloads of the brief's audit and the usual ways around
  a scheme check through `markdownHtml` and holds every tag and attribute of its output to an allowlist, every href to
  http(s) or mailto and every image to the tower's origin, as a browser would read them.

**Alternatives considered.** For links in WebKit: the page listening on the frame's own navigation (a relative link
would reach the network and replace the document before the page could put it back); fragment links the page polls
for in the frame's address (each would push an entry Back steps through invisibly); `allow-scripts` with a relay, as
html pages have (a document's raw HTML would run, and the page could no longer reach the document for its sections).
For keys: handing the focus back to the page whenever it enters a document, which would cost copying a selection and
scrolling the document by keyboard in every browser. A sanitizer (DOMPurify) after marked: a second policy to keep in step with the first, a
DOM to run it in, and it would keep HTML Claude has no business emitting in a brief. One function with a flag for
documents: two uses with different guarantees are two functions. Escaping raw HTML in documents too: the user's own
files may use it, and they stay framed without scripts.

**Impact.** Links, fragments and the section menus work alike in Chrome and WebKit; a document's nested frames, objects and
embeds draw empty. Raw HTML in an answer or a prompt shows as its text (Claude's occasional `<details>` or `<br>` included);
a remote image in an answer is a link. `/lib/markdown.js` is under the contract ([[renderer-api-contract]]).
