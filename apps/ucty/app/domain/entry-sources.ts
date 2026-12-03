/**
 * The apps that may send a person here with `?from=<key>` (`10a`, `30a`). Where each leads back
 * is the deployment's (`ENTRY_SOURCES`); what its button says is here, because a Czech name has to
 * be declined by hand and a deployment variable cannot do that.
 */
export const ENTRY_SOURCE_LABELS: Readonly<Record<string, string>> = {
  schuzky: 'Zpět do Schůzek',
}

/**
 * Where the request came from, after _Odkud žádost přišla_ (`20c`, `11b`): the app's name with
 * its preposition, both declined by hand.
 */
export const ENTRY_SOURCE_ORIGINS: Readonly<Record<string, string>> = {
  schuzky: 'Ze Schůzek',
}

/** Where a stored `from` key came from; a key the code no longer names shows as itself. */
export function entrySourceOrigin(key: string): string {
  return ENTRY_SOURCE_ORIGINS[key] ?? key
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
