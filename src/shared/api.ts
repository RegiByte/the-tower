/**
 * The renderer API's commands, declared once as schemas: POST `/<verb>` with a body its `input` parses, answered by
 * its `reply` or by an `ApiError`. The tower parses every request with them and serves them as JSON Schema at
 * `/schema`; the types renderers use are inferred from them. Only the tower runs zod: renderers import types alone.
 */
import { z } from 'zod'
import { AUTHOR, RUNTIMES, WORKTREE_NAME } from './model.ts'
import type { Words } from './extensions.ts'
import type { Restored } from './launch.ts'
import { readStamps } from './versions.ts'

/** `API_VERSION` as this tree writes it: the last release's, or pending once a pull request adds to the API. */
export const API_STAMP = '2.%NEXT:tower%'

/**
 * `<major>.<minor>`. The minor moves when the API adds something an older renderer reads past: a board field, a verb,
 * a read, a stream. The major moves, and the minor returns to 0, when a change breaks a renderer: a rename, a removal, a
 * changed meaning a renderer would misread; the release's notes say why. A changed meaning that leaves every renderer's
 * reading right moves the minor, such as a verb that now also clears what a read lists, which the read then lists less.
 * It moves once per release, which is what renderers see: a pull request that adds writes `API_STAMP` pending, the major
 * then `.%NEXT:tower%`, as it stamps what it adds, and the tower reads it as the number that release gives it
 * (`src/shared/versions.ts`), which the release then writes (`npm run tool:stamps -- release`).
 */
export const API_VERSION = readStamps(API_STAMP)

const id = z.string().min(1)

/** A viewer's id: one renderer page, which makes its own and names it on its board stream and in `viewer/active`. */
export const VIEWER_ID = /^[A-Za-z0-9-]{8,64}$/
/** The renderer a viewer names on its board stream: its name, as the config declares it. */
export const VIEWER_RENDERER = /^[A-Za-z0-9._-]{1,64}$/
const absolute = z.string().regex(/^\//, 'an absolute path')
const size = { cols: z.int().positive(), rows: z.int().positive() }

/** An item's file name: no directories, no dot files. */
export const ITEM_ID = /^[^./\\][^/\\]*$/
export const ITEM_EXT = /^[a-z0-9]+$/i

const item = { project: id, collection: id }

/** A new item's place and name, before what it holds. */
const newItem = {
  ...item,
  name: z.string().optional().describe("Words the item's id carries after the moment, as a slug: `life-garden` from `Life Garden`."),
  ext: z.string().regex(ITEM_EXT),
}

const ok = z.object({ t: z.literal('ok') })

/** `ok`, naming each branch the verb didn't delete, with why: it moved since the read, so its new commits stay. */
const okKept = ok.extend({ kept: z.array(z.string()).optional().describe("Each branch kept instead of deleted, with why (`<branch> in <dir>: kept, …`).") })
const spawned = z.object({ t: z.literal('spawned'), id: z.string() })
/** An item's version: its modification time in whole milliseconds, as the board shows it. */
const modifiedAt = z.int().nonnegative()
const created = z.object({ t: z.literal('created'), id: z.string(), modifiedAt })
const written = z.object({ t: z.literal('written'), modifiedAt })

const worktreeName = z.string().regex(WORKTREE_NAME)
const worktree = { project: id, name: worktreeName }
const discardedTip = z.object({ dir: z.string(), branch: z.string().optional(), tip: z.string() })
const tidyApplied = z.object({ done: z.array(z.string()).describe('The keys applied.'), skipped: z.array(z.string()).describe('The keys left, each with why.') })
const recordedTip = discardedTip.extend({
  base: z.string().optional().describe('The base the tower cut its branch from; none when the tower didn\'t cut it.'),
  head: z.string().describe('Its HEAD as the board showed it.'),
  dirty: z.int().nonnegative().describe('Its uncommitted files, committed on top of `head` as `tip`.'),
  unpushed: z.array(z.string()).describe('Its commits on no remote, each `<short hash> <subject>`, newest first.'),
})
const discardRecorded = z.object({
  note: z.string().optional().describe('What the answerer recorded, in words.'),
  item: z.object({ collection: z.string(), id: z.string() }).optional().describe('The collection item the record is in, as it stands after the answer. @since 1.94'),
})
/** A failed answer, as a verb's reply names it: first in its union, since an answer whose every field is optional takes any object. */
const answerFailed = z.object({ code: z.string(), message: z.string() })
const unsentKept = z.object({
  note: z.string().optional().describe('What was kept and where, in words for the user.'),
  item: z.object({ project: id, collection: id, id }).optional().describe('The collection item the words are in.'),
})
const launch = {
  model: z.string().optional(),
  effort: z.string().optional(),
  prompt: z.string().optional(),
  command: z.string().optional().describe("Which of the config's named `argv` commands to start under; the floor's `command` when left out. Refused when `argv` names no such command, or only one. @since 1.141"),
}
const actor = (what: string) =>
  id.optional().describe(`The worker that makes the request, by session id: ${what} Left out, the user makes it.`)
const by = actor("the prompt it types is counted as that worker's, not the user's.")
/** Text typed into a dialog's option: a control character would be a key (a newline Enter, which sends the answer before it is read back). */
const typedLine = z.string().min(1).regex(/^[^\x00-\x1f\x7f-\x9f]*$/, 'one line of text, with no control characters: a newline would press Enter in the dialog')
const cutName = {
  name: worktreeName.optional().describe("The worktrees' folder name; the new worker's callsign, lowercased, when left out."),
  branch: z.string().min(1).optional().describe("The new branch; the project's branch prefix and the name when left out."),
}
const cut = z
  .strictObject({
    ...cutName,
    base: z
      .string()
      .regex(/^origin\/./)
      .optional()
      .describe("A branch on origin to cut from, `origin/<branch>`, fetched first; origin's default branch when left out and no `from` is given."),
    from: id
      .optional()
      .describe(
        'A checkout to fork: a worktree name, or `main`. Each repo starts from a snapshot of it as it is now, uncommitted work included, and counts its work from the same base.',
      ),
  })
  .refine((c) => c.base === undefined || c.from === undefined, { message: 'A cut takes `base` or `from`, not both', path: ['from'] })
  .meta({ not: { required: ['base', 'from'] } })
  .describe('A new worktree in every directory of the project, under one name and on one new branch; the session starts in the hub\'s.')
/** What a cut made, and from what: each repo's base, and why it is that one. */
const cutReply = z.object({ name: z.string(), branch: z.string(), bases: z.array(z.object({ dir: z.string(), base: z.string(), why: z.string() })) })

/** A gone worktree a resume restored: how, and each repo's as it came back, from its branch or, cut afresh, its base. @since 1.139 */
const restoredReply = z.object({
  name: z.string(),
  how: z.enum(['lost', 'kept', 'fresh']),
  repos: z.array(z.object({ dir: z.string(), from: z.string(), commit: z.string() })),
}) satisfies z.ZodType<Restored>

/** What a prompt came from. `modifiedAt` is a version, as `collection/write` takes one: whoever owns the subject can tell it moved on since. */
const startedFrom = z.strictObject({
  subject: id.describe("The subject's key: `item.drafts:<project>/<id>`, `said:…`."),
  modifiedAt: modifiedAt.optional().describe("The subject's `modifiedAt` as its text was read, for one that has a version."),
})

/** A spawn's fields, before the rules between them. */
export const SPAWN_FIELDS = z.strictObject({
  project: id,
  cwd: id.optional().describe("One of the project's directories or one of their worktrees; the hub's main checkout when left out."),
  cut: cut.optional(),
  callsign: z
    .string()
    .optional()
    .describe(
      "The new worker's callsign, `NAME` or `NAME-NN`, upper-cased: refused when its name is a worker's on duty. Drawn at random when left out; a cut's worktree is named for it, lowercased, unless `cut.name` names it.",
    ),
  runtime: z
    .enum(RUNTIMES)
    .optional()
    .describe("The runtime the worker runs, one the config's `runtimes` names: `claude` when left out. @since 2.3"),
  ...launch,
  skill: z
    .strictObject({
      name: z.string().min(1).describe("The skill's full name, `<capability>:<skill>` (`reviews:review`): one the tower gives the floor's workers, its own or a running extension's."),
      args: z.string().optional().describe('What the skill is given to work on, as text.'),
    })
    .optional()
    .describe("A skill the worker starts on, in place of `prompt`: worded for its runtime, a slash command on Claude, a sentence naming the skill elsewhere. A skill the tower doesn't give workers on the floor is `invalid`, the refusal naming those it does. @since 2.82"),
  x: z
    .record(z.string(), z.record(z.string(), z.unknown()))
    .optional()
    .describe(
      "Extensions' spawn fields, by capability then field (`{roles: {role: 'builder'}}`): each value parsed by its field's schema and logged as `tower.x.<cap>.<field>` before the worker starts. A field no extension on the floor declares is `invalid`.",
    ),
  startedFrom: startedFrom
    .optional()
    .describe(
      "The subject `prompt` came from, such as the kept item a worker is started on: logged as `tower.started-from` before the worker starts, and on its card as `startedFrom`. An extension reads it there to act on what it owns: drafts deletes a draft once a worker took it as its prompt. Needs a `prompt`. The subject may be gone. @since 2.85",
    ),
  by,
  hire: z
    .literal(true)
    .optional()
    .describe(
      "The session is `by`'s hire: logged as `tower.hire` in `by`'s log, and refused with `limited` past the floor's `hiring` limits unless a launch contributor exempts it. Hires of one worker are taken one at a time, each counted before the next is weighed.",
    ),
})

const pathWords = (path: PropertyKey[]): string =>
  path.reduce<string>((at, key) => (typeof key === 'number' ? `${at}[${key}]` : at ? `${at}.${String(key)}` : String(key)), '')

/**
 * What a schema refuses in an input, as zod words it, then each refused field's own `description`: a field's schema
 * says what to pass, so its refusal does too.
 */
export function refusal(schema: z.ZodType, error: z.ZodError): string {
  const json = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>
  const described = error.issues.flatMap((issue) => {
    const path = issue.path.map(String)
    const field = path.reduce<Record<string, unknown> | undefined>((node, key) => (node?.properties as Record<string, Record<string, unknown>> | undefined)?.[key], json)
    return typeof field?.description === 'string' ? [`${path.join('.')}: ${field.description}`] : []
  })
  return [z.prettifyError(error), ...new Set(described)].join('\n')
}

/**
 * What is wrong with the spawn fields given, each problem at its path (`cut.name`): any field a spawn takes passes, and
 * none is required. Which fields a caller accepts, and the rules between them (`cwd` or `cut`, not both), are the
 * caller's: a policy's `hire` takes four fields and refuses the rest itself.
 */
export function spawnProblems(fields: unknown): { path: string; message: string }[] {
  const parsed = SPAWN_FIELDS.partial().safeParse(fields)
  if (parsed.success) return []
  return parsed.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ path: pathWords([...issue.path, key]), message: 'unknown key' }))
      : [{ path: pathWords(issue.path), message: issue.message }],
  )
}

