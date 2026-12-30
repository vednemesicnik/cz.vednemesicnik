import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import {
  noCustomerErrors,
  readCustomerForm,
  toCustomerFormValues,
  validateCustomerForm,
} from '../../domain/customer-form.ts'
import { today } from '../../domain/dates.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { CustomerFormPage } from './customer-form.tsx'
import { customerNotFound } from './customer-not-found.ts'
import { recurrenceImpact } from './recurrence-impact.ts'

/** _Upravit údaje_, the form over what is stored (`1m`). */
export const showCustomerForm = createAction(routes.customers.edit, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let customer = await repository.getCustomer(context.params.id)
    if (customer === null) return customerNotFound()

    let plans = await repository.listCustomerRecurrencePlans(customer.id)
    return context.render(
      <CustomerFormPage
        customer={customer}
        editor={context.auth.identity}
        errors={noCustomerErrors()}
        impact={recurrenceImpact(customer, plans, today())}
        values={toCustomerFormValues(customer)}
      />,
    )
  },
})

/** Its _Uložit údaje_, back to _Údaje_, where the change is read. */
export const updateCustomer = createAction(routes.customers.update, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let customer = await repository.getCustomer(context.params.id)
    if (customer === null) return customerNotFound()

    let values = readCustomerForm(context.formData)
    let result = validateCustomerForm(values)
    if (!result.ok) {
      let plans = await repository.listCustomerRecurrencePlans(customer.id)
      return context.render(
        <CustomerFormPage
          customer={customer}
          editor={context.auth.identity}
          errors={result.errors}
          impact={recurrenceImpact(customer, plans, today())}
          values={values}
        />,
        { status: 400 },
      )
    }

    await repository.updateCustomer(customer.id, result.draft, authorOf(context.auth.identity))
    flashToast(context, { message: 'Údaje uloženy', tone: 'neutral' })
    return redirect(routes.customers.details.href({ id: customer.id }), 303)
  },
})
