/**
 * No answer of a link is kept, nor does it tell another site where it came from. `same-origin`
 * rather than `no-referrer`, under which Safari sends the page's own forms with `Origin: null`,
 * which `csrf()` refuses.
 */
export function sharedHeaders(): Headers {
  return new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin' })
}
