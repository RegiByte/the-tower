---
{
  "reviewed": "2026-12-31",
  "type": "container",
  "name": "Session and message exports",
  "summary": "A bundled extension that combines threads, direct conversations and selected worker turns, with the files it showed and any kept items chosen, as Markdown, one self-contained HTML file or a ZIP, previewed before it is saved and sealed so the saved file is the one previewed.",
  "in": "tower-core",
  "refs": [
    "hub/extensions/exports/clock.ts#clockOf",
    "hub/extensions/exports/sections.ts#arrange",
    "hub/extensions/exports/server.ts#ledger",
    "hub/extensions/exports/messages.ts#timeline",
    "hub/extensions/exports/extension.json",
    "hub/extensions/exports/server.ts#start",
    "hub/extensions/exports/server.ts#projection",
    "hub/extensions/exports/client/picker.ts#openPicker",
    "hub/extensions/exports/client/picker.ts#mount",
    "hub/extensions/exports/client/selection.ts#picker",
    "hub/extensions/exports/server.ts#headOf",
    "hub/extensions/exports/assets.ts#realInside",
    "hub/extensions/exports/server.ts#keptNamed",
    "hub/extensions/exports/server.ts#readOf",
    "hub/extensions/exports/files.ts#keptDocumentOf",
    "hub/docs/usage.md#L168-L366"
  ],
  "links": [
    { "to": "review-threads", "verb": "calls", "carries": "reviews/fields: the words each message's review field says, while reviews runs" },
    { "to": "tower-server", "verb": "calls", "carries": "through its server's call context: the worker's conversations, the titles, sizes and times of the files it showed, those files' text or bytes through its showings, the board's kept items, their titles and their text or bytes through the collection read, and the config's user name" }
  ]
}
---
Exports is an extension, not core: its manifest declares the verbs `turns`, `documents`, `markdown`, `html` and
`bundle`, the read `zip`, and the **Export** command on a card, Brief conversation, thread and direct conversation ([the
manifest](ref:hub/extensions/exports/extension.json)), per [[extensions]]. It reads the worker's conversations, the
files it showed and the config through the core's reads, so it reaches what a worker or renderer could there. It reads
from disk itself only the [real path](ref:hub/extensions/exports/assets.ts#realInside) of each file a report or a
page names, which must stay inside that document's own real folder, and, when a report's images aren't included,
each image's size and first 16 bytes ([headOf](ref:hub/extensions/exports/server.ts#headOf)), after its real path is
checked. Every byte an export carries is read through the core's shown read, a kept item's collection read or the document read
([readOf](ref:hub/extensions/exports/server.ts#readOf)). Every format is drawn from one
[projection](ref:hub/extensions/exports/server.ts#projection): the turns a selection names, held to the digest of
the turn index it was chosen from, the categories that travel, the chosen files as read now, the sender's clock and the
attribution line.

## Messages

The [message timeline](ref:hub/extensions/exports/messages.ts#timeline) interleaves sent and received
messages with steps and answers. A turn owns the gap to the next prompt, the first also earlier mail.
`messages` includes complete folded thread context, `dms` adds inbox threads. A root message number or a direct pair can be the entire export.
The verbs take ordered sources, each with its own options. An explicit thread's pin and checked messages
bound its appearances in every source. The [arrangement](ref:hub/extensions/exports/sections.ts#arrange)
puts a message in its first section, preserving timeline order and marking later occurrences and omissions.
The writers share these sections and one appendix. A thread names its home in its title, while a worker's
timeline keeps each message's context. Markdown gives each turn a line and each speaker a bold name.
The [sender's clock](ref:hub/extensions/exports/clock.ts#clockOf) formats times across all three formats. By default only exact paths to carried documents in conversation text use short names.
Each source lists shortened paths separately from local-looking paths still visible in prose (an estimate). The [ledger](ref:hub/extensions/exports/server.ts#ledger) reports the written size, attribution,
paths and message counts by source, and each document's inclusion and online sites. All use the same paged `messaging/activity` read ([[messaging-activity]]). A message at a review home also carries what its review field says (`finding risk`, a verdict and its heads), read in one `reviews/fields` call per page while the reviews extension runs (`wants`), in reviews' own words; with it off, none.
Only threads with replies need a context read, in batches of at most eight.
The seal covers the messages and thread context. `attachments` chooses exact links to kept Messages
files. HTML draws included attachment images in the message. ZIP `artifacts` adds repo documents through
the core's document read and seals their bytes. In the ZIP, messages link to the carried copies of
attachments and documents.

## The three formats

- **Markdown** ([writtenWith](ref:hub/extensions/exports/markdown.ts#writtenWith)) is text only. Every prompt, answer and
  step goes through [message](ref:hub/extensions/exports/markdown.ts#message), which escapes raw HTML and image embeds
  outside code, keeps a link's `<…>` destination, and fences code. Each text's link reference labels are
  [prefixed by a hash of it](ref:hub/extensions/exports/markdown.ts#isolated), so texts set in one document can't take
  each other's definitions. A chosen file goes in a Documents appendix: a report with its headings
  [set below the section](ref:hub/extensions/exports/markdown.ts#demoted), quotes and list items included; a text
  file fenced; an image, a page or another file named only.
- **HTML** ([html](ref:hub/extensions/exports/html.ts#html)) is one file that opens from disk: the Brief as a
  conversation, a pane per document, and the Markdown export byte for byte. Chosen images, and with `--assets` a
  report's images, are inlined as `data:` addresses. Shown pages are embedded (below).
- **ZIP** ([bundled](ref:hub/extensions/exports/server.ts#bundled)) is one folder holding `session.md`, the Markdown
  export with what it carries [drawn or linked from its path](ref:hub/extensions/exports/bundle.ts#bundleMarkdown), and
  `assets/<handle>/…` ([carriedPath](ref:hub/extensions/exports/bundle.ts#carriedPath)). It is written by a
  [hand-written zip](ref:hub/extensions/exports/zip.ts#zip), every entry dated by the export's moment, so equal
  inputs give equal bytes. The `bundle` verb previews it; the [zip read](ref:hub/extensions/exports/server.ts#exportZip)
  answers its bytes.

A file is offered as a document by its [kind](ref:hub/extensions/exports/files.ts#kindOf), from the core's media table,
and by default named by [as few folders as tell it apart](ref:hub/extensions/exports/files.ts#placesOf), never the home folder.
Each export embeds at most 50 MB in all ([EMBED_TOTAL_LIMIT](ref:hub/extensions/exports/assets.ts#EMBED_TOTAL_LIMIT))
and 20 MB from one file, the core's read limit ([READ_BYTES_LIMIT](ref:hub/src/shared/extensions.ts#READ_BYTES_LIMIT),
applied by [tooLarge](ref:hub/extensions/exports/server.ts#tooLarge)).

## Kept items

A kept item ([[collections]]) is a document too, never tied to a turn. `documents` lists the items the worker kept, by
the board's `keptBy` over the worker's sessions, after its shown files; `--documents` and `--assets` take any item in
the tower by its `k` handle, its tag, `<collection>/<id>` or `<floor>/<collection>/<id>`
([keptNamed](ref:hub/extensions/exports/server.ts#keptNamed)), and a tag several items share is refused. Its state is
`current` or `missing`, never `changed`: nothing says what it held when kept
([keptDocumentOf](ref:hub/extensions/exports/files.ts#keptDocumentOf)). Its target is its file, so the writers, the scan
and the embed place what it names exactly as for a shown file; only a file beside it, another item of its collection,
is read, through the collection read, which serves whole items, so a report's images are read whole even to be stated.
Nothing is stored: the board says what is kept, by whom and when it last changed. The picker's **Add from a collection…**
chooses one from a floor's collections, the worker's floor first, from the board the page holds.

## The picker

The Export command ([openPicker](ref:hub/extensions/exports/client/picker.ts#openPicker)) opens
[the picker](ref:hub/extensions/exports/client/picker.ts#mount) in the dialog region ([[ui-model]]),
on the board for a worker or Brief conversation and on the corresponding subject for a thread or direct conversation.
The invoked source starts selected. The search box adds sources in reading order. Each worker has its own turn
selection, digest and documents. A thread holds at the last message read until newer replies are accepted.
The picker refuses to drop a fully unchecked thread implicitly because a worker could include its messages.
A narrow screen switches between contents and preview. **Review all** draws the ledger of the preview,
and the footer remembers the last format through the viewer store. Its state is a [machine](ref:hub/extensions/exports/client/selection.ts#picker) run by the shared loop
([[machines]]): a change of selection rests, then asks the format's verb for a preview; a save asks again with the
preview's seal and moment and downloads only what that answer holds, or on a touch screen that shares files hands it
to the share sheet ([[export-preview-save]]). Under a chosen report or page it lists the
images or files the preview found, why each can't go along, and an **Include** toggle where the format takes them:
on for a page whose files the export takes by default, off for a report until pressed.

## The seal

A preview's reply carries a `seal`: each written document by handle, version and state
([sealOf](ref:hub/extensions/exports/files.ts#sealOf)), each carried image or page file by its bytes
([assetSeal](ref:hub/extensions/exports/assets.ts#assetSeal)), and the rendered text of each format (for ZIP, `session.md`)
([TEXT_SEAL](ref:hub/extensions/exports/server.ts#TEXT_SEAL)). A save sends it back with `at`, the moment the
attribution line names, and is refused as `moved`, naming what changed, when the seal it computes differs
([sealed](ref:hub/extensions/exports/server.ts#sealed)). So the saved file is the one the user read. An image of a
report whose images aren't included is [stated from its size and first bytes](ref:hub/extensions/exports/server.ts#assetOf),
never read whole, and stays out of the seal; one an included report embeds but the export doesn't carry (not the image
its name says, or past the 50 MB total) is read whole and stays out of it too.

## Shown pages

- **The scan.** A chosen page is [read through its showing](ref:hub/extensions/exports/server.ts#pageOf) from its own
  text on: each file it names, and what its stylesheets and scripts name in turn
  ([scanOf](ref:hub/extensions/exports/pages.ts#scanOf)), placed by the bounds the shown read serves a page by
  ([placeIn](ref:hub/extensions/exports/pages.ts#placeIn)). A bare module name resolves only through the page's import
  map. What its scripts load while running is named by file and line
  ([RUNTIME](ref:hub/extensions/exports/pages.ts#RUNTIME)), never guessed at.
- **Its files by default.** A chosen page takes its files along unless `--alone` names it, the pages taken in the order
  they were shown while what the export carries still fits its 50 MB ([includedOf](ref:hub/extensions/exports/server.ts#includedOf));
  a file a page can't carry holds none of the others back, since it is lost either way. The reply's `included` and
  `left` say whose files go and why a page's don't, and the picker draws **Include** from them, holding the user's own
  choice over the default. Reports' images still go only when `--assets` names them.
- **ZIP.** A page is carried byte for byte, with its files when they go, so it opens from disk as any saved
  web page does, network included.
- **HTML.** A page is [embedded](ref:hub/extensions/exports/embed.ts#embedPage) as a frame's `srcdoc`, sandboxed to
  scripts alone ([frameOf](ref:hub/extensions/exports/html.ts#frameOf)), so it runs at an origin of its own and
  inherits the export's policy. When its files go, the files it names are inlined, and its module scripts are
  [bundled with esbuild](ref:hub/extensions/exports/modules.ts#bundleModules) from the carried files alone, through
  the library's `/lib/modules.js` ([bundleGraph](ref:hub/src/page-modules.ts#bundleGraph)), the one bundling the
  shown read serves a page's modules with too. The
  tower's own `/design.css` is carried without its fonts ([towerFiles](ref:hub/extensions/exports/server.ts#towerFiles)).
- **The policy.** The export's content security policy ([policyOf](ref:hub/extensions/exports/html.ts#policyOf))
  names its own script and each embedded page's scripts and inline handlers by hash, and each exact `https:` origin a
  page loads a script, stylesheet, font, image or media file from, under that kind's directive alone
  ([onlineOf](ref:hub/extensions/exports/embed.ts#onlineOf)). It has no wildcard, no `http:`, no `'unsafe-inline'`
  script and no eval, and `connect-src` stays closed. An export whose pages name nothing elsewhere names no host.
- **In-page links.** A frame's `srcdoc` resolves `href="#x"` against the export's own address, so a click would load
  the export's file into the frame. Each embedded page opens with a [script](ref:hub/extensions/exports/embed.ts#FRAGMENTS),
  hashed into the policy like the page's own and placed before any policy the page sets itself, that turns a click on
  a fragment-only link or area no handler of the page took into a change of the frame's own hash: `:target`,
  `hashchange`, links built at runtime and a nested export's tabs work. `location.href = '#x'` and `pushState` still
  resolve against the export's address.
- **About this export.** Nothing is written over an embedded page. The pane's facts line counts the files it goes
  without, only when there are some ([lostLine](ref:hub/extensions/exports/html.ts#lostLine)), and a folded section
  under its frame ([aboutOf](ref:hub/extensions/exports/html.ts#aboutOf)) names each with why, the export's limit when
  the page's files [stayed behind](ref:hub/extensions/exports/embed.ts#LeftBehind) for it, what its scripts load while
  running, what it loads online, and what else the export dropped or can't vouch for. It sits outside the page because
  a section inside it would hide under a fixed or full-height layout, or never scroll into view, and would have to
  guess its colours against the page's; outside, it is drawn in the export's own tokens.

## Known limits

- **WebRTC and runtime connection hints still reach the network.** No policy or sandbox flag closes WebRTC, or a
  preconnect, dns-prefetch or prerender hint. The export [drops a page's own hints](ref:hub/extensions/exports/embed.ts#HINT)
  and names them under the page. One a script adds while it runs can only be [named where the scan sees it](ref:hub/extensions/exports/embed.ts#OPEN).
- **Chrome loads every embedded page when the export opens.** The frames ask for `loading="lazy"`, which WebKit honours
  by loading a page when its pane first opens. Chrome loads hidden `srcdoc` frames at once, so a page's scripts, and
  its WebRTC, run on open there.
- **Text is carried as UTF-8 only.** The tower reads a text file as text, so one it read with replacement characters
  is [refused as not UTF-8](ref:hub/extensions/exports/server.ts#NOT_UTF8). A page in that state is refused for the ZIP
  by name. Binary files go byte for byte.
- **The origin check goes by the address as written.** An origin enters the policy only from a plain public DNS name
  in the address ([originOf](ref:hub/extensions/exports/embed.ts#originOf)). A local or IP address, one with
  credentials, or one that would widen the policy is named under the page instead. What the name resolves to is never
  checked, so a public name that resolves to a local address still gets in. The policy is one for the whole export,
  so a page's scripts can reach the origins another page lists.

How a worker shows the files an export offers is [[agent-show]]; the round trip from preview to save is
[[export-preview-save]].
