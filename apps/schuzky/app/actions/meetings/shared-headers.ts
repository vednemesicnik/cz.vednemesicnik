/** No answer of the open link is kept, nor does it tell the next page where it came from. */
export function sharedHeaders(): Headers {
  return new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
}
