import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import type { Handle } from 'remix/component'

import { type Customer, isReadyToInvoice } from '../../domain/customer.ts'

/** Beside the name, what keeps the customer from being invoiced. */
export function CustomerState(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    if (customer.archived) return <StatusTag tone="neutral">Archivovaný</StatusTag>
    return isReadyToInvoice(customer) ? null : <StatusTag tone="waiting">Chybí údaje</StatusTag>
  }
}
