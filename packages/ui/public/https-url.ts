/*
 * The shape of an address a person adds to an app as a link, for the server and the browser alike.
 */

/**
 * Whether `url` is an `https://` address with a host. A store checks it as well as the form, so no
 * caller can write a `javascript:` link. `URL` alone is not enough: it reads `https:/web.cz` as a
 * whole address, which a link on an `https:` page leads to a path of that page's own site.
 */
export function isHttpsUrl(url: string): boolean {
  if (!/^https:\/\//i.test(url) || !URL.canParse(url)) return false
  return new URL(url).hostname !== ''
}
