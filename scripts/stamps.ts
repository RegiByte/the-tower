/**
 * Version stamps, written once per release (decision `renderer-api-contract`).
 *
 *   tsx scripts/stamps.ts check                 every stamp is the last release's or pending, and the pending ones agree
 *   tsx scripts/stamps.ts added <base>          what the tree adds to the API since <base> is stamped pending
 *   tsx scripts/stamps.ts release               writes every pending stamp's number and src/shared/released.ts
 *   tsx scripts/stamps.ts released              the tree holds no pending stamp, and its record is its own
 *   tsx scripts/stamps.ts tag <vX.Y.Z> <notes>  tags HEAD, landed on origin/main, only when `released` passes
 *   tsx scripts/stamps.ts unstamp               turns numbers stamped above the last release back into pending stamps
 *
 * Between releases a pull request stamps what it adds with a pending version, the major then `.%NEXT:<name>%`
 * (`src/shared/versions.ts`): `tower` for the API (`API_STAMP`, a `since`, a manifest's `requires.tower`), an
 * extension's id for its `version` and what names it (`wants`, its own `@since`). Every pull request writes the same
 * text, so parallel ones merge with no conflict, and a pull request that lands after a release still gets the next
 * number. `release`, run on the commit to be released, writes each one as the number the tower already reads it as.
 * The pull request that lands that commit must be told apart from one that wrote a number by hand, and the two hold
 * the same text, so the last release's versions are recorded in `src/shared/released.ts`, which only `release`
 * writes: `check` refuses a number above it. `tag` is the only way to tag, so no pending stamp reaches a release.
 *
 * CI runs `check` on every tree and `added HEAD^1` on a pull request's merge commit; release.yml runs `released` on
 * the tagged tree. `unstamp` is for a pull request opened before stamps were pending: run after its rebase, it turns
 * its numbers above the last release into pending stamps.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { isPending, nextOf, PENDING } from '../src/shared/versions.ts'

/** The checkout's text files by path, as `git ls-files` lists them. */
export type Tree = Map<string, string>
/** The last release's versions: the API's as `tower`, each extension's by its id. */
export type Released = Record<string, string>

export const RECORD = 'src/shared/released.ts'
export const API_FILE = 'src/shared/api.ts'
const SERVED = 'test/served-exports.json'
const BOARD_SCHEMA = 'src/shared/board.schema.json'
const MANIFEST = /^(?:extensions|examples\/extensions)\/[^/]+\/extension\.json$/
/** The stamp's line: `API_STAMP`, or `API_VERSION` in a tree from before the stamp had a name of its own. */
const API_LINE = /export const API_(?:STAMP|VERSION) = '([^']*)'/
const RECORD_START = 'export const RELEASED: Record<string, string> = '

/**
 * A number the way the tower stamps its own versions in words or data: after `since`, `API`, `API_VERSION`, `tower`,
 * `minor`, `added in` or `@deprecated`, within a few quotes, colons, spaces and `>=`/`v` (a line break among them:
 * prose wraps), or alone in parentheses that open no call (an aside, not an argument to `Math.exp(...)`). Only a number at the API's major above the last release counts as a stamp
 * written by hand, so an older version named this way is a reference, and another product's (`Safari since 14.0`) is
 * left alone.
 */
