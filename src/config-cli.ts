/**
 * Pure parser and output formatting for `tower config` (`check | get | add | append | set | remove`).
 * Dotted keys are the default (`projects.lab.repos.0`); `--key-json` parses a JSON array of segments for keys
 * holding a dot (such as `["renderers","page","layout","card.head"]`). Values and `--was` are strict JSON.
 */
import { usageLine } from './cli-verbs.ts'
import type { Edited } from './config-edit.ts'

export type ConfigSub = 'check' | 'get' | 'add' | 'append' | 'set' | 'remove'

export const CONFIG_USAGE: Record<ConfigSub, string> = {
  check: 'Usage: tower config check',
  get: 'Usage: tower config get [key] [--key-json]',
  add: 'Usage: tower config add <key> [json] [--key-json]',
  append: 'Usage: tower config append <key> [json] [--key-json]',
  set: 'Usage: tower config set <key> [json] --was <json> [--key-json]',
  remove: 'Usage: tower config remove <key> --was <json> [--key-json]',
}

/** A parsed key path beside the form the caller typed, for error hints. */
export type ConfigKeyRef = { key: string[]; raw: string; keyJson: boolean }

export type ConfigParsed =
  | { t: 'help'; usage: string }
  | { t: 'bad'; message: string; fix?: string }
  | { t: 'check' }
  | { t: 'get'; target?: ConfigKeyRef }
  | { t: 'add'; target: ConfigKeyRef; rawValue?: string }
  | { t: 'append'; target: ConfigKeyRef; rawValue?: string }
  | { t: 'set'; target: ConfigKeyRef; rawValue?: string; was: unknown }
  | { t: 'remove'; target: ConfigKeyRef; was: unknown }

export type ConfigReply = { t: Edited['t']; key: string }

const isSub = (word: string): word is ConfigSub => Object.hasOwn(CONFIG_USAGE, word)

const isHelp = (word: string) => word === '--help' || word === '-h'

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((s): s is string => typeof s === 'string' && s.length > 0)

const keyRefWords = ({ raw, keyJson }: Pick<ConfigKeyRef, 'raw' | 'keyJson'>) => (keyJson ? `--key-json '${raw}'` : raw)

