/**
 * Where an export came from, for a reader who has never heard of the tower: the release that wrote it, who exported it,
 * when, and the repository to get the tower from. `release` and `url` are the checkout's own, so a fork names itself;
 * each is absent when the checkout doesn't say it, and so is `user` when the config names no one.
 */
export type Credit = { release?: string; user?: string; at: number; url?: string }

/** Where the tower comes from, as the checkout the extension runs from says it. */
export type Origin = Pick<Credit, 'release' | 'url'>

/**
 * A git remote as the address a browser opens: `git@host:owner/repo.git`, `ssh://git@host/owner/repo` and
 * `https://user:token@host/owner/repo.git` all give `https://host/owner/repo`. A remote with no web host behind it (a
 * local path, an ssh alias such as `github.com-work`, whose last label is no top-level domain) gives none.
 */
export const webUrlOf = (remote: string): string | undefined => {
  const scp = /^[\w.-]+@([\w.-]+):(?!\/)(.+)$/.exec(remote)
  const url = scp || !URL.canParse(remote) ? undefined : new URL(remote)
  if (!scp && !['https:', 'http:', 'ssh:', 'git:'].includes(url?.protocol ?? '')) return undefined
  const host = scp ? scp[1] : url!.hostname
  const path = (scp ? scp[2] : url!.pathname).replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.git$/, '')
  return /\.[a-z]{2,}$/i.test(host) && path ? `https://${host}/${path}` : undefined
}

/** When an export was made, as a reader in the sender's zone and locale says it: `Dec 18, 2026, 12:16 PM GMT-3`. */
const momentOf = (at: number, locale: string, zone: string) =>
  new Intl.DateTimeFormat(locale, { timeZone: zone, year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(at)

/** The parts of the line, each written by the format's own escaping: what it says, the moment, and the link. */
const partsOf = (c: Credit) => ({
  said: `Exported from the tower${c.release ? ' ' + c.release : ''}${c.user ? ' by ' + c.user : ''}`,
  link: c.url && { href: c.url, text: c.url.replace(/^https:\/\//, '') },
})

/** A link's text or a line's words, kept from opening markup in Markdown. */
const plain = (text: string) => text.replace(/[\\[\]<>`*_&]/g, '\\$&')

/** The line as a Markdown block. */
export const creditMarkdown = (c: Credit, locale: string, zone: string) => {
  const { said, link } = partsOf(c)
  return '*' + [plain(said), momentOf(c.at, locale, zone), ...(link ? [`[${plain(link.text)}](${link.href})`] : [])].join(' · ') + '*'
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** The line as an HTML paragraph: its link a plain one, which loads nothing until the reader follows it. */
export const creditHtml = (c: Credit, locale: string, zone: string) => {
  const { said, link } = partsOf(c)
  const moment = `<time datetime="${new Date(c.at).toISOString()}">${esc(momentOf(c.at, locale, zone))}</time>`
  return `<p class="credit">${[esc(said), moment, ...(link ? [`<a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${esc(link.text)}</a>`] : [])].join(' · ')}</p>`
}
