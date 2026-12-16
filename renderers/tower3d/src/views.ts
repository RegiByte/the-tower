import type { Subject } from '/lib/board.js'
import { declaredLayout, layoutOf, usableConfigLayout } from '/lib/layout.js'
import type { Board, Tower } from './api.ts'
import type { DeskRegion } from './desk-verbs.ts'
import { deskViews, limitsFoot, readerView, viewHosting } from './hosting.ts'
import type { Clock } from './clock.ts'
import type { Port } from './port.ts'
import { nowOf } from './now.ts'
import type { Toasts } from './toasts.ts'
import type { Assets } from './loads.ts'

/** What the views are started with. */
export type ViewsDeps = { tower: Tower; clock: Clock; port: Port; toasts: Toasts; assets: Assets }

export type Views = ReturnType<typeof startViews>

/**
 * The page's mounted views (the kit's): the desk's, the reader's and the HUD's, and the layout they are drawn by. A view that
 * changed or hands a subject to place tells the app through the port (`views/changed`, `display`).
 */
export function startViews(started: ViewsDeps) {
  const { port } = started
  const { toast } = started.toasts
  const { boardNow } = nowOf(port)

  /** What Tower 3D's `renderer.json` declares, as `GET /renderers` served it at start, once it loaded. */
  const declared = () => started.assets.got()?.declared ?? undefined

  /**
   * The layout Tower 3D draws by (decision `region-overflow`): its `renderer.json`'s over what started extensions give
   * their own regions, then the config's less the regions whose layout fails its check, then yours.
   */
  const layoutNow = (board: Board) => layoutOf(declaredLayout(board, declared()?.layout ?? {}), declared() ? usableConfigLayout(declared()!) : {}, port.state().layout)
  /** The desk's region as Tower 3D draws it now: what its `renderer.json` says it holds, and its entry in the layout. */
  const deskNow = (board: Board): DeskRegion => ({ holds: declared()?.regions?.find((r) => r.id === 'card.desk')?.holds ?? [], entry: layoutNow(board)['card.desk'] })

  const viewDeps = {
    tower: started.tower,
    now: started.clock.now,
    board: () => boardNow()!,
    layout: () => layoutNow(boardNow()!),
    declared: () => declared()!,
    toast: (message: string) => toast(message),
    display: (subject: Subject | string) => port.dispatch({ type: 'display', subject }),
    redraw: () => port.dispatch({ type: 'views/changed' }),
  }
  const hosting = viewHosting(viewDeps)
  /** The page's views the desk mounts. */
  const desk = deskViews(viewDeps, hosting)
  /** The page's thread view the reader mounts, on a checkout's thread where no worker's desk is. */
  const reader = readerView(viewDeps, hosting)
  /** What extensions draw at the end of the HUD's rate limits. */
  const foot = limitsFoot(viewDeps, hosting)

  return { desk, reader, foot, layoutNow, deskNow }
}
