/**
 * The skill folders the tower reads, its own and the extensions', and the trees of links a runtime loads them from. A
 * tree is a cache: named by the hash of its links, whole from the moment it has its name, never changed after, so
 * sessions starting at once share one and a skill added or dropped makes another. Safe to delete: the next launch that
 * needs one makes it again.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'
import { NAME } from './shared/extensions.ts'
import type { SystemPaths } from './shared/model.ts'
import { SKILL_FILE, type Skill, type SkillLink } from './shared/skills.ts'
import { isObject } from './system.ts'

/** A skills folder as read: the skills it holds, in name order, and why each folder that is no skill, or the folder itself, gives none. */
export type SkillsRead = { skills: Omit<Skill, 'cap'>[]; lacks: string[] }

const isFolder = (dir: string) => statSync(dir, { throwIfNoEntry: false })?.isDirectory() === true

const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** The skill in `dir`, or why it is none, `at` its path as the reader is to see it. */
const skillIn = (dir: string, at: string): Omit<Skill, 'cap'> | string => {
  const name = path.basename(dir)
  const file = path.join(dir, SKILL_FILE)
  if (!NAME.test(name)) return `${at} can't name a skill: call its folder by lowercase words of letters and digits joined by single dashes, 2 to 32 long`
  let written: string
  try {
    written = readFileSync(file, 'utf8')
  } catch (err) {
    const { code, message } = err as NodeJS.ErrnoException
    return code === 'ENOENT' ? `${at} holds no ${SKILL_FILE}: add it, or move the folder out of the skills` : `${at}/${SKILL_FILE} can't be read: ${message}`
  }
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(written)?.[1]
  if (block === undefined) return `${at}/${SKILL_FILE} opens with no frontmatter: start it with a --- block giving its name and description`
  let front: unknown
  try {
    front = parse(block, { prettyErrors: false })
  } catch (err) {
    return `${at}/${SKILL_FILE}'s frontmatter is no YAML (quote a value holding ": "): ${(err as Error).message}`
  }
  if (!isObject(front) || !text(front.name)) return `${at}/${SKILL_FILE} has no name in its frontmatter: add name: ${name}`
  if (front.name !== name) return `${at}/${SKILL_FILE} is named ${front.name} in its frontmatter: runtimes go by one or the other, so give both the same name`
  if (!text(front.description)) return `${at}/${SKILL_FILE} has no description in its frontmatter: add one saying when to use it`
  return { name, description: front.description.trim(), dir }
}

/** The skills under `root`, each a folder holding a `SKILL.md`, dot folders aside, as they are now. */
export const skillsIn = (root: string): SkillsRead => {
  const at = path.basename(root)
  if (!isFolder(root)) return { skills: [], lacks: [`${at} is no folder of this extension: add the folder, or fix skills`] }
  let names: string[]
  try {
    names = readdirSync(root)
  } catch (err) {
    return { skills: [], lacks: [`${at} can't be read: ${(err as Error).message}`] }
  }
  const read = names
    .filter((name) => !name.startsWith('.') && isFolder(path.join(root, name)))
    .sort()
    .map((name) => skillIn(path.join(root, name), `${at}/${name}`))
  if (!read.length) return { skills: [], lacks: [`${at} holds no skill: add one as ${at}/<name>/${SKILL_FILE}`] }
  return { skills: read.filter((s) => typeof s !== 'string'), lacks: read.filter((s) => typeof s === 'string') }
}

/** What in a skill only Claude understands, each as it is written. */
const CLAUDE_ONLY: [RegExp, string][] = [
  [/\$ARGUMENTS\b/, 'other runtimes show the worker $ARGUMENTS as it is written: say that the arguments come in the prompt'],
  [/\$\{CLAUDE_\w+\}/, "only Claude fills in a ${CLAUDE_…} variable: name a file by its path from the skill's own folder"],
  [/(^|\s)!`[^`\n]+`|^```!/m, 'only Claude runs a !`command` as the skill loads: tell the worker to run it'],
]

/** What only Claude understands in the skill in `dir`, in words. */
export const claudeOnlyIn = (dir: string): string[] => {
  const written = readFileSync(path.join(dir, SKILL_FILE), 'utf8')
  return CLAUDE_ONLY.flatMap(([pattern, why]) => (pattern.test(written) ? [why] : []))
}

/** The folder holding `links`, made unless it is there. */
export const linkedSkills = (paths: SystemPaths, links: SkillLink[]): string => {
  const trees = path.join(paths.cache, 'skills')
  const tree = path.join(trees, createHash('sha256').update(JSON.stringify(links)).digest('hex').slice(0, 16))
  if (existsSync(tree)) return tree
  mkdirSync(trees, { recursive: true })
  const making = mkdtempSync(path.join(trees, '.making-'))
  for (const { at, to } of links) {
    mkdirSync(path.dirname(path.join(making, at)), { recursive: true })
    symlinkSync(to, path.join(making, at))
  }
  try {
    renameSync(making, tree)
  } catch (err) {
    rmSync(making, { recursive: true })
    if (!existsSync(tree)) throw err
  }
  return tree
}
