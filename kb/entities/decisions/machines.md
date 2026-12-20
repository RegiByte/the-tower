---
{
  "type": "decision",
  "name": "Machines: a renderer's stateful logic as pure steps run by one small loop",
  "summary": "State with a lifecycle (more than two states, anything timed, or anything two renderers need) is a machine: pure steps over plain state that return the next state and tagged effects, wired as one handler per event type into the shared loop, which applies the state and hands every other effect to the renderer's executors. A machine any renderer needs lives in src/shared and is served; one renderer's own lives beside it.",
  "in": "tower-core",
  "status": "accepted",
  "date": "2026-10-19",
  "reviewed": "2026-12-20",
  "refs": [
    "hub/src/shared/loop.ts",
    "hub/src/shared/loop.ts#loop",
    "hub/src/shared/loop.ts#Handlers",
    "hub/src/shared/loop.ts#Executors",
    "hub/src/shared/loop.ts#TimerEffect",
    "hub/src/shared/loop.ts#timers",
    "hub/extensions/tower3d/renderer/src/frames.ts#tickDoors",
    "hub/src/shared/loop.ts#Listener",
    "hub/test/loop.test.ts",
    "hub/src/shared/reads.ts#Held",
    "hub/src/shared/reads.ts#refreshRead",
    "hub/src/shared/reads.ts#stepped",
    "hub/src/shared/reads.ts#heldHandlers",
    "hub/src/shared/reads.ts#reading",
    "hub/src/shared/attend.ts#attendHandlers",
    "hub/src/shared/attend.ts#watching",
    "hub/renderers/page/view.js",
    "hub/renderers/page/page.js#pageHandlers",
    "hub/extensions/tower3d/renderer/src/app.ts#appHandlers",
    "hub/test/reads.test.ts",
    "hub/src/shared/term-view.ts#termHandlers",
    "hub/src/shared/brief-follow.ts#followHandlers",
    "hub/src/shared/view-host.ts#hostedHandlers",
    "hub/test/view-host.test.ts"
  ],
  "links": [
    { "to": "renderer-is-disposable", "verb": "follows", "carries": "a machine a next renderer would need lives in shared" },
    { "to": "shared-panels", "verb": "uses", "carries": "the panels draw what a machine's state holds" }
  ]
}
---
**Problem.** Lifecycles kept in module variables, timers and if-chains in handlers get written once per renderer
(holding the last read until the next lands, the attention ring, the spawn dialog), and every copy drifts into a bug
a user can see: a poll left running after its pane closed, a failure toasted on every draw, a ring in one renderer
and silence in the other. Logic spread across handlers can't be tested without a browser.

**Why.** The bridge has been the steadiest part of the tower because it is pure folds over facts, replayed against
recorded logs. A renderer's stateful logic gets the same treatment: plain state, pure steps, effects as data, the
I/O at the edge ([[renderer-is-disposable]]: what a next renderer would need is in shared, not in a renderer).

**How.**
- *When it is a machine.* State that has more than two states, involves time (a poll, a retry, a reminder) or is
  needed by more than one renderer. A flag that only shows or hides something stays a variable.
