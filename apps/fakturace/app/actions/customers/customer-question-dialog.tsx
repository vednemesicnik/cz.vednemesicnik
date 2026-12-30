import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DetailList } from '@vednemesicnik/ui/public/detail-list/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle, RemixNode } from 'remix/component'

import { type Customer, isDeletable } from '../../domain/customer.ts'
import type { Hellers } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { firingPlans } from '../../ui/recurrence-labels.ts'
import { archiveEffect, wayToDelete, invoicesHeld, plansHeld } from './customer-deletion.ts'

/** What is asked about a customer, or answered instead, in a dialog over _Údaje_. */
export type CustomerQuestion =
  | {
      kind: 'archive'
      /** The standing orders the archive pauses. */
      runningCount: number
    }
  | {
      /** How many of the invoices are drafts, which can be deleted. */
      draftCount: number
      invoiceCount: number
      kind: 'delete'
      outstanding: Hellers
      overdueCount: number
      plans: readonly RecurrencePlan[]
      today: Temporal.PlainDate
    }

export type CustomerQuestionDialogProps = { customer: Customer; question: CustomerQuestion }

export function CustomerQuestionDialog(handle: Handle<CustomerQuestionDialogProps>) {
  return () => {
    let { customer, question } = handle.props
    if (question.kind === 'archive') {
      return <ArchiveDialog customer={customer} runningCount={question.runningCount} />
    }
    return isDeletable(question.invoiceCount, question.plans.length) ? (
      <DeleteDialog customer={customer} />
    ) : (
      <NotDeletableDialog customer={customer} question={question} />
    )
  }
}

/** Focus starts on _Zpět_, so Enter on arrival never does the act. */
function Back(handle: Handle<{ href: string }>) {
  return () => (
    <DialogCancel autofocus href={handle.props.href}>
      Zpět
    </DialogCancel>
  )
}

/* A customer may have no address, which `DialogSubject` needs, so the name stands alone. */
function Subject(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <DialogText>
      <strong>{handle.props.children}</strong>
    </DialogText>
  )
}

function ArchiveActions(handle: Handle<{ id: string }>) {
  return () => {
    let { id } = handle.props
    let backHref = routes.customers.details.href({ id })
    return (
      <DialogActionsForm action={routes.customers.archive.href({ id })} {...returnMark(backHref)}>
        <Back href={backHref} />
        <Button size="sm" type="submit">
          Archivovat odběratele
        </Button>
      </DialogActionsForm>
    )
  }
}

function ArchiveDialog(handle: Handle<{ customer: Customer; runningCount: number }>) {
  return () => {
    let { customer, runningCount } = handle.props
    return (
      <Dialog maxWidth="360px">
        <DialogTitle>Archivovat odběratele?</DialogTitle>
        <DialogBody>
          <Subject>{customer.name}</Subject>
          <DialogText>{archiveEffect(runningCount)}</DialogText>
        </DialogBody>
        <ArchiveActions id={customer.id} />
      </Dialog>
    )
  }
}

/** `1s`: nothing holds the customer, so the act is the one asked for. */
function DeleteDialog(handle: Handle<{ customer: Customer }>) {
  return () => {
    let {
      customer: { id, name },
    } = handle.props
    let backHref = routes.customers.details.href({ id })
    return (
      <Dialog maxWidth="360px">
        <DialogTitle>Smazat odběratele?</DialogTitle>
        <DialogBody>
          <Subject>{name}</Subject>
          <DialogText>
            {tied`Smažete odběratele i všechny jeho údaje. Tento krok nejde vzít zpět.`}
          </DialogText>
        </DialogBody>
        <DialogActionsForm action={routes.customers.delete.href({ id })} {...returnMark(backHref)}>
          <Back href={backHref} />
          <Button size="sm" tone="danger" type="submit">
            Smazat odběratele
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/** `1o`, `1q`, `1r`: what holds the customer, and the archive, unless they are there already. */
function NotDeletableDialog(
  handle: Handle<{ customer: Customer; question: CustomerQuestion & { kind: 'delete' } }>,
) {
  return () => {
    let {
      customer,
      question: { draftCount, invoiceCount, outstanding, overdueCount, plans, today },
    } = handle.props
    let runningCount = firingPlans(plans, today).length
    let way = wayToDelete({ draftCount, invoiceCount, plans })

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>Tohoto odběratele smazat nejde</DialogTitle>
        <DialogBody>
          <Subject>{customer.name}</Subject>
          <DialogText>
            {tied`Smazat můžete jen odběratele, který nemá žádné faktury ani pravidla opakování.`}
          </DialogText>
          <DetailList hasShortTerms>
            {invoiceCount === 0 ? null : (
              <>
                <dt>Faktury</dt>
                <dd>{invoicesHeld(invoiceCount, outstanding, overdueCount)}</dd>
              </>
            )}
            {plans.length === 0 ? null : (
              <>
                <dt>Opakování</dt>
                <dd>{plansHeld(plans, today)}</dd>
              </>
            )}
          </DetailList>
          {way === null ? null : <DialogText>{way}</DialogText>}
          <DialogText>
            {customer.archived
              ? tied`Odběratel už je v archivu. Na nové faktuře ho můžete vybrat, až ho z archivu vrátíte.`
              : tied`Odběratele můžete místo smazání archivovat. ${archiveEffect(runningCount)}`}
          </DialogText>
        </DialogBody>
        {customer.archived ? (
          <DialogActions>
            <Back href={routes.customers.details.href({ id: customer.id })} />
          </DialogActions>
        ) : (
          <ArchiveActions id={customer.id} />
        )}
      </Dialog>
    )
  }
}
