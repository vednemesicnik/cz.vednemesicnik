import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { Settings } from '../../domain/invoice.ts'
import { unsignedIssuingPlans } from '../../domain/recurrence.ts'

/**
 * How many standing orders are writing invoices with no signature strip on them.
 *
 * Zero unless both halves hold — nobody appointed **and** a rule that issues — because the
 * state is only worth saying when it has a consequence. Asked of the repository rather than
 * remembered, since a rule can start issuing without this screen being involved.
 */
export async function readUnsignedPlans(
  repository: InvoiceRepository,
  settings: Settings,
): Promise<number> {
  if (settings.signingPersonId !== null) return 0

  return unsignedIssuingPlans(await repository.listRecurrencePlans())
}
