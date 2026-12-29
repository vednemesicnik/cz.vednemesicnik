/**
 * Czech counted nouns.
 *
 * The language has three forms — one, two-to-four, and everything else — and
 * **zero takes the last one**, not the small-number one. "0 faktury" is the mistake
 * a bare `count < 5` test makes, so zero is handled before the range every time.
 *
 * `Intl.PluralRules` knows the categories but not the words, and the words are the
 * whole job here; a table this small is clearer than wiring a formatter to it.
 */

/**
 * "1 chyba", "3 chyby", "5 chyb".
 *
 * Shared, because the same count is read in two places on two screens: the summary above
 * the form and the doklad's band. One of them saying "5 chyby" is the whole reason this
 * table exists.
 */
export function errors(count: number): string {
  if (count === 1) return '1 chyba'
  if (count >= 2 && count <= 4) return `${count} chyby`
  return `${count} chyb`
}

/** "1 den", "3 dny", "12 dní". */
export function days(count: number): string {
  if (count === 1) return '1 den'
  if (count >= 2 && count <= 4) return `${count} dny`
  return `${count} dní`
}

/** "1 faktura", "3 faktury", "0 faktur". */
export function invoices(count: number): string {
  if (count === 1) return '1 faktura'
  if (count >= 2 && count <= 4) return `${count} faktury`
  return `${count} faktur`
}

/**
 * "1 pravidlo opakování vystavuje" · "2 pravidla vystavují" · "5 pravidel vystavuje".
 *
 * A whole clause for the reason `invoicesMarkedPaid` is one: the verb agrees with the count
 * as well, and from five up the noun goes into the genitive plural and takes the *singular*
 * verb back. `recurrencePlans(n) + ' vystavují'` reads correctly for two to four and nowhere
 * else.
 */
export function recurrencePlansIssuing(count: number): string {
  if (count === 1) return '1 pravidlo opakování vystavuje'
  if (count >= 2 && count <= 4) return `${count} pravidla opakování vystavují`
  return `${count} pravidel opakování vystavuje`
}

/** "1 upomínka", "2 upomínky", "5 upomínek". */
export function reminders(count: number): string {
  if (count === 1) return '1 upomínka'
  if (count >= 2 && count <= 4) return `${count} upomínky`
  return `${count} upomínek`
}

/** "1 jednotka", "3 jednotky", "6 jednotek". */
export function units(count: number): string {
  if (count === 1) return '1 jednotka'
  if (count >= 2 && count <= 4) return `${count} jednotky`
  return `${count} jednotek`
}

/**
 * "1 další přihlášení", "3 další přihlášení", "5 dalších přihlášení".
 *
 * The noun is neuter and unchanged in both plurals, so the whole difference is the
 * adjective — which is exactly the pair a `${count} další` built at the call site would
 * get wrong from five upwards.
 */
export function otherSignIns(count: number): string {
  if (count >= 1 && count <= 4) return `${count} další přihlášení`
  return `${count} dalších přihlášení`
}

/** "1 záznam", "3 záznamy", "8 záznamů". */
export function records(count: number): string {
  if (count === 1) return '1 záznam'
  if (count >= 2 && count <= 4) return `${count} záznamy`
  return `${count} záznamů`
}

/**
 * "1 faktura označena jako zaplacená" · "3 faktury označeny" · "6 faktur označeno".
 *
 * A whole clause rather than a noun, because in Czech the participle and the adjective
 * decline with the count too. Building it as `invoices(n) + ' označeno'` reads correctly
 * only for five and above — which is exactly the bug this replaced, and the kind that
 * survives review because the plural helper beside it looks like it did the work.
 */
export function invoicesMarkedPaid(count: number): string {
  if (count === 1) return '1 faktura označena jako zaplacená'
  if (count >= 2 && count <= 4) return `${count} faktury označeny jako zaplacené`
  return `${count} faktur označeno jako zaplacené`
}

/** "1 přeskočena" · "2 přeskočeny" · "5 přeskočeno" — agrees with `invoicesMarkedPaid`. */
export function invoicesSkipped(count: number): string {
  if (count === 1) return '1 přeskočena'
  if (count >= 2 && count <= 4) return `${count} přeskočeny`
  return `${count} přeskočeno`
}
