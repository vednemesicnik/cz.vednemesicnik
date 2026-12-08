import { fileURLToPath } from 'node:url'
import { staticFiles } from 'remix/middleware/static'
import type { Middleware } from 'remix/router'

/*
 * The magazine's favicons, one copy for every app (`@vednemesicnik/ui/favicon/`), found from this
 * package's own folder as the asset server finds the design system. The folder holds nothing
 * else, because everything in it is served.
 */
const FAVICON_DIR = fileURLToPath(new URL('../../ui/favicon', import.meta.url))

/**
 * Serves `/favicon.svg` and `/favicon.ico` at the app's root, where a browser asks for them
 * without being told, above everything that will read a session.
 */
export function serveFavicons(): Middleware {
  return staticFiles(FAVICON_DIR, { index: false })
}
