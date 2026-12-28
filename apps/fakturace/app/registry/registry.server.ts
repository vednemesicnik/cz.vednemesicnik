import type { RegistryLookup } from '../domain/public/registry.ts'
import { normalizeIco } from '../domain/public/registry.ts'
import { createAresRegistry } from './ares.server.ts'

/**
 * Looking a party up in the business register, and which register that is.
 *
 * Its own directory rather than a corner of `app/gas/`: ARES is a public state service, not an
 * Apps Script deployment, and it signs nothing and holds no secret. What it shares with those is
 * the rule about where it may run, stated in `createRegistry` below.
 */
export type Registry = {
  /** Resolves to an answer whatever happens — see `createAresRegistry`. */
  lookup(ico: string): Promise<RegistryLookup>
}

/**
 * Parties that exist nowhere, keyed by an IČO that cannot be anybody's.
 *
 * The first is the design's own sample (`9c/5`). The other two fail the IČO's mod-11 check digit,
 * so no register holds them, and they give the other two found branches something to answer.
 */
const LOCAL_PARTIES: Record<string, RegistryLookup> = {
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

/**
 * The development stand-in: a register of three invented parties.
 *
 * Every state `9c/5` draws is reachable from it by typing an IČO — the three above, and any
 * other well-formed one for *nenalezeno* — so a fresh checkout shows the whole feature without
 * sending a query anywhere, and no test or e2e run can reach the network through it.
 */
export function createLocalRegistry(): Registry {
  return {
    async lookup(ico) {
      return LOCAL_PARTIES[normalizeIco(ico)] ?? { status: 'not-found' }
    },
  }
}

/**
 * Builds the register named by `REGISTRY_MODE` — `local` or `ares`.
 *
 * The rule `app/gas/environment.server.ts` keeps for every outside service: `local` by default
 * outside production, and **no default in production**, where an unset mode throws at boot. A
 * production form quietly answering from three invented parties would fill a real invoice with
 * *Město Příklad*.
 */
export function createRegistry(): Registry {
  let selected =
    process.env['REGISTRY_MODE'] ?? (process.env.NODE_ENV === 'production' ? '' : 'local')

  if (selected === 'ares') return createAresRegistry()
  if (selected === 'local') return createLocalRegistry()

  throw new Error(`REGISTRY_MODE musí být "local" nebo "ares" (dostalo "${selected}").`)
}
