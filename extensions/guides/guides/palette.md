# The command palette

```json
{ "keywords": ["palette", "search", "cmd k", "commands", "find", "go to", "keys", "shortcut", "rebind", "keyboard"], "category": "Getting around", "order": 1 }
```

**⌘K** opens the command palette anywhere in the tower page, inside a terminal too. It is the fastest way to anything.

Type to:

- **go** to a worker (by its callsign, its task or its floor), a floor, a shelf entry or a draft;
- **run** a command, shown with its key;
- **do** what the selected worker and the floors offer: resume, review, send home, a new worker or shell, Tidy.

↑ and ↓ move, **Enter** picks, **Esc** closes. A pick runs exactly what its button runs: one that can't be taken back asks first, and one that needs words, such as a prompt or a note, opens the form that takes them.

With nothing typed, it opens on what the selected worker offers, who waits on you and what you picked lately. Below them is everything else, last of all what the tower can teach.

**Try it:** press ⌘K and type the name of one of your floors.

## Keys, and changing them

**?** (outside a terminal or a text field) lists every key and what it does. Some commands have no key until you give them one, such as **New worker** (`spawn`) and **New worker on a floor** (`spawn-pick`).

Rebind any command in the config's `keys`, by its id: a chord, a list of chords, or `null` to unbind it. Ask a worker, or edit it yourself:

```json
"keys": { "next-waiting": ["Alt+J", "Alt+K"], "sidebar": "Ctrl+B", "help": null }
```

The page follows the change as soon as the config is saved. In a browser tab, the browser keeps some keys for itself, such as ⌘W and ⌘N, and never hands them to the page.
