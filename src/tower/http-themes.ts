import type http from 'node:http'
import { declaredOf, pickedThemeUrls, themeFile, themesOf, themesPicking, themeSheet, themeUrls, type Themes } from '../renderers.ts'
import { esc } from '../shared/format.ts'
import { inside } from '../inside.ts'
import { type Config, type Renderer } from '../shared/model.ts'
import { offeredThemes } from '../bridge/extensions.ts'
import type { ExtensionsResource } from './extensions.ts'
import { revalidated, serveFile, fail, type WithConfig } from './http-replies.ts'

type Deps = {
  extensions: ExtensionsResource
  withConfig: WithConfig
}

export const httpThemes = ({ extensions, withConfig }: Deps) => {
  /** Each renderer's themes as the config and the accepted extensions give them now. */
  const themesNow = (config: Config): Themes => themesOf(config, offeredThemes(extensions.accepted()))

  /** The theme a query picks in place of the config's: `?theme=<id>`, `?theme=` for the renderer's own look; absent, none. */
  const pickOf = (search: string): { theme: string | null } | undefined => {
    const query = new URLSearchParams(search)
    return query.has('theme') ? { theme: query.get('theme') || null } : undefined
  }

  /** Why a renderer's themes can't pick `theme`: no accepted extension offers it there. */
  const notOffered = (res: http.ServerResponse, name: string, theme: string) =>
    fail(res, 'not_found', `No extension the tower accepted offers the theme "${theme}" to the renderer "${name}": board.offeredThemes lists those it offers`)

  /**
   * `/renderers/<name>/themes.css`: the stylesheet importing the renderer's themes, empty when it has none; with
   * `?theme=`, the themes picking that one in place of the config's (`themesPicking`), each imported with the same query.
   */
  const themesCss = (req: http.IncomingMessage, res: http.ServerResponse, name: string, search: string) =>
    withConfig(res, (config) => {
      const pick = pickOf(search)
      if (!pick) return revalidated(req, res, 'text/css', themeSheet(themeUrls(themesNow(config))[name] ?? []))
      const files = themesPicking(config, offeredThemes(extensions.accepted()), name, pick.theme)
      if (!files) return notOffered(res, name, String(pick.theme))
      return revalidated(req, res, 'text/css', themeSheet(pickedThemeUrls(name, files, pick.theme)))
    })

  /**
   * Theme `n` of a renderer: its stylesheet alone, of the list `?theme=` picks when it names one. Only the renderer's
   * pages and the frames they draw load it, at the tower's origin, so it carries no CORS header.
   */
  const themeServed = (res: http.ServerResponse, name: string, n: number, file: string, search: string) =>
    withConfig(res, (config) => {
      const pick = pickOf(search)
      const files = pick ? themesPicking(config, offeredThemes(extensions.accepted()), name, pick.theme) : themesNow(config)[name]
      if (pick && !files) return notOffered(res, name, String(pick.theme))
      const theme = themeFile({ [name]: files ?? [] }, name, n, file)
      const offered = Object.values(offeredThemes(extensions.accepted())).flat().find((t) => t.file === theme)
      const full = theme && offered ? inside(offered.dir, theme) : theme
      return full ? serveFile(res, full, {}) : fail(res, 'not_found', `The renderer "${name}" has no theme ${n} that serves "${file}"`)
    })

  /**
   * `html` linking the stylesheet that imports a renderer's themes, naming their URLs: at the end of its head, or of
   * the document when it writes no `</head>`, after `/design.css` either way, which declares the layers first.
   */
  const withThemes = (html: string, renderer: string, themes: string[]) => {
    const link = `<link rel="stylesheet" href="/renderers/${encodeURIComponent(renderer)}/themes.css" data-tower-themes="${esc(themes.join(' '))}">\n`
    return html.includes('</head>') ? html.replace('</head>', `${link}</head>`) : html + link
  }

  /**
   * `html` naming the renderer whose themes its page draws in, when it draws in another's (`themesOf`), as
   * `data-tower-themes-of` on its root, read by `/tower.js` as it loads: on its `<html>` tag, or on one put after
   * its doctype when it writes none, whose attributes the parser gives the root.
   */
  const withThemesOf = (html: string, renderer: Renderer) => {
    const of = declaredOf(renderer)?.themesOf
    if (!of) return html
    const attribute = ` data-tower-themes-of="${esc(of)}"`
    return /<html\b/i.test(html) ? html.replace(/<html\b/i, (tag) => tag + attribute) : html.replace(/^(\s*<!doctype[^>]*>)?/i, (doctype) => `${doctype}<html${attribute}>`)
  }

  return { themesNow, themesCss, themeServed, withThemes, withThemesOf }
}
