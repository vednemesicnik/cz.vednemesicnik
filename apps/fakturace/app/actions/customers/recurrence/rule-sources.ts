import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { recurrenceSources } from '../../../domain/recurrence-form.ts'
import { includesLoosely } from '../../loose-search.ts'

/** The invoices a new rule may take its items from, the newest first, narrowed by a search. */
export function findSources(invoices: readonly Invoice[], query = ''): Invoice[] {
  return recurrenceSources(invoices).filter(
    (invoice) =>
      query === '' ||
      includesLoosely(invoice.number ?? '', query) ||
      includesLoosely(formatAmountWithCurrency(invoice.total), query) ||
      invoice.items.some((item) => includesLoosely(item.description, query)),
  )
}

/** One of them, or null for a draft, a cancelled invoice and one of another customer. */
export function findSource(invoices: readonly Invoice[], id: string): Invoice | null {
  return recurrenceSources(invoices).find((invoice) => invoice.id === id) ?? null
}
