/*
 * The shape of an address a person adds to an app as a link, for the server and the browser alike.
 */

/**
 * Whether `url` is an `https:` address with a host. A store checks it as well as the form, so no
 * caller can write a `javascript:` link.
 */
export function isHttpsUrl(url: string): boolean {
  if (!URL.canParse(url)) return false
  let parsed = new URL(url)
  return parsed.protocol === 'https:' && parsed.hostname !== ''
}
