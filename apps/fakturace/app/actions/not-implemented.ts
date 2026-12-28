/**
 * Placeholder for a route that is declared but not built yet.
 *
 * `createController` requires an action for every leaf route in its map, which
 * is a feature: the URL contract and its implementation cannot drift apart. The
 * cost is that a route cannot be declared ahead of its handler, so while the app
 * is being built out route by route, the gaps are marked explicitly here rather
 * than left as a 404 that looks like a routing bug.
 *
 * Every call site is a to-do. When this file has no callers left, delete it.
 */
export function notImplemented(what: string): Response {
  return new Response(`Tato část aplikace se teprve připravuje: ${what}.`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 501,
  })
}
