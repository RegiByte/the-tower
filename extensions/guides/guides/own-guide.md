# Write your own guide

```json
{ "keywords": ["guide", "write", "learning center", "custom", "own", "edit guide", "team"], "category": "Extending", "order": 81 }
```

The learning center reads every guide in the tower-wide **guides** collection, so your own sit beside these. Ask a worker:

> "Write a guide on how we release this project, and keep it."

It keeps a markdown file with `tower keep guides`: a `# Title` line, a short json header, then the body.

````markdown
# How we release

```json
{ "keywords": ["release", "deploy"], "category": "Our team", "order": 1 }
```

One short paragraph per step.
````

The header's **keywords** help search find it, **category** groups it in the list, and **order** places it there. Images sit beside the guide and are linked by name.

**Change a bundled guide.** `tower own <tag>` copies it into the collection for you to edit. Your copy replaces it from then on. Remove your copy to get the bundled one back.
