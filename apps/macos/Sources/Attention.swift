// Who waits on you, outside the window: the Dock badge, a bounce, a notification per wait that begins, and the menu
// bar's list. Read by a page of the app's own that never shows, run at the tower's origin so it reads the board
// through /tower.js and words it with the library's /lib/cards.js, as the tower page does: what needs the user and the
// workers that finished (`waitsOnYouOf`), less what the user dismissed on any device (the board's `dismissed`), counted
// as every renderer counts them (`needsCount`), in the same words. The native side only draws what it is told.

import AppKit
import UserNotifications
import WebKit

/** One wait as the attention page words it: `id` the worker's session to open, empty for what opens no worker. */
struct Wait {
  let key: String
  let id: String
  let title: String
  let body: String
  /** The body on one short line, for a menu. */
  let line: String
}

/**
 * Posts {waits, needs, began, ended} on every board: `waits`, what needs the user then the workers that finished, in the
 * order to go to them, the first `needs` of them counted; `began` and `ended` the keys that came and went since the last
 * board (none on the first: what waited when the app opened is not news; a worker gone home that finished begins
 * nothing, as it answered no one live), a dismissal on any device ending its key.
 * Posts {lost} when the tower stops answering.
 */
private let ATTENTION_PAGE = """
  <!doctype html><meta charset="utf-8"><title>Tower attention</title>
  <script src="/tower.js"></script>
  <script type="module">
    const { waitsOnYouOf, needsCount, transitions, askTransitions, finishedTransitions, statusName, gistLine } = await import('/lib/cards.js')
    const { findCard, workerKeyOf } = await import('/lib/board.js')
    let board
    let prev
    const line = (body) => {
      const flat = body.replace(/\\s+/g, ' ').trim()
      return flat.length > 64 ? flat.slice(0, 63) + '…' : flat
    }
    const worker = (key, id) => {
      const c = findCard(board, id)
      const gist = gistLine(c)
      const body = `${c.project}${gist ? ': ' + gist : ''}`
      return { key, id, title: `${c.callsign} · ${statusName(c)}`, body, line: line(body) }
    }
    const post = (began, ended) => {
      const onYou = waitsOnYouOf(board)
      const authorOf = (w) => board.floors.flatMap((f) => f.cards).find((c) => !c.continuedBy && workerKeyOf(c) === w)
      const needs = [
        ...onYou.waits.map((w) => worker(w.key, w.id)),
        ...onYou.asks.map((a) => ({ key: a.key, id: a.subject.startsWith('card:') ? a.subject.slice(5) : '', title: a.title, body: `${a.cap} asks`, line: `${a.cap} asks` })),
        ...onYou.stranded.map((s) => worker(s.key, s.id)),
        ...onYou.mail.map((m) => ({ key: `mail:${m.m}`, id: authorOf(m.author.w)?.id ?? '', title: `${m.author.name} · wrote you`, body: m.text, line: line(m.text) })),
      ]
      const waits = [...needs, ...onYou.finished.map((w) => worker(w.key, w.id))]
      const listed = new Set(waits.map((w) => w.key))
      webkit.messageHandlers.attention.postMessage({ waits, needs: needsCount(onYou), began: began.filter((k) => listed.has(k)), ended })
    }
    tower.subscribe((next) => {
      const waits = transitions(prev, next)
      const asks = askTransitions(prev, next)
      const finished = finishedTransitions(prev, next)
      const dismissed = prev ? next.dismissed.filter((k) => !prev.dismissed.includes(k)) : []
      prev = board = next
      post([...waits.began, ...asks.began, ...finished.began.filter((w) => findCard(next, w.id)?.live)].map((x) => x.key), [...waits.ended, ...asks.ended, ...finished.ended].map((x) => x.key).concat(dismissed))
    })
    tower.onBoardError((e) => e.code === 'disconnected' && webkit.messageHandlers.attention.postMessage({ lost: true }))
  </script>
  """

