---
{
  "reviewed": "2026-12-29",
  "type": "term",
  "name": "Collection",
  "summary": "A kind of files a project, or the tower as a whole, keeps in the system root, declared in the config for every project or for one, or by an extension that may own it; the tower lists, reads, writes and deletes its items, and renderers decide what they mean.",
  "in": "tower",
  "refs": [
    "hub/src/shared/model.ts#projectCollections"
  ]
}
---
An item is any file at `collections/<project>/<collection>/<id>` (a tower-wide collection's at
`collections/_tower/<collection>/<id>`), or one an extension contributes, read in place from its folder and
shadowed by a user's item of the same id; its file name is its id, and it is called by its
tag ([[item-tags]]). What each means is the renderers' ([[collections]]), or its extension's when one declares it; an
owned one is written only through its owner ([[extensions]]). Not to be confused with a [[shelf]] `md`
entry: those files live in the project's hub and belong to its repo. A shelf `item` entry names one item, which stays
here ([[shelf-items]]).
