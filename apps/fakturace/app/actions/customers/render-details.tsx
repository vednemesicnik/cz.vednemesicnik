import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { today } from '../../domain/dates.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import type { AppContext } from '../../router.ts'
import { CustomerDetailsPage, type CustomerDetailsPageProps } from './customer-details.tsx'
import type { CustomerRecord } from './customer-record.ts'

/** What the page reads of an action's context. Loose, since the actions' contexts differ. */
type PageContext = {
  auth: { identity: Editor }
  get(key: unknown): unknown
  render: AppContext['render']
}

/** Draws _Údaje_ of a customer, with the question an act asks over it. */
export async function renderDetails(
  context: PageContext,
  { customer, plans }: Pick<CustomerRecord, 'customer' | 'plans'>,
  question?: CustomerDetailsPageProps['question'],
): Promise<Response> {
  let repository = context.get(Repository) as InvoiceRepository
  return context.render(
    <CustomerDetailsPage
      customer={customer}
      editor={context.auth.identity}
      personNames={await repository.getPersonNames()}
      plans={plans}
      question={question}
      today={today()}
    />,
  )
}
