import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { DetailHeaderActions } from '@vednemesicnik/ui/public/detail-header-actions/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Tab } from '@vednemesicnik/ui/public/tab/component.tsx'
import { Tabs } from '@vednemesicnik/ui/public/tabs/component.tsx'
import type { Handle, RemixNode } from 'remix/component'

import { type Customer, isReadyToInvoice } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { newInvoiceHref } from './customer-links.ts'

export type CustomerTab = 'details' | 'overview' | 'recurrence'

export type CustomerLayoutProps = {
  children?: RemixNode
  current: CustomerTab
  customer: Customer
  /** The dialog over the page, at an address of its own. */
  dialog?: RemixNode
  editor: LayoutEditor
  /** How many standing orders the customer has, for the tab. */
  recurrenceCount: number
  title: string
}

/**
 * The page of one customer (`Odběratel 1a`). The way back, the name with the state, the actions and the tabs
 * depend on the customer alone, so nothing over the content moves from one tab to another.
 */
export function CustomerLayout(handle: Handle<CustomerLayoutProps>) {
  return () => {
    let { children, current, customer, dialog, editor, recurrenceCount, title } = handle.props
    let { id } = customer

    return (
      <Layout dialog={dialog} editor={editor} hasOwnHead section="customers" title={title}>
        <ParentLink href={routes.customers.index.href()}>Odběratelé</ParentLink>
        <DetailHeader>
          <DetailHeaderAbout>
            <PageTitle>{customer.name}</PageTitle>
            <CustomerState customer={customer} />
          </DetailHeaderAbout>
          <DetailHeaderActions>
            <CustomerActions customer={customer} />
          </DetailHeaderActions>
        </DetailHeader>
        <Tabs label="Části odběratele">
          <Tab href={routes.customers.detail.href({ id })} isCurrent={current === 'overview'}>
            Přehled
          </Tab>
          <Tab
            href={routes.customers.recurrence.index.href({ id })}
            isCurrent={current === 'recurrence'}
          >
            Opakování
            {recurrenceCount === 0 ? null : <HeadingCount>{recurrenceCount}</HeadingCount>}
          </Tab>
          <Tab href={routes.customers.details.href({ id })} isCurrent={current === 'details'}>
            Údaje
          </Tab>
        </Tabs>
        {children}
      </Layout>
    )
  }
}

/** Beside the name, what keeps the customer from being invoiced. */
function CustomerState(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    if (customer.archived) return <StatusTag tone="neutral">Archivovaný</StatusTag>
    return isReadyToInvoice(customer) ? null : <StatusTag tone="waiting">Chybí údaje</StatusTag>
  }
}

/** An act that cannot succeed is left out, since the band under the tabs names what stands in its way. */
function CustomerActions(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    let { id } = customer

    if (customer.archived) {
      return (
        <form action={routes.customers.restore.href({ id })} method="post">
          <CsrfField />
          <PendingSubmit label="Vrátit z archivu" pendingLabel="Vrací se z archivu…" size="md" />
        </form>
      )
    }

    let editHref = routes.customers.edit.href({ id })
    return isReadyToInvoice(customer) ? (
      <>
        <ButtonLink href={newInvoiceHref(id)}>Nová faktura</ButtonLink>
        <ButtonLink href={editHref} variant="outline">
          Upravit
        </ButtonLink>
      </>
    ) : (
      <ButtonLink href={editHref} variant="outline">
        Upravit
      </ButtonLink>
    )
  }
}
