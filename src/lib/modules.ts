/**
 * The library's `/lib/modules.js`: a page's tags and module scripts read, and its module scripts bundled as one graph
 * from files the caller reaches through its own `place` and `read`. Server code: it runs esbuild. @since 2.98
 */
export {
  bare,
  bundleGraph,
  entity,
  importsOf,
  inert,
  isModule,
  mapped,
  moduleEntries,
  ownMeta,
  scriptSafe,
  tagsOf,
} from '../page-modules.ts'
export type {
  Body,
  Left,
  ModuleEntry,
  ModuleGraph,
  ModuleSource,
  ModulePlace,
  Tag,
  Unresolved,
} from '../page-modules.ts'
