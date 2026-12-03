/**
 * A path of this app, or nothing: a `redirectTo` is only ever followed to a place here.
 *
 * Read the way a browser reads a `Location`, before and after normalising, so `/\external.test`,
 * `/..//external.test` and a control character inside the path never pass for a local path.
 */
export function localPath(value: string | null): string | undefined {
  if (value === null || !value.startsWith('/')) return undefined
  let hasControl = [...value].some((char) => char.charCodeAt(0) < 0x20 || char === '\u007f')
  if (value.startsWith('//') || value.includes('\\') || hasControl) return undefined

  try {
    let base = new URL('http://app.invalid')
    let url = new URL(value, base)
    if (url.origin !== base.origin) return undefined
    /* Checked again after normalising: `/..//external.test` collapses to `//external.test`, which a
       browser reads as another site. */
    let path = url.pathname + url.search + url.hash
    return path.startsWith('/') && !path.startsWith('//') ? path : undefined
  } catch {
    return undefined
  }
}
