import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { archiveCustomer, askArchive, restoreCustomer } from './archive-customer.ts'
import { askDelete, deleteCustomer } from './delete-customer.ts'
import { createCustomer, showNewCustomer } from './add-customer.tsx'
import { showCustomerForm, updateCustomer } from './edit-customer.tsx'
import { showCustomer } from './show-customer.tsx'
import { showCustomers } from './show-customers.tsx'
import { showDetails } from './show-details.ts'

/** _Odběratelé_: whom the association invoices, and what they owe. */
export default createController(routes.customers, {
  actions: {
    archive: archiveCustomer,
    askArchive,
    askDelete,
    create: createCustomer,
    delete: deleteCustomer,
    detail: showCustomer,
    details: showDetails,
    edit: showCustomerForm,
    index: showCustomers,
    new: showNewCustomer,
    restore: restoreCustomer,
    update: updateCustomer,
  },
})
