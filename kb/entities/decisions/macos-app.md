---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "The tower as a Mac app",
  "summary": "tower app builds apps/macos (Swift, a WKWebView) from the checkout it runs in and opens it: a window of its own over the address of a tower started apart from it (`tower up` in a terminal), and who waits on you as a Dock badge, notifications and a menu bar list, read and worded by the shared modules. Opt-in: the browser stays the default, and the app holds no capability or process of its own.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-09",
  "refs": [
    "hub/src/app.ts#openApp",
    "hub/src/app.ts#infoPlist",
    "hub/src/app.ts#renderIcon",
    "hub/apps/macos/icon.svg",
    "hub/src/cli.ts",
    "hub/apps/macos/Sources/Tower.swift#Tower",
    "hub/apps/macos/Sources/Tower.swift#defaultRenderer",
    "hub/apps/macos/Sources/App.swift#start",
    "hub/apps/macos/Sources/App.swift#TowerWebView",
    "hub/apps/macos/Sources/App.swift#AppDelegate",
    "hub/apps/macos/Sources/App.swift#webViewDidRequestPointerLock",
    "hub/apps/macos/Sources/Find.swift#FindBar",
    "hub/apps/macos/Sources/App.swift#TowerWindow",
    "hub/apps/macos/Sources/Attention.swift#Attention",
    "hub/src/shared/waits.ts#heededWaits",
    "hub/src/shared/waits.ts#transitions"
  ]
}
---
**Problem.** The tower lives in a browser tab, one among many: no Dock icon or window of its own, and it is gone with
the browser. Keys a browser keeps for itself (⌘W, ⌘T) are one slip from closing it.

**Why.** The user spends the day in the tower, as in an app.

**How.**