const configKey = z
  .array(z.string().min(1))
  .min(1)
  .describe('A key path from the top; an element of an array by its index, `"0"`.')
const configValue = z.unknown().refine((v) => v !== undefined, 'a value')
const configWas = z
  .unknown()
  .refine((v) => v !== undefined, 'the value read at the key')
  .describe('The value read at the key, as JSON (`GET /config`): the edit applies only while the key still holds it, deep-equal.')
const configReply = <T extends string>(t: T) => z.object({ t: z.literal(t), key: z.string().describe('The key edited, its segments joined by dots: `projects.my-app.repos.0`.') })
/** What every config verb does around its edit. */
const CONFIG_WRITE =
  "Refused (`config`) when the config after it would have a problem `tower config check` names, a warning included, that it didn't have before, each named at its key; problems it already had don't hold an edit back. The file is rewritten as JSON indented by two spaces, and the tower reads it again before the reply."

const messageNumber = z.number().int().positive()

const messageRef = z.strictObject({ t: z.literal('message'), m: messageNumber, quote: z.string().optional() })
const subjectRef = z.strictObject({ t: z.literal('subject'), id, quote: z.string().optional(), where: z.string().optional() })

const refs = z
  .array(z.discriminatedUnion('t', [messageRef, subjectRef, z.strictObject({ t: z.literal('link'), href: z.string().url() })]))
  .optional()
  .describe('The sources the message was written from, quoted or not: another message, a subject by its key, a link. A reference adds nobody to its audience. A subject key is `<kind>:<rest>[#<place>]` (`card:<session>`, `file:<session>/<repo>/<path>#L3-5`, `item.drafts:<floor>/<id>`, an extension\'s `<cap>.<kind>`); one that doesn\'t read, or a `message:` or `thread:` key naming no message or no thread, is refused (`invalid`, `not_found`) @since 2.193.')

const labelWord = z
  .string()
  .min(1)
  .max(32)
  .regex(/^\S(.*\S)?$/, 'A label is one line with no space at either end')
  .describe('The label: a word or a short expression, up to 32 characters on one line, matched as written.')

/** Text a person reads: blank after trimming is missing, refused with `blank` as its reason. */
const words = (blank: string) => z.string().regex(/\S/, blank)

const carried = {
  text: words('blank: write the words').describe('The words, as written: they never change. A mention in them, `@CALLSIGN`, `@user` or `@<worker key>` at the start of a word outside code and links, addresses that worker as `to` does, and one that names no worker, or several, refuses the write (since 2.117). Blank text, only whitespace, is refused (`invalid`) @since 2.189. An inline reference, a link `[label](tower:<subject key>)`, points the reader at a subject; its key is checked as a source\'s is @since 2.193.'),
  refs,
  to: z.array(id).optional().describe('Who it is addressed to: `@CALLSIGN` (the one worker on duty holding it, else the one worker that ever held it), `@user`, or a worker key. Each gets it in their pending.'),
  ack: z.array(messageNumber).optional().describe("Messages of the caller's own pending this one clears, published with it or not at all. One already cleared is no error; one that never reached the caller is."),
  x: z.record(z.string(), z.unknown()).optional().describe("Data by extension, `x.<cap>` written only by `<cap>`'s own code, on the shape the place it runs at declares as `message`: refused from anyone else (since 2.209)."),
}

/** Who a message reached, by worker: its name now, whether it is on duty and whether its session runs, so a sender sees mail to a worker that isn't running for what it is. */
const reachedParty = z.object({ w: z.string(), name: z.string(), onDuty: z.boolean(), live: z.boolean().describe('Its session runs. On duty and not live: it reads its mail once it is resumed. @since 2.109') })

const followTarget = id.describe('A thread by any message number of its root (`m412`, `412`, `thread:412`), `#<channel>`, an absolute path (its document), or a home key, a subject home among them: a key of an own kind of an extension that declares `threads` (since 2.206). Never an inbox: its mail reaches its owner already.')

const worktreeOnly = z.array(z.string()).optional().describe("Absolute paths in the sender's worktree with no main copy. Present only when there are files to preserve. @since 2.163")
const messageWritten = z.object({ t: z.literal('written'), n: messageNumber.describe("The fact's number in the messaging log: a message's id, `m<n>`.") })

const followWritten = messageWritten.extend({
  on: z.string().describe('The home or thread followed, by its key (`channel:3`, `thread:412`). @since 2.109'),
  name: z.string().describe('The same as a person names it: `#releases`, `thread m412`, `./kb/x.md`. @since 2.109'),
})

