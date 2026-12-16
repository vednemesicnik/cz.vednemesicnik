import { fileURLToPath } from 'node:url'
import { staticFiles } from 'remix/middleware/static'
import type { Middleware } from 'remix/router'

/*
 * The app's `static/` folder, whichever directory the process was started in. It is for the
 * manual, and the filter below serves only `manual/` from it.
 */
const STATIC_DIR = fileURLToPath(new URL('../../static', import.meta.url))

/**
 * Serves the manual for the editors-in-chief and the proofreaders at `/manual`, a plain page
 * with its screenshots, to anybody and above everything that reads a session, so it sets no
 * cookie. The page names its images by absolute paths, since `/manual` without the slash is
 * answered with the same `index.html`.
 *
 * @param root The folder whose `manual/` is served, the app's `static/` unless a test names another.
 */
export function serveManual(root: string = STATIC_DIR): Middleware {
  return staticFiles(root, {
    cacheControl: 'public, max-age=3600',
    filter: (path) => path === 'manual' || path.startsWith('manual/'),
  })
}
