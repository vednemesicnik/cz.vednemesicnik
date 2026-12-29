import { redirect } from 'remix/response/redirect'

/**
 * The answer to a preference that was stored: a submitted form lands on `back`, and the island,
 * which has already painted the choice, gets a bare `204`.
 *
 * Two shapes, because the island has to tell a stored choice from a refused one. `requireEditor()`
 * sends an expired session to the sign-in page with a 303 as well, and a fetch cannot see past it:
 * with one shape the switch would move and nothing would be stored, while its position is the whole
 * confirmation (`9g`).
 */
export function storedPreference(
  request: Request,
  { back, headers }: { back: string; headers?: HeadersInit },
): Response {
  if (request.headers.get('Accept')?.includes('application/json') === true) {
    return new Response(null, { headers, status: 204 })
  }
  return redirect(back, { headers, status: 303 })
}

/** The answer to a key the address does not write. A typo never passes for a stored choice. */
export function unknownPreference(): Response {
  return new Response('Neznámá předvolba.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 400,
  })
}
