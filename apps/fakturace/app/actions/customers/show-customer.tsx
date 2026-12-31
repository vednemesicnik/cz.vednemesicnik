import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { routes } from '../../routes.ts'
import { renderCustomer } from './render-customer.tsx'

/** _Přehled_ of one customer (`Odběratel 1a`–`1e`, `1t`). */
export const showCustomer = createAction(routes.customers.detail, {
  middleware: [requireMember()],
  handler(context) {
    return renderCustomer(context, context.params.id)
  },
})