/** Messaging's verbs (decision `messaging-log`): each writes one fact, durable before it answers. @since 2.105 */
const MESSAGING_VERBS = {
  'messaging/channel': {
    input: z.strictObject({ name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase letters, digits and dashes').describe('Unique among channels now.'), about: z.string().describe('What the channel is for.') }).describe('Open a channel: a tower-wide place to discuss, `channel:<n>`. @since 2.105'),
    reply: messageWritten,
  },
  'messaging/describe': {
    input: z.strictObject({ channel: messageNumber.describe("The channel's number."), name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/), about: z.string() }).describe("Rename or redescribe a channel. @since 2.105"),
    reply: messageWritten,
  },
  'messaging/post': {
    input: z
      .strictObject({
        home: id.describe(
          'Where the thread opens: `#<channel>`, `@CALLSIGN` or `@user` (their inbox), a worker key, an absolute path (its document), or a home key (`channel:3`, `inbox:<key>`, `doc:…`, `path:…`, or a subject home, a key of an own kind of an extension that declares `threads`, since 2.206). The user naming a worker by callsign or key writes to it from their own inbox, `inbox:user`, the worker in `to` (since 2.110).',
        ),
        ...carried,
      })
      .describe("Open a thread with a message. It reaches the home's followers, an inbox's owner and each `to`, never its author. A worker or the user opening it at a channel, a document or a path follows its thread (since 2.110). @since 2.105"),
    reply: messageWritten.extend({
      reached: z.array(reachedParty),
      worktreeOnly,
      followed: z.string().optional().describe('The thread its author now follows (`thread:<n>`), when it opened at a channel or a document. @since 2.110'),
    }),
  },
  'messaging/reply': {
    input: z
      .strictObject({ re: messageNumber.describe('The message it answers; its author gets it.'), ...carried })
      .describe("Answer a message in its thread. Acks the reply names are published with it, or not at all. The user replying in a thread at a channel, a document or a path follows it (since 2.110). @since 2.105"),
    reply: messageWritten.extend({
      reached: z.array(reachedParty),
      worktreeOnly,
      followed: z.string().optional().describe('The thread the user now follows (`thread:<root>`), when they replied in one at a channel, a document or a path they didn\'t follow. @since 2.110'),
    }),
  },
  'messaging/ack': {
    input: z.strictObject({ ids: z.array(messageNumber).min(1) }).describe("Clear messages from the caller's own pending. @since 2.105"),
    reply: messageWritten,
  },
  'messaging/react': { input: z.strictObject({ m: messageNumber, emoji: z.string().min(1) }).describe("React to a message: a public symbol, which also clears it from the caller's own pending as an ack does, and from no one else's; taking it back clears nothing again. Since 2.123 a reaction clears, past ones included. @since 2.105"), reply: messageWritten },
  'messaging/unreact': { input: z.strictObject({ m: messageNumber, emoji: z.string().min(1) }).describe("Take the caller's reaction back. A message the reaction cleared from the caller's pending stays cleared. @since 2.105"), reply: messageWritten },
  'messaging/label': {
    input: z
      .strictObject({
        m: messageNumber,
        word: labelWord,
        ref: z
          .discriminatedUnion('t', [
            messageRef,
            subjectRef,
            z.strictObject({
              t: z.literal('link'),
              href: z
                .string()
                .url()
                .refine((href) => ['http:', 'https:', 'mailto:'].includes(new URL(href).protocol), 'A label links to a web or mail address: http, https or mailto'),
            }),
          ])
          .optional()
          .describe('What the label points at: a web or mail address, a message or a subject by its key. Messages draws the label as a link to it.'),
      })
      .describe(
        "Put a label on a message: a short word drawn on it, set by a worker, an extension or the user, pointing at a link, a message or a subject when `ref` names one. A word already on the message is replaced, its setter and ref with it. It reaches nobody, and clears the message from the caller's own pending as an ack does. @since 2.134",
      ),
    reply: messageWritten,
  },
  'messaging/unlabel': {
    input: z.strictObject({ m: messageNumber, word: labelWord }).describe('Take a label off a message, whoever set it. Refused (`inactive`) when the message has no such label. @since 2.134'),
    reply: messageWritten,
  },
  'messaging/set-cooldown': {
    input: z.strictObject({ seconds: z.int().nonnegative().nullable() }).describe("Set the calling worker's mail notice interval until assignment end. Null restores the tower default. @since 2.159"),
    reply: messageWritten,
  },
  'messaging/follow': {
    input: z.strictObject({ on: followTarget }).describe("Follow a home or a thread: every message there reaches the caller's worker until it unfollows or its assignment ends. Following again records the newer session. @since 2.106"),
    reply: followWritten,
  },
  'messaging/unfollow': { input: z.strictObject({ on: followTarget }).describe("Stop following a home or a thread the caller's worker follows. @since 2.106"), reply: followWritten },
  'messaging/retire': {
    input: z
      .strictObject({ worker: id.describe('`@CALLSIGN` (the one worker on duty holding it, else the one worker that ever held it) or a worker key.') })
      .describe(
        "End a worker's assignment by hand: its follows and cooldown override end, its pending mail stays. For follows a session left behind with no end the tower saw (a host stop, a lost session); an exit or a let-go ends them on its own. Refused while the worker's session is live. @since 2.106",
      ),
    reply: messageWritten.extend({ ends: z.array(z.string()).describe('The follows it ended.') }),
  },
}

export const VERBS = {
  ...MESSAGING_VERBS,
  spawn: {
    input: SPAWN_FIELDS
      .refine((s) => s.cwd === undefined || s.cut === undefined, { message: 'A spawn takes `cwd` or `cut`, not both', path: ['cut'] })
      .refine((s) => !s.hire || s.by !== undefined, { message: 'A hire names its hirer: `by`', path: ['by'] })
      .refine((s) => s.prompt === undefined || s.skill === undefined, { message: 'A spawn takes `prompt` or `skill`, not both', path: ['skill'] })
      .refine((s) => !s.startedFrom || s.prompt?.trim(), { message: '`startedFrom` says what the prompt came from: give `prompt`', path: ['startedFrom'] })
      .meta({ allOf: [{ not: { required: ['cwd', 'cut'] } }, { not: { required: ['prompt', 'skill'] } }, { dependentRequired: { startedFrom: ['prompt'] } }] })
      .describe(
        "Start a session in one of the project's directories or one of their worktrees (`cwd`, the hub when left out), or in a new worktree (`cut`); whatever else is left out is Claude's own default.",
      ),
    reply: spawned.extend({ cut: cutReply.optional() }),
  },
  'spawn/unsent': {
    input: z
      .strictObject({
        project: id.describe('The floor they were typed for.'),
        text: words('words: a blank prompt has nothing to keep'),
        startedFrom: startedFrom.optional().describe('The subject the form was opened on, when it was opened on one.'),
      })
      .describe(
        "Words typed for a new worker that never started, as its form closes: handed to every extension on the floor that offers to keep them (it answers `tower/spawn.unsent`), drafts among them. The reply's `x` says what each did; with none there, the words are kept nowhere. @since 2.85",
      ),
    reply: z.object({
      t: z.literal('unsent'),
      x: z.record(z.string(), z.union([answerFailed.describe("Why it couldn't keep them."), unsentKept])).describe('What each extension that answered did with them, by capability.'),
    }),
  },
  resume: {
    input: z
      .object({ id, conversation: id, prompt: z.string().optional().describe("Claude's first prompt in the new session, as it starts: a card's `carry-on` passes one.") })
      .describe(
        "Continue a conversation Claude saved in the session, as a new session. A worktree of it that is gone is restored first, under its name: its lost folders recut from their branch, its kept branch checked out again, or with nothing of it left (its work landed) cut afresh from origin's default; the new session is told which in its first prompt, before any `prompt` given, in one message (@since 1.140; its instructions before). Refused (`lost`), naming the fix, when none applies: the card's `unresumable` is `gone`. @since 1.139 restores",
      ),
    reply: spawned.extend({ restored: restoredReply.optional() }),
  },
  keys: {
    input: z
      .object({ id, data: z.string(), by: actor('named in the session\'s log as `tower.keys`, once per burst (again when another worker typed last, or after a minute).') })
      .describe('Keys reach a session in order, one request at a time, each chunk the terminal produced its own write. Ctrl+Z is dropped: a session has no shell to continue it.'),
    reply: ok,
  },
  submit: {
    input: z
      .object({ id, text: z.string(), by })
      .describe(
        "Type a prompt into the session's composer, after whatever it holds, and submit it, as the user would: queued while Claude works. Refused (`not_at_prompt`) while the worker asks the user something or waits on one of Claude's screens, where the text would answer it. @since 1.134 refused there. Answers once the runtime logs the prompt, taken into its conversation or its queue, or the command it runs (Claude's `/clear` logs no prompt), and `not_taken` when it logs neither within 10 s. @since 2.130",
      ),
    reply: ok,
  },
  'submit/at-prompt': {
    input: z
      .object({ id, text: z.string().min(1), by })
      .describe(
        "Type a prompt into the session's composer and submit it, only while the worker sits at its prompt (idle, done, failed or watching) with nothing in its composer: refused `not_at_prompt` or `composer_holds` otherwise, checked as the call arrives (a composer the log says may hold text is read off the worker's screen where its runtime draws one: drawn empty, the prompt is sent; holding text, `composer_holds` quotes it; not drawn, as under a menu, `composer_unseen`; @since 2.181), and `not_plain` for text opening with `/` or `!`, which Claude's composer runs as a command: run it in the worker's terminal. @since 1.136 for `not_plain`. If the worker moves while the text is typed (a turn starts, someone types), Enter is not pressed and it answers `moved`: the text waits unsent in the composer. @since 1.134. Answers once the runtime logs the prompt, and `not_taken` when it logs none within 10 s. @since 2.130",
      ),
    reply: ok,
  },
  'submit/after-clear': {
    input: z
      .object({ id, text: z.string().min(1), by })
      .describe(
        "`submit/at-prompt`, with a composer its screen draws holding text cleared first: a Delete and a Backspace for each character drawn, a round at a time, until the screen draws it empty, then the prompt typed. Both only edit text: it neither interrupts a turn nor arms the runtime's exit, as Ctrl+C does. Refused `composer_unseen` where the screen doesn't draw the composer, `composer_holds` on a runtime whose composer the tower doesn't read, while a pasted file is still being read, or when a round left the drawn text as it was or someone typed meanwhile, the rest of the text then left where it was. @since 2.181",
      ),
    reply: ok,
  },
  'submit/follow-up': {
    input: z
      .object({ id, text: z.string().min(1), by })
      .describe(
        "Type a prompt into the session's composer while the worker works, and submit it into its runtime's own queue (Claude Code, opencode: the turn's next step takes it in; `card.queued` lists it until then) or into its running turn at once (Codex). Only into a composer with nothing in it the tower didn't type, checked as `submit/at-prompt` checks it: `composer_holds` quotes text typed in its terminal, `composer_unseen` where the composer may hold text and isn't on its screen, `not_plain` for `/` or `!`. Enter is pressed only while the worker still takes a typed prompt and nobody else typed meanwhile, else `moved`, the text left unsent in the composer. Refused `not_at_prompt` while it asks something, waits on a screen or isn't running, and on a runtime that takes no prompt while it works. A worker at its prompt takes it as `submit/at-prompt` would: that closes the race where its turn ends between reading the card working and the call arriving. A typed prompt and a messaging notice both wait in the runtime's own queue, which orders them: Claude Code takes every typed prompt it holds before a notice, even one typed after the notice reached it, and the log records the order they entered. The tower holds and reorders neither. Answers once the runtime logs the prompt, and `not_taken` when it logs none within 10 s. @since 2.192",
      ),
    reply: ok,
  },
  interrupt: {
    input: z
      .object({ id, by: actor("named in the session's log as `tower.keys` before the first key.") })
      .describe(
        "Stop the worker's running turn, as its user would at its terminal: its runtime's interrupt keys pressed (Esc on Claude and Codex, Esc twice on opencode). Answers once the log shows the turn ended, the worker at its prompt. Refused `refused` when the tower can't read the worker's log to its end (its card reads broken), `not_working` while no turn runs, and while the worker asks something or waits on a screen, where the keys would answer it. `moved` when it left working for anything but its prompt (it asks something, or its process ended), `not_taken` when the turn didn't end within 10 s: something in its terminal holds the keyboard. @since 2.192",
      ),
    reply: ok,
  },
  'ask/answer': {
    input: z
      .object({
        id,
        call: z.string().min(1).describe("The tool call it asks about: the wait's `call` on the board."),
        answer: z
          .discriminatedUnion('t', [
            z.object({ t: z.literal('allow') }).describe('A permission, allowed once.'),
            z.object({ t: z.literal('deny'), reason: typedLine.optional() }).describe('A permission, denied, saying why where the runtime takes a reason.'),
            z
              .object({ t: z.literal('pick'), answers: z.array(z.object({ labels: z.array(z.string()), other: typedLine.optional() })).min(1) })
              .describe("A question tool's answers, one per question in the order asked: the options' labels as the call's input names them, and an answer of your own."),
            z.object({ t: z.literal('approve'), mode: z.enum(['auto', 'manual']) }).describe('A plan, approved: `auto` lets the worker edit without asking.'),
            z.object({ t: z.literal('revise'), feedback: typedLine }).describe('A plan, sent back with feedback.'),
          ])
          .describe('What to answer: what the ask takes (`ask` on the wait: a permission, a question or a plan).'),
        by: actor('named in the session\'s log as `tower.keys`, as the keys it types are.'),
      })
      .describe(
        "Answer what a worker asks, by keys into its dialog, as its user would at its terminal: each key is chosen by reading its screen again, and the key that sends the answer is pressed only once the screen shows the answer picked and the worker still waits on `call`. Refused, with what was typed undone (never by Esc, which answers): `moved` when it no longer waits on `call`, `not_shown` when its screen doesn't draw the dialog in full (widen its terminal), `no_option` when the dialog offers no option the answer names (the message says which it offers), `not_offered` for an answer its runtime can't give by keys (a reason with an opencode denial), `mismatch` when the screen doesn't come to show the answer, or when the permission dialog on screen isn't about the command the ask names (Codex's, @since 2.99) or the files its edits name (Codex's `apply_patch`: every one of the ask's `files`, in order, a relative one resolved against the worker's folder; refused too while another permission check is pending, @since 2.100). @since 2.63",
      ),
    reply: ok,
  },
  'ask/trust': {
    input: z.object({ id, by: actor('named in the session\'s log as `tower.keys`, as the keys it types are.') }).describe(
      "Answer Claude's trust screen for the worker's folder, trusting it, as its user would. In a git repository Claude trusts the whole repository by it, anything added later included, whose settings can run commands. Refused `moved` unless the worker is blocked on it, `not_shown` when its screen doesn't draw it in full, `no_option` when it offers neither option known to trust, `mismatch` when the screen doesn't come to show the folder trusted before Enter. Its default is to exit, so Enter alone never answers it. @since 2.63",
    ),
    reply: ok,
  },
  resize: { input: z.object({ id, ...size }).describe("Resize the session's PTY; whoever resizes it owns its size."), reply: ok },
  kill: { input: z.object({ id, by: actor("named in the session's log as `tower.kill` before it ends.") }).describe('End the session.'), reply: ok },
  'viewer/active': {
    input: z
      .object({ viewer: z.string().regex(VIEWER_ID, 'a viewer id: 8 to 64 letters, digits and dashes').describe('The viewer its board stream named, `GET /board?viewer=<id>`.') })
      .describe(
        "Say the user acted on this viewer (a page's tab): it becomes the board's `viewers.active` while its board stream stays open and no other viewer acts after it. Held in the tower's memory, never logged. A renderer calls it when it gains focus and as the user acts, at most every few seconds. @since 1.129",
      ),
    reply: ok,
  },
  'viewer/selected': {
    input: z
      .object({
        viewer: z.string().regex(VIEWER_ID, 'a viewer id: 8 to 64 letters, digits and dashes').describe('The viewer its board stream named, `GET /board?viewer=<id>`.'),
        id: id.nullable().describe('The session id of the worker the page has selected, null for none.'),
      })
      .describe(
        "Say which worker this viewer (a page's tab) has selected, or none: the board's `viewers.selected[<viewer>]` while its board stream stays open. Held in the tower's memory, never logged; a page says it again when the board doesn't carry it, as after a tower restart. `tower.select` does it for a page. @since 1.172",
      ),
    reply: ok,
  },
  'crew/move': {
    input: z
      .object({
        id: id.describe('The worker that moves, by its running session.'),
        to: id.describe('Its new lead, by session: a worker on the board that is neither it nor anyone under it.'),
        stays: z.literal(true).optional().describe('When the new lead is sent home, the worker moves up to the lead\'s own lead instead of going home with it.'),
        by: actor("named in the worker's log as `movedBy` on its crew edge."),
      })
      .describe(
        "Move a worker into another worker's crew: a new crew edge in its log (`tower.reports-to`), appended by the host, which `card.reportsTo` and `send-home` read from then on. The edge keeps the capability its last one named, `tower` when it had none. A `send-home` calls it first for a worker whose edge `stays`, under the worker sent home, when that worker has a running lead to take it. @since 2.187",
      ),
    reply: ok,
  },
  'marks/dismiss': {
    input: z
      .object({ keys: z.array(z.string().min(1)).min(1).describe("Keys of what waits on the user, as the board gives them: a wait's, a finished worker's, an ask's, a stranded worker's (`stranded:<id>`).") })
      .describe(
        "Put what waits on the user out of their way on every device: a fact in the tower's stream `tower.marks`, which the board's `dismissed` reads. A wait's key names that one wait, so the worker's next wait is heeded again; an ask stays out while it stands. A finished worker's key (`board.finished`) also marks the worker seen up to its turns (`marks/seen`), so its answer stays out once it goes home. Refused `not_found` for a key nothing on the board has now. @since 2.194",
      ),
    reply: ok,
  },
  'marks/seen': {
    input: z
      .object({
        session: id.describe('Any session the worker ran as.'),
        turns: z.int().min(0).describe("The worker's turns the user saw, as the board's card gave them (`card.turns`): no more than it ran."),
      })
      .describe(
        "Mark that the user saw a worker up to its turns, on every device: a fact in the tower's stream `tower.marks`, by the worker's first session, so it survives a resume. Its answers up to them are no longer finished (`board.finished`); its next answer is. A renderer calls it as the user opens the worker (`seenCall` of `/lib/cards.js`). A mark never moves back: one at or below the worker's writes nothing. Refused `not_found` for a session no worker ran as, `invalid` for more turns than it ran. @since 2.194",
      ),
    reply: ok,
  },
  'marks/snooze': {
    input: z
      .object({
        session: id.describe('Any session the worker ran as.'),
        until: z.int().min(0).optional().describe('When it wakes (epoch ms), a time to come; none snoozes it until it needs the user. A renderer turns a choice into a time in the viewer\'s own time zone (`snoozeUntil` of `/lib/cards.js`).'),
      })
      .describe(
        "Snooze a worker on every device: a fact in the tower's stream `tower.marks`, by the worker's first session, so it survives a resume, which the board's `snoozed` reads. Until `until`, or for good without one, its answers stay out of what waits on the user (lists, counts, rings, notifications); with `until`, so does what held it when it was snoozed, asked again as the snooze ends. A question, a screen, a failure or a stranding that begins after is heeded as ever. Nothing is written as it ends: the board is built after its time. A later snooze replaces it; `marks/wake` ends it. Refused `not_found` for a session no worker ran as, `invalid` for a time already past. @since 2.195",
      ),
    reply: ok,
  },
  'marks/wake': {
    input: z.object({ session: id.describe('Any session the worker ran as.') }).describe(
      "Wake a snoozed worker on every device: a fact in the tower's stream `tower.marks`, and the board's `snoozed` no longer holds it, so what it held back waits on the user again. Refused `not_found` for a session no worker ran as, or a worker not snoozed. @since 2.195",
    ),
    reply: ok,
  },
  'let-go': {
    input: z.object({ id }).describe("Take a stranded worker (stopped, killed or lost, waiting to be resumed) off duty: a fact in its log, appended by the host. Its conversation stays resumable from the floor's archive."),
    reply: ok,
  },
  fact: {
    input: z
      .discriminatedUnion('name', [
        z.object({
          name: z.literal('show'),
          value: z.object({
            kind: z.enum(['file', 'url', 'link']).describe('`file`: a real path, put beside the worker; `url`: a page put beside it; `link`: a URL the user is asked to open.'),
            target: z.string().min(1),
            title: z.string().optional(),
          }),
        }),
        z.object({ name: z.literal('keep'), value: z.object({ ...item, id: z.string().regex(ITEM_ID) }).describe('An item the worker kept: `collection/create` made it.') }),
        z.object({ name: z.literal('leave') }),
      ])
      .describe(
        "Log a fact about the caller's own session, as `tower.<name>` in its log, appended by the host: `show`, something put in front of the user beside it; `keep`, an item it kept; `leave`, it goes home once its turn ends. Refused unless the caller is a running worker.",
      ),
    reply: ok,
  },
  show: {
    input: z
      .object({
        id,
        kind: z.enum(['file', 'url']).describe('`file`: a real path, absolute; `url`: an http(s) page shown in place.'),
        target: z.string().min(1),
        title: z.string().optional(),
        by: actor("named in the fact as the one that placed it, so the user tells it from the worker's own output."),
      })
      .describe(
        "Put a file or a page in front of the user beside the running session `id`, as its own `tower show` does: logged in its log as `tower.show`, appended by the host, with `placedBy` saying who put it there. Refused for a session that isn't running, or a file that isn't there. @since 2.188",
      ),
    reply: ok,
  },
  'extension/restart': {
    input: z.object({ id }).describe(
      "Read the extension's folder again and restart it, with every extension that depends on it: its code is imported afresh, each module of its folder. Meanwhile calls to it answer `unavailable`.",
    ),
    reply: z.object({
      t: z.literal('restarted'),
      state: z.enum(['started', 'refused', 'failed', 'skipped', 'off', 'restarting']).describe('Its state once the restart ended: `GET /extensions` says why it is not `started`.'),
    }),
  },
  reap: { input: z.object({ id }).describe('End what the session left running.'), reply: ok },
  'reap/process': { input: z.object({ id, pid: z.int().positive() }).describe('End one process the session left running.'), reply: ok },
  open: { input: z.object({ dir: id }).describe("Open a project directory in a new window of the user's editor (the config's `editor.window`)."), reply: ok },
  reveal: {
    input: z.object({ path: absolute }).describe(
      "Show a file or folder the system names selected in a Finder window: anything inside a project's directories (their worktrees among them) or the system root, or a file a worker showed.",
    ),
    reply: ok,
  },
  edit: {
    input: z
      .object({ path: absolute, line: z.int().positive().optional().describe("The file's line to open at.") })
      .describe(
        "Open a file or folder the system names (as `reveal` takes them) in the user's editor: the config's `editor.open`, or `editor.goto` at `line`.",
      ),
    reply: ok,
  },
  upload: {
    input: z
      .object({
        name: z.string().describe("The file's name, as the browser had it: only its extension is kept."),
        data: z.base64().describe("The file's bytes, base64."),
      })
      .describe(
        "Copy a file the user handed a browser page (dropped or pasted) to the user's own folder in the machine's temp folder, named by its content, and answer its path: what a terminal pastes where a native one pastes a dropped file's own path. Claude takes a pasted image's path as the image. Files up to 20 MB (`UPLOAD_LIMIT`). @since 1.137",
      ),
    reply: z.object({ t: z.literal('uploaded'), path: z.string().describe('Where the copy is: the same bytes always land at the same path.') }),
  },
  'shell/spawn': { input: z.object({ project: id, cwd: id }).describe("Start a login shell in one of the project's directories."), reply: spawned },
  'shell/keys': { input: z.object({ id, data: z.string() }).describe('Keys reach a shell in order, one request at a time.'), reply: ok },
  'shell/resize': { input: z.object({ id, ...size }).describe("Resize the shell's PTY."), reply: ok },
  'shell/kill': { input: z.object({ id }).describe('End the shell.'), reply: ok },
  'job/start': {
    input: z
      .strictObject({
        argv: z.array(z.string()).min(1).describe('The command, its program first: a name on the job\'s PATH, or a path from `cwd`.'),
        cwd: absolute.describe('The folder it runs in: any folder that exists.'),
        env: z.record(z.string(), z.string()).optional().describe("Set over the jobs daemon's scrubbed environment, and never logged: where a secret goes. Nothing can answer a prompt, so this is also how to stop one (`GIT_TERMINAL_PROMPT=0`)."),
        label: z.string().describe('What the job is, in words, as renderers show it.'),
      })
      .describe(
        "Run a command to its end in the jobs daemon, outside the tower: it outlives a tower restart, ends with a jobs daemon restart, and takes no input. The caller owns it (`board.jobs[].owner`: the user, a worker's session, an extension's capability). Its start, a cancel and its end are facts in the jobs log, which every renderer and worker reads for as long as the log is kept: `argv` is kept there, `env` and the output never. Its screen streams at `GET /job/<id>/screen`. `not_found` when the program isn't there; `unavailable` while the jobs daemon doesn't run. @since 1.149",
      ),
    reply: z.object({ t: z.literal('started'), id: z.string() }),
  },
  'job/cancel': {
    input: z
      .object({ id })
      .describe("Stop a running job: SIGTERM to its process group, SIGKILL to what still runs in it 5 s later. Its `ended` follows. `refused` once it ended; `not_found` for a job the daemon doesn't hold. @since 1.149"),
    reply: ok,
  },
  'collection/create': {
    input: z
      .xor([z.object({ ...newItem, content: z.string().describe("The item's text, written as UTF-8.") }), z.object({ ...newItem, data: z.base64().describe("The item's bytes, base64, written as they are: a file that isn't text, such as an image. @since 2.104") })])
      .describe("A new file in one of the project's collections, named by the moment it was made (to the second, UTC) and by `name`. It holds `content` or `data`, never both."),
    reply: created,
  },
  'collection/write': {
    input: z
      .object({ ...item, id: z.string().regex(ITEM_ID), content: z.string(), modifiedAt })
      .describe(
        "Replace an item's content, if it is still at the version `modifiedAt`; refused once it has moved on. An item that no longer exists stays gone. An item an extension contributes (`from` on the board) is never written: its first write makes the store's own copy under its id, which shadows it from then on (@since 2.13).",
      ),
    reply: written,
  },
  'collection/restore': {
    input: z
      .object({ ...item, id: z.string().regex(ITEM_ID), content: z.string() })
      .describe("Put a deleted item back under its id, with the content it held: undoing a delete. Refused while an item holds the id."),
    reply: created,
  },
  'collection/delete': { input: z.object({ ...item, id: z.string().regex(ITEM_ID) }).describe("Delete an item. One an extension contributes is refused: it is its extension's; deleting a copy that shadows one shows the extension's again (@since 2.13)."), reply: ok },
  'config/add': {
    input: z
      .strictObject({
        key: configKey.describe('The key path to add, from the top: `["projects", "my-app"]`. Objects missing on the way are made; an array on the way is refused (`config/append` adds to one).'),
        value: configValue.describe('What the key holds, as JSON.'),
      })
      .describe(
        `Add a key the config doesn't hold yet, such as a floor at \`projects.<id>\`. Refused (\`exists\`) when the key is there: change it with \`config/set\`; (\`refused\`) when a key on its path holds no object. ${CONFIG_WRITE} @since 1.147`,
      ),
    reply: configReply('added'),
  },
  'config/append': {
    input: z
      .strictObject({
        key: configKey.describe('The key path of an array the config holds, from the top: `["projects", "my-app", "repos"]`.'),
        value: configValue.describe('What to push onto it, as JSON.'),
      })
      .describe(
        `Push a value onto an array the config holds, such as a floor's repo. A value the array already holds, deep-equal, answers \`unchanged\` and writes nothing, so a retry is harmless. Refused (\`not_found\`) when the key isn't there; (\`refused\`) when it holds no array. ${CONFIG_WRITE} @since 1.147`,
      ),
    reply: z.union([configReply('appended'), configReply('unchanged')]),
  },
  'config/set': {
    input: z
      .strictObject({
        key: configKey.describe('The key path of a value the config holds, from the top; an array\'s element by its index: `["projects", "my-app", "repos", "0"]`.'),
        value: configValue.describe('What the key holds instead, as JSON.'),
        was: configWas,
      })
      .describe(
        `Replace a value the config holds, such as \`renderers.page.layout\`, while it is still \`was\`. Refused (\`not_found\`) when the key isn't there: add it with \`config/add\`; (\`changed\`) when it no longer holds \`was\`. ${CONFIG_WRITE} @since 1.147`,
      ),
    reply: configReply('set'),
  },
  'config/remove': {
    input: z
      .strictObject({
        key: configKey.describe('The key path to remove, from the top; an array\'s element by its index, spliced out: `["projects", "my-app", "repos", "0"]`.'),
        was: configWas,
      })
      .describe(
        `Remove a key the config holds, or an element of an array, while it still holds \`was\`. Refused (\`not_found\`) when the key isn't there; (\`changed\`) when it no longer holds \`was\`. ${CONFIG_WRITE} @since 1.147`,
      ),
    reply: configReply('removed'),
  },
  'worktree/recut': {
    input: z.object(worktree).describe("Restore a lost worktree's folders from its branch, in every repo where they are gone; then resume its workers."),
    reply: ok,
  },
  'worktree/prune': {
    input: z.object(worktree).describe("Forget a lost worktree, and delete its branch where it is absorbed into its base."),
    reply: okKept,
  },
  'worktree/remove': {
    input: z
      .object(worktree)
      .describe(
        'Remove a worktree in every repo, and delete its branch where it is absorbed into its base or carried there as copies (`landing` shows what landing changed); refused when work would be lost.',
      ),
    reply: okKept,
  },
  'worktree/discard': {
    input: z
      .object({
        ...worktree,
        author: z.string().regex(AUTHOR).describe("Who discards, signing the note: the user's name (`board.user.name`), or a worker's callsign."),
        held: z
          .array(z.object({ dir: absolute, head: z.string().min(1), dirty: z.int().nonnegative() }))
          .describe("Each repo's worktree as the board showed it: its HEAD and its count of uncommitted files. Refused when any moved."),
      })
      .describe(
        "Throw away a worktree whose work never landed (`at-risk`), in every repo: first the floor's recovery record (reviews, when on) names each repo's branch and tip (uncommitted files committed on top, on no branch), recoverable with `git branch <name> <tip>` until git collects it, by the answers to `tower/discard.record`; then each worktree is removed with force and its branch deleted, and `tower/discard.done` is raised. Refused on a floor where nothing answers `tower/discard.record`, since nothing would record what is thrown away.",
      ),
    reply: z.object({
      t: z.literal('discarded'),
      tips: z.array(discardedTip).describe('What each repo held, now on no branch.'),
      kept: z.array(z.string()).optional().describe("Each branch kept instead of deleted, with why (`<branch> in <dir>: kept, …`)."),
      x: z.record(z.string(), discardRecorded).optional().describe("Each extension's answer to `tower/discard.record`, by capability."),
      done: z
        .record(z.string(), z.union([answerFailed.describe('Why its answer failed: the discard is done regardless.'), discardRecorded]))
        .optional()
        .describe("Each extension's answer to `tower/discard.done`, by capability, once the worktree is gone. @since 1.94"),
    }),
  },
  'branch/recut': {
    input: z.object({ project: id, name: z.string().min(1) }).describe(
      'Check a kept branch out again as a worktree in every repo, under the name it was cut under, so its workers resume; a repo that no longer has the branch gets it afresh from origin\'s default.',
    ),
    reply: ok,
  },
  'branch/delete': {
    input: z.object({ project: id, name: z.string().min(1) }).describe('Delete a kept branch in every repo where it is absorbed into its base, or carried there as copies.'),
    reply: okKept,
  },
  tidy: {
    input: z
      .object({
        project: id,
        plan: z
          .object({
            worktrees: z.array(z.string()),
            branches: z.array(z.string()),
            prune: z.array(
              z.discriminatedUnion('t', [
                z.object({ t: z.literal('reap'), id, pid: z.int().positive() }),
                z.object({ t: z.literal('kill'), id, since: z.int().nonnegative() }),
              ]),
            ),
            logs: z.array(z.object({ id, bytes: z.int().nonnegative() })),
            streams: z
              .array(z.object({ file: z.string().min(1), bytes: z.int().nonnegative() }))
              .default([])
              .describe("Stream month files, by path under the system root's `streams/`, or the jobs log's as `jobs/<month>` (@since 1.149)."),
            splits: z
              .array(z.object({ id, bytes: z.int().nonnegative() }))
              .default([])
              .describe('Archived logs to split in two, its facts part and its screen part, by session id (@since 2.194).'),
            screens: z
              .array(z.object({ id, bytes: z.int().nonnegative() }))
              .default([])
              .describe("Split archives whose screen part to trim to its last frame, by session id, its size on disk as listed (@since 2.194)."),
            x: z
              .record(z.string(), z.array(z.string()))
              .optional()
              .describe("The floor's tidy entries an extension contributes (`board.adds['floor:<project>'].tidy`), by key under its capability: each capability's answer to `tower/tidy.apply` applies them."),
          })
          .describe("The floor's `tidy` as the board listed it, and the extensions' tidy entries it lists in `board.adds`, or any part of them: refused when anything in it no longer qualifies."),
      })
      .describe(
        "Apply the project's Tidy as listed: remove its removable worktrees, delete its absorbed kept branches, end the processes left by sessions no longer running, kill the hired workers done with their purpose, their work landed (resumable), and archive the logs of workers ended more than the config's `retention.days` ago and the stream months closed that long, the system's and the project's, the extensions' streams and the jobs log among them: each gzipped in place as `<file>.gz`, read the same as before, a session's log split into its facts part and its screen part (`<id>.screen.gz`); and split in two the archives gzipped whole or split by another rule, each checked byte for byte before it is replaced; and trim the screen part of the split archives whose worker ended more than `retention.screenDays` ago to its last frame, kept as a viewer is sent it: facts, Brief and that last screen stay, an earlier moment can no longer be replayed, and it can't be undone. Then each extension applies its entries of `plan.x`, by its answer to the hook `tower/tidy.apply`.",
      ),
    reply: z.object({
      t: z.literal('tidied'),
      removed: z.array(z.string()),
      deleted: z.array(z.string()),
      reaped: z.array(z.int()),
      killed: z.array(z.string()),
      skipped: z.array(z.string()).describe('Branches kept instead of deleted, workers left alive (no longer idle when their turn came, or their kill failed) and stream months another floor\'s Tidy archived meanwhile, each with why.'),
      archived: z.array(z.string()).describe('The sessions whose logs were archived.'),
      streams: z.array(z.string()).describe('The stream month files archived, by path under `streams/`, or the jobs log\'s as `jobs/<month>`.'),
      split: z.array(z.string()).describe('The sessions whose archives were split in two (@since 2.194).'),
      trimmed: z.array(z.string()).describe('The sessions whose screen recordings were trimmed to their last frame (@since 2.194).'),
      x: z
        .record(z.string(), z.union([tidyApplied, z.object({ code: z.string(), message: z.string() }).describe('Why its answer failed: nothing of it was applied, as far as the tower knows.')]))
        .optional()
        .describe("Each capability's answer to `tower/tidy.apply` for its keys of `plan.x`."),
    }),
  },
}

/** How long a summary's free text runs at most: the latest thing a worker said, and its tool's line. */
export const SUMMARY_SAYS_CHARS = 160
export const SUMMARY_TOOL_CHARS = 80

const cardSummary = z
  .object({
    id,
    callsign: z.string(),
    status: z.string().describe("The card's `status`: any string, so a reader reads past one it doesn't know."),
    live: z.boolean().describe('Its PTY runs.'),
    waiting: z.boolean().describe('It waits on the user.'),
    runtime: z.string(),
    model: z.string().optional(),
    context: z.number().optional().describe("The card's `context`, as the board carries it."),
    costUsd: z.number().optional(),
    checkout: z.string().describe("Its worktree's name, or `main`."),
    tool: z.string().optional().describe(`The tool it runs or asks about, on one line of at most ${SUMMARY_TOOL_CHARS} characters.`),
    says: z.string().optional().describe(`The latest thing it told the user in the current turn, on one line of at most ${SUMMARY_SAYS_CHARS} characters.`),
  })
  .describe("One card of a floor's present, as `GET /board/summary` gives it.")

const floorSummary = z
  .object({
    id,
    name: z.string(),
    git: z.boolean().describe('Every dir of the floor reads as a git repo.'),
    main: z
      .object({ dirty: z.int(), ahead: z.int(), changed: z.int(), unread: z.int().describe('Main checkouts git could not read.') })
      .optional()
      .describe('Its main checkouts summed, once every dir was read (`floor.main`).'),
    defaultBase: z.string().optional(),
    worktrees: z.int(),
    branches: z.int().describe('Kept branches.'),
    archived: z.int().describe('Cards its archive holds, read at `GET /archive/<project>`.'),
    collections: z.record(z.string(), z.int()).describe("Each of its collections' item count, by collection id."),
    cards: z.array(cardSummary).describe('Its present, in board order.'),
  })
  .describe('One floor, as `GET /board/summary` gives it.')

/**
 * GET `/board/summary`: the board cut down to what says how the system stands, each string bounded, read once as JSON.
 * The counts and health are the whole tower's; `floors` is one floor when the query names it.
 */
export const BOARD_SUMMARY = z.object({
  v: z.string(),
  served: z.object({ id: z.string(), version: z.string().nullable() }).describe('The code the tower started on.'),
  hostUp: z.boolean(),
  hostOutdated: z.boolean(),
  termsUp: z.boolean(),
  jobsUp: z.boolean(),
  asks: z.int().describe("What extensions' folds ask of the user (`board.asks`)."),
  waiting: z.int().describe('The waits on the user (`board.waiting`).'),
  needs: z.int().describe("What needs the user, the count every renderer shows (`needsCount` of `/lib/cards.js`): the workers' screens, questions and failures, the extensions' asks, the workers stranded on duty, the messages pending for them, less what they dismissed. @since 2.194"),
  finished: z.int().describe('The workers whose answer nobody typed into since, less what the user dismissed (`waitsOnYouOf(board).finished`). @since 2.194'),
  floors: z.array(floorSummary),
})

export type BoardSummary = z.infer<typeof BOARD_SUMMARY>
export type FloorSummary = BoardSummary['floors'][number]
export type CardSummary = FloorSummary['cards'][number]

const timing = { at: z.number(), ms: z.number() }
const PERF = z.object({
  since: z.number(),
  until: z.number(),
  boards: z.array(z.object({
    ...timing,
    cause: z.enum(['change', 'clock', 'client', 'listener', 'direct']),
    bytes: z.number().nullable().describe('UTF-8 board message bytes, null for a direct build without serialization.'),
    cards: z.number(),
  })),
  folds: z.array(z.object({ ...timing, id: z.string(), source: z.enum(['board', 'archive']) })),
  requests: z.array(z.object({ ...timing, route: z.string() })),
  lag: z.array(z.object({ at: z.number(), count: z.number(), meanMs: z.number(), maxMs: z.number() })),
}).describe('Recent server timings, oldest first. Reading starts or extends observation for one minute. Times are epoch ms. @since 2.183')

/** Recent server timings from GET /perf. @since 2.183 */
export type ServerTimings = z.infer<typeof PERF>

const STREAM_OPENS = z.object({
  since: z.number().describe('When the tower started keeping them: it keeps them from its start, in memory only, and a restart forgets them.'),
  kept: z.int().describe('The most it keeps: once full, each open drops the oldest.'),
  opens: z.array(z.object({
    at: z.number().describe('When the stream opened.'),
    stream: z.enum(['board', 'changes']).describe('`GET /board` or `GET /board/changes`.'),
    viewer: z.string().nullable().describe("The stream's `viewer`, null when it named none: a page names a new one on every load, so one viewer's later opens are reconnects."),
    renderer: z.string().nullable().describe("The stream's `renderer`, null when it named none."),
    firstMs: z.number().nullable().describe('From the open to its first event sent, the whole board or a resumed stream\'s changes: the machine read and the debounce it waited for. Null until sent, and for a stream that closed first.'),
    firstBytes: z.int().nullable().describe("The first event's UTF-8 bytes before compression: on a resumed stream, every change it was sent first."),
    resumed: z.boolean().nullable().describe('Whether a `GET /board/changes` reopened with `since` was sent the changes since the board it held (true) or the whole board, which the tower no longer kept changes for (false). Null for a stream that named no board, and until its first event is sent. @since 2.200'),
    closed: z.discriminatedUnion('by', [
      z.object({ at: z.number(), by: z.enum(['client', 'tower']).describe('`client`: the other end of the connection closed it, the browser or a proxy in front of the tower (behind a proxy, a connection that died usually reads so, after the proxy\'s own timeout); `tower`: the tower ended the stream.') }),
      z.object({ at: z.number(), by: z.literal('error'), code: z.string().describe('The socket error, such as `ECONNRESET`, `EPIPE` or `ETIMEDOUT`: the connection to the tower died without its other end closing it.') }),
    ]).nullable().describe('Null while the stream is open.'),
  })),
}).describe('Every board stream opened since the tower started, oldest first, up to `kept`: when, by which viewer and renderer, what its first event cost and how it closed. Times are epoch ms. Nothing is saved to disk. @since 2.199')

/** The board streams opened since the tower started, from GET /perf/streams. @since 2.199 */
export type StreamOpens = z.infer<typeof STREAM_OPENS>

const use = {
  rss: z.number().describe('Resident memory in bytes, summed over the processes.'),
  cpu: z.number().describe("CPU in percent of one core, summed: 250 is two and a half cores. As `ps` gives it: on macOS a decaying average over about the last minute, on Linux and WSL each process's CPU time over its whole life."),
  procs: z.number(),
}
const MACHINE = z.object({
  memory: z.object({
    total: z.number(),
    used: z.number().describe("In use as the system counts it: on macOS wired, the compressor's and the apps' own pages, on Linux the total less what is available."),
    swap: z.number(),
    level: z.enum(['normal', 'warn', 'critical', 'unknown']).describe("The kernel's own level of memory pressure; `unknown` on Linux without pressure stall information."),
  }).describe('In bytes.'),
  volumes: z.array(z.object({
    dirs: z.array(z.string()).describe("The system root and each floor's dirs on the volume, the root first."),
    free: z.number().describe('Bytes free to the user.'),
    size: z.number(),
  })),
  owners: z.array(z.discriminatedUnion('t', [
    z.object({ t: z.literal('session'), session: z.string(), callsign: z.string().optional().describe("Absent for a session this tower doesn't hold: another system's, such as an old sandbox's."), ...use }),
    z.object({ t: z.enum(['jobs', 'shells', 'tower', 'rest']), ...use }),
  ])).describe("Heaviest in memory first. A session's own Claude, what it started, and what a tool started for it (its sandbox) are its; `jobs` the jobs daemon's jobs, `shells` the terms daemon's, `tower` the tower's own daemons, `rest` everything else on the machine. A page shared by several processes counts in each, and what the compressor holds in none: the sum ranks owners and is no measure of memory in use."),
  processes: z.number(),
  pressure: z.object({
    level: z.enum(['tight', 'severe']),
    why: z.enum(['memory', 'disk']),
    disk: z.object({ dir: z.string(), freeGb: z.number() }).optional(),
    since: z.number(),
    heaviest: z.array(z.object({ session: z.string(), mb: z.number() })),
  }).nullable().describe("`board.machine` as this read finds it, null while the machine has room. @since 2.198"),
}).describe("The machine now: its memory, the volumes of the system root and the floors' dirs, and every owner's memory and CPU. Read fresh on each request, and costs nothing while nobody reads it. @since 2.198")

/** The machine's memory, volumes and owners from GET /machine. @since 2.198 */
export type MachineRead = z.infer<typeof MACHINE>

/** The reads whose reply the API declares as a schema, served at `/schema` as the read's `reply`. */
export const READ_REPLIES = { perf: PERF, 'perf/streams': STREAM_OPENS, machine: MACHINE, 'board/summary': BOARD_SUMMARY }

const page = {
  before: z.coerce.number().int().positive().optional().describe('Only messages before this number, the latest of them.'),
  after: z.coerce.number().int().nonnegative().optional().describe('Only messages after this number, the earliest of them; the latest page when neither is given.'),
  limit: z.coerce.number().int().min(1).max(500).default(50).describe('At most this many.'),
}

const worker = id.optional().describe("Whose: `@CALLSIGN`, `@user` or a worker key; the caller's when left out.")

/** Messaging's reads (decision `messaging-log`). @since 2.105 */
const MESSAGING_QUERIES = {
  'messaging/pending': z.object({ worker }).describe('What a worker still has, oldest first, each message with why it reached them. @since 2.105'),
  'messaging/reach': z.strictObject({
    home: id.describe('A post home, or m<number> or thread:<number> to preview a reply to that message.'),
    to: id.max(12000).regex(/^[^,\s]+(?:,[^,\s]+)*$/).optional().describe('Comma-separated addressees without spaces.'),
    mentions: id.max(12000).regex(/^[A-Za-z0-9_-]+(?:,[A-Za-z0-9_-]+)*$/).optional().describe('Comma-separated words without @ from mentionsIn(text) in /lib/markdown.js. Omit for none.'),
  }).describe('Who would receive this message now, with reasons, resolved mentions and any unknown or ambiguous mentions. While unknown is nonempty the audience is provisional and sending is refused. Writes nothing. @since 2.173'),
  'messaging/activity': z.object({
    worker, with: id.optional(), thread: z.string().regex(/^m?[1-9]\d*$/).optional(),
    since: z.coerce.number().int().optional(), until: z.coerce.number().int().optional(), ...page,
  }).describe('Sent and received by worker (including cleared), or their direct conversation with another worker (with), or a thread by message number alone. Filter by epoch ms [since, until), page by message number. Each message includes reached parties, each with when it cleared the message (clearedAt, epoch ms, since 2.172), and threadSize (root and all replies). @since 2.165'),
  'messaging/sent': z.object({ worker, ...page }).describe('A worker\'s own messages, each with who it reached and who still has it. @since 2.105'),
  'messaging/participants': z
    .object({ name: z.string().min(1).describe('An absolute path, doc: or path: home, or doc-copy: key.') })
    .describe('A document’s home and participants with reasons, worktree holder first, then first showing, other showings and discussion authors. @since 2.171'),
  'messaging/documents': z
    .object({ names: z.string().min(1).max(12000).describe('Newline-separated doc: or path: homes, doc-copy: keys or absolute repo paths. Outside repos use explicit path: homes.') })
    .describe('Current copies and message counts for documents (including path: discussions since 2.171), keyed by the requested names. @since 2.161'),
  'messaging/subjects': z
    .object({
      keys: z.string().max(12000).optional().describe('Newline-separated subject keys, as a `tower:` link names them after its scheme.'),
      links: z.string().max(12000).optional().describe('Newline-separated URLs a drawn document links.'),
    })
    .describe("The subjects of anything drawn outside a message, a document a worker showed or a shelf keeps, as a message read gives its own: each key's subject as it is now, a kind nothing running knows left out, and each URL an extension's `links` claim, one per URL, named and badged by the extension's `views`, which learns from being called that someone reads them now. @since 2.197"),
  'messaging/refs': z
    .object({
      keys: z.string().min(1).max(12000).describe('Newline-separated keys: subject keys (`message:412`, `doc:<floor>/<repo>/<path>`, `lines:<session>/<repo>/<path>#3-5`, an extension\'s own `<cap>.<kind>:…`), a channel, inbox or path home, `m412`, `#channel`, or a URL an extension\'s `links` claims.'),
      limit: z.coerce.number().int().positive().default(50).describe('At most this many messages per key, newest first.'),
    })
    .describe("What points at each key, newest first: messages whose thread is homed on it (one per thread, its root), whose sources or inline `tower:` links name it, whose current labels point at it, or whose words mention it where a reader links the mention (`m412` naming a message, `#channel` naming a channel now, a document's path as a message read resolves it, a URL an extension's `links` claims), outside code. A worker's lines count under their file and the document's home, a copy under its document. Each row says how it points, its place and quote, its first line, and every key it points at, each one this read takes: depth is the caller's. Addressees, replies, bare callsigns, shas and loose words don't count. Read from the log when asked, never indexed. @since 2.206"),
  'messaging/locations': z
    .object({ ids: z.string().regex(/^[1-9]\d*(,[1-9]\d*)*$/).max(12000).describe('Comma-separated message numbers.') })
    .describe('The home and thread root of each message, omitting unknown numbers. @since 2.158'),
  'messaging/threads': z.object({
    q: z.string().optional().describe('Case-insensitive text anywhere in the thread. Digits also put the matching message’s thread first. Prefix the number with m for that thread alone.'),
    with: id.optional().describe('An author, explicit addressee or inbox owner anywhere in the thread, by @CALLSIGN, @user or worker key.'),
    home: id.optional().describe('Exact home by key, #channel, @inbox owner or absolute document path.'),
    limit: z.coerce.number().int().positive().default(50),
  }).describe('Threads matching all filters, latest message first, with total before limit. A reply number finds its thread. @since 2.170'),
  'messaging/thread/<m>': z.object(page).describe('The thread of a message, its root first, including document paths and counts (since 2.161) and the subjects each names (since 2.193), and who the message reached and who still has it. @since 2.105'),
  'messaging/history': z
    .object({ home: id.describe('`#<channel>`, `@CALLSIGN` or `@user` (the direct messages between the caller and them; the caller naming themself, their whole inbox), an absolute path, or a home key.'), ...page })
    .describe('Every message at a home, or between the caller and a worker, in order, including document paths and counts (since 2.161) and the subjects each names (since 2.193). @since 2.105'),
  'messaging/facts': z
    .object({
      after: z.coerce.number().int().nonnegative().default(0).describe('The cursor: facts after this number.'),
      limit: z.coerce.number().int().min(1).max(1000).default(500),
      home: z.string().optional().describe('Only messages, reactions and labels at homes starting with this.'),
    })
    .describe("The log's facts in order, a message's, a reaction's and a label's (since 2.134) with their thread's `root` and `home`, a message's with `reach`, each worker it reached and why (since 2.185). @since 2.105"),
  'messaging/channels': z.object({}).describe('Every channel, with its current name and description. @since 2.105'),
  'messaging/cooldown': z.object({}).describe('The mail cooldown in seconds and its source for the calling worker. @since 2.159'),
  'messaging/follows': z.object({ worker }).describe('What a worker follows, each with the session that followed it last. @since 2.106'),
  'messaging/followers': z.object({ on: followTarget }).describe('The workers following a home or a thread. @since 2.106'),
  'messaging/notice': z
    .object({})
    .describe(
      "The calling worker session's notice of waiting messages while its latest wake (`tower.wake`) is outstanding and it still has mail no notice covers: `notice`, its `through` (the worker's last pending message as read), `wake` (the wake's number in the session, to post back with `tower.noticed`, @since 2.111) and the tower's fixed text, which quotes no message; `{}` with none, and while the user's stop holds. The tower mod, the opencode plugin and the Codex wrapper read it. @since 2.108",
    ),
}

/** A launch read's query (`runtimes/<runtime>/launch`): the floor, and the spawn it reads the launch of. */
const launchQuery = z.object({
  project: id.describe('The floor whose new worker the text is for.'),
  hire: z.stringbool().default(false).describe("`true` to read it as a hire's (`tower hire`), as most workers are: a contributor may add to a hire's launch what it leaves out of the user's own spawn, such as roles' default role."),
  x: z
    .string()
    .default('{}')
    .transform((text, ctx) => {
      try {
        return JSON.parse(text) as unknown
      } catch {
        ctx.addIssue({ code: 'custom', message: 'x takes the spawn fields as JSON' })
        return z.NEVER
      }
    })
    .pipe(z.record(z.string(), z.record(z.string(), z.unknown())))
    .describe("The spawn's extension fields as JSON, by capability then field, as `spawn`'s `x` takes them (`{\"roles\":{\"role\":\"reviewer\"}}`), each parsed by its field's schema: a role's prompt is then its own part."),
})

/**
 * The reads that take a query, GET `/<read>?<query>`: each query parsed by its schema, served at `/schema` beside the
 * verbs. Times are epoch ms.
 */
export const QUERIES = {
  ...MESSAGING_QUERIES,
  'document/<project>/<repo>/<path>': z.object({
    checkout: z.string().min(1).optional().describe('After a main checkout miss, try only this checkout. @since 2.164'),
  }).describe('A document in the main checkout or a current worktree.'),
  'board/workers': z.object({}).describe("Each floor's crews and how to reach them. @since 2.183"),
  'board/workers/<id>': z.object({}).describe("One session's working context, or `not_found` when absent from the board. @since 2.183"),
  fields: z
    .object({ subject: z.string().min(1).optional().describe("Only this subject's fields, by its key: `tasks.task:floor:lab/T-12`.") })
    .describe(
      "Every field the board holds: each value a running extension publishes about a subject in a map its fold's x marks with `x-tower-fields`, with its capability, member, label, schema and, when its contributor recorded it, who wrote it and when (`Field` in `/lib/board.js`), as `fieldsOf` reads them on every surface. For a message, `message:<n>`, also its own blocks the read rules `checked`, by the shape their place declares (`messageFields`). @since 2.209",
    ),
  'board/summary': z
    .object({ project: id.optional().describe('Only this floor, `not_found` when the board has none of its id.') })
    .describe('The board as a summary: the health, and each floor with its counts and compact cards (@since 2.103).'),
  'changes/<id>': z
    .object({
      scope: z
        .union([z.enum(['all', 'uncommitted']), z.string().regex(/^[0-9a-f]{7,64}$/, 'a commit hash')])
        .default('all')
        .describe("`all`: everything since the branch's base; `uncommitted`: only what isn't committed (since `HEAD`); a commit of the repo's `commits`: that commit's own changes."),
    })
    .describe("What changed in each of the session's repos, as git reads it now, with the commits since each repo's base. Once its worktree is gone, its branch's commits in each repo that still holds the branch, nothing uncommitted (@since 2.78)."),
  stats: z
    .object({
      from: z.coerce.number().int().optional().describe("The window's start; the local day's start six days before `to` when left out."),
      to: z.coerce.number().int().optional().describe("The window's end, exclusive; now when left out."),
      bucket: z.enum(['hour', 'day']).default('day').describe('The series cut the window into local hours or days.'),
      project: id.optional().describe("Only this project's sessions."),
    })
    .describe("Stats over every session's log and what landed on each project's default branches: summaries, series, hours of the day and the weekly budget, per project and for all."),
  'extensions/preview': z
    .object({
      id: z.string().min(1).describe("The candidate's id, the key its config entry would take: its manifest's `id`. A bundled extension's id is refused, since the config reads no `path` for it."),
      path: z.string().min(1).describe('The absolute folder holding its `extension.json`, as `extensions.<id>.path` would name it.'),
      entry: z
        .string()
        .default('{}')
        .transform((text, ctx) => {
          try {
            return JSON.parse(text) as unknown
          } catch {
            ctx.addIssue({ code: 'custom', message: 'entry takes the rest of the config entry as JSON' })
            return z.NEVER
          }
        })
        .pipe(z.strictObject({ off: z.boolean().optional(), settings: z.record(z.string(), z.unknown()).optional(), guidance: z.looseObject({ brief: z.string().optional(), full: z.string().optional(), also: z.string().optional() }).optional() }))
        .describe("The rest of its config entry, as JSON: `off`, `settings`, `guidance`, each laid over the entry the id has now, as `config/set` of its `path` keeps them; `{\"settings\":{}}` clears its settings. Nothing changes them when left out."),
    })
    .describe(
      "What the config would make of one more extension, or of a new folder for one it has, resolved as the tower resolves the config and started nothing: the candidate's outcome (`accepted`, or `refused`, `skipped` or `off`) with the problems loading it would find, and each other extension whose outcome it would change. Reads every extension's folder as it is on disk now, and runs none of their code. @since 2.137",
    ),
  'extensions/preview/toggle': z
    .object({
      id: z.string().min(1).describe("An extension the tower found, bundled or the config's own, by id."),
      off: z.stringbool().describe('`true` for it turned off, `false` for it turned on: the value `extensions.<id>.off` would take.'),
    })
    .describe(
      "What turning one extension off or on would do, resolved as the tower resolves the config and started nothing: its outcome with `extensions.<id>.off` set to `off`, and each other extension whose outcome it would change, in the answer of `extensions/preview`. An extension that requires it stops (`refused`, or `skipped` further along), one that wants it stays accepted with an `unmet` note on `wants.<cap>`. Asking what the config already says changes nothing: `affected` is empty. An id the tower didn't find is refused (`invalid`). @since 2.%NEXT:tower%",
    ),
  'runtimes/claude/launch': launchQuery.describe(
    "The text a Claude worker spawned now on the floor would be launched with, each part with its size in UTF-8 bytes: the appended system prompt as Claude is given it, then by part the tower's brief and what each launch contributor of the floor's running extensions adds to it, what they add after the first prompt, and each skill's description, which Claude lists to the worker in every request. Read as a spawn in the floor's main checkout with no prompt, by the user or as a hire, with the spawn fields `x` gives: a worker in a worktree is also told its worktree. Each contributor's `launch` is called as for that spawn, and nothing is started or logged. @since 2.196",
  ),
  'runtimes/codex/launch': launchQuery.describe(
    "The text a Codex worker spawned now on the floor would be launched with, by part as `runtimes/claude/launch` gives it: `system` is its developer instructions, which Codex reads on every request, and end with the tower's list of the skills it is given (the `skills` part), each skill's entry with its description and file, as a `skill` part counted in `system` too. @since 2.198",
  ),
  'runtimes/opencode/launch': launchQuery.describe(
    "The text an opencode worker spawned now on the floor would be launched with, by part as `runtimes/claude/launch` gives it: `system` is what the tower plugin adds to the system prompt of every request, and each skill's description is listed by opencode itself. @since 2.198",
  ),
  landing: z
    .object({ project: id, branch: z.string().min(1).describe('A branch of a worktree or a kept branch, `carried` on the board.') })
    .describe(
      "What landing changed: in each of the project's repos holding the branch, each of its commits that landed as an edited copy, with the copy and `git range-diff` between them.",
    ),
}

export type Query = keyof typeof QUERIES

/** The mux's own requests (GET `/mux`): parsed like verbs, but they carry streams, not commands. */
export const TRANSPORT = {
  'mux/watch': { input: z.object({ mux: id, key: id, path: id }), reply: ok },
  'mux/unwatch': { input: z.object({ mux: id, key: id }), reply: ok },
}

/**
 * `invalid`: the request is malformed. `not_found`: no such verb, read, session, shell, collection or item. `refused`: the
 * system won't do it now (the daemon said no, the thing isn't in a state for it). `unavailable`: a daemon doesn't
 * answer, or this platform has no means to do it (a thumbnail off macOS), which no retry changes. Worktrees add `exists` (the name, path or branch is taken), `would_lose` (removing would lose uncommitted or
 * unpushed work), `lost` (the worktree's folder is gone: recut it), `offline` (origin couldn't be fetched) and
 * `worktree_failed` (git failed partway, and what was made is rolled back). `config`: the config can't be read, or holds a
 * value the tower can't take, until the user fixes it. `limited`: the config's limits refuse it now (a hire past the
 * floor's `hiring`), until something ends or the user raises them. `internal`: the tower failed where it didn't expect to (its log has
 * the stack). Renderers branch on the code; the message is for people.
 * `not_at_prompt`, `composer_holds`, `moved`: why a prompt was not submitted (`submit/at-prompt`, `submit/follow-up` @since 2.192). @since 1.134. `not_plain`: its text opens as a command. @since 1.136
 * `changed`: the config's value at the key is no longer the `was` the caller read (`config/set`, `config/remove`): read it again. @since 1.147
 * `not_shown`, `no_option`, `not_offered`, `mismatch`: why an ask was not answered (`ask/answer`, `ask/trust`). @since 2.63
 * `unsettled`: not yet, and the same call a moment later may succeed: the caller's session hasn't settled into a worker, or messaging is still opening. @since 2.105
 * `not_attached`: the runtime did not take an image pasted in the prompt, and the prompt was not sent (`submit`, `submit/at-prompt`). @since 2.102. The tower clears what it typed of it from a composer that held nothing before, and the message says what waits there when it can't. @since 2.104
 * `composer_unseen`: the log says the composer may hold text, and the screen doesn't draw it to check, as when a menu covers it (`submit/at-prompt`, `submit/after-clear`): look at the worker's terminal. @since 2.181
 * `not_taken`: the keys were typed and Enter pressed, but the runtime logged no prompt, nor a command it ran, within 10 s: something in its terminal holds the keyboard, such as Codex's file viewer (`submit`, `submit/at-prompt`). @since 2.130. Its interrupt keys were pressed, and its turn didn't end within 10 s (`interrupt`). @since 2.192
 * `not_working`: no turn of the worker's runs to interrupt, or it asks something, where the keys would answer it (`interrupt`). @since 2.192
 */
export const ERROR_CODES = ['invalid', 'not_found', 'refused', 'unavailable', 'exists', 'would_lose', 'lost', 'offline', 'worktree_failed', 'config', 'limited', 'internal', 'not_at_prompt', 'composer_holds', 'moved', 'not_plain', 'changed', 'not_shown', 'no_option', 'not_offered', 'mismatch', 'not_attached', 'unsettled', 'not_taken', 'composer_unseen', 'not_working'] as const
/** An error's shape, checked: its type is what the API answers, branch on `code`, show `message`. */
export const ApiError = z.object({ t: z.literal('error'), code: z.enum(ERROR_CODES), message: z.string() })

export type ErrorCode = (typeof ERROR_CODES)[number]
/** An error as the API answers it: branch on `code`, show `message`. */
export type ApiError = z.infer<typeof ApiError>

export const ERROR_STATUS: Record<ErrorCode, number> = {
  invalid: 400,
  not_found: 404,
  refused: 409,
  unavailable: 502,
  exists: 409,
  would_lose: 409,
  lost: 410,
  offline: 504,
  worktree_failed: 500,
  config: 500,
  limited: 409,
  internal: 500,
  not_at_prompt: 409,
  composer_holds: 409,
  moved: 409,
  not_plain: 409,
  changed: 409,
  not_shown: 409,
  no_option: 409,
  not_offered: 409,
  mismatch: 409,
  not_attached: 409,
  unsettled: 503,
  not_taken: 409,
  composer_unseen: 409,
  not_working: 409,
}

/** An error as the API answers it. */
export const apiError = (code: ErrorCode, message: string): ApiError => ({ t: 'error', code, message })

/** Whether a reply is an `ApiError`: what an extension's handler answers to refuse. */
export const isApiError = (reply: unknown): reply is ApiError => ApiError.safeParse(reply).success

/**
 * The headers the `tower` command claims its caller with: `tower-client: cli` on every request, and `tower-session`, its
 * `TOWER_SESSION_ID`, when a worker runs it. A request without them is the user's, over HTTP.
 */
export const CALLER_HEADERS = { client: 'tower-client', session: 'tower-session' } as const

/** The headers the `tower` command sends, run by the session `session` (its `TOWER_SESSION_ID`) or by the user. */
export const callerHeaders = (session: string | undefined): Record<string, string> => ({ [CALLER_HEADERS.client]: 'cli', ...(session && { [CALLER_HEADERS.session]: session }) })

/** A command of the API, by name. */
export type Verb = keyof typeof VERBS
/** Each command's input. */
export type Verbs = { [V in Verb]: z.input<(typeof VERBS)[V]['input']> }
/** Each command's reply. */
export type Replies = { [V in Verb]: z.infer<(typeof VERBS)[V]['reply']> }

/** A request as the board offers it: the verb and every field the board knows; the renderer adds the user's. */
export type Call<V extends Verb = Verb> = { [K in V]: [K, Partial<Verbs[K]>] }[V]

type Routes = typeof VERBS & typeof TRANSPORT
export type Route = keyof Routes
export type RouteInput = { [R in Route]: z.infer<Routes[R]['input']> }
export const ROUTES: Routes = { ...VERBS, ...TRANSPORT }

/**
 * The core's composites: each verb that does what other core verbs do, with the verbs it calls through the dispatch to
 * do it, its caller kept and itself in the caller's `within`, so what wraps one of them sees every act of it.
 */
export const COMPOSITES: Record<string, string[]> = {
  'tower/tidy': ['tower/worktree/remove', 'tower/branch/delete', 'tower/reap/process', 'tower/kill'],
}

/**
 * How a stage's answers make the verb's outcome (`FLOWS`, `src/shared/flows.ts`). `gate`: `{}` passes, a refusal
 * refuses the verb; `merge`: parts merged, a conflict refuses; `place`: one claim, or the core's own placement;
 * `report`: anything, named in the reply.
 */
export type Combine = 'gate' | 'merge' | 'place' | 'report'

/**
 * A point inside a core verb where extensions take part: what it is raised with, what each answer is, and how answers
 * combine. `required`: a failed answer, or none on the floor, refuses the verb; otherwise a failure is reported. `absent`:
 * what it means on a floor nobody answers on. `field`: the reply field its answers and failures are named in. `core`:
 * what the core answers there itself, first, so the hook is answered on every floor. `deadline`: the seconds each answer
 * is waited for, `HOOK_DEADLINE` when unset; an answer past it is a failed answer.
 */
export type CoreHook = { payload: z.ZodType; answer: z.ZodType; combine: Combine; required?: true; absent?: Words; field?: string; core?: string; deadline?: number; description: string; since: string }

/** The seconds a hook waits on each answer when it names no deadline of its own: every extension's hook among them. */
export const HOOK_DEADLINE = 30

/** What a gate answers: `{}` passes; a refusal refuses the verb with its code. */
const gated = z.union([
  z.object({ code: z.enum(['limited', 'refused']), message: z.string().min(1).describe('Why, for people: the refusal says it with whose gate refused.') }),
  z.object({}).strict(),
])

const hooks = {
  'spawn.gate': {
    payload: z.object({
      project: id,
      kind: z.enum(['spawn', 'resume', 'fork']).describe('A new worker, a resume carrying a conversation on, or a fork of one.'),
      runtime: z.enum(RUNTIMES),
      by: id.optional().describe('The session that asked for it, when a worker did.'),
      hire: z.boolean().describe('Whether it is a hire, weighed against the floor\'s `hiring` limits.'),
      exempt: z.array(z.object({ from: z.literal('hiring'), by: z.string() })).describe('What its launch contributors exempted it from.'),
      fields: z.record(z.string(), z.record(z.string(), z.unknown())).describe('Its spawn fields by capability, as parsed.'),
    }),
    answer: gated,
    combine: 'gate',
    absent: { label: 'No limits', hint: 'Nothing weighs a new worker before it starts.' },
    core: 'hiring limits, on hires',
    deadline: 10,
    description:
      "Raised by spawn, resume and fork once the launch contributors merged, before the crew edge, the cut and the host: the core answers first with the floor's hiring limits, then each answerer in fold order, and the first refusal refuses the verb. A failed answer (down, a throw, an `ApiError`, off the schema, none within 10 s) is a problem on its answerer, and the verb goes on.",
    since: '1.107',
  },
  'spawn.unsent': {
    payload: z.object({ project: id, text: z.string(), startedFrom: startedFrom.optional() }),
    answer: unsentKept,
    combine: 'report',
    field: 'x',
    deadline: 10,
    description:
      "Raised by spawn/unsent with the words of a new-worker form that closed without starting one, and the subject it was opened on: each answerer may keep them, and says where; `{}` keeps nothing. Every answerer is asked, so two that keep words both do. A failed answer is named in the reply's `x.<cap>`.",
    since: '2.85',
  },
  'tidy.apply': {
    payload: z.object({ project: id, keys: z.array(z.string()) }),
    answer: tidyApplied,
    combine: 'report',
    field: 'x',
    description: "Raised by tidy after the core's own parts, once per capability in its plan's `x`, to that capability's answerer alone, with its keys: a failed answer is reported in the reply's `x.<cap>`.",
    since: '1.85',
  },
  'discard.record': {
    payload: z.object({ project: id, name: worktreeName, author: z.string(), tips: z.array(recordedTip) }),
    answer: discardRecorded,
    combine: 'gate',
    required: true,
    absent: { label: 'Discards refused', hint: 'Nothing records what a discard would throw away.' },
    field: 'x',
    description: "Raised by worktree/discard once each repo's tip is read, before anything is removed, for the floor's recovery record: an answer that fails refuses the discard, as does no answer at all.",
    since: '1.85',
  },
  'discard.done': {
    payload: z.object({ project: id, name: worktreeName, author: z.string(), tips: z.array(recordedTip), kept: z.array(z.string()).describe('Each branch kept instead of deleted, with why.') }),
    answer: discardRecorded,
    combine: 'report',
    field: 'done',
    description: "Raised by worktree/discard once its worktrees are removed and its branches deleted: a failed answer is reported in the reply's `done.<cap>`.",
    since: '1.94',
  },
} satisfies Record<string, CoreHook>

export type HookName = keyof typeof hooks

/** What `tower/spawn.gate` is raised with. */
export type SpawnGate = z.infer<(typeof hooks)['spawn.gate']['payload']>

/** The core's hooks by name, each answered as `tower/<name>` by the extensions whose manifests list it in `answers`. */
export const HOOKS: Record<HookName, CoreHook> = hooks
