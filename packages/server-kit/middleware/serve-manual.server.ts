import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openLazyFile } from 'remix/fs'
import { staticFiles } from 'remix/middleware/static'
import { createFileResponse } from 'remix/response/file'
import type { Middleware } from 'remix/router'

/* `@vednemesicnik/ui`, found from this package's own folder as the favicons are. */
const UI_DIR = fileURLToPath(new URL('../../ui', import.meta.url))

/* Where the files every manual shares are answered: `packages/ui`'s layout under this prefix. */
const SHARED_PREFIX = '/manual/ui/'

/*
 * What a manual takes from `packages/ui`, by its path there: its stylesheet, the design system's
 * tokens it imports, and the two fonts the tokens name. Nothing else of the package is answered.
 */
const SHARED_FILES = new Set([
  'manual/manual.css',
  'public/tokens.css',
  'ds/fonts/InterVariable.woff2',
  'ds/fonts/InterVariable-Italic.woff2',
])

const CACHE_CONTROL = 'public, max-age=3600'

/** The answer with the header that keeps it out of the search engines. */
function unlisted(response: Response): Response {
  let headers = new Headers(response.headers)
  headers.set('X-Robots-Tag', 'noindex')
  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  })
}

/**
 * Serves an app's manual at `/manual`, a plain page with its screenshots, to anybody and above
 * everything that reads a session, so it sets no cookie. Only `manual/` of the folder is served;
 * the page names its images by absolute paths, since `/manual` without the slash is answered
 * with the same `index.html`. The stylesheet every manual links, `/manual/ui/manual/manual.css`,
 * comes from `packages/ui` with the design system's tokens and fonts.
 *
 * Every answer under `/manual` is `noindex`: the manual is for whoever the app sends there, and a
 * search for the association should not end on the workings of an app inside it.
 *
 * @param root The folder that holds `manual/`, the app's `static/`.
 */
export function serveManual(root: string): Middleware {
  let servePage = staticFiles(root, {
    cacheControl: CACHE_CONTROL,
    filter: (path) => path === 'manual' || path.startsWith('manual/'),
  })

  return async (context, next) => {
    let { pathname } = context.url
    let sharedPath = pathname.startsWith(SHARED_PREFIX) ? pathname.slice(SHARED_PREFIX.length) : ''
    let isRead = context.method === 'GET' || context.method === 'HEAD'
    if (isRead && SHARED_FILES.has(sharedPath)) {
      return unlisted(
        await createFileResponse(openLazyFile(join(UI_DIR, sharedPath)), context.request, {
          cacheControl: CACHE_CONTROL,
        }),
      )
    }
    if (pathname !== '/manual' && !pathname.startsWith('/manual/')) return next()
    let response = await servePage(context, next)
    return response instanceof Response ? unlisted(response) : response
  }
}
