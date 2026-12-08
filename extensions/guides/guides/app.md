# The tower as a Mac app

```json
{ "keywords": ["app", "mac", "dock", "cmd tab", "notification", "menu bar", "badge", "window"], "category": "Getting around", "order": 5 }
```

The tower page opens in any browser, but it can also run as a Mac app of its own: **Tower.app**. In a terminal, run:

```
tower app
```

It builds the app from your checkout the first time, then opens it. From then on the tower is a regular Mac app:

- it is on **⌘-Tab** and in the Dock, apart from your browser's tabs;
- the **Dock icon** shows how many workers wait on you;
- the **menu bar** lists each wait, in the order to go to them;
- each new wait posts a **notification**, and clicking it opens that worker.

The browser keeps working beside it. Both show the same tower.
