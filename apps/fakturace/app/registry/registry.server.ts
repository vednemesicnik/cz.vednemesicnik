import type { RegistryLookup } from '../domain/public/registry.ts'

/**
 * Looking a party up in the business register: ARES (`ares.server.ts`), or the fake one of the
 * suite and the fake app.
 *
 * Its own directory rather than a corner of `app/gas/`: ARES is a public state service, not an
 * Apps Script deployment, and it signs nothing and holds no secret.
 */
export type Registry = {
  /** Resolves to an answer whatever happens — see `createAresRegistry`. */
  lookup(ico: string): Promise<RegistryLookup>
}
