import * as schema from 'remix/data-schema'

import type { RegisteredParty, RegistryLookup } from '../domain/public/registry.ts'
import { normalizeIco } from '../domain/public/registry.ts'
import type { Registry } from './registry.server.ts'

/**
 * ARES, the Czech business register — its public REST service, which needs no key.
 *
 * **It never throws.** Whatever goes wrong is `unreachable`, which the form draws amber and
 * which blocks nothing (`9c/5`): a register that is down or slow must not cost anybody an
 * invoice, and an exception out of here would turn its outage into ours.
 */

const ARES_URL = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty'

/**
 * Four seconds, and then *nepodařilo se načíst*.
 *
 * Somebody is looking at the Odběratel block's waiting line for all of it, and ARES answers
 * a known IČO well inside one second, so a wait past this is an outage rather than a slow
 * answer — and the amber sentence already offers *Zkusit znovu*.
 */
const TIMEOUT_MS = 4000

/**
 * The part of an `EkonomickySubjekt` the billing block needs, and nothing else.
 *
 * Everything but the name is optional, because the register leaves out what it does not hold:
 * no `dic` for a party outside VAT, no `nazevUlice` in a village whose houses are numbered
 * within the village itself. Unknown keys are stripped, so a field ARES adds later changes
 * nothing here.
 */
const subjectSchema = schema.object({
  dic: schema.optional(schema.string()),
  obchodniJmeno: schema.string(),
  sidlo: schema.optional(
    schema.object({
      cisloDomovni: schema.optional(schema.number()),
      cisloOrientacni: schema.optional(schema.number()),
      cisloOrientacniPismeno: schema.optional(schema.string()),
      nazevCastiObce: schema.optional(schema.string()),
      nazevObce: schema.optional(schema.string()),
      nazevUlice: schema.optional(schema.string()),
      psc: schema.optional(schema.number()),
    }),
  ),
})

type Subject = schema.InferOutput<typeof subjectSchema>
type Seat = Partial<NonNullable<Subject['sidlo']>>

export type AresRegistryOptions = {
  /** Handed in by a test, so that no test run reaches the register. */
  fetch?: typeof globalThis.fetch
  timeoutMs?: number
  url?: string
}

export function createAresRegistry(options: AresRegistryOptions = {}): Registry {
  let { fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS, url = ARES_URL } = options

  return {
    async lookup(ico) {
      let body: unknown

      try {
        let response = await fetch(`${url}/${encodeURIComponent(normalizeIco(ico))}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
        })

        // `404 NENALEZENO` is the register saying it does not know the IČO — an answer, not an
        // outage. Every other refusal is ours to swallow: the IČO was checked before it was
        // sent, so a `400 CHYBA_VSTUPU` is the service disagreeing with itself.
        if (response.status === 404) return { status: 'not-found' }
        if (!response.ok) return { status: 'unreachable' }

        body = await response.json()
      } catch {
        return { status: 'unreachable' }
      }

      let parsed = schema.parseSafe(subjectSchema, body)
      if (!parsed.success) return { status: 'unreachable' }

      return { party: toRegisteredParty(parsed.value), status: 'found' } satisfies RegistryLookup
    },
  }
}

function toRegisteredParty(subject: Subject): RegisteredParty {
  let seat: Seat = subject.sidlo ?? {}

  return {
    city: seat.nazevObce ?? '',
    name: subject.obchodniJmeno,
    street: formatStreet(seat),
    taxNumber: subject.dic ?? '',
    zip: formatZip(seat.psc),
  }
}

/**
 * The first line of an address the way Czech writes it: `Příkladná 1`, `Náměstí 10/1a`.
 *
 * Where the register has no street, the house is numbered within the part of the town, and the
 * part's name stands in the street's place — `Dolní Příkladov 12`, which is how such a letter is addressed.
 */
function formatStreet(seat: Seat): string {
  let place = seat.nazevUlice ?? seat.nazevCastiObce ?? seat.nazevObce ?? ''

  let number = seat.cisloDomovni === undefined ? '' : String(seat.cisloDomovni)
  if (seat.cisloOrientacni !== undefined) {
    let orientation = `${seat.cisloOrientacni}${seat.cisloOrientacniPismeno ?? ''}`
    number = number === '' ? orientation : `${number}/${orientation}`
  }

  return [place, number].filter((part) => part !== '').join(' ')
}

/** ARES sends the PSČ as a number; the form and the store write it `999 01`. */
function formatZip(psc: number | undefined): string {
  if (psc === undefined) return ''

  let digits = String(psc).padStart(5, '0')
  return `${digits.slice(0, 3)} ${digits.slice(3)}`
}
