/**
 * The vocabulary of one item row: what its columns are called, and what each field says when
 * it is wrong.
 *
 * Its own module because the **islands** read it, which is also why it sits in `public/`. They
 * are served to the browser as a module graph, not a bundle (`app/assets.ts`), so every import
 * is a file the page fetches — and reaching into `invoice-form.ts` for two constants would drag
 * the form schema, `invoice.ts`, `customer.ts` and `recurrence.ts` along with it. Nothing here
 * imports anything.
 */

/**
 * The items table's columns, by the field each one holds.
 *
 * One name, read in three places: the table's own heading, the prefix on the sentence under a
 * row, and the prefix in the summary above the form. Three spellings of a column would read as
 * three columns — so the heading is the definition and the prefixes quote it.
 */
export const ITEM_COLUMNS = {
  description: 'Popis',
  quantity: 'Množství',
  unit: 'MJ',
  unitPrice: 'Cena za MJ',
} as const

/** The three a row can be wrong about, left to right, so two sentences read in column order. */
export const ITEM_ERROR_FIELDS = ['description', 'quantity', 'unitPrice'] as const

export type ItemErrorField = (typeof ITEM_ERROR_FIELDS)[number]

/**
 * What a row's fields say when they are wrong — shared, because two tables ask the same three
 * questions: the invoice's items and a recurrence plan's sample.
 *
 * **None of them may open with its own column.** The place showing the sentence adds the column,
 * and away from the table the row as well, so a message that named itself would stutter —
 * *„Cena za MJ u položky 3: Cena za MJ není číslo…"*. Design settled that on 19 Aug 2026.
 */
export const ITEM_ERRORS = {
  emptyDescription: 'Vyplňte popis položky.',
  /*
   * Not "kladnou" — a price of nought is legal, and saying otherwise here would refuse a
   * gift. The asymmetry with the quantity below is the rule's, not the sentence's: `!(q > 0)`
   * against `price < 0`. That nought is *allowed* is a different message at a different
   * moment — `9c/3`'s amber *"Nulová cena je povolená (např. dar)"* — and this one answers
   * somebody who typed a minus, not somebody wondering whether zero is permitted.
   */
  negativePrice: 'Zadejte cenu, která není záporná.',
  nonPositiveQuantity: 'Zadejte kladné množství.',
  /* No "cenu": the prefix has already named the column, and what is left to say is the shape
     of the value. `500 Kč` is the mistake this catches, so the currency is what it names. */
  unreadablePrice: 'Zadejte pouze číslo, bez měny.',
  /* An example, not a rule — the parser takes a comma *and* a dot, so naming one would be a
     claim the field does not make. `například`, as the payment dialog already says. */
  unreadableQuantity: 'Zadejte množství jako číslo, například 1,5.',
} as const
