/**
 * `message` for the routes where the invoice is there and the thing asked of it is not —
 * a 404 that says the doklad does not exist would send somebody looking for a row that
 * is on their screen.
 */
export function invoiceNotFound(message = 'Faktura neexistuje.'): Response {
  return new Response(message, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 404,
  })
}