- **A thin Swift shell** in `apps/macos/Sources`: one WKWebView on the tower's address. It loads the routes a tab
  loads, at the tower's own origin, so the server's checks on a `POST`'s origin pass unchanged. Whatever a renderer
  does in a tab it does in the window; the app adds only what a browser gives a page and a WKWebView doesn't:
  `alert`/`confirm`/`prompt` as sheets; a file input's picker as an open panel (`runOpenPanelWith`), without which WebKit shows none and the input reads as cancelled at once;
  a save panel for blob downloads requested by the main Tower page, so the window stays on the worker.
  WebKit requires a new destination, so an approved replacement downloads to a sibling file first and replaces
  the original only on success. Links that leave the tower opening in the default browser (a window opened
  with no address and given one after included); pointer lock for Tower 3D's mouse-look
  ([`webViewDidRequestPointerLock`](ref:hub/apps/macos/Sources/App.swift#webViewDidRequestPointerLock)), granted
  through a private delegate method, the one way an embedder can, with the window accepting mouse-moved events, without
  which the locked page hears the mouse only while a button is held; the microphone for the tower's own pages
  (dictation), granted to a frame at the tower's origin in the window and to no other page, the camera never, with
  the `NSMicrophoneUsageDescription` macOS asks in the app's name with on first use; and find in the page
  ([`FindBar`](ref:hub/apps/macos/Sources/Find.swift#FindBar)). The bar runs over WebKit's own find, which searches the page and the frames inside it (shelf pages included). While
  its field has focus, the page's scripts and WebKit can't take it from the user typing
  ([`TowerWindow`](ref:hub/apps/macos/Sources/App.swift#TowerWindow)); a click into the page hands the page focus at
  the mouse-down, since WebKit asks for it only after the page has handled the click. WebKit says only whether there
  is a match, so the bar counts nothing, and text a renderer draws to a canvas is out of its reach. Frames inside the page (shelf pages at origins of their own) go where the page sends them.
- **A view of a running system, never its starter** ([`start`](ref:hub/apps/macos/Sources/App.swift#start)): the
  app reads the config's `port` ([`Tower`](ref:hub/apps/macos/Sources/Tower.swift#Tower)) and opens the tower once it
  answers. Until then the window says what starts it from a terminal (`tower up`, with `TOWER_CONFIG` when the config
  isn't the default) and asks again until it does; a load of the tower that fails waits the same way. The app
  starts nothing because macOS holds whatever starts a daemon responsible for its access to protected folders, and
  every Claude and shell under it, and takes an ad hoc signed build whose binary changed for a new app, which would
  ask again in its name after each rebuild. Started from a terminal, they stay the terminal's.
- **Keys** ([`TowerWebView`](ref:hub/apps/macos/Sources/App.swift#TowerWebView)): ⌘Q, ⌘W, ⌘H and ⌘M are the app's;
  every other key goes to the page first, so the keymap ([[keymap]]) works as in a tab, and a key the page doesn't
  take reaches the menus. A renderer takes every key it acts on (`preventDefault`). The View menu lists the renderers
  `GET /renderers` says are built ([[renderers-in-config]]).
- **Who waits on you, outside the window** ([`Attention`](ref:hub/apps/macos/Sources/Attention.swift#Attention)): a
  page of the app's own that never shows, loaded at the tower's origin, reads the board through `/tower.js` and words
  it with the library's `/lib/cards.js`, `/lib/board.js` and `/lib/viewer.js` as the tower page does
  ([[attention-list]]): the waits less those dismissed in any renderer
  ([`heededWaits`](ref:hub/src/shared/waits.ts#heededWaits) over `tower.store`, re-read when another page dismisses
  one), and the waits that began and ended since the last board
  ([`transitions`](ref:hub/src/shared/waits.ts#transitions)). The native side only draws them: the count on the Dock
  badge and in the menu bar, whose menu lists each wait in the order to go to them; a notification without sound (the
  page rings its own) per wait that begins, unless the user is at that worker's session in the window, and a Dock
  bounce while the app isn't active; a notification taken back when its wait ends. A click on either opens the session
  in the renderer `/` opens, at `#<id>`, the worker's short form: in place when the window already shows that renderer
  (`/` redirects to `/r/<name>/`, which [`defaultRenderer`](ref:hub/apps/macos/Sources/Tower.swift#defaultRenderer)
  names), so the page follows the hash with no reload; else it loads `/#<id>`. A renderer framing others, such as a
  dock, hands an address in no renderer's name to the one it opens on. Words and dismissals stay in the shared modules, so the app and every renderer agree. A web view in no
  window is suspended by WebKit, so this one runs with suspension off, and the window's page, once hidden, is
  throttled as a background tab is, not stopped. When the tower stops answering, the page starts over once it answers
  again, on the modules it serves then: a restarted tower may speak a new API version, which the old page's
  `/tower.js` would refuse.
- **A window, not a session.** Closing it hides it, so the page keeps its connection and state; quitting leaves the
  tower and every session running, as closing a tab does.
- **`tower app`** ([`openApp`](ref:hub/src/app.ts#openApp)) compiles the sources with `xcrun swiftc` when they are
  newer than the build, writes the config into the bundle's `Info.plist` ([`infoPlist`](ref:hub/src/app.ts#infoPlist)),
  so the app needs no setting, signs it ad hoc for this machine, and opens it. Its icon is `apps/macos/icon.svg`,
  rendered into the bundle ([`renderIcon`](ref:hub/src/app.ts#renderIcon)) full bleed where macOS masks an app icon
  into its own shape, and on Apple's rounded grid where it draws an icon as it is. One app per system: the default
  config's is `Tower.app`, another's is named after its system root, each with a bundle id hashed from the checkout
  and the config. All of it under the git-ignored `apps/macos/out/`.

**Alternatives considered.**

- *Safari's Add to Dock.* A Dock icon, a window and a badge for free, but it can't keep a menu bar item.
- *The waits read natively, from `/board` in Swift.* The words (`statusName`, `gistLine`) and the dismissals would be
  written twice, and drift from the tower page's.
- *The page's own `Notification`s, granted through WebKit's private delegate.* Private API, and only the open page
  would notify; the badge and the menu bar need the board apart from it anyway.
- *Electron or Tauri.* Chromium for a page WebKit already draws, or the same WKWebView behind Rust; and running the
  tower in the app's process would tie the tower to a window.
- *The app starting the system.* The daemons, and every session under them, would ask for protected folders in the
  app's name, again after each rebuild, and the app would control processes it is only one way to show.

**Impact.** Nothing changes for a user who doesn't run `tower app`: the browser stays the default, `tower doctor`
doesn't ask for Swift, and the core gains no dependency. In the window `Notification.permission` stays `default`, so
the tower page's own notifications stay off there and the app's are the only ones; the app asks macOS for permission
to notify when it launches. The microphone it asks for only when a tower page first records, and again after a rebuild
that changed the binary, which macOS takes for a new app.
