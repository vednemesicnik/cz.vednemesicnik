/**
 * One answer, fetched before the render that draws it.
 *
 * The card asks the server first and renders second, twice over: the question is fetched
 * before the `<dialog>` opens — *„karta se otevře, až obsah dorazí"* — and an act is posted
 * before the screen under it is repainted, because where the answer goes depends on what the
 * server said. Both times the render that follows calls `resolveFrame` for an address whose
 * answer is already in hand, and this is where the two halves meet so the server is asked once.
 *
 * A single slot rather than a map. Only one question is being asked at a time, and a map would
 * quietly keep an answer nobody came for: a render that never happened would leave a stale page
 * waiting under an address somebody reaches again ten minutes later. Stashing replaces whatever
 * was there, and taking empties it.
 *
 * Its own module, small as it is, because `resolve-frame.ts` reads it and
 * `ui/public/question-dialog.tsx` writes it while also calling `resolveFrame` — one file
 * holding both would be a cycle.
 */

let answer: { response: Response; src: string } | undefined

/** Keeps `response` for whoever resolves the address it came from. */
export function stashAnswer(response: Response): void {
  answer = { response, src: absolute(response.url) }
}

/**
 * The stashed answer for `src`, if this is the navigation it was fetched for.
 *
 * Taking it empties the slot: a `Response` body is read once, so handing the same one over
 * twice would render an empty page the second time.
 */
export function takeAnswer(src: string): Response | undefined {
  if (answer === undefined || answer.src !== absolute(src)) return

  let { response } = answer
  answer = undefined
  return response
}

/**
 * Throws away an answer nobody came for.
 *
 * The slot must not outlive the navigation it was filled for. A `Response` body is read
 * once, so an answer left behind by a navigation that never rendered it would be handed to
 * whoever reaches that address next — and what they would get is an empty page, from a body
 * already spent. Called once the navigation has settled, whether or not it took the answer.
 */
export function forgetAnswer(): void {
  answer = undefined
}

/* `Response.url` is absolute and a frame's `src` need not be, so both are put in the same
   shape before they are compared. A mismatch here is not an error but a wasted fetch, which
   is exactly the kind of bug that never announces itself. */
function absolute(src: string): string {
  return new URL(src, window.location.href).href
}