const parseJson = (raw: string, label: string, fix: string): { ok: true; value: unknown } | { ok: false; message: string; fix: string } => {
  try {
    return { ok: true, value: JSON.parse(raw) }
  } catch {
    const hint = /^[^[{}\s"']/.test(raw) ? ` (quote strings, e.g. '${JSON.stringify(raw)}')` : ''
    return { ok: false, message: `${label} wants JSON${hint}, not ${JSON.stringify(raw)}`, fix }
  }
}

type ParsedKey = { t: 'key'; target: ConfigKeyRef } | { t: 'bad'; message: string; fix: string }

const keyValue = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

const parseJsonKey = (raw: string, usage: string): ParsedKey => {
  const key = keyValue(raw)
  if (key === undefined) return { t: 'bad', message: `--key-json wants a JSON array of non-empty strings, not ${JSON.stringify(raw)}`, fix: usage }
  if (!isStringArray(key)) return { t: 'bad', message: `--key-json wants a non-empty JSON array of non-empty strings, not ${JSON.stringify(raw)}`, fix: usage }
  return { t: 'key', target: { key, raw, keyJson: true } }
}

const parseDottedKey = (raw: string, usage: string): ParsedKey => {
  if (raw.startsWith('[') && isStringArray(keyValue(raw))) {
    return { t: 'bad', message: `Key ${JSON.stringify(raw)} looks like a JSON key path: pass --key-json to use a JSON array of segments`, fix: usage }
  }
  const segments = raw.split('.')
  if (!raw || segments.some((s) => !s)) {
    return {
      t: 'bad',
      message: `Invalid key ${JSON.stringify(raw)}: segments are separated by dots with no empty parts`,
      fix: `for a segment holding a dot, pass --key-json '["a","b.c"]'`,
    }
  }
  return { t: 'key', target: { key: segments, raw, keyJson: false } }
}

/** Parses `args` after `tower config` into a tagged command, help request, or usage error. Pure. */
export const parseConfigArgs = (args: readonly string[]): ConfigParsed => {
  const [sub, ...rest] = args
  if (!sub) return { t: 'bad', message: usageLine('config'), fix: 'subcommands: check, get, add, append, set, remove' }
  if (!isSub(sub)) return { t: 'bad', message: `Unknown config subcommand "${sub}"`, fix: usageLine('config') }
  const usage = CONFIG_USAGE[sub]

  if (sub === 'check') {
    if (rest.some(isHelp)) return { t: 'help', usage }
    if (rest.length) return { t: 'bad', message: `config check takes no arguments, not "${rest[0]}"`, fix: usage }
    return { t: 'check' }
  }

  let keyJson = false
  let hasWas = false
  let wasRaw: string | undefined
  let stopFlags = false
  const positionals: string[] = []

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (stopFlags) {
      positionals.push(arg)
      continue
    }
    if (arg === '--') {
      stopFlags = true
      continue
    }
    if (isHelp(arg)) return { t: 'help', usage }
    if (arg === '--key-json') {
      if (keyJson) return { t: 'bad', message: '--key-json was given twice', fix: usage }
      keyJson = true
      continue
    }
    if (arg === '--was' || arg.startsWith('--was=')) {
      if (sub !== 'set' && sub !== 'remove') return { t: 'bad', message: `--was is only for set and remove, not ${sub}`, fix: usage }
      if (hasWas) return { t: 'bad', message: '--was was given twice: it takes one value', fix: usage }
      if (arg === '--was') {
        if (i + 1 >= rest.length) return { t: 'bad', message: '--was wants a JSON value', fix: usage }
        wasRaw = rest[++i]
      } else {
        wasRaw = arg.slice('--was='.length)
      }
      hasWas = true
      continue
    }
    if (arg.startsWith('-') && !/^-\d/.test(arg)) return { t: 'bad', message: `Unknown flag "${arg}"`, fix: usage }
    positionals.push(arg)
  }

  const parseKey = keyJson ? parseJsonKey : parseDottedKey
  if (sub === 'get') {
    if (positionals.length > 1) return { t: 'bad', message: `Unexpected argument "${positionals[1]}"`, fix: usage }
    if (!positionals.length) {
      if (keyJson) return { t: 'bad', message: '--key-json requires a key argument', fix: usage }
      return { t: 'get' }
    }
    const key = parseKey(positionals[0], usage)
    return key.t === 'bad' ? key : { t: 'get', target: key.target }
  }

  if (!positionals.length) return { t: 'bad', message: `${sub} wants a key`, fix: usage }
  const maxPos = sub === 'remove' ? 1 : 2
  if (positionals.length > maxPos) return { t: 'bad', message: `Unexpected argument "${positionals[maxPos]}"`, fix: usage }

  const key = parseKey(positionals[0], usage)
  if (key.t === 'bad') return key

  if (sub === 'add' || sub === 'append') return { t: sub, target: key.target, rawValue: positionals[1] }

  if (!hasWas) {
    return {
      t: 'bad',
      message: `${sub} requires --was <json>, the value you read at the key`,
      fix: `read it first with \`tower config get ${keyRefWords(key.target)}\`, then pass it to --was`,
    }
  }
  const was = parseJson(wasRaw!, '--was', usage)
  if (!was.ok) return { t: 'bad', message: was.message, fix: was.fix }

  return sub === 'set' ? { t: 'set', target: key.target, rawValue: positionals[1], was: was.value } : { t: 'remove', target: key.target, was: was.value }
}

/** Parses the JSON value for `add`, `append` or `set`, from its positional argument or stdin. Pure. */
export const resolveConfigValue = (raw: string | undefined, sub: 'add' | 'append' | 'set'): { ok: true; value: unknown } | { ok: false; message: string; fix: string } => {
  const usage = CONFIG_USAGE[sub]
  if (raw === undefined || !raw.trim()) return { ok: false, message: `${sub} wants a JSON value (as an argument or on stdin)`, fix: usage }
  return parseJson(raw, 'value', usage)
}

const PORT_NOTE = ' (restart the tower for a port change to take effect: `tower down tower && tower up tower`)'

/** One-line confirmation printed after a config edit verb succeeds. Pure. */
export const configReplyLine = (reply: ConfigReply, key: readonly string[]): string => {
  const note = key[0] === 'port' && reply.t !== 'unchanged' ? PORT_NOTE : ''
  switch (reply.t) {
    case 'added':
      return `Added ${reply.key}.${note}`
    case 'appended':
      return `Appended to ${reply.key}.${note}`
    case 'unchanged':
      return `Unchanged: ${reply.key} already holds that value.`
    case 'set':
      return `Set ${reply.key}.${note}`
    case 'removed':
      return `Removed ${reply.key}.${note}`
  }
}

/** Actionable CLI fix line for a config verb's error code. Pure. */
export const configErrorFix = (code: string, target: ConfigKeyRef, docsPath: string): string | undefined => {
  const ref = keyRefWords(target)
  switch (code) {
    case 'changed':
      return `read it again with \`tower config get ${ref}\` and retry with the new --was`
    case 'exists':
      return `change it with \`tower config set ${ref} <json> --was <json>\``
    case 'not_found':
      return '`tower config get` prints the config as it stands'
    case 'config':
      return `every key is documented in ${docsPath}`
    default:
      return undefined
  }
}
