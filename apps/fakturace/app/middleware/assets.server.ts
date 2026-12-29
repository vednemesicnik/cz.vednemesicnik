import type { Middleware } from 'remix/router'

import { assetServer } from '../assets.ts'

/**
 * Serves the built client modules, above everything that reads a session.
 *
 * This was a controller for a while, which put every module request through the whole
 * chain — `session()` included. A page pulls its entire module graph at once, thirty-odd
 * requests in parallel, and each one read the session file and wrote it back. The fs
 * store saves with `writeFile`, so a save truncates the file before it refills it, and
 * whichever request read it in that window got `Unexpected end of JSON input` and a 500.
 *
 * Which module drew the short straw was random, and one is enough: a single failed import
 * takes the whole graph down with it, so the island silently never hydrates. What that
 * looks like from a chair is a form where the line totals do not follow what you type —
 * not a stack trace, and nothing wrong with the island at all.
 *
 * So assets exit here, next to the static files and for the same reason the comment in
 * `router.ts` gives for those: a file has no session, and asking for one is not free.
 */
export function serveAssets(): Middleware {
  return async (context, next) => {
    // `null` for anything outside the asset server's own base path, which is every
    // page in the app — those carry on down the chain.
    return (await assetServer.fetch(context.request)) ?? next()
  }
}
