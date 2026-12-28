# Phone

The tower on a phone, at `/r/phone/`: who waits on you, how your workers are doing and what they made, as screens sized
for a phone rather than the tower page made narrower.

## What it adds

**The renderer `phone`**, three tabs, each answering one question.

**Inbox**: what needs you, then the messages for you. An ask one tap can answer is answered on its card; any other
opens in a sheet. The messages are Messages' own list, as the tower page shows them: reply to one, clear it, or clear
them all. A worker's new turns are counted on its row in Workers.

| Light | Dark |
| --- | --- |
| ![The Inbox: a worker's ask, then the messages for you](shots/inbox-light.png) | ![The Inbox: a worker's ask, then the messages for you](shots/inbox-dark.png) |

**Workers**: those on duty, the ones that ask first, on one floor or all of them, and each floor's past workers. New
worker opens the tower's own form in a sheet.

| Light | Dark |
| --- | --- |
| ![The workers on duty, by what they ask of you](shots/workers-light.png) | ![The workers on duty, by what they ask of you](shots/workers-dark.png) |

A worker opens on its Brief, with the box that writes to it at the foot, and beside it what it showed, its changes and
its review thread.

| Light | Dark |
| --- | --- |
| ![A worker's Brief with the prompt box at its foot](shots/worker-light.png) | ![A worker's Brief with the prompt box at its foot](shots/worker-dark.png) |

**Library**: what your workers showed you, each floor's shelf and its collections, every list searchable.

| Light | Dark |
| --- | --- |
| ![The Library: documents shown, a shelf and a collection](shots/library-light.png) | ![The Library: documents shown, a shelf and a collection](shots/library-dark.png) |

On a phone's screen the tower page offers it once, and doesn't ask again after you close the offer.

**A guide**, The phone, in the Learning center: how to reach the tower from your phone over your own private network.

## On your home screen

Add `/r/phone/` to the home screen and it opens full screen, like an app. The guide says how to reach the tower from
the phone ([The phone](guides/phone.md)).

## What it uses of other extensions

It runs without any of them, and draws what they add while they run:

- `inbox`: what needs you on the Inbox tab, and the unread counts.
- `comms`: the messages for you on the Inbox tab, and the screen a reply opens on.
- `reviews`: a worker's review thread, among its screens.
- `guides`: the collection its guide joins.

Any extension's view on a worker, such as `chat`'s prompt box, is drawn where the phone declares a region for it
([`renderer.json`](renderer/renderer.json)).

## Settings

It has none of its own. It draws in the tower page's theme. The config's `renderers.phone` lies over what it declares,
such as the order of a worker's screens:

```json
{ "renderers": { "phone": { "layout": { "card.panes": { "order": ["tower/shown", "tower/brief"] } } } } }
```

## Turn it off

`"extensions": { "phone": { "off": true } }`. `/r/phone/` then says the extension is off and how to turn it back on, and
so does a home screen's icon or a shelf entry that opens it. While the config still names the phone (`renderers.phone`, a
shelf entry or `renderer`), the tower refuses that edit and says where: remove the mention first.

## How it works

The manifest declares one renderer, its files in `renderer/`, with no server code and no build. The files are plain
modules over the board, the tower's routes and [the library](../../docs/extending/library.md#the-library)
(`/lib/*.js`), as any renderer's are ([Renderers](../../docs/extending/renderers.md)). `renderer.json` declares its
regions, and `madeFor: "phone"`, which is why the tower page offers it.

## Make it yours

Copy the folder outside the checkout, give the extension an id of its own, rename its renderer to match, and add it by
its `path`. The scripts look themselves up by the name `phone` (`phone.js`), so change that too. While both run, the
tower page offers yours.

## Pictures

`npm run tool:extension-shots -- extensions/phone` retakes them from [`shots.json`](shots.json).
