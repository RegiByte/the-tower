/**
 * A subject key as a message names it, in either of its two placements (decision `typed-references`): inline in its
 * words, `[label](tower:<key>)`, for what the reader should look at, and as a source, `{ t: 'subject', id: <key> }` in
 * its `refs`, for what it was written from. One grammar, one parse, one check:
 *
 *   key    <kind>:<rest>[#<place>]
 *   kind   card, shown, doc, doc-copy, file, lines, message, thread, direct, conversation, floor, collection,
 *          settings, renderer, shelf, limits, item.<collection>, or an extension's own <cap>.<kind>; `board` and
 *          `limits` are keys alone
 *   rest   the subject's own key after its kind, percent-encoded where a URL needs it (a space, `(`, `)`, `#`, `%`)
 *   place  where to open inside it: `L11` or `L3-5` for lines of text, a heading's slug for a document; a `lines:` key
 *          keeps its own `#3-5`
 *
 * Kinds are added, never renamed or reused, so words written today read the same later; a reader shows the label of a
 * kind or a place it doesn't know. The check tests a key's shape, never whether what it names still exists.
 */
/** A session id, which is also a worker key when it is its lineage's first. */
const SESSION = '\\d{8}-\\d{6}-[0-9a-f]{4}'

/** A path of one or more segments, none of them empty, `.` or `..`. */
const PATH = '(?!(?:.*/)?\\.\\.?(?:/|$))[^/]+(?:/[^/]+)*'

/** What each core kind takes after its colon, and the fix a key that doesn't fit is refused with. */
const KINDS: Record<string, { rest: RegExp; fix: string }> = {
  card: { rest: new RegExp(`^${SESSION}$`), fix: 'card: takes a session id: `tower agents --all` lists them' },
  shown: { rest: new RegExp(`^${SESSION}/\\d+$`), fix: "shown: takes a session id and the moment it showed, `shown:<session>/<at>`: `tower agent <CALLSIGN>` lists a worker's showings" },
  doc: { rest: new RegExp(`^[^/]+/[^/]+/${PATH}$`), fix: 'doc: takes a document home, `doc:<floor>/<repo>/<path in the repo>`' },
  'doc-copy': { rest: new RegExp(`^[^/]+/[^/]+/[^/]+/${PATH}$`), fix: 'doc-copy: takes a checkout and a document home, `doc-copy:<checkout>/<floor>/<repo>/<path>`' },
  file: { rest: new RegExp(`^${SESSION}/[^/]+/${PATH}$`), fix: "file: takes a worker's session, a repo and a path in it, `file:<session>/<repo>/<path>`" },
  lines: { rest: new RegExp(`^${SESSION}/[^/]+/${PATH}#\\d+-\\d+$`), fix: 'lines: takes a session, a repo, a path and a range, `lines:<session>/<repo>/<path>#3-5`' },
  message: { rest: /^[1-9]\d*$/, fix: 'message: takes a message number, `message:412`' },
  thread: { rest: /^[1-9]\d*$/, fix: "thread: takes its first message's number, `thread:412`" },
  direct: { rest: new RegExp(`^${SESSION}$`), fix: "direct: takes the worker's key, its first session's id: `tower agent <CALLSIGN>` says it" },
  conversation: { rest: /^[0-9a-f-]{8,}$/, fix: "conversation: takes a conversation's id: `tower agent <CALLSIGN>` lists a worker's" },
  floor: { rest: /^[^/]+$/, fix: 'floor: takes a floor\'s id, as `tower whoami` names it' },
  settings: { rest: /^[a-z]+$/, fix: 'settings: takes a settings tab, such as `settings:appearance`' },
  renderer: { rest: /^[^/\s]+$/, fix: "renderer: takes a renderer's name, as the config names it" },
  shelf: { rest: /^[^/]+\/\d+$/, fix: "shelf: takes a floor and an entry's place on its shelf, `shelf:<floor>/<n>` from 0" },
  limits: { rest: /^.+$/, fix: "limits: takes a command's name, or write `limits` alone for the board's" },
  collection: { rest: /^[^/]+\/[^/]+$/, fix: 'collection: takes a floor and a collection, `collection:<floor>/<id>`: `tower kept` lists them' },
}

/** The keys that are a kind alone: the board, and the board's command limits. */
const BARE = new Set(['board', 'limits'])

/** A kept item's kind, `item.<collection>`, and what it takes: its floor and its id. */
const ITEM_KIND = /^item\.[a-z][a-z0-9.-]*$/
const ITEM_REST = /^[^/]+\/.+$/

/** An extension's own kind, `<cap>.<kind>`. */
const OWN_KIND = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9.-]*$/

/** A place inside a subject: lines (`L11`, `L3-5`) or a heading's slug. */
const PLACE = /^(?:L[1-9]\d*(?:-[1-9]\d*)?|[\p{Ll}\p{Lo}\p{N}][\p{Ll}\p{Lo}\p{N}_-]*)$/u

/**
 * A subject key read: the key as written, its `kind`, the `subject` it names as the board and the subject
 * constructors spell it (decoded), and its `place` where it has one. @since 2.%NEXT:tower%
 */
export type SubjectKey = { key: string; kind: string; subject: string; place?: string }

