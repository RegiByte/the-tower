---
{
  "type": "decision",
  "name": "Messages reaction picker",
  "summary": "The picker derives recent emoji from the user’s reaction facts across devices.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-22",
  "reviewed": "2026-12-23",
  "refs": [
    "hub/extensions/comms/client/emoji.ts#recentOf",
    "hub/extensions/comms/client/emoji.ts#sectionsOf",
    "hub/extensions/comms/client/emoji.ts#movedTo",
    "hub/extensions/comms/client/picker.ts#pickerOf"
  ]
}
---
- Messages with reactions show the Add reaction button beside the chips. It opens the message's reaction picker
  from that button. The message actions can also open the same picker. The picker's row is the user's recent emoji,
  then a fixed eight, then More. The recent ones are the last four distinct emoji of the user's own `react` facts
  outside the eight ([`recentOf`](ref:hub/extensions/comms/client/emoji.ts#recentOf)), read back from the end of
  `messaging/facts` once per page. The live subscription catches up from the page cursor across
  mounts and reconnects, while each view keeps its own cursor for changes to the conversation. They are derived, never stored, so they are
  the same on every renderer and device. More opens every emoji (Unicode's, up to the version the supported systems
  draw), searched by name and CLDR keyword ([`sectionsOf`](ref:hub/extensions/comms/client/emoji.ts#sectionsOf)),
  from `emoji.json`, which ships with the comms client and is read from the tower when More is first pressed, or
  when a recent emoji needs its name (`npm run tool:emoji-data` writes it; a country's flag has `flag` among its
  keywords). The search box keeps the focus while the arrow keys move through the grid
  ([`movedTo`](ref:hub/extensions/comms/client/emoji.ts#movedTo)), so typing and choosing need no Tab; Enter reacts.
  The fact takes any emoji, so the picker needs nothing from the core.

The [[comms-view|Messages view]] reads the [[messaging-log|log]]. See [[messaging-activity|what reacting clears]].
