---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "One folder of skills, one name each, on every runtime",
  "summary": "An extension's manifest names a folder of SKILL.md skills; every session on its floors is given them as <capability>:<skill>, the tower's own the same way as tower:<skill>: Claude and opencode through a tree of links cached under the system root, Codex as a list in its instructions. tower/spawn starts a worker on one by name, each runtime wording it, and refuses a name the tower doesn't give that floor.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-12",
  "refs": [
    "hub/src/skills.ts#skillsIn",
    "hub/src/skills.ts#linkedSkills",
    "hub/src/skills.ts#claudeOnlyIn",
    "hub/src/shared/skills.ts#skillId",
    "hub/src/shared/launches.ts#skillLinks",
    "hub/src/shared/launches.ts#skillPrompt",
    "hub/src/shared/launch.ts#claudeSkillLinks",
    "hub/src/shared/launch-opencode.ts#opencodeSkillLinks",
    "hub/src/shared/launch-codex.ts#codexSkillsBlock",
    "hub/src/tower/spawning.ts#startingOn",
    "hub/src/extension-check.ts#checkFolder",
    "hub/examples/extensions/handoff/extension.json"
  ]
}
---
**Problem.** An extension could teach only Claude, by a Claude plugin. The handbook sent every worker to
`reviews:threads`, which opencode and Codex workers couldn't load, and the tower's own skills were `handbook` and
`guide` on opencode while every text called them `tower:handbook` and `tower:guide`.

**Why.** A `SKILL.md` folder is already what all three harnesses take; only the way in and the name differ. A text that
names a skill has to be true wherever it is read, so the name is the tower's to keep.

**How.**
- *The manifest.* `skills` names a folder of `<name>/SKILL.md`. [`skillsIn`](ref:hub/src/skills.ts#skillsIn) is its one
  reader, for the tower's own skills too: the frontmatter parsed as YAML, its `name` the folder's, a description
  required. What gives no skill is a warning on the extension and is left out; a launch never fails on it. The folder
  is read at load for those warnings and again at each launch, so an edited skill reaches the next session, and one
  broken meanwhile is a `launch` warning. A link in the folder that leads outside the extension's folder refuses the
  extension at load and, met at a launch, gives none of its skills, a `launch` error ([[extensions]]). A cut's skills are read and linked before the cut, so a failure there leaves
  no worktree.
- *The name.* [`skillId`](ref:hub/src/shared/skills.ts#skillId), `<capability>:<skill>`: nobody writes a namespace.
- *The handover* is each runtime's composer's ([`skillLinks`](ref:hub/src/shared/launches.ts#skillLinks)). Claude takes
  a plugin folder per capability, `<cap>/skills/<name>`: with no `plugin.json` it names the skills by the folder
  ([`claudeSkillLinks`](ref:hub/src/shared/launch.ts#claudeSkillLinks)); the tower's own come with the mod. opencode
  names a skill by its folder alone, so each link is called by the full name
  ([`opencodeSkillLinks`](ref:hub/src/shared/launch-opencode.ts#opencodeSkillLinks)). Codex scans only its own
  folders, so it is told each name, description and file
  ([`codexSkillsBlock`](ref:hub/src/shared/launch-codex.ts#codexSkillsBlock)).
- *The links* ([`linkedSkills`](ref:hub/src/skills.ts#linkedSkills)) are a cache, `cache/skills/<hash>/`, named by the
  hash of what they link. A tree is built aside and renamed into place whole, and never changed: sessions starting at
  once share it, and a skill added or dropped makes another while running sessions keep theirs.
- *Starting on one.* `tower/spawn` takes `skill: {name, args?}`, never with `prompt`.
  [`skillPrompt`](ref:hub/src/shared/launches.ts#skillPrompt) words it: `/reviews:review ODIN-07 tell` on Claude, "Use
  the reviews:review skill with the arguments: ODIN-07 tell" elsewhere. A name the floor's workers aren't given is
  `invalid`, the message listing those they are.
- *Skills that travel.* `tower extensions check` warns about what only Claude understands
  ([`claudeOnlyIn`](ref:hub/src/skills.ts#claudeOnlyIn)): `$ARGUMENTS`, a `${CLAUDE_…}` variable, an inline command.
  Claude adds the arguments after a skill that has no `$ARGUMENTS`, so a skill written without it works everywhere.

**Alternatives considered.**
- *Skills per runtime in the manifest* (`runtimes.<id>.skills`): three copies that drift, for a difference no skill
  needed.
- *Pointing opencode at the extension's own folder*: two extensions shipping a `review` collide, and one silently wins.
- *Writing into each harness's own skills folder*: the user's home is theirs, and a session outside the tower would
  load them.
- *One tree of links kept up to date*: a skill dropped while a session starts would break the other's read.
- *Accepting only one-line frontmatter values*: a folded description is common, and reading its first line alone would
  cut it in silence.

**Impact.** API 2.82: the manifest's `skills`, `tower/spawn`'s `skill`. `reviews` and the `handoff` example moved to it, and
reviewers run on every runtime. `runtimes.claude.plugins` stays for what only Claude loads ([[plugins]]). On Codex the
skills are in neither its `/skills` list nor its `$` completion.
