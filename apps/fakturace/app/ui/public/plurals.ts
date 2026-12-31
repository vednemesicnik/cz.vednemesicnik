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

/** "1 pravidla opakování", "2 pravidel opakování": after _z_. */
export function recurrencePlansGenitive(count: number): string {
  return `${count} ${count === 1 ? 'pravidla' : 'pravidel'} opakování`
}

/** "Vybrána 1 faktura", "Vybrány 2 faktury", "Vybráno 5 faktur". */
export function invoicesPicked(count: number): string {
  if (count === 1) return `Vybrána ${invoices(count)}`
  if (count >= 2 && count <= 4) return `Vybrány ${invoices(count)}`
  return `Vybráno ${invoices(count)}`
}

/** "1 vystavená faktura", "2 vystavené faktury", "5 vystavených faktur". */
export function issuedInvoices(count: number): string {
  if (count === 1) return '1 vystavená faktura'
  if (count >= 2 && count <= 4) return `${count} vystavené faktury`
  return `${count} vystavených faktur`
}

/** "1 koncept", "2 koncepty", "5 konceptů". */
export function drafts(count: number): string {
  if (count === 1) return '1 koncept'
  if (count >= 2 && count <= 4) return `${count} koncepty`
  return `${count} konceptů`
}

/** "1 upomínka", "2 upomínky", "5 upomínek". */
export function reminders(count: number): string {
  if (count === 1) return '1 upomínka'
  if (count >= 2 && count <= 4) return `${count} upomínky`
  return `${count} upomínek`
}

/** "odešla 1 upomínka", "odešly 2 upomínky", "odešlo 5 upomínek". */
export function remindersSent(count: number): string {
  if (count === 1) return `odešla ${reminders(count)}`
  if (count >= 2 && count <= 4) return `odešly ${reminders(count)}`
  return `odešlo ${reminders(count)}`
}

/** "se našel 1 odběratel", "se našli 3 odběratelé", "se našlo 5 odběratelů". */
export function customersFound(count: number): string {
  if (count === 1) return `se našel ${customers(count)}`
  if (count >= 2 && count <= 4) return `se našli ${customers(count)}`
  return `se našlo ${customers(count)}`
}

/** "se našla 1 faktura", "se našly 3 faktury", "se našlo 5 faktur". */
export function invoicesFound(count: number): string {
  if (count === 1) return `se našla ${invoices(count)}`
  if (count >= 2 && count <= 4) return `se našly ${invoices(count)}`
  return `se našlo ${invoices(count)}`
}

/** How many units an item of an invoice may be counted in, and what they are for. */
export function unitsOnOffer(count: number): string {
  if (count === 1) return '1 měrná jednotka. Při psaní položek faktury ji můžete vybrat.'
  let units = count >= 2 && count <= 4 ? 'měrné jednotky' : 'měrných jednotek'
  return `${count} ${units}. Při psaní položek faktury si z nich můžete vybrat.`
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

/** "1 odběratel", "3 odběratelé", "0 odběratelů". */
export function customers(count: number): string {
  if (count === 1) return '1 odběratel'
  if (count >= 2 && count <= 4) return `${count} odběratelé`
  return `${count} odběratelů`
}

/** "u 1 odběratele", "u 7 odběratelů". */
export function atCustomers(count: number): string {
  return `u ${count} ${count === 1 ? 'odběratele' : 'odběratelů'}`
}
