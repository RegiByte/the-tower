---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "Composer tools write into a named draft",
  "summary": "Extensions add tools to every composer through one region, and hand back text for the draft they were started in; the composer makes the edit.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-30",
  "refs": [
    "hub/src/shared/subjects.ts#composerSubject",
    "hub/src/shared/subjects.ts#Draft",
    "hub/src/shared/draft-insert.ts#insertPlace",
    "hub/src/shared/draft-insert.ts#wordsAt",
    "hub/src/shared/draft-insert.ts#keptWith",
    "hub/src/shared/draft-insert.ts#inTurns",
    "hub/src/shared/draft-insert.ts#composerTools",
    "hub/src/lib-ui/composer.ts#insertText",
    "hub/test/draft-insert.test.ts"
  ]
}
---
- *Problem.* An extension had no place in a composer: `<tower-composer>` held its own Attach and its host's slots,
  and the one region near it, `card.composer`, holds the whole chat view, on a worker's Brief alone. Dictation, the
  first tool wanted, needs a button in every composer (the chat, Messages, a document's notes, the new-worker form, on
  the page, the phone and Tower 3D) and a way to put the words it heard into the draft.
- *One region, filled by one helper.* Each composer asks the renderer for `composer.tools`, a region of arity `all` at
  `chip` scale beside its Attach, on a viewer subject of kind `composer`
  ([`composerSubject`](ref:hub/src/shared/subjects.ts#composerSubject)): the draft the composer writes and the key of
  what it writes to, its parent. Every host mounts it through
  [`composerTools`](ref:hub/src/shared/draft-insert.ts#composerTools), so the composers can't drift apart
  ([[surface-parity]]); with no tool offered the region draws nothing and runs nothing ([[unused-costs-nothing]]).
- *A capability, not the text box.* A tool never gets the textarea. It hands text to
  [`insertText`](ref:hub/src/lib-ui/composer.ts#insertText) with the subject it was started on, and the composer
  makes the edit: at the caret, set apart from the words beside it
  ([`wordsAt`](ref:hub/src/shared/draft-insert.ts#wordsAt)), after any text being composed, as the browser's own
  edit where it can take the focus from nothing else, so Undo takes it back; then an `input` event, so the host keeps
  the draft as it keeps typing. Lending the box would let every tool write its own text handling, with its own
  answer to selection, undo, composition and persistence, and ten tools would answer ten ways
  ([[interaction-quality]]).
- *The draft invariant.* Text goes to the draft a tool was started in, never to whichever composer has the focus when
  it arrives ([`insertPlace`](ref:hub/src/shared/draft-insert.ts#insertPlace), locked by
  [its test](ref:hub/test/draft-insert.test.ts)). Dictating to one worker, moving to another while the words are
  transcribed, and hearing them land in the second worker's box would send words to the wrong person. A draft is
  named by where it is kept ([`Draft`](ref:hub/src/shared/subjects.ts#Draft)): `kept`, by the `tower.store` key its
  host keeps it under, which outlives the composer, so a closed composer's draft grows at its end
  ([`keptWith`](ref:hub/src/shared/draft-insert.ts#keptWith)) and the words are there when the user comes back;
  `open`, by a name among open composers alone, for a composer whose words nothing the composer can write to keeps
  once it closes: the new-worker form hands its prompt to the drafts collection as it closes, a new draft a later
  insert can't name, and a document's notes keep their message in the page's memory, inside quote. Words arriving
  after such a composer closed are refused with `draft_closed`, said to the user rather than dropped or put
  elsewhere. A third kind, a keeper the host registers for its draft, is left until a host needs it: a tool passes the
  draft through without reading it, so one more kind is an addition only `insertText` learns. Inserts into one draft
  run one after another ([`inTurns`](ref:hub/src/shared/draft-insert.ts#inTurns)), so a tool streaming its words
  never has two read the same kept text and one lost.
  A host mounts its tools only once its kept draft is back in the box, so words handed over never meet a box about
  to be filled from the store.
- *A composer is a subject in focus.* While its tools stand, [`composerTools`](ref:hub/src/shared/draft-insert.ts#composerTools)
  puts the composer's subject on the renderer's bus, under what it writes to, and names it on the composer element
  (`data-subject`), so focus anywhere in the composer, its text box included, is on that subject
  ([[ui-model|focus]]): a command declared on `composer` runs from the text box with the composer's own subject, and
  one on what it writes to (a worker, a thread) climbs to it as before. A tool's chord works through the keymap a renderer
  already has, not a focus list each tool would keep of its own.
- *Alternatives.* The raw textarea, as first proposed, for the reason above. Insert into the focused composer, which
  breaks the invariant. A new store for every composer's drafts, under keys of the tower's own: it would move where
  the chat and Messages keep drafts today, and the key a host already keeps its draft under names the draft as well.
  A registry of tools of its own: views and regions exist, and a tool is a view ([[not-a-framework]]). For the focus,
  `data-region` on the composer, which the page's click switchboards read as a region they leave alone; and a lookup
  of the composer element special to the page, which a renderer of its own would have to copy.

See [[ui-model|regions and views]] and [[tower-elements|the composer element]].
