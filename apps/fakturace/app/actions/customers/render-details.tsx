import { today } from '../../domain/dates.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { CustomerDetailsPage, type CustomerDetailsPageProps } from './customer-details.tsx'
import type { CustomerRecord } from './customer-record.ts'

/** Draws _Údaje_ of a customer, with the question an act asks over it. */
export async function renderDetails(
  context: PageContext,
  { customer, plans }: Pick<CustomerRecord, 'customer' | 'plans'>,
  question?: CustomerDetailsPageProps['question'],
): Promise<Response> {
  return context.render(
    <CustomerDetailsPage
      customer={customer}
      editor={context.auth.identity}
      personNames={await repositoryOf(context).getPersonNames()}
      plans={plans}
      question={question}
      today={today()}
    />,
  )
}