const STAMPED = /(?:(\b(?:since|sinceAt\(|api(?:_version)?|tower|minor|added in|@deprecated)["'`:\s(>=v]{0,6})|((?<![\w$.)\]])\())(\d+)\.(\d+)(?!\.?\d)/gi

/** Paths whose numbers are never stamps: the tests' own versions (the served list aside), the lockfile, and the record itself. */
const UNSTAMPED = (file: string) => (file.startsWith('test/') && file !== SERVED) || file === 'package-lock.json' || file === RECORD

/** A version as numbers, a pending one's minor past every released one. */
const numbers = (version: string): [major: number, minor: number] => {
  const [major, minor] = version.split('.')
  return [Number(major), isPending(version) ? Infinity : Number(minor)]
}

type Manifest = { file: string; id: string; version: string; requires: Record<string, string>; wants: Record<string, string> }

const manifestsOf = (tree: Tree): Manifest[] =>
  [...tree].filter(([file]) => MANIFEST.test(file)).map(([file, text]) => {
    const m = JSON.parse(text) as { id: string; version: string; requires?: Record<string, string>; wants?: Record<string, string> }
    return { file, id: m.id, version: m.version, requires: m.requires ?? {}, wants: m.wants ?? {} }
  })

/** The tree's `API_STAMP`, as written. */
export const apiOf = (tree: Tree): string => {
  const found = API_LINE.exec(tree.get(API_FILE) ?? '')?.[1]
  if (found === undefined) throw new Error(`${API_FILE} has no \`export const API_STAMP = '...'\`: update scripts/stamps.ts to where it now lives`)
  return found
}

/** The record a tree holds. */
export const recordOf = (tree: Tree): Released => {
  const text = tree.get(RECORD) ?? ''
  const at = text.indexOf(RECORD_START)
  if (at < 0) throw new Error(`${RECORD} has no \`${RECORD_START}{...}\`: update scripts/stamps.ts to where it now lives`)
  return JSON.parse(text.slice(at + RECORD_START.length))
}

/** The record's file with `released` in place of what it held. */
const recordText = (text: string, released: Released): string => `${text.slice(0, text.indexOf(RECORD_START) + RECORD_START.length)}${JSON.stringify(released, null, 2)}\n`

const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length

const pendingIn = (tree: Tree) =>
  [...tree].flatMap(([file, text]) => [...text.matchAll(PENDING)].map((m) => ({ file, line: lineAt(text, m.index), major: Number(m[1]), name: m[2]!, text: m[0] })))

const pendingName = (version: string): string | undefined => (isPending(version) ? /%NEXT:([a-z][a-z0-9-]*)%/.exec(version)![1] : undefined)

/** Whether `version` is a released number above `released`: at its major a newer minor, or a newer major. */
const above = (version: string, released: string | undefined): boolean => {
  if (released === undefined || isPending(version)) return false
  const [vm, vn] = numbers(version)
  const [rm, rn] = numbers(released)
  return vm > rm || (vm === rm && vn > rn)
}

/** Whether a number written in words is a stamp above the last release: at the API's major, a newer minor. */
const stampedAbove = (major: string, minor: string, released: string): boolean => {
  const [rm, rn] = numbers(released)
  return Number(major) === rm && Number(minor) > rn
}

const NO_NUMBER = 'write the pending stamp, the major then `.%NEXT:<name>%`; the release writes the number'

/** Every way the tree's stamps break the rules: numbers above the last release, pending stamps that disagree or name nothing. */
export function treeProblems(tree: Tree): string[] {
  const released = recordOf(tree)
  const manifests = manifestsOf(tree)
  const versionOfName = new Map<string, string>([['tower', apiOf(tree)], ...manifests.map((m): [string, string] => [m.id, m.version])])
  const fileOf = new Map<string, string>([['tower', API_FILE], ...manifests.map((m): [string, string] => [m.id, m.file])])
  const problems: string[] = []
  for (const [name, version] of versionOfName) {
    const own = pendingName(version)
    if (own !== undefined && own !== name) problems.push(`${fileOf.get(name)}: its version is pending for ${own}, not for ${name}`)
    if (own === undefined && released[name] !== undefined && version !== released[name]) problems.push(`${fileOf.get(name)}: ${name}'s version is ${version}, and the last release's is ${released[name]} (${RECORD}): ${NO_NUMBER}`)
  }
  for (const m of manifests) {
    for (const [field, named] of [['requires', m.requires], ['wants', m.wants]] as const) {
      for (const [name, version] of Object.entries(named)) {
        const own = pendingName(version)
        if (own !== undefined && own !== name) problems.push(`${m.file}: ${field}.${name} is pending for ${own}`)
        if (above(version, released[name])) problems.push(`${m.file}: ${field}.${name} is ${version}, above the last release's ${released[name]}: ${NO_NUMBER}`)
      }
    }
  }
  for (const p of pendingIn(tree)) {
    const version = versionOfName.get(p.name)
    if (version === undefined) problems.push(`${p.file}:${p.line}: ${p.text} names neither tower nor an extension in the checkout`)
    else if (!isPending(version)) problems.push(`${p.file}:${p.line}: ${p.text} stamps ${p.name} pending, but ${fileOf.get(p.name)} gives it ${version}: set it to ${p.major}.%NEXT:${p.name}% too`)
    else if (numbers(version)[0] !== p.major) problems.push(`${p.file}:${p.line}: ${p.text} is at major ${p.major}, and ${p.name} is pending at major ${numbers(version)[0]}`)
  }
  for (const [file, text] of tree) {
    if (UNSTAMPED(file) || MANIFEST.test(file)) continue
    for (const m of text.matchAll(STAMPED)) {
      if (stampedAbove(m[3]!, m[4]!, released.tower!)) problems.push(`${file}:${lineAt(text, m.index)}: ${m[0].replace(/\s+/g, ' ').trim()} is above the last release's API ${released.tower}: ${NO_NUMBER}`)
    }
  }
  return problems
}

type LibraryNames = Record<string, Record<string, { since: string }>>
type ServedList = { library: Record<string, { values: Record<string, { since: string }>; types: Record<string, { since: string }> }>; libUi: Record<string, Record<string, LibraryNames>> }

/** Every name the served list stamps, as `<module> <name>`, with its `since`. */
const servedSinces = (text: string): Map<string, string> => {
  const list = JSON.parse(text) as ServedList
  return new Map([
    ...Object.entries(list.library).flatMap(([url, mod]) => [...Object.entries(mod.values), ...Object.entries(mod.types)].map(([name, n]): [string, string] => [`${url} ${name}`, n.since])),
    ...Object.entries(list.libUi).flatMap(([url, tags]) =>
      Object.entries(tags).flatMap(([tag, kinds]) => Object.entries(kinds).flatMap(([kind, names]) => Object.entries(names).map(([name, n]): [string, string] => [`${url} <${tag}> ${kind} ${name}`, n.since]))),
    ),
  ])
}

/**
 * What a change from `base` to `head` adds to the API without stamping it pending: a served name not stamped pending,
 * or the board's schema changed while `API_STAMP` stayed the release's. A change that moves `API_STAMP` from pending
 * to a number is a release's and adds nothing. A verb, read, stream or hook is not judged: nothing lists them as data.
 */
export function addedProblems(base: Tree, head: Tree): string[] {
  const [was, now] = [apiOf(base), apiOf(head)]
  if (isPending(was) && !isPending(now)) return []
  const before = servedSinces(base.get(SERVED)!)
  const unstamped = [...servedSinces(head.get(SERVED)!)].filter(([name, since]) => !before.has(name) && !isPending(since)).map(([name, since]) => `${SERVED}: ${name} is new, stamped ${since}: set API_STAMP to the major then \`.%NEXT:tower%\` in ${API_FILE}, then \`npm run served:update\``)
  const board = !isPending(now) && base.get(BOARD_SCHEMA) !== head.get(BOARD_SCHEMA) ? [`${BOARD_SCHEMA} changed, and API_STAMP is still ${now}: set it to ${numbers(now)[0]}.%NEXT:tower% in ${API_FILE}`] : []
  return [...unstamped, ...board]
}

/** The tree with every pending stamp written as its number, and its record as the versions it releases. */
export function stamped(tree: Tree): Tree {
  const unknown = treeProblems(tree)
  if (unknown.length) throw new Error(`the stamps break the rules, so they can't be released:\n${unknown.join('\n')}`)
  const released = recordOf(tree)
  const written: Tree = new Map([...tree].map(([file, text]) => [file, text.replace(PENDING, (_, major: string, name: string) => nextOf(name, Number(major), released))]))
  const versions: Released = Object.fromEntries([['tower', apiOf(written)], ...manifestsOf(written).sort((a, b) => (a.id < b.id ? -1 : 1)).map((m) => [m.id, m.version])])
  return new Map([...written, [RECORD, recordText(written.get(RECORD)!, versions)]])
}

/** What keeps a tree from being released: a pending stamp left, or a record that is not its own versions. */
export function releasedProblems(tree: Tree): string[] {
  const released = recordOf(tree)
  const left = pendingIn(tree).map((p) => `${p.file}:${p.line}: ${p.text} is still pending: \`npm run tool:stamps -- release\` writes it`)
  const own: Released = { tower: apiOf(tree), ...Object.fromEntries(manifestsOf(tree).map((m) => [m.id, m.version])) }
  const differ = [...new Set([...Object.keys(own), ...Object.keys(released)])].filter((name) => own[name] !== released[name]).map((name) => `${RECORD}: ${name} is ${released[name] ?? 'missing'}, and the tree gives it ${own[name] ?? 'nothing'}`)
  return [...left, ...differ]
}

/** The tree with every number stamped above the last release written pending again: an older pull request's, after its rebase. */
export function unstamped(tree: Tree): Tree {
  const released = recordOf(tree)
  const pendingAt = (version: string, name: string) => `${numbers(version)[0]}.%NEXT:${name}%`
  const ids = new Set(manifestsOf(tree).map((m) => m.id))
  return new Map(
    [...tree].map(([file, text]) => {
      if (UNSTAMPED(file)) return [file, text]
      if (file === API_FILE) text = text.replace(API_LINE, (line, v: string) => (above(v, released.tower) ? line.replace(v, pendingAt(v, 'tower')) : line))
      if (MANIFEST.test(file)) {
        const id = (JSON.parse(text) as { id: string }).id
        text = text.replace(/("version": ")(\d+\.\d+)(")/, (all, open: string, v: string, close: string) => (above(v, released[id]) ? `${open}${pendingAt(v, id)}${close}` : all))
        return [file, text.replace(/"([a-z][a-z0-9-]*)": "(\d+\.\d+)"/g, (all, name: string, v: string) => (name === 'tower' || ids.has(name)) && above(v, released[name]) ? `"${name}": "${pendingAt(v, name)}"` : all)]
      }
      return [file, text.replace(STAMPED, (all, lead: string | undefined, paren: string | undefined, major: string, minor: string) => (stampedAbove(major, minor, released.tower!) ? `${lead ?? paren}${major}.%NEXT:tower%` : all))]
    }),
  )
}

const REPO = path.join(import.meta.dirname, '..')
const git = (...args: string[]) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 })

/** The checkout's tracked text files as they are on disk. */
const treeNow = (): Tree =>
  new Map(
    git('ls-files', '-z').split('\0').filter(Boolean).flatMap((file): [string, string][] => {
      const bytes = readFileSync(path.join(REPO, file))
      return bytes.includes(0) ? [] : [[file, bytes.toString('utf8')]]
    }),
  )

/** The files that differ between two trees, written to disk. */
const writeChanged = (from: Tree, to: Tree): string[] => {
  const changed = [...to].filter(([file, text]) => from.get(file) !== text).map(([file]) => file)
  for (const file of changed) writeFileSync(path.join(REPO, file), to.get(file)!)
  return changed
}

const fail = (problems: string[], what: string) => {
  if (!problems.length) return console.log(`stamps: ${what}`)
  console.error(problems.join('\n'))
  process.exit(1)
}

/** Why HEAD can't be tagged `version`: uncommitted work, not landed, or a tree that isn't a release. */
const tagProblems = (version: string): string[] => {
  if (!/^v\d+\.\d+\.\d+$/.test(version)) return [`${version} is no release: vX.Y.Z`]
  if (git('status', '--porcelain').trim()) return ['the checkout has uncommitted work: tag a commit as it landed']
  try {
    git('merge-base', '--is-ancestor', 'HEAD', 'origin/main')
  } catch {
    return ['HEAD is not on origin/main: land the release commit first (git fetch, then check out the landed commit)']
  }
  return releasedProblems(treeNow())
}

if (import.meta.main) {
  const [verb, arg, notes] = process.argv.slice(2)
  if (verb === 'check') fail(treeProblems(treeNow()), "every stamp is the last release's or pending")
  else if (verb === 'added') {
    if (!arg) throw new Error('usage: tsx scripts/stamps.ts added <base>')
    const at = (rev: string): Tree => new Map([API_FILE, SERVED, BOARD_SCHEMA].map((file) => [file, git('show', `${rev}:${file}`)]))
    fail(addedProblems(at(arg), treeNow()), `what the tree adds since ${arg} is stamped pending`)
  } else if (verb === 'released') fail(releasedProblems(treeNow()), 'the tree holds no pending stamp, and its record is its own')
  else if (verb === 'release') {
    const tree = treeNow()
    const out = stamped(tree)
    const changed = writeChanged(tree, out)
    const [before, after] = [recordOf(tree), recordOf(out)]
    const moved = Object.entries(after).filter(([name, v]) => before[name] !== v).map(([name, v]) => `${name} ${v}`)
    console.log(`Stamped ${changed.length} files: ${moved.join(', ') || 'nothing moved'}. Commit them, land the commit, then \`npm run tool:stamps -- tag vX.Y.Z notes.md\` on it.`)
  } else if (verb === 'tag') {
    if (!arg || !notes) throw new Error('usage: tsx scripts/stamps.ts tag <vX.Y.Z> <notes file>')
    fail(tagProblems(arg), `HEAD is a release`)
    git('tag', '-a', arg, '--cleanup=whitespace', '-F', path.resolve(notes))
    console.log(`Tagged ${arg}. Read it back, then push it:\n  git for-each-ref refs/tags/${arg} --format='%(contents:subject)%0a--%0a%(contents:body)'\n  git push origin ${arg}`)
  } else if (verb === 'unstamp') {
    const tree = treeNow()
    const changed = writeChanged(tree, unstamped(tree))
    console.log(changed.length ? `Wrote pending stamps in ${changed.join(', ')}: run \`npm run served:update\`, then \`npm run tool:stamps -- check\`.` : 'No number above the last release.')
  } else throw new Error('usage: tsx scripts/stamps.ts check | added <base> | release | released | tag <vX.Y.Z> <notes> | unstamp')
}
