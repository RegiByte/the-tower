---
{
  "reviewed": "2027-01-02",
  "type": "container",
  "name": "Tower 3D",
  "summary": "A first-person renderer over the renderer API: walk a tower with a floor per project, and sit at a worker's desk to drive its session.",
  "in": "tower-core",
  "refs": [
    "hub/extensions/tower3d/extension.json",
    "hub/extensions/tower3d/renderer/index.html",
    "hub/src/shared/shelf-words.ts#renderersHtml",
    "hub/extensions/tower3d/renderer/src/outside.ts#outside",
    "hub/extensions/tower3d/renderer/src/outside.ts#traffic",
    "hub/extensions/tower3d/renderer/src/system.ts",
    "hub/extensions/tower3d/renderer/src/app.ts#Db",
    "hub/extensions/tower3d/renderer/src/layers.ts#reconcile",
    "hub/extensions/tower3d/renderer/src/layout.ts#plan",
    "hub/extensions/tower3d/renderer/src/layers.ts#stationsOf",
    "hub/extensions/tower3d/renderer/src/layers.ts#notesOf",
    "hub/extensions/tower3d/renderer/src/layers.ts#cabinetsOf",
    "hub/extensions/tower3d/renderer/src/arcade.ts",
    "hub/extensions/tower3d/renderer/src/filing.ts#buildFiling",
    "hub/extensions/tower3d/renderer/src/archive.ts#readArchives",
    "hub/extensions/tower3d/renderer/src/desk.ts#dressBinder",
    "hub/extensions/tower3d/renderer/src/panels.ts#openLogbook",
    "hub/extensions/tower3d/renderer/src/cork.ts",
    "hub/extensions/tower3d/renderer/src/layout.ts#pigeonholeFor",
    "hub/extensions/tower3d/renderer/src/pigeonhole.ts#buildPigeonhole",
    "hub/extensions/tower3d/renderer/src/gallery.ts",
    "hub/extensions/tower3d/renderer/src/running.ts#buildRunning",
    "hub/extensions/tower3d/renderer/src/layers.ts#runningOn",
    "hub/extensions/tower3d/renderer/src/layers.ts#galleryAfter",
    "hub/extensions/tower3d/renderer/src/showing.ts#posterOf",
    "hub/extensions/tower3d/renderer/src/showing.ts#playFilms",
    "hub/extensions/tower3d/renderer/src/desk.ts#dressSide",
    "hub/extensions/tower3d/renderer/src/desk.ts#holdUp",
    "hub/extensions/tower3d/renderer/src/term.ts#mountTerm",
    "hub/extensions/tower3d/renderer/src/models.ts#instance",
    "hub/extensions/tower3d/renderer/src/zones.ts#furnish",
    "hub/extensions/tower3d/renderer/src/kit.ts#fillLayer",
    "hub/extensions/tower3d/renderer/src/zones.ts#cityModel",
    "hub/scripts/tour.ts",
    "hub/extensions/tower3d/renderer/src/room.ts#buildRoom",
    "hub/extensions/tower3d/renderer/src/party.ts#buildParty",
    "hub/extensions/tower3d/renderer/src/layout.ts#danceFloors",
    "hub/extensions/tower3d/renderer/src/party.ts#buildDanceFloors",
    "hub/extensions/tower3d/renderer/src/party.ts#mug",
    "hub/extensions/tower3d/renderer/src/avatar.ts#avatar",
    "hub/extensions/tower3d/renderer/src/palette.ts#floorPalette",
    "hub/extensions/tower3d/renderer/src/palette.ts#tintOf",
    "hub/extensions/tower3d/renderer/src/music.ts#band",
    "hub/extensions/tower3d/renderer/src/tv.ts#startShare",
    "hub/extensions/tower3d/renderer/src/sign.ts#paintSign",
    "hub/extensions/tower3d/renderer/src/world.ts#paintDirectory",
    "hub/extensions/tower3d/renderer/src/world.ts#paintStatsBoard",
    "hub/extensions/tower3d/renderer/models/kit.py",
    "hub/extensions/tower3d/renderer/models/catkit.py",
    "hub/extensions/tower3d/renderer/src/life.ts#catAt",
    "hub/extensions/tower3d/renderer/src/life.ts#guestAt",
    "hub/extensions/tower3d/renderer/src/life.ts#watcherOf",
    "hub/extensions/tower3d/renderer/src/life.ts#steer",
    "hub/extensions/tower3d/renderer/src/hands.ts#poseHands",
    "hub/extensions/tower3d/renderer/src/hands.ts#drawHands",
    "hub/extensions/tower3d/renderer/src/hands.ts#holdNote",
    "hub/extensions/tower3d/renderer/src/hands.ts#holdBeer",
    "hub/extensions/tower3d/renderer/models/hands.py",
    "hub/extensions/tower3d/renderer/src/pet.ts",
    "hub/extensions/tower3d/renderer/src/life.ts#purr",
    "hub/extensions/tower3d/renderer/src/compass.ts#pointers",
    "hub/package.json",
    "hub/src/shared/offered.ts#can",
    "hub/extensions/tower3d/renderer/src/acts.ts#offersOf",
    "hub/extensions/tower3d/renderer/src/acts.ts#KEY",
    "hub/extensions/tower3d/renderer/src/door.ts",
    "hub/extensions/tower3d/renderer/src/input.ts",
    "hub/extensions/tower3d/renderer/src/fixture-file.ts#startFixture",
    "hub/scripts/tower3d-fixtures.ts",
    "hub/extensions/tower3d/renderer/src/contract.ts#CONTRACT",
    "hub/extensions/tower3d/renderer/src/lab.ts",
    "hub/scripts/drive.ts",
    "hub/scripts/sandbox.ts",
    "hub/scripts/frames.ts",
    "hub/extensions/tower3d/renderer/src/life.ts#chase",
    "hub/extensions/tower3d/renderer/src/outside.ts#airfield",
    "hub/extensions/tower3d/renderer/src/outside.ts#flight",
    "hub/extensions/tower3d/renderer/models/plane.py"
  ],
  "links": [
    { "to": "tower-server", "verb": "calls", "carries": "through /tower.js: the board, the API's verbs and reads, and screen and shell streams on /mux" }
  ]
}
---
The renderer `tower3d`, served at `/r/tower3d/` ([[renderers-in-config]]), contributed by the bundled extension of the
same id ([`extension.json`](ref:hub/extensions/tower3d/extension.json)), which has no server code. The core names it in
[`BUNDLED`](ref:hub/src/shared/extensions.ts#BUNDLED) alone. Its `wants` name what it draws of
others, `drafts` and `reviews`: each is drawn while it runs and left out while it doesn't. Its TypeScript is bundled into
one ES module per page in a git-ignored `extensions/tower3d/renderer/out/`, beside copies of its pages, importing the library
(`/lib/`) and the extension clients it draws (`/x/`) at run time ([[bundled-renderer]]): `npm run tower3d`, or
`npm run tower3d:watch`. `out/` is the renderer's root, and `npm ci` builds it. Its settings name the cats by coat (`settings.cats`, [`catName`](ref:hub/extensions/tower3d/renderer/src/acts.ts#catName)).
It can sit on a shelf, framed, as a `renderer` entry, its settings with it. Its pause card lists the declared
renderers from `GET /renderers` ([`renderersHtml`](ref:hub/src/shared/shelf-words.ts#renderersHtml)).

**The start.** A loading screen, the elevator's panel, lights a button per stage; a live page draws nothing until
its first board is built and its shaders compiled ([[tower3d-start]]).

**Board → plan → scene.** [`plan`](ref:hub/extensions/tower3d/renderer/src/layout.ts#plan) is a pure function from the board
to the building as data: the lobby, a floor per project, the roof, one shared floor plate, every workstation (taken
or free) and shell kiosk slot, and what a walker bumps into. The scene, the walking and the panels all read
positions from it. The building is rebuilt when its shape changes; desks are kept by session id and re-dressed on
every board, so a status change never tears the floor down. Only the levels you can see are drawn
([[tower3d-levels]]). Every workstation is an L dressed from its worker's card ([[desk-dressing]]); every level has
KayKit zones placed from the plan ([[office-kaykit]]). A worker's desk is replayed from its floor's history, the board's and the archive's cards, and every floor has the same
workstations whether anyone sits at them or not, the lowest free one open and offering a hire ([[workstations]]).
Every floor has a shared wall with the corkboard and the gallery ([[shared-wall]], [[corkboard]]), and a loft over
its left wing with the control room on its deck; the rooms under and before it are [[floor-plan]]'s.

**Inside** ([[tower3d-registries]]): what the page has decided in the app's db ([`Db`](ref:hub/extensions/tower3d/renderer/src/app.ts#Db)); the
things drawn per board as keyed layers reconciled against the plan
([`reconcile`](ref:hub/extensions/tower3d/renderer/src/layers.ts#reconcile)); what each kind of thing offers and does as tables
keyed by act kind; a frame as an ordered list of ticks.

**Using it.** You walk in first person and see your own hands, drawn over the world so they never clip
([`drawHands`](ref:hub/extensions/tower3d/renderer/src/hands.ts#drawHands)), carrying a note you took. Whatever you aim at
(within reach, on your level, not behind a wall, glass or a shut landing door:
[`walls`](ref:hub/extensions/tower3d/renderer/src/layout.ts#walls)) lists what it offers, each verb on its own key
([[verb-prompts]]); [`offersOf`](ref:hub/extensions/tower3d/renderer/src/acts.ts#offersOf) derives them from the board every
frame, and which verbs a thing offers comes from the board's verbs ([[board-verbs]]), asked with
[`can`](ref:hub/src/shared/offered.ts#can). The building's own keys (floors, the next wait, the directory, the view from
outside) are [`onKey`](ref:hub/extensions/tower3d/renderer/src/controls.ts#onKey)'s. A stopped worker's desk offers resume first
and shows its last screen read-only; a stranded one offers Let go beside Resume ([[let-go]], [[carry-on]]). Beside
every keyboard lies the worker's logbook ([[logbook]]). Each floor's Running board
([`buildRunning`](ref:hub/extensions/tower3d/renderer/src/running.ts#buildRunning)) lists what the floor's workers run or left running
and the hires whose work landed, ended from there or from the floor panel's Tidy ([[tidy]], [[carried]],
[[discard]], [[press-feedback]]). A running worker's listening process reads as a server, never an orphan: its row's
act and the floor panel open it beside the worker through `show`, on a page served on loopback
([`showServerCall`](ref:hub/src/shared/tidy.ts#showServerCall), [[leftover]]). Where you stand is kept with `tower.remember`. What you keep for every renderer of
yours in `tower.store` is read again on every board and on each key it, or a shelf page it relays, sets, as the page
does ([[web-tower]]).

Sitting at a desk opens the session's real terminal in a modal over the world, which stops drawing until it
closes; the worker stays at its keyboard, posed for its status
([`poseDesk`](ref:hub/extensions/tower3d/renderer/src/desk.ts#poseDesk)). How the terminal claims the PTY is [[tower3d-desk]]
([`mountTerm`](ref:hub/extensions/tower3d/renderer/src/term.ts#mountTerm) over `term-view.ts`). Monitors stream while the card
is `live`, a changing one repainted less often the farther its nearest monitor in sight
([`paintScreens`](ref:hub/extensions/tower3d/renderer/src/screens.ts#paintScreens)), their xterm measuring characters as the
desk terminal does ([[renderer-shared-modules]]). With reduced motion
([`reducedMotion`](ref:hub/src/shared/prefs.ts#reducedMotion)) the camera cuts where it would fly and waiting lights
pulse once, then hold. Waiting lights take the colour of the loudest wait they light for
([`loudest`](ref:hub/src/shared/status-words.ts#loudest)), and only one that needs you pulses, unless the viewer has waits flash ([[viewer-prefs]]). A wait that begins rings
as the settings popover sets it ([[viewer-prefs]]); framed, it rings nothing and leaves ringing to the page
framing it ([[attention-list]]); an arrow on the screen's edge points to each worker on your floor waiting on you
out of view ([`pointers`](ref:hub/extensions/tower3d/renderer/src/compass.ts#pointers)). The HUD, the elevator, both directories
and the tab's title count only the waits you heed ([[waiting-on-you]]).

**The control room** ([`buildRoom`](ref:hub/extensions/tower3d/renderer/src/room.ts#buildRoom)) on each floor's deck: a video
wall with a live tile per worker on duty, one face into the room and one over the floor, either opening the worker's
desk panel; the console facing it, which opens the floor panel (dirs, new shell, archive, spawn, and a tray per
collection, [[collection-trays]]); the floor's shells on a bench. Under the deck, the archive holds the shelf, a
bookcase, TV or poster per entry ([[shelf-items]]), and the game room, on a floor keeping games, the arcade
([[arcade]]). In the nook by the archive stand the filing cabinet, the floor's archive by day ([[logbook]],
[`readArchives`](ref:hub/extensions/tower3d/renderer/src/archive.ts#readArchives)) and the Running board. A floor keeping
reviews has a pigeonhole on the game room's outer wall, between its back and its door, a slot per review home of a
checkout whose work is live, a sheet in it per message waiting on the worker on duty there, the reviews with messages
waiting first, then by name, those past its twelve slots counted as more in Messages
([`pigeonholeFor`](ref:hub/extensions/tower3d/renderer/src/layout.ts#pigeonholeFor),
[`buildPigeonhole`](ref:hub/extensions/tower3d/renderer/src/pigeonhole.ts#buildPigeonhole), [[review-rounds]]). A [[reviewer]] sits beside its author with a notebook, and notes new to a worker lie on its
desk.

The desk head runs extension verbs and commands. It uses the shared `seenMarker` on focus and on a press. A command can open a dialog over the desk, as Export does
on the worker whose button was pressed. The desk’s Send home asks first. Holding the world shortcut confirms the same shared action ([[renderer-shared-modules]]). Resume opens the arriving worker’s desk.

**Panels and world** ([[design-system]]). The panels are the shared components of `/design.css` in the viewer's
scheme and the page's theme (`themesOf: "page"`, [[themes]]): the HUD ([`hudHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#hudHtml); at the end of its limits, the views extensions
draw on them, [`limitsFoot`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#limitsFoot)), the prompt card, the elevator list, the
floor panel and directory, the desk panel (the page's `tower/card`: its head and its tabs, Terminal, Brief, Changes, Reviews and a tab per
showing, each the page's view, mounted through the library's view host,
[`deskCard`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#deskCard), [[tower3d-desk]]) and the reader (a checkout's review thread where no
worker is on duty: the reviews extension's `reviews/checkout-thread` view, and a messaging thread opened through
`display`: `comms/thread`, both mounted through the same view host,
[`readerView`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#readerView)). The view host lends views the subject
menu's ⋯ (`menuButton`, the page's `subjectButtonHtml`), and the panels' one subject menu reads what views publish on
Tower 3D's bus (`held`), so a view's ⋯ on its own subject (a document's head, the Files tab's open file, a message)
opens the same menu as on the page ([`viewHosting`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#viewHosting)). What is drawn into the scene keeps one palette with them, and the building's
signage is the panels' floor sign painted on canvas
([`paintSign`](ref:hub/extensions/tower3d/renderer/src/sign.ts#paintSign),
[`paintDirectory`](ref:hub/extensions/tower3d/renderer/src/world.ts#paintDirectory)).
[`floorPalette`](ref:hub/extensions/tower3d/renderer/src/palette.ts#floorPalette) derives every surface of a floor from the
project's `color`: warm neutrals with a little of it mixed in, and the colour itself on a few countable things, so
the workers' status colours stay the loudest thing on a floor.

**Showings** ([[agent-show]]). A worker that showed something has a second monitor on its desk with its latest
showing ([`posterOf`](ref:hub/extensions/tower3d/renderer/src/showing.ts#posterOf)): a page typeset, an image or a video read
as a blob ([[blob-reads]]), anything else a poster. Only the newest videos on your floor play
([`playFilms`](ref:hub/extensions/tower3d/renderer/src/showing.ts#playFilms)), and none on a stepped clock. A showing new
since the last board is held up over the worker's head, then laid on the monitor
([`holdUp`](ref:hub/extensions/tower3d/renderer/src/desk.ts#holdUp)), wearing a NEW ribbon until opened
([`dressSide`](ref:hub/extensions/tower3d/renderer/src/desk.ts#dressSide)). A shown file open in the desk panel or the reader,
and a shelf markdown file open in the reader, follow their versions ([`tower.versions`](ref:hub/extensions/tower3d/renderer/src/panels.ts#versionFollow))
while they are open: each change draws the file again, a markdown page where it was scrolled to, and paints its
picture in the world again onto the textures already hung
([`repaint`](ref:hub/extensions/tower3d/renderer/src/showing.ts#repaint)). A picture nobody has open keeps what it last read.

**The big screens** ([`startShare`](ref:hub/extensions/tower3d/renderer/src/tv.ts#startShare)): one in the lobby lounge and a
jumbotron behind the roof's DJ, showing one canvas a viewer shares through `getDisplayMedia`. Capture refuses opaque
origins, so a framed Tower 3D opens itself in a new tab at `#tv` to share. The share lives in the page only.

**Music** ([`band`](ref:hub/extensions/tower3d/renderer/src/music.ts#band)): lo-fi generated live by WebAudio, kept on or off
with your spot, ducked while a terminal or a big screen fills the view. While the page is hidden (`tower.visible()`: a
hidden tab, or a frame the tower page keeps after its rail entry is left) the music waits and the frames stop, both
going on as it shows again ([[rail]]).

**The roof** ([`buildParty`](ref:hub/extensions/tower3d/renderer/src/party.ts#buildParty)): the rate limits as glass columns
and the stats board painted from `board.today` ([[stats]]); a dance floor per project with guests today
([`danceFloors`](ref:hub/extensions/tower3d/renderer/src/layout.ts#danceFloors)), the guests being today's off-duty workers,
placed from the sim clock and the plan alone ([`guestAt`](ref:hub/extensions/tower3d/renderer/src/life.ts#guestAt)) and
offering resume and their logbook; a DJ who turns the music on or off and a bar that hands you a beer; a firework in
a worker's colour for every turn it finishes.

**The building and outside** ([[tower3d-look]]). The building's shell, the city and the roof plant are geometry
generated at load (`extensions/tower3d/renderer/src/exterior/`); the lighting (`extensions/tower3d/renderer/src/light/`) is a setting,
applied on the next load ([`startLighting`](ref:hub/extensions/tower3d/renderer/src/light/setting.ts#startLighting)). Around
the block, cars drive a ring road ([`traffic`](ref:hub/extensions/tower3d/renderer/src/outside.ts#traffic)) and a plane flies
its round from an airfield ([`flight`](ref:hub/extensions/tower3d/renderer/src/outside.ts#flight)), each placed from the sim
clock alone, so stepped loads repeat.

**Life.** New workers walk in from the elevator and sit down, and leavers stand up and walk out through its doors
([`doorTarget`](ref:hub/extensions/tower3d/renderer/src/frames.ts#doorTarget)). A worker's look is its own, from the wardrobe
([`lookOfWorker`](ref:hub/extensions/tower3d/renderer/src/wardrobe.ts#lookOfWorker), [[kaykit-workers]]); its status shows on
the light over its head, its bubble and its pose, and a line over its tag says what it is up to
([`glanceOf`](ref:hub/extensions/tower3d/renderer/src/cards.ts#glanceOf)). Cats roam the levels on a schedule hashed from the
time ([`catAt`](ref:hub/extensions/tower3d/renderer/src/life.ts#catAt)); the one on your floor follows you, one sits on the desk
of the first worker waiting on you ([`watcherOf`](ref:hub/extensions/tower3d/renderer/src/life.ts#watcherOf)), and you can pet
one ([`pet.ts`](ref:hub/extensions/tower3d/renderer/src/pet.ts)).

**Models** are Blender scripts in `extensions/tower3d/renderer/models/` (`npm run tower3d:models`), exported to committed
`.glb` files, built beside the pages and fetched as they start ([[bundled-renderer]]). The renderer reads a model only
by names ([`instance`](ref:hub/extensions/tower3d/renderer/src/models.ts#instance)): pivots for parts it moves, and materials,
where `glow` is unlit, `own` is copied per instance to be recoloured, and anything else is toon-shaded. Live surfaces
(screens, books, tiles) stay in code. The names it reads are data in
[`CONTRACT`](ref:hub/extensions/tower3d/renderer/src/contract.ts#CONTRACT), checked against every `.glb` by `npm test`; the
workers' characters and the parts made by hand in `parts/parts.blend` are [[kaykit-workers]]'. `lab.html`
([`lab.ts`](ref:hub/extensions/tower3d/renderer/src/lab.ts)) shows one model on a stand with its draw calls and names. The
extension contributes it as the renderer `tower3d.lab`, served at `/r/tower3d.lab/` and unlisted: it is for whoever changes
a model, who opens it by its address or a shelf entry. `dresser.html` dresses, poses and fits one worker and saves the wardrobe ([[character-creator]]).

**The door** ([[tower3d-door]]): `window.tower3d` ([`door.ts`](ref:hub/extensions/tower3d/renderer/src/door.ts)) is how an
agent drives and sees it: intents in ([`input.ts`](ref:hub/extensions/tower3d/renderer/src/input.ts)), a simulated clock
stepped frame by frame, a seeded `random`, and fixture boards
([`startFixture`](ref:hub/extensions/tower3d/renderer/src/fixture-file.ts#startFixture)) whose tower opens no streams
([`fixtureTower`](ref:hub/extensions/tower3d/renderer/src/fixtures.ts#fixtureTower)), so two loads with the same seed and steps
give the same pixels. The fixture boards are data the page fetches; their scenarios live in core tooling,
[`tower3d-fixtures.ts`](ref:hub/scripts/tower3d-fixtures.ts), which builds them with the bridge into
`extensions/tower3d/renderer/fixtures/`: a fork or removal of the renderer takes or drops that script with it. [`drive.ts`](ref:hub/scripts/drive.ts), [`sandbox.ts`](ref:hub/scripts/sandbox.ts),
[`frames.ts`](ref:hub/scripts/frames.ts) and [`tour.ts`](ref:hub/scripts/tour.ts) drive, host, record and shoot it;
[`tower3d-boot.ts`](ref:hub/scripts/tower3d-boot.ts) boots it once in CI, on a tower alone
([`tower-alone.ts`](ref:hub/scripts/tower-alone.ts)).
