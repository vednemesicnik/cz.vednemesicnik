/** The answer to an address of a customer who is not kept. */
export function customerNotFound(): Response {
  return new Response('Odběratel neexistuje.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 404,
  })
}