final class Attention: NSObject, WKScriptMessageHandler, UNUserNotificationCenterDelegate {
  /** Opens a worker's session in the window: a notification's or a menu item's click. */
  let open: (String) -> Void
  /** Whether the user is looking at that worker now, so its wait needs no notification. */
  let watching: (String) -> Bool
  private var page: WKWebView?
  private var home: URL?
  private var awaitingTower = false
  private var waits: [Wait] = []
  /** How many of `waits` need the user: the rest finished. */
  private var needs = 0
  private let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
  private let menu = NSMenu()

  init(open: @escaping (String) -> Void, watching: @escaping (String) -> Bool) {
    self.open = open
    self.watching = watching
    super.init()
    status.button?.image = NSImage(systemSymbolName: "building.2", accessibilityDescription: "Tower")
    status.button?.imagePosition = .imageLeading
    status.menu = menu
    let center = UNUserNotificationCenter.current()
    center.delegate = self
    center.requestAuthorization(options: [.alert]) { _, _ in }
    draw()
  }

  /** Reads the board of the tower at `home`, again from the start when called again. */
  func start(home: URL) {
    let config = WKWebViewConfiguration()
    // A web view in no window is suspended by default, and would hear the first board only.
    config.preferences.inactiveSchedulingPolicy = .none
    config.userContentController.add(self, name: "attention")
    let page = WKWebView(frame: .zero, configuration: config)
    page.loadHTMLString(ATTENTION_PAGE, baseURL: home)
    self.page = page
    self.home = home
  }

  /**
   * Once the tower answers again, the page starts over on the modules it serves then: a restarted tower may speak a
   * new API version, which the page's `/tower.js` would refuse on every board.
   */
  private func restartWhenBack() {
    guard let home, !awaitingTower else { return }
    awaitingTower = true
    ask(home) { up in
      DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
        self.awaitingTower = false
        if up { self.start(home: home) } else { self.restartWhenBack() }
      }
    }
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let body = message.body as? [String: Any] else { return }
    if body["lost"] != nil { return restartWhenBack() }
    guard let list = body["waits"] as? [[String: String]], let counted = body["needs"] as? Int else { return }
    needs = counted
    waits = list.map { Wait(key: $0["key"]!, id: $0["id"]!, title: $0["title"]!, body: $0["body"]!, line: $0["line"]!) }
    let began = Set(body["began"] as? [String] ?? [])
    let ended = body["ended"] as? [String] ?? []
    UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ended)
    let fresh = waits.filter { began.contains($0.key) && !watching($0.id) }
    for wait in fresh { notify(wait) }
    if !fresh.isEmpty && !NSApp.isActive { NSApp.requestUserAttention(.informationalRequest) }
    draw()
  }

  /** A notification without a sound: the tower page rings its own. */
  private func notify(_ wait: Wait) {
    let content = UNMutableNotificationContent()
    content.title = wait.title
    content.body = wait.body
    content.userInfo = ["id": wait.id]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: wait.key, content: content, trigger: nil))
  }

  /** The Dock badge and the menu bar: the count, then each wait in the order to go to them. */
  private func draw() {
    NSApp.dockTile.badgeLabel = needs == 0 ? nil : "\(needs)"
    status.button?.title = needs == 0 ? "" : "\(needs)"
    menu.removeAllItems()
    menu.addItem(withTitle: needs == 0 ? (waits.isEmpty ? "Nobody waits on you" : "Nothing needs you") : "\(needs) waiting on you", action: nil, keyEquivalent: "")
    for wait in waits {
      let item = menu.addItem(withTitle: wait.title, action: #selector(openWait(_:)), keyEquivalent: "")
      item.target = self
      item.representedObject = wait.id
      item.toolTip = wait.body
      if #available(macOS 14.4, *) { item.subtitle = wait.line }
    }
    menu.addItem(.separator())
    menu.addItem(withTitle: "Open Tower", action: #selector(AppDelegate.showTower), keyEquivalent: "")
    menu.addItem(withTitle: "Quit Tower", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
  }

  @objc private func openWait(_ item: NSMenuItem) {
    if let id = item.representedObject as? String, !id.isEmpty { open(id) }
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .list])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
    if let id = response.notification.request.content.userInfo["id"] as? String { open(id) }
    done()
  }
}
