import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REF_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([^#\s]+?)\/?(?:#([^\s)]+))?$/;
const LINES_RE = /^L(\d+)(?:-L(\d+))?$/;

export function parseRef(text) {
  const m = text.match(REF_RE);
  return m && { text, alias: m[1], path: m[2], anchor: m[3] ?? null };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const LISP_RE = /\.(clj|cljs|cljc|bb|edn)$/;

// Lisp symbols may contain - ! ? * < > =, so a symbol ends at whitespace or a closing bracket.
// A symbol anchor is any (def… form, past metadata (^:private, ^{…}). A keyword anchor is a
// defmethod dispatch value, else a map key opening its line (EDN config).
function lispDefinitions(anchor) {
  const sym = escapeRe(anchor);
  const end = "(?=[\\s)\\]}]|$)";
  const form = { opens: FORM_LINE, column: indentOf };
  return anchor.startsWith(":")
    ? [{ re: new RegExp(`\\(defmethod\\s+\\S+\\s+${sym}${end}`), ...form }, { re: new RegExp(`^[\\s{\\[]*${sym}${end}`), opens: KEY_LINE, column: keyColumn }]
    : [{ re: new RegExp(`\\((?:[\\w.-]+/)?def[\\w-]*\\s+(?:\\^(?:\\{[^}]*\\}|\\S+)\\s+)*${sym}${end}`), ...form }];
}

const anyCase = (words) => words.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
const KEYWORDS = anyCase("def|class|function|const|let|var|type|interface|enum|struct|fn|func|defn|table|view|procedure");
const IF_NOT_EXISTS = ["if", "not", "exists"].map(anyCase).join("\\s+");
// Keywords match in any case (SQL); the name in its own case, unless flags say otherwise.
const definitionRe = (name, flags = "") => new RegExp(
  `(?:^|[^\\w])(?:${KEYWORDS})\\s+(?:${IF_NOT_EXISTS}\\s+)?["'\`]?${name}(?![\\w])`
  + `|^\\s*(?:export\\s+)?${name}\\s*(?::[^=]*)?=`, flags);
const ANY_DEFINITION = definitionRe("[\\w$]+");
const FORM_LINE = /^\s*\(/;
const KEY_LINE = /^[\s{[]*:\S/;
const COMMENT_LINE = /^\s*(?:#|\/\/|\/\*|\*|;|--)/;
const indentOf = (line) => line.match(/^\s*/)[0].length;
const keyColumn = (line) => line.match(/^[\s{[]*/)[0].length;

const SQL_RE = /\.sql$/i;

// An anchor's definition line (0-based), with what opens a sibling definition and the column it is compared at.
// A name matches in its own case, so ICON is `const ICON` and never `const icon`. In a SQL file, whose names are
// case-insensitive, it is found in its own case first and in any case only where it has no definition in its own.
function findDefinition(lines, anchor, file) {
  const candidates = LISP_RE.test(file)
    ? lispDefinitions(anchor)
    : (SQL_RE.test(file) ? ["", "i"] : [""]).map((flags) => ({ re: definitionRe(escapeRe(anchor), flags), opens: ANY_DEFINITION, column: indentOf }));
  for (const c of candidates) {
    const index = lines.findIndex((l) => c.re.test(l));
    if (index >= 0) return { index, opens: c.opens, column: c.column };
  }
  return null;
}

export function locateAnchor(lines, anchor, file) {
  const range = anchor.match(LINES_RE);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2] ?? range[1])];
    return a >= 1 && b >= a && b <= lines.length ? { from: a, to: range[2] ? b : null } : null;
  }
  const def = findDefinition(lines, anchor, file);
  return def && { from: def.index + 1, to: null };
}

const BRACKET = { "(": 1, "[": 1, "{": 1, ")": -1, "]": -1, "}": -1 };
const MULTILINE_QUOTE = /"""|'''|`/g;

// The lines an anchor's symbol spans (1-based, inclusive): the decorators right above its definition line, their
// arguments over several lines included, down to the line before the next definition at its column or less that is
// not a comment, or the file's last line.
// A deeper definition is nested in it and does not end it, nor does one met while the lines since its definition
// leave a bracket or a multi-line string open (a definition-like line in a string). A line-range anchor is its own region.
export function symbolRegion(lines, anchor, file) {
  const last = lines.at(-1) === "" ? lines.length - 1 : lines.length;
  const range = anchor.match(LINES_RE);
  if (range) {
    const loc = locateAnchor(lines, anchor, file);
    return loc && { from: loc.from, to: Math.min(loc.to ?? loc.from, last), last };
  }
  const def = findDefinition(lines, anchor, file);
  if (!def) return null;
  const at = def.column(lines[def.index]);
  const indent = indentOf(lines[def.index]);
  let from = def.index;
  for (let i = def.index - 1, depth = 0; i >= 0 && lines[i].trim(); i--) {
    for (const c of lines[i]) depth += BRACKET[c] ?? 0;
    const atIndent = indentOf(lines[i]) === indent;
    if (atIndent && /^\s*@/.test(lines[i]) && depth === 0) from = i;
    else if (atIndent && !/^\s*[)\]}]/.test(lines[i])) break;
  }
  const opensSibling = (l) => l.trim() && !COMMENT_LINE.test(l) && def.opens.test(l) && def.column(l) <= at;
  let depth = 0;
  const quotes = new Set();
  let to = def.index;
  for (;;) {
    const line = to === def.index ? lines[to].slice(at) : lines[to];
    for (const c of line) depth += BRACKET[c] ?? 0;
    for (const [q] of line.matchAll(MULTILINE_QUOTE)) if (!quotes.delete(q)) quotes.add(q);
    to++;
    if (to >= last || (depth <= 0 && !quotes.size && opensSibling(lines[to]))) break;
  }
  return { from: from + 1, to, last };
}

const run = (dir, args) => execFileSync("git", ["-C", dir, ...args], {
  encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"],
});

const githubName = (url) => url.trim().replace(/\.git$/, "").split(/[/:]/).slice(-2).join("/").toLowerCase();

// The other repos sit next to the main checkout of the repo holding kb/. A linked worktree lives elsewhere
// (often inside that checkout), so the main checkout is found as the parent of the git dir every worktree shares.
export function hostRepo(kbRoot) {
  const top = run(kbRoot, ["rev-parse", "--show-toplevel"]).trim();
  const commonDir = path.resolve(kbRoot, run(kbRoot, ["rev-parse", "--git-common-dir"]).trim());
  let github = null;
  try { github = githubName(run(top, ["remote", "get-url", "origin"])); } catch { /* a repo without origin hosts no alias */ }
  return { top, parent: path.dirname(path.dirname(commonDir)), github };
}

// The repo holding kb/ is read at HEAD, so a branch that changes code and its entities verifies as one unit;
// HEAD must contain its base, or a stale branch would be checked instead of the described code. The base is
// origin/<branch>, or the commit KB_BASE names. npm run check sets it to the merge-base of HEAD and origin/<branch>,
// which HEAD always contains, so the check never refuses a stale branch: tool:land rebases and checks again.
function locateRepo(spec, host) {
  const own = host.github === spec.github.toLowerCase();
  const dir = own ? host.top : path.join(host.parent, spec.github.split("/")[1]);
  return { own, dir, rev: own ? "HEAD" : `origin/${spec.branch}` };
}

// A single walk rules out paths unchanged since review. Include both sides of renames and
// every merge parent. For candidates, git log -- path still decides the exact history.
function lastChanges(git, rev, oldest) {
  const dates = new Map();
  const log = git("log", "--format=%x00%cs", "--name-only", "--no-renames", "-m", "-z", `--since=${oldest}`, rev);
  for (const entry of log.split("\0\0")) {
    const [date, ...files] = entry.replace(/^\0/, "").split("\0");
    for (let file of files) {
      file = file.replace(/^\n/, "");
      while (file) {
        if (date > (dates.get(file) ?? "")) dates.set(file, date);
        file = path.posix.dirname(file);
        if (file === ".") break;
      }
    }
  }
  return dates;
}

// cat-file frames blobs in bytes. Decode each only after slicing at its byte boundary.
function readLines(dir, rev, files) {
  const lines = new Map();
  if (!files.length) return lines;
  const data = execFileSync("git", ["-C", dir, "cat-file", "--batch=%(objectsize)"], {
    input: files.map((p) => `${rev}:${p}\n`).join(""), maxBuffer: 1 << 28,
  });
  let offset = 0;
  for (const p of files) {
    const start = data.indexOf(10, offset) + 1;
    const size = Number(data.toString("ascii", offset, start - 1));
    if (!Number.isInteger(size)) throw new Error(`Cannot read ${rev}:${p}`);
    lines.set(p, data.toString("utf8", start, start + size).split("\n"));
    offset = start + size + 1;
  }
  return lines;
}

function openRepo(alias, spec, host, kb) {
  const base = { alias, spec, checked: spec.checkout !== false };
  if (!base.checked) return base;
  const { own, dir, rev } = locateRepo(spec, host);
  const upstream = own && process.env.KB_BASE ? process.env.KB_BASE : `origin/${spec.branch}`;
  const git = (...args) => run(dir, args);
  if (!fs.existsSync(dir)) return { ...base, problem: `no checkout at ${dir}: clone ${spec.github} next to the main checkout of the repo that holds kb/` };
  try { git("rev-parse", "--verify", "--quiet", `${upstream}^{commit}`); }
  catch { return { ...base, problem: `${upstream} not found in ${dir}: run git -C ${dir} fetch origin ${spec.branch}` }; }
  if (own) {
    try { git("merge-base", "--is-ancestor", upstream, "HEAD"); }
    catch { return { ...base, problem: `HEAD of ${dir} does not contain ${upstream}, so verify would check an older tree than the kb describes: rebase on it (git rebase ${upstream}), or check out ${spec.branch} and pull, then verify` }; }
  }

  const fetchHeads = [git("rev-parse", "--git-path", "FETCH_HEAD"), path.join(git("rev-parse", "--git-common-dir").trim(), "FETCH_HEAD")]
    .map((p) => path.resolve(dir, p.trim())).filter((p) => fs.existsSync(p));
  const fetchedAt = fetchHeads.length ? new Date(Math.max(...fetchHeads.map((p) => fs.statSync(p).mtimeMs))) : null;
  const entries = new Map();
  for (const rec of git("ls-tree", "-r", "-t", "-z", rev).split("\0").filter(Boolean)) {
    const [info, p] = rec.split("\t");
    entries.set(p, info.split(" ")[1]);
  }
  const entities = [...kb.entities.values()];
  const oldest = entities.map((e) => e.reviewed).sort()[0];
  const refs = [...entities.flatMap((e) => [...e.metaRefs, ...e.refs]), ...kb.views.flatMap((v) => v.refs)];
  const files = refs.map(parseRef).filter((r) => r?.alias === alias && r.anchor && entries.get(r.path) === "blob");
  const content = readLines(dir, rev, [...new Set(files.map((r) => r.path))]);
  const changes = oldest ? lastChanges(git, rev, oldest) : new Map();
  return {
    ...base, own, dir, rev, upstream, git, fetchedAt,
    head: git("log", "-1", "--format=%h %cs", rev).trim(),
    branch: own ? git("rev-parse", "--abbrev-ref", "HEAD").trim() : spec.branch,
    kind: (p) => entries.get(p) ?? null,
    lines: (p) => {
      if (!content.has(p)) throw new Error(`Missing anchored blob ${alias}/${p} at ${rev}: include its ref in the openRepo batch`);
      return content.get(p);
    },
    commitsAfter: (p, day) => (changes.get(p) ?? "") <= day ? [] : git("log", "--format=%h%x09%cs%x09%s", `--since=${day}`, rev, "--", p)
      .split("\n").filter(Boolean).map((l) => l.split("\t"))
      .filter(([, date]) => date > day)
      .map(([hash, date, subject]) => ({ hash, date, subject })),
    commitsTouching: (p) => new Set(git("log", "--format=%h", rev, "--", p).split("\n").filter(Boolean)),
    // A commit whose diff of p ends by deleting the old file's last lines (git log -L can't see them go).
    deletesAtEnd: (p, hash) => {
      const kept = git("show", `${hash}:${p}`).split("\n");
      const length = kept.at(-1) === "" ? kept.length - 1 : kept.length;
      return git("diff", "-U0", "--no-color", "--no-ext-diff", `${hash}^`, hash, "--", p).split("\n")
        .map((l) => l.match(/^@@ -\d+(?:,\d+)? \+(\d+),0 @@/)).some((m) => m && Number(m[1]) === length);
    },
    commitsInRange: (p, r, day) => git("log", "--format=%H", "-s", `--since=${day}`, "-L", `${r.from},${r.to}:${p}`, rev)
      .split("\n").filter(Boolean),
  };
}

const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");
export const githubUrl = (spec, kind, p, loc) =>
  `https://github.com/${spec.github}/${kind === "tree" ? "tree" : "blob"}/${spec.branch}/${encodePath(p)}`
  + (loc ? `#L${loc.from}${loc.to ? `-L${loc.to}` : ""}` : "");
export const commitUrl = (spec, hash) => `https://github.com/${spec.github}/commit/${hash}`;

function resolveRef(ref, repo) {
  if (!repo.checked) {
    const range = ref.anchor?.match(LINES_RE);
    const loc = range ? { from: Number(range[1]), to: range[2] ? Number(range[2]) : null } : null;
    return { url: githubUrl(repo.spec, "blob", ref.path, loc), checked: false };
  }
  const kind = repo.kind(ref.path);
  if (!kind) {
    const fix = repo.own ? `; verify reads committed HEAD, so a file you haven't committed yet is not there: commit first (a work-in-progress commit is fine)` : "";
    return { problem: `${ref.text}: ${ref.path} does not exist on ${repo.rev}${fix}` };
  }
  if (kind === "tree") {
    return ref.anchor
      ? { problem: `${ref.text}: a directory cannot have an anchor` }
      : { url: githubUrl(repo.spec, "tree", ref.path), checked: true };
  }
  if (!ref.anchor) return { url: githubUrl(repo.spec, "blob", ref.path), checked: true };
  const loc = locateAnchor(repo.lines(ref.path), ref.anchor, ref.path);
  return loc
    ? { url: githubUrl(repo.spec, "blob", ref.path, loc), checked: true }
    : { problem: `${ref.text}: anchor "${ref.anchor}" not found in ${ref.path} on ${repo.rev}` };
}

// A suspect warning keeps its ref, the anchors the entity reads it at (null for the whole file) and its commits,
// so a report can narrow it to some of them (suspectsSince) and rank it (rankSuspects). `scope` says what the commits
// changed: `file` a ref read whole, or one whose lines can't be told; `symbol` the lines of the anchors in `changed`;
// `elsewhere` only lines outside every anchor. Unranked, it is `file`.
export function suspectWarning(where, { reviewed, ref, anchors, commits, scope = "file", changed = [], note = "" }) {
  const list = commits.slice(0, 5).map((c) => `      ${c.hash} ${c.date} ${c.subject}`).join("\n");
  const more = commits.length > 5 ? `\n      … ${commits.length - 5} more` : "";
  const named = (as) => as.map((a) => `#${a}`).join(", ");
  const what = scope === "symbol" ? `${ref} (${named(changed)}) changed`
    : scope === "elsewhere" ? `${ref} changed outside ${anchors.length > 4 ? `its ${anchors.length} anchors` : named(anchors)}`
    : `${ref} changed`;
  const msg = `suspect: ${what} after reviewed ${reviewed} (${commits.length} commit${commits.length > 1 ? "s" : ""})${note}\n${list}${more}`;
  return { level: "warn", where, msg, suspect: { reviewed, ref, anchors, commits, scope, changed, note } };
}

// The diagnostics with each suspect narrowed to the commits in `hashes` (full hashes), and dropped when none is:
// what a branch's own commits made suspect. Every other diagnostic stays.
export function suspectsSince(diagnostics, hashes) {
  return diagnostics.flatMap((d) => {
    if (!d.suspect) return [d];
    const commits = d.suspect.commits.filter((c) => hashes.some((h) => h.startsWith(c.hash)));
    return commits.length ? [suspectWarning(d.where, { ...d.suspect, commits })] : [];
  });
}

// A git log -L range misses a pure deletion at its edges, so each region is read one line wider on both sides. A region
// on the file's last line can't be: it is read to that line, and a commit deleting the file's last lines counts too.
// A region on the file's first line can't be either, and is judged by the whole file.
const reading = (r) => (r.from > 1 ? { from: r.from - 1, to: Math.min(r.to + 1, r.last), atEnd: r.to === r.last } : null);

// Whether a commit changed the lines an anchor reads (git log -L follows them back through shifts), or null when its
// region can't be told. One git log -L per region: given several, git can abort on an assertion in line-log.c.
function changesAnchor(repo, file, anchor, reviewed) {
  const region = symbolRegion(repo.lines(file), anchor, file);
  const read = region && reading(region);
  if (!read) return null;
  const touched = repo.commitsInRange(file, read, reviewed);
  return (hash) => touched.some((h) => h.startsWith(hash)) || (read.atEnd && repo.deletesAtEnd(file, hash));
}

// The diagnostics with each suspect ranked by what its commits changed, so the ones that changed what an entity reads
// come first. Nothing is dropped: a change beside an anchor (a helper it calls, a new function next to it) can still
// make the entity's claims false. Only a ref read at line ranges alone keeps just the commits inside them: the
// author named those lines.
export function rankSuspects(diagnostics, repos) {
  return diagnostics.flatMap((d) => {
    if (!d.suspect || d.suspect.anchors.includes(null)) return [d];
    const { alias, path: file } = parseRef(d.suspect.ref);
    const repo = repos.get(alias);
    let reads;
    try {
      reads = d.suspect.anchors.map((anchor) => ({ anchor, changes: changesAnchor(repo, file, anchor, d.suspect.reviewed) }));
    } catch (err) {
      const note = `\n      (judged by the whole file: git failed: ${String(err.stderr || err.message).trim().split("\n")[0]})`;
      return [suspectWarning(d.where, { ...d.suspect, note })];
    }
    if (reads.some((r) => !r.changes)) return [d];
    const changedBy = (c) => reads.filter((r) => r.changes(c.hash)).map((r) => r.anchor);
    const linesOnly = d.suspect.anchors.every((a) => LINES_RE.test(a));
    const commits = linesOnly ? d.suspect.commits.filter((c) => changedBy(c).length) : d.suspect.commits;
    if (!commits.length) return [];
    const changed = d.suspect.anchors.filter((a) => commits.some((c) => changedBy(c).includes(a)));
    return [suspectWarning(d.where, { ...d.suspect, commits, scope: changed.length ? "symbol" : "elsewhere", changed })];
  });
}

export function collectEvidence(kb) {
  const diagnostics = [];
  const error = (where, msg) => diagnostics.push({ level: "error", where, msg });
  const warn = (where, msg) => diagnostics.push({ level: "warn", where, msg });

  let host;
  try { host = hostRepo(kb.root); }
  catch { error("kb/", "kb/ must live inside a git repository; checkouts are found next to it"); }
  const repos = new Map(Object.entries(kb.config.repos).map(([a, s]) => [a, host
    ? openRepo(a, s, host, kb)
    : { alias: a, spec: s, checked: s.checkout !== false, problem: "no checkouts directory" }]));
  for (const r of repos.values()) if (r.problem) error(`repo ${r.alias}`, r.problem);

  const urls = new Map();
  const resolve = (text, where) => {
    const ref = parseRef(text);
    if (!ref) { error(where, `malformed ref "${text}" (expected alias/path#anchor)`); return null; }
    const repo = repos.get(ref.alias);
    if (!repo) { error(where, `ref "${text}": unknown repo alias "${ref.alias}"`); return null; }
    if (repo.problem) return null;
    const r = resolveRef(ref, repo);
    if (r.problem) { error(where, r.problem); return null; }
    urls.set(text, r.url);
    return { ...ref, ...r };
  };

  const byEntity = new Map();
  for (const e of kb.entities.values()) {
    const refs = [...new Set([...e.metaRefs, ...e.refs])].map((t) => resolve(t, e.file)).filter(Boolean);
    const paths = new Map(refs.filter((r) => r.checked).map((r) => [`${r.alias}/${r.path}`, r]));
    const anchorsOf = (key) => [...new Set(refs.filter((r) => r.checked && `${r.alias}/${r.path}` === key).map((r) => r.anchor))];
    let reviewedWith;
    const suspect = [...paths.values()].flatMap((r) => {
      const repo = repos.get(r.alias);
      const candidates = repo.commitsAfter(r.path, e.reviewed);
      if (!candidates.length) return [];
      if (repo.own) reviewedWith ??= repo.commitsTouching(path.relative(host.top, path.join(kb.root, e.file)));
      const commits = candidates
        .filter((c) => !repo.own || !reviewedWith.has(c.hash))
        .map((c) => ({ ...c, url: commitUrl(repo.spec, c.hash) }));
      const ref = `${r.alias}/${r.path}`;
      return commits.length ? [{ reviewed: e.reviewed, ref, anchors: anchorsOf(ref), commits }] : [];
    });
    for (const s of suspect) diagnostics.push(suspectWarning(e.file, s));
    if (kb.typeById.get(e.type).evidence && e.metaRefs.length + e.refs.length === 0) {
      warn(e.file, `unanchored: a ${e.type} should have at least one ref`);
    }
    byEntity.set(e.id, { refs: [...new Set(e.metaRefs)].map((t) => refs.find((r) => r.text === t)).filter(Boolean), suspect });
  }
  for (const v of kb.views) for (const t of v.refs) resolve(t, v.file);

  return { byEntity, urls, repos, diagnostics };
}