- *Pure steps are the unit.* A step takes the state and what happened and returns the next state and the effects
  it calls for, as [`refreshRead`](ref:hub/src/shared/reads.ts#refreshRead) and its siblings do over
  [`Held`](ref:hub/src/shared/reads.ts#Held). Steps compose: a renderer's bigger machine calls them inside its own
  handlers. A step that changes the state calls for at least one effect ([`stepped`](ref:hub/src/shared/reads.ts#stepped)
  reads no effects as no change).
- *Handlers wire steps to events.* One handler per event type ([`Handlers`](ref:hub/src/shared/loop.ts#Handlers):
  a missing one is a type error), each `(state, event) → effects`. The next state is an effect, `state`, put
  first so executors that read the loop's state see the new one.
- *The world enters a machine only as events.* What a step needs to know about the renderer is in the machine's
  state, put there by the events that changed it, never read from the renderer as an event is handled. Attention
  holds the window's focus and visibility and the worker the view is on, each changed by its own event (`focus`,
  `visible`, `watch`: [`attendHandlers`](ref:hub/src/shared/attend.ts#attendHandlers),
  [`watching`](ref:hub/src/shared/attend.ts#watching)); every handler that moves a renderer's view tells attention
  `watch` (the tower page's [`pageHandlers`](ref:hub/renderers/page/page.js#pageHandlers), [[web-tower]]; Tower 3D's
  [`appHandlers`](ref:hub/extensions/tower3d/renderer/src/app.ts#appHandlers), the desk you sit at, [[tower3d-system]]), so the view and the
  rings follow one selection and replay the same from their events. An event enters as it happens, apart from
  drawing: Tower 3D hands a board to its machine as it arrives, before its first frame, which a hidden tab holds back.
- *Time is data.* A timer is an effect carrying the event it fires
  ([`TimerEffect`](ref:hub/src/shared/loop.ts#TimerEffect), run by [`timers`](ref:hub/src/shared/loop.ts#timers)):
  starting one under an id replaces the one running there, and leaving a view cancels it in the handler that
  leaves, so a poll's life is in what the handlers return.
- *Executors are the shell.* The renderer gives one executor per effect type
  ([`Executors`](ref:hub/src/shared/loop.ts#Executors)): the fetch, the DOM, sound, `tower.store`. An executor
  dispatches what comes of its I/O ([`reading`](ref:hub/src/shared/reads.ts#reading)) and decides nothing.
- *One loop.* [`loop`](ref:hub/src/shared/loop.ts#loop) runs a machine: it applies `state`, runs the other effects
  in order, and queues an event dispatched while another is handled until that one's effects have run, so every
  handler sees the state the one before it left. It holds no interceptors or registries. Its one wait
  is [`until`](ref:hub/src/shared/loop.ts#Loop): a promise of the first state a predicate holds of, checked after
  each dispatch has run all it queued, so the shell can await a machine (the tower page's lookup of an archived
  worker waits for its floors' archive reads) without keeping a copy of its state. Its one observer is
  [`subscribe`](ref:hub/src/shared/loop.ts#Listener): a listener called with each event handled and every effect its
  handler returned, after they ran, in the order handled, so a renderer can keep a record of what its machines did
  (Tower 3D's door, [[tower3d-door]]) and a missing effect shows in it. A listener watches and never steers: one that
  throws leaves the loop as it was, every queued event still handled, and its error rejects a promise of its own,
  for the page's or the process's unhandled-rejection handling.
- *Animation a frame advances is not a machine.* State a frame writes every tick, even timed state with several
  phases (Tower 3D's landing doors easing open and shut, [`tickDoors`](ref:hub/extensions/tower3d/renderer/src/frames.ts#tickDoors),
  workers walking in and out, the walker), is a cell its owner keeps and advances each frame, in place. Through the loop it
  would cost a handler, every listener and a record entry per frame; what such a cell starts or ends that the page
  decides on (a ride, a flight, a cut) is an event to the machine.
- *Where it lives.* A machine any renderer needs is a module in `src/shared`, served as `/<name>.js` (an API
  minor): held reads ([`heldHandlers`](ref:hub/src/shared/reads.ts#heldHandlers)), attention (`attend.ts`), the
  new-worker dialog ([`spawnHandlers`](ref:hub/src/shared/spawn.ts#spawnHandlers)), a hosted view's lifecycle
  ([`hostedHandlers`](ref:hub/src/shared/view-host.ts#hostedHandlers), [[ui-model]]) and a terminal's hold on its PTY's
  one size ([`termHandlers`](ref:hub/src/shared/term-view.ts#termHandlers)) and a brief's following of its end
  ([`followHandlers`](ref:hub/src/shared/brief-follow.ts#followHandlers), [[brief-turns]]). A machine only one renderer
  has (the tower page's main view, Tower 3D's movement) lives beside that renderer, in the same shape.
- *Tests.* Steps are pure functions, so a machine's bug is pinned by a unit test of its steps
  ([`reads.test.ts`](ref:hub/test/reads.test.ts)) where the behaviour is worth locking down.

**Alternatives considered.**
- *A full re-frame (subscriptions, interceptors, coeffects).* Renderers derive their views from the board, which
  already plays the subscriptions' part; the rest is machinery no machine asked for.
- *A library (an event-loop library such as emergent, an actor or statechart library).* The loop is small and the
  tower serves its shared modules to renderers in any language; a dependency would be API surface for little.
- *Each machine its own shape* (`[state, effects]` here, callbacks there). That is how the copies drifted.

**Impact.** Shared machines replace the renderers' copies one at a time, each an API minor. The page's module
variables shrink as its machines move out. New stateful logic is written as a machine from the start.
