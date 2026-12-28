---
{
  "reviewed": "2026-12-26",
  "type": "flow",
  "name": "Previewing and saving an export",
  "summary": "The user chooses turns, messages and documents in the export picker, which asks the format's verb for a preview; Save asks the same verb again with the preview's seal and moment, and the file is downloaded, or handed to the share sheet on a touch screen, only when nothing it carries changed in between.",
  "in": "tower-core",
  "involves": ["operator", "web-tower", "exports", "tower-server"],
  "refs": [
    "hub/extensions/exports/client/picker.ts#openPicker",
    "hub/extensions/exports/client/picker.ts#mount",
    "hub/extensions/exports/client/selection.ts#picker",
    "hub/extensions/exports/server.ts#selection",
    "hub/extensions/exports/server.ts#sealed",
    "hub/extensions/exports/server.ts#exportZip"
  ]
}
---
```mermaid
sequenceDiagram
  actor U as [[operator]]
  participant P as [[web-tower|picker]]
  participant X as [[exports]]
  participant T as [[tower-server]]
  U->>P: Export on a card, conversation or turn
  P->>X: exports/turns
  X->>T: conversations, config
  X-->>P: rows and the index's digest
  U->>P: choose turns, a thread or a direct pair, parts, documents, format
  P->>X: exports/documents (session, digest)
  X->>T: titles/shown (time and size, no read)
  P->>X: exports/<format> (selection, documents, assets)
  opt messages chosen
    X->>T: messaging/activity, attachments and linked documents as requested
  end
  X->>T: shown reads of the chosen files
  X-->>P: text, assets, loads, ledger, seal, at
  U->>P: Save
  P->>X: exports/<format>, or the zip read, with seal and at
  X->>T: the same reads again
  alt the seal it computes is the preview's
    X-->>P: the same text or bytes
    P-->>U: download, or the share sheet on a touch screen
  else something changed
    X-->>P: moved, naming what changed
    P->>X: preview again
  end
```

- Each worker, thread or direct pair supplies its own selection in reading order. In all formats the seal covers each included message and
  its context, including reactions and labels, so a change between preview and save asks for a fresh preview.
- The turn index is held to the digest it was listed with
  ([selection](ref:hub/extensions/exports/server.ts#selection)). New turns arriving while the picker is open don't move
  a selection. A changed index is refused as `moved`.
- On a touch screen that shares files the save goes to the share sheet, Save to Files among its apps. The sheet needs
  the press's activation, which lapses a few seconds after it: a file it refuses for that waits, the save button then
  naming it, and the next press shares it (`held` and `share` in [picker](ref:hub/extensions/exports/client/selection.ts#picker)).
  A sheet the user dismisses is no failure.
- A save sends back the preview's `at`, so the attribution line, and with it the text, is the preview's.
- A ZIP's save is a read that answers bytes ([exportZip](ref:hub/extensions/exports/server.ts#exportZip)), its query
  the bundle preview's input. Its seal covers `session.md`'s text too, so a turn still running when the preview was
  taken refuses the save rather than writing other words ([sealed](ref:hub/extensions/exports/server.ts#sealed)).
