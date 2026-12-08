# The command palette

```json
{ "keywords": ["palette", "search", "cmd k", "commands", "find", "go to", "keys", "shortcut", "rebind", "keyboard"],
"category": "Getting around", 
"order": 1 
}
```

`⌘K` (`Ctrl+K` on Windows) opens the command palette anywhere in the tower page, inside a terminal too. It is the fastest way to anything.

Type to:

- **go** to a worker (by its callsign, its task or its floor), a floor, a shelf entry or a draft;
- **run** a command, shown with its key;
- **do** what the selected worker and the floors offer: resume, review, send home, a new worker or shell, Tidy.

`↑` and `↓` move, `Enter` picks, `Esc` closes. An option picked runs exactly what its button runs: one that can't be taken back asks first, and one that needs words, such as a prompt or a note, opens the form that takes them.

With nothing typed, it opens on what the selected worker offers, who waits on you and what you picked recently. Below them is everything else, last of all what the tower can teach you. Take your time to explore all the options when getting started, eventually the muscle memory will take over.

**Try it:** press `⌘K` (`Ctrl+K` on Windows and Linux) and type the name of one of your floors.

## Shortcut Keys, and changing them

Typing `?` (`Shift+/` on most keyboards), outside a terminal or a text field, lists every key and what it does. Some commands have no key until you give them one, such as **New worker** (`spawn`) and **New worker on a floor** (`spawn-pick`).

Rebind any command in the config's `keys`, by its id: a chord, a list of chords, or `null` to unbind it. Ask a worker, or edit it yourself in your tower config file:

```json
"keys": { "next-waiting": ["Alt+J", "Alt+K"], "sidebar": "Ctrl+B", "help": null }
```

The page follows the change as soon as the config is saved. In a browser tab, the browser keeps some keys for itself, such as ⌘W and ⌘N, and never hands them to the page. Avoid these and you'll be fine.
