import { fileURLToPath } from 'node:url'
import { staticFiles } from 'remix/middleware/static'
import type { Middleware } from 'remix/router'

/*
 * The app's `static/` folder, whichever directory the process was started in. It holds the
 * manual alone, because everything in it is served.
 */
const STATIC_DIR = fileURLToPath(new URL('../../static', import.meta.url))

/**
 * Serves the manual for the editors-in-chief and the proofreaders at `/manual`, a plain page
 * with its screenshots, to anybody and above everything that reads a session, so it sets no
 * cookie. The page names its images by absolute paths, since `/manual` without the slash is
 * answered with the same `index.html`.
 */
export function serveManual(): Middleware {
  return staticFiles(STATIC_DIR, {
    cacheControl: 'public, max-age=3600',
    filter: (path) => path === 'manual' || path.startsWith('manual/'),
  })
}
