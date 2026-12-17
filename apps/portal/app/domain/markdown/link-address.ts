/**
 * Whether a link in a guide may lead to `address` (product decision 18): `https:` or `mailto:`,
 * whatever the case. Everything else, `javascript:`, `data:`, `http:` and addresses without a
 * protocol (`/guides/…`, `//external.test`, `#…`), is refused at a save and unwrapped into its text
 * at a render.
 */
export function isAllowedLinkAddress(address: string): boolean {
  return /^(?:https|mailto):/i.test(address)
}
