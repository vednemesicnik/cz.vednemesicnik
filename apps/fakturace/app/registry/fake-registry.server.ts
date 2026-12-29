import { normalizeIco, type RegistryLookup } from '../domain/public/registry.ts'
import type { Registry } from './registry.server.ts'

/**
 * Parties that exist nowhere, keyed by an IČO that fails its check digit and so can be nobody's.
 * Between them and any other well-formed IČO, every answer of the register can be reached.
 */
const FAKE_PARTIES: Record<string, RegistryLookup> = {
  '10101013': {
    party: {
      city: 'Příkladov',
      name: 'Město Příklad',
      street: 'Příkladná 1',
      taxNumber: 'CZ10101013',
      zip: '999 01',
    },
    status: 'found',
  },
  '20202020': {
    party: {
      city: 'Příkladov',
      name: 'Spolek Příklad 5',
      street: 'Dolní Příkladov 12',
      taxNumber: '',
      zip: '999 01',
    },
    status: 'found',
  },
  '30303030': { status: 'unreachable' },
}

/** The register of the suite and of the fake app, which asks nobody. */
export function createFakeRegistry(): Registry {
  return {
    async lookup(ico) {
      return FAKE_PARTIES[normalizeIco(ico)] ?? { status: 'not-found' }
    },
  }
}
