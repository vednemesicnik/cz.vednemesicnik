/**
 * Which of the two surfaces an act's address is being asked for.
 *
 * The question has one path — `/invoices/issued/i42/cancel` — and two ways of being drawn:
 * as a page for the browser that arrives there without a script, and as the content of the
 * card for the island that fetches it. `10a` (90 Adresy a routování) gives the address to the
 * question and refuses it to the card — *„karta nepřidává nic, protože není adresa"* — so
 * the difference cannot be a second path, and it cannot be `Accept` either: the frame's
 * fetch goes through `resolve-frame.ts`, which asks for `text/html` exactly as the browser
 * does for a document.
 *
 * So it is a marker on the fetch. It never reaches the address bar, because nothing
 * navigates to it — the island cancels the click and asks for this URL itself — and it is
 * on the question's own path rather than on the screen underneath, which is the whole of
 * what the design refuses.
 */

const CARD_QUERY = 'card'

/** The address the card's frame fetches, given the address the trigger links to. */
export function asCard(href: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}${CARD_QUERY}`
}

/** Whether this request wants the card's content rather than the question as a page. */
export function wantsCard(url: URL): boolean {
  return url.searchParams.has(CARD_QUERY)
}
