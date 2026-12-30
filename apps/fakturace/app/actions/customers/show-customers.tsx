import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { CustomerListPage } from './customer-list.tsx'
import { readListView } from './customer-list-view.ts'

/** The list of customers (`4a`), whoever owes the most first. */
export const showCustomers = createAction(routes.customers.index, {
  middleware: [requireMember()],
  async handler(context) {
    let reference = today()
    return context.render(
      <CustomerListPage
        editor={context.auth.identity}
        summaries={await context.get(Repository).listCustomerSummaries(reference.year, reference)}
        view={readListView(context.url.searchParams)}
        year={reference.year}
      />,
    )
  },
})
