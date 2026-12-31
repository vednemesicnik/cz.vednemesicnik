import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { CustomerDelivery } from '../../../domain/customer.ts'
import type { InvoiceFormProblem, InvoiceFormReader } from '../../../domain/invoice-form.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import {
  ISSUE_LANDINGS,
  type IssueLanding,
  LANDING_FIELD,
  offersRemember,
  REMEMBER_FIELD,
  usualLanding,
} from '../issue-landing.ts'
import { ActDialog } from './act-dialog.tsx'
import { InvoiceRecord } from './invoice-record.tsx'
import { NoticeDialog } from './notice-dialog.tsx'
import type { QuestionProps } from './question-props.ts'

export type IssueDialogProps = QuestionProps & {
  /** How the customer's record says to deliver, `null` for a customer in no record. */
  customerDelivery: CustomerDelivery | null
  /** What the invoice still lacks to be issued. */
  missing: readonly InvoiceFormProblem[]
  /** Who asks: the association's own details are filled in by an administrator only. */
  reader: InvoiceFormReader
}

/** What each way on does, once the invoice is issued. */
function detailOf(landing: IssueLanding, { delivery, deliveryEmail }: Invoice): string {
  switch (landing) {
    case 'pdf':
      return tied`PDF se stáhne do počítače. Faktura zůstane ve stavu „K odeslání“.`
    case 'plain':
      return tied`Faktura zůstane ve stavu „K odeslání“.`
    case 'print':
      return tied`Až fakturu předáte, zapište předání u faktury.`
    case 'send':
      return delivery === 'email' && deliveryEmail !== ''
        ? tied`Otevře se e-mail pro ${deliveryEmail}. Odešlete ho až v dalším kroku.`
        : tied`V dalším kroku doplníte e-mailovou adresu a zprávu odešlete.`
  }
}

const LANDING_LABELS: Record<IssueLanding, string> = {
  pdf: tied`Stáhnout PDF`,
  plain: 'Jen vystavit',
  print: 'Otevřít tisk',
  send: 'Připravit e-mail',
}

/* The bare list keeps the gap of the dialog's body and its bullets inside the column. */
const listStyle = css({ margin: 0, paddingInlineStart: '20px' })

/** The invoice first, then its customer, then the association: the order they are mended in. */
function orderOf({ anchor }: InvoiceFormProblem): number {
  return anchor.kind === 'supplier' ? 2 : anchor.kind === 'customerRecord' ? 1 : 0
}

type MendingLinkProps = Pick<IssueDialogProps, 'from' | 'invoice' | 'reader'> & {
  problem: InvoiceFormProblem
}

/** The way to where the first problem is mended, for who may open it. */
function MendingLink(handle: Handle<MendingLinkProps>) {
  return () => {
    let { from, invoice, problem, reader } = handle.props
    let { customerId, id } = invoice
    let [href, label] =
      problem.anchor.kind === 'supplier'
        ? [reader.isAdministrator ? routes.settings.index.href() : null, tied`Do Nastavení`]
        : problem.anchor.kind === 'customerRecord' && customerId !== null
          ? [routes.customers.edit.href({ id: customerId }), 'Upravit údaje odběratele']
          : [from.page === 'edit' ? null : routes.invoices.edit.href({ id }), 'Upravit fakturu']

    return href === null ? null : (
      <ButtonLink data-rmx-document href={href} size="sm">
        {label}
      </ButtonLink>
    )
  }
}

/** _Vystavit_ (`5d`): how to go on once the invoice has its number, or what it still lacks. */
export function IssueDialog(handle: Handle<IssueDialogProps>) {
  return () => {
    let { customerDelivery, from, invoice, missing, reader } = handle.props
    let { id } = invoice
    let backHref = askedOnHref(invoice, from)

    if (missing.length > 0) {
      let sorted = missing.toSorted((one, other) => orderOf(one) - orderOf(other))
      return (
        <NoticeDialog
          action={
            <MendingLink from={from} invoice={invoice} problem={sorted[0]!} reader={reader} />
          }
          backHref={backHref}
          title={tied`Fakturu zatím nelze vystavit`}
        >
          <InvoiceRecord invoice={invoice} />
          {sorted.length === 1 ? (
            <DialogText>{sorted[0]!.message}</DialogText>
          ) : (
            <ul mix={listStyle}>
              {sorted.map(({ message }) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </NoticeDialog>
      )
    }

    let usual = usualLanding(invoice.delivery)
    return (
      <ActDialog
        action={routes.invoices.issue.href({ id })}
        backHref={backHref}
        from={from}
        pendingLabel="Vystavuje se…"
        submitLabel="Vystavit"
        title="Vystavit fakturu?"
      >
        <InvoiceRecord invoice={invoice} isTermShown />
        <DialogText>{tied`Faktura dostane číslo, které už nepůjde použít znovu. Po vystavení už fakturu nepůjde smazat.`}</DialogText>
        <FieldGroup>
          <FieldGroupLegend>{tied`Co se má stát po vystavení?`}</FieldGroupLegend>
          <RadioRowGroup>
            {ISSUE_LANDINGS.map((landing) => (
              <RadioRow
                checked={landing === usual}
                key={landing}
                name={LANDING_FIELD}
                value={landing}
              >
                {LANDING_LABELS[landing]}
                <RadioRowDetail>{detailOf(landing, invoice)}</RadioRowDetail>
              </RadioRow>
            ))}
          </RadioRowGroup>
        </FieldGroup>
        {offersRemember(invoice.delivery, customerDelivery) ? (
          <Check name={REMEMBER_FIELD} value="email">
            {tied`Připravovat i příští faktury pro tohoto odběratele k odeslání e-mailem`}
          </Check>
        ) : null}
      </ActDialog>
    )
  }
}
