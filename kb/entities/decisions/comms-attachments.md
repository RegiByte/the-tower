---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "Messages attachments as paths",
  "summary": "A lasting collection holds attachments so every reader can use ordinary Markdown paths.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/extensions/comms/client/model.ts#ATTACHMENTS",
    "hub/extensions/comms/client/model.ts#attachmentLine",
    "hub/extensions/comms/client/attachments.ts#keepAttachment",
    "hub/extensions/comms/client/attachments.ts#heldInPage",
    "hub/extensions/comms/client/posted.ts#attachedHtml",
    "hub/src/image-size.ts#imageSizeAt",
    "hub/src/shared/document-paths.ts#imagePathsIn"
  ]
}
---
- *Attachments are paths in the text.* A file pasted, dropped or picked into a Messages composer waits there, drawn
  and removable, across navigation for the page’s lifetime. Its bytes are read into the page as it is attached
  ([`heldInPage`](ref:hub/extensions/comms/client/attachments.ts#heldInPage)): a picked or dropped file is a
  reference to a file on disk, read when used, and one an app writes for the moment (a screenshot tool’s capture) can
  be gone by send. A file that can't be read then is refused at once, so no chip waits that would fail at send. An image opens in the same zoom frame before send,
  from its local URL, without a discussion until it has a message. On send, Messages keeps it in the comms extension’s tower-wide collection
  `comms.attachments` ([[collections]]) through `collection/create`, and the message's text names it by its path,
  markdown's image for an image and a link for any other file
  ([`attachmentLine`](ref:hub/extensions/comms/client/model.ts#attachmentLine)). The fact keeps one shape and every
  reader, on any runtime, reads a path; Messages draws an image or link whose path is in that collection from the
  tower (`/collection/_tower/comms.attachments/<id>`). Consecutive images share a preview row. A single image keeps its proportions within the column width and half the
  conversation pane height. A pair shares one height within the same limit, with widths proportional to the images.
  Three or more use square previews that wrap. Every image loads as it nears the view and decodes off the main thread,
  and lays out at its final size before its bytes arrive: messaging's history, thread and pending reads give each message the
  `images` its words draw ([`imagePathsIn`](ref:hub/src/shared/document-paths.ts#imagePathsIn)), each with its size
  read from the head of its file when read ([`imageSizeAt`](ref:hub/src/image-size.ts#imageSizeAt): PNG, GIF, WebP,
  JPEG with its EXIF turn), never stored, so a message written before the read existed is sized too. Writing the size
  into the text at attach was rejected: it stores what the file already says, and leaves older messages unsized. A
  worker's brief, read from its session's log, draws them unsized. Each is a button that opens the full image in a tower dialog with pan and zoom. Other attachments are
  named links. Messages leaves
  every other path as markdown drew it, since the page reads no file outside a route. The collection, not
  `upload`'s temp folder, because a message outlives what the OS clears there. A send the tower refuses keeps what
  it already kept, so sending again writes no second copy. An attachments field on the post was rejected: a second
  shape of message every reader would have to learn, for what a path already says.

See [[comms-view|the discussion dialog]] and the [[messaging-log|message facts]].
