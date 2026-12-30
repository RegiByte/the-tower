---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "Messages reaction picker",
  "summary": "The picker derives recent emoji from the user’s reaction facts across devices.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-22",
  "refs": [
    "hub/extensions/comms/client/emoji.ts#recentOf",
    "hub/extensions/comms/client/emoji.ts#sectionsOf",
    "hub/extensions/comms/client/emoji.ts#movedTo",
    "hub/extensions/comms/client/picker.ts#pickerOf",
    "hub/extensions/comms/client/home.ts#readReactions",
    "hub/scripts/emoji-data.ts"
  ]
}
---
- *Recent emoji are derived.* The picker's row is the user's recent emoji, then a fixed set
  ([`PICKS`](ref:hub/extensions/comms/client/picker.ts#PICKS)), then More. The recent ones are the latest distinct
  emoji of the user's own `react` facts outside the fixed set
  ([`recentOf`](ref:hub/extensions/comms/client/emoji.ts#recentOf)), read back from the end of `messaging/facts` once
  per page ([`readReactions`](ref:hub/extensions/comms/client/home.ts#readReactions)) and kept current from the live
  subscription. They are never stored, so they are the same on every renderer and device.
- *Every emoji, shipped with the client.* More opens every emoji (Unicode's, up to the version the supported systems
  draw), searched by name and CLDR keyword ([`sectionsOf`](ref:hub/extensions/comms/client/emoji.ts#sectionsOf)),
  from `emoji.json`, which ships with the comms client and is read from the tower when More is first pressed or a
  recent emoji needs its name. [`scripts/emoji-data.ts`](ref:hub/scripts/emoji-data.ts) (`npm run tool:emoji-data`)
  writes it; a country's flag has `flag` among its keywords, since CLDR annotates none.
- *Search keeps the focus.* The arrow keys move through the grid
  ([`movedTo`](ref:hub/extensions/comms/client/emoji.ts#movedTo)) while the search box keeps the focus, so typing and
  choosing need no Tab; Enter reacts.
- The fact takes any emoji, so the picker needs nothing from the core.

The [[comms-view|Messages view]] reads the [[messaging-log|log]]. See [[messaging-activity|what reacting clears]].
