# Titles

What a worker is for, drawn above its callsign: "PR lander", "Auth refactor". The callsign says who the worker is,
the tab line says what it is on now, and the title says what it is for. It stays put while the worker works.

## What it adds

- **A Title field on hire** and on the New worker form (a spawn field): `tower hire x.titles.title 'PR lander' …`.
- **Set title… in a worker's menu**, on the page, the phone and Tower 3D: its form, the view `titles/form`, opens over the page (a sheet on the phone), takes up to the `length` setting, and closes as it saves.
- **A door for workers**: any worker may set any worker's title, its own or its crew's, by callsign:
  `tower x titles facts/title --session RIGEL-68 --value 'Coordinator'`. `--value null` clears it.

The newest write wins, and the title's tip says who set it. A worker with no title shows the first line of its first
prompt in the same place, drawn the same way, until one is set.

## How it is built

One fact, `title`, at most 200 characters, writable by the user and by any worker (`workers`). Its card fold is
projected in the manifest, with no server code: the newest value over the worker's lineage is the card's `title`
contribution, and the extension's part `card.x.titles = { title }`, which another extension reads by declaring
`requires` or `wants` on `titles`.

## Settings

| Key | Default | What it does |
| --- | --- | --- |
| `length` | 60 | The longest title Set title… takes and every surface draws, in characters, from 20 to 200, per floor too. The Title field on hire takes up to 200, the fact's own ceiling, since a spawn field's schema is fixed in the manifest, and a worker with no title shows its first prompt's line: either is drawn cut at `length` on a whole word, ending in …, by the library's `drawnTitle`. A surface with less room cuts it sooner. The whole title stays in the tip, the accessible name and `tower agents`. |

Turn it off with `extensions.titles.off`: the Title field and Set title… go, and cards show the first prompt's line.
