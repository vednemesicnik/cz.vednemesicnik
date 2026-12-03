/**
 * The apps that may send a person here with `?from=<key>` (`10a`, `30a`), and what the app says
 * of each. Where each leads back is the deployment's (`ENTRY_SOURCES`); the words are here,
 * because a Czech name has to be declined by hand and a deployment variable cannot do that.
 */
export const ENTRY_SOURCE_LABELS: Readonly<
  Record<string, { readonly back: string; readonly origin: string }>
> = {
  schuzky: {
    /* The applicant's button back (`10c`). */
    back: 'Zpět do Schůzek',
    /* After _Odkud žádost přišla_ on the request and in the notice (`20c`, `11b`). */
    origin: 'Ze Schůzek',
  },
}

/** Where a stored `from` key came from, or `null` with no key or one the code no longer names: the row is then left out (`20m`). */
export function entrySourceOrigin(key: string | null): string | null {
  return key === null ? null : (ENTRY_SOURCE_LABELS[key]?.origin ?? null)
}

/** An app that sent the applicant here, and the way back to it. */
export type EntrySource = { key: string; label: string; url: string }

/** The source `from` names, or `null` for a value the deployment does not list. */
export function entrySourceOf(
  sources: readonly EntrySource[],
  from: string | null | undefined,
): EntrySource | null {
  return sources.find((source) => source.key === from) ?? null
}