/** Why a key doesn't read, and what to write instead. @since 2.%NEXT:tower% */
export type BadKey = { t: 'bad'; message: string; fix: string }

/** The scheme an inline reference's link carries. @since 2.%NEXT:tower% */
export const REF_SCHEME = 'tower:'

const bad = (key: string, why: string, fix: string): BadKey => ({ t: 'bad', message: `${JSON.stringify(key)} ${why}`, fix })

/** Whether a read key is refused. @since 2.%NEXT:tower% */
export const isBadKey = (read: SubjectKey | BadKey): read is BadKey => (read as BadKey).t === 'bad'

/** `rest` decoded, or undefined when a `%` in it starts no escape. */
const decoded = (rest: string) => {
  try {
    return decodeURIComponent(rest)
  } catch {
    return undefined
  }
}

/**
 * A subject key read, or why it doesn't: a kind the grammar has, what follows its colon in that kind's shape, and a
 * place in a place's shape. Never whether what it names still exists. @since 2.%NEXT:tower%
 */
export const subjectKey = (key: string): SubjectKey | BadKey => {
  if (BARE.has(key)) return { key, kind: key, subject: key }
  const colon = key.indexOf(':')
  if (colon < 1) return bad(key, 'is no subject key', 'write it as `<kind>:<what it names>`, such as `card:<session>` or `message:412`')
  const kind = key.slice(0, colon)
  const after = key.slice(colon + 1)
  const hash = kind === 'lines' ? -1 : after.indexOf('#')
  const written = hash === -1 ? after : after.slice(0, hash)
  const place = hash === -1 ? undefined : after.slice(hash + 1)
  const rest = decoded(written)
  if (rest === undefined) return bad(key, 'holds a % that starts no escape', 'write a % in a key as %25')
  if (place !== undefined && !PLACE.test(place)) return bad(key, `has no place ${JSON.stringify(place)}`, 'a place is lines, `#L11` or `#L3-5`, or a heading\'s slug, `#risks`')
  const known = KINDS[kind]
  if (known) {
    if (!known.rest.test(rest)) return bad(key, `doesn't fit its kind`, known.fix)
  } else if (ITEM_KIND.test(kind)) {
    if (!ITEM_REST.test(rest)) return bad(key, "doesn't fit its kind", "a kept item's key is `item.<collection>:<floor>/<id>`: `tower kept` lists them")
  } else if (!OWN_KIND.test(kind) || !rest) {
    return bad(key, `has no kind ${JSON.stringify(kind)}`, `name a subject the tower has: ${[...Object.keys(KINDS), 'item.<collection>'].join(', ')}, an extension's own <cap>.<kind>, or \`board\` alone`)
  }
  return { key, kind, subject: `${kind}:${rest}`, ...(place !== undefined && { place }) }
}

/** Characters a key's rest writes percent-encoded, so the key holds in a markdown link and keeps its place apart. */
const ENCODED = /[%\s()#<>[\]]/g

/** A character as a URL escapes it; `(` and `)` too, which `encodeURIComponent` leaves. */
const percent = (c: string) => (encodeURIComponent(c) === c ? `%${c.charCodeAt(0).toString(16).toUpperCase()}` : encodeURIComponent(c))

/**
 * The key that names `subject` (a key as its constructor spells it) at `place`: its rest percent-encoded where a URL
 * needs it, a `lines:` key's own range kept. @since 2.%NEXT:tower%
 */
export const keyOf = (subject: string, place?: string): string => {
  const colon = subject.indexOf(':')
  const kind = subject.slice(0, colon)
  const own = kind === 'lines' ? /#\d+-\d+$/.exec(subject)?.[0] ?? '' : ''
  const rest = subject.slice(colon + 1, subject.length - own.length).replace(ENCODED, percent)
  return `${kind}:${rest}${own}${place ? `#${place}` : ''}`
}

/** An inline reference to `key`, in a message's words: its label as markdown link words, its key as the link. @since 2.%NEXT:tower% */
export const inlineRef = (label: string, key: string) => `[${label.replace(/[[\]\\]/g, (c) => `\\${c}`)}](${REF_SCHEME}${key})`

/** The key an inline reference's link names, or undefined for a link of another scheme. @since 2.%NEXT:tower% */
export const keyOfHref = (href: string): string | undefined => (href.startsWith(REF_SCHEME) ? href.slice(REF_SCHEME.length) : undefined)

/**
 * Where a place is, in words: `line 11`, `lines 3–5`, a heading by its slug's words; a `lines:` key's own range as
 * lines. Undefined for a key with no place. @since 2.%NEXT:tower%
 */
export const placeWords = (read: SubjectKey): string | undefined => {
  const range = read.kind === 'lines' ? /#(\d+)-(\d+)$/.exec(read.subject) : undefined
  if (range) return range[1] === range[2] ? `line ${range[1]}` : `lines ${range[1]}–${range[2]}`
  if (!read.place) return undefined
  const lines = /^L(\d+)(?:-(\d+))?$/.exec(read.place)
  if (!lines) return `at ${read.place.replace(/-/g, ' ')}`
  return !lines[2] || lines[1] === lines[2] ? `line ${lines[1]}` : `lines ${lines[1]}–${lines[2]}`
}
