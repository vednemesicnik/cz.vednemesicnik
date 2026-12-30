import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import {
  emptyCustomerFormValues,
  noCustomerErrors,
  readCustomerForm,
  validateCustomerForm,
} from '../../domain/customer-form.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { CustomerFormPage } from './customer-form.tsx'

/** _Nový odběratel_, the empty form. */
export const showNewCustomer = createAction(routes.customers.new, {
  middleware: [requireMember()],
  handler: (context) =>
    context.render(
      <CustomerFormPage
        editor={context.auth.identity}
        errors={noCustomerErrors()}
        values={emptyCustomerFormValues()}
      />,
    ),
})

export const createCustomer = createAction(routes.customers.create, {
  middleware: [requireMember()],
  async handler(context) {
    let values = readCustomerForm(context.formData)
    let result = validateCustomerForm(values)
    if (!result.ok) {
      return context.render(
        <CustomerFormPage editor={context.auth.identity} errors={result.errors} values={values} />,
        { status: 400 },
      )
    }

    let customer = await context
      .get(Repository)
      .createCustomer(result.draft, authorOf(context.auth.identity))
    flashToast(context, { message: 'Odběratel přidán', tone: 'neutral' })
    return redirect(routes.customers.detail.href({ id: customer.id }), 303)
  },
})
