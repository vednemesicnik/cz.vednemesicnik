import { getContext } from 'remix/middleware/async-context'

/**
 * The sections a question may say it was asked from: the invoice list and a customer's card, which
 * draw the menu of an invoice's row (`10a`).
 *
 * A list and not a check for somewhere in this app, because the value travels through the browser:
 * an open redirect is what is refused, and a list of two is easier to be right about than a rule.
 */
const RETURNABLE_SECTIONS = ['/invoices/issued', '/customers/']

/**
 * The screen `from` names, as a path with its query, or `null` for anything but a screen a question
 * is asked from.
 *
 * @param base Any address of the app, for its origin.
 */
export function questionReturn(from: unknown, base: string | URL): string | null {
  if (typeof from !== 'string') return null

  let here = new URL(base)
  let target = URL.parse(from, here)
  if (target === null || target.origin !== here.origin) return null
  if (!RETURNABLE_SECTIONS.some((section) => target.pathname.startsWith(section))) return null

  return target.pathname + target.search
}

/**
 * The address of a question asked on the page being drawn, which it brings the reader back to once
 * it is answered or refused.
 */
export function questionHref(href: string): string {
  let { method, url } = getContext()
  let from = method === 'GET' ? questionReturn(url.pathname + url.search, url) : null
  return from === null ? href : `${href}?${new URLSearchParams({ from })}`
}
