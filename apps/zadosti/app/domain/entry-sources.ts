import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The apps that may send a person here with `?from=<key>` (`10a`, `30a`), and what the app says
 * of each. A key not named here is ignored: it is neither shown nor stored. The words live in
 * code because a Czech name has to be declined by hand.
 */
const ENTRY_SOURCES: Readonly<
  Record<string, { readonly origin: string; readonly returnHint: string }>
> = {
  schuzky: {
    /* After _Odkud žádost přišla_ on the request and in the notice (`20c`, `11b`). */
    origin: 'Ze Schůzek',
    /* Under the outcome after the code (`10c`, `10d`). Žádosti holds no key to the guest's meeting,
       and Schůzky's `/` is a sign-in a guest cannot pass, so the page says the way and links
       nowhere. _Nejnovější_, because a guest may have asked for a new link, which voids the one
       in the invitation. */
    returnHint: tied`Pokud už schůzku nemáte otevřenou, vraťte se k ní přes nejnovější osobní odkaz z e-mailu od Schůzek.`,
  },
}

/** Where a stored `from` key came from, or `null` with no key or one the code no longer names: the row is then left out (`20m`). */
export function entrySourceOrigin(key: string | null): string | null {
  return key === null ? null : (ENTRY_SOURCES[key]?.origin ?? null)
}

/** An app that sent the applicant here, and how the applicant gets back to it. */
export type EntrySource = { key: string; origin: string; returnHint: string }

/** The source `from` names, or `null` for a value the app does not know. */
export function entrySourceOf(from: string | null | undefined): EntrySource | null {
  if (from === null || from === undefined || !Object.hasOwn(ENTRY_SOURCES, from)) return null
  return { key: from, ...ENTRY_SOURCES[from]! }
}
