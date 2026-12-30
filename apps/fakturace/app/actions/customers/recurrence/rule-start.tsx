import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'

const startStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: '720px',
})

const leadStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '8px',
  lineHeight: 'var(--line-height-sm)',
  maxInlineSize: 'var(--editor-main-width)',
  textWrap: 'pretty',

  '& p': { margin: 0 },
})

const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

export type RuleStartProps = {
  customer: Customer
  /** The newest invoice a rule may be built from, or null when the customer has none. */
  latest: Invoice | null
}

/** What a new rule is built from: the last invoice, another one, or nothing (`1f`). */
export function RuleStart(handle: Handle<RuleStartProps>) {
  return () => {
    let { customer, latest } = handle.props
    let { id } = customer
    let blankHref = routes.customers.recurrence.blank.href({ id })

    if (customer.archived) {
      return (
        <EmptyState>
          <EmptyStateTitle>{tied`Odběratel je v archivu`}</EmptyStateTitle>
          <EmptyStateText>
            {tied`Nové pravidlo můžete založit, až odběratele vrátíte z archivu.`}
          </EmptyStateText>
        </EmptyState>
      )
    }
    if (latest === null) {
      return (
        <EmptyState>
          <EmptyStateTitle>{tied`Zatím žádná vystavená faktura`}</EmptyStateTitle>
          <EmptyStateText>{tied`Položky zadejte přímo do nového pravidla.`}</EmptyStateText>
          <ButtonLink href={blankHref}>{tied`Zadat položky ručně`}</ButtonLink>
        </EmptyState>
      )
    }

    return (
      <div mix={startStyle}>
        <div mix={leadStyle}>
          <p>{tied`Podle pravidla se budou automaticky vystavovat faktury nebo připravovat koncepty. Odeslání je vždy na vás.`}</p>
          <p>{tied`Nejrychleji začnete s fakturou, kterou už odběratel dostal. Původní faktura se nezmění.`}</p>
        </div>
        <DetailSection>
          <DetailSectionTitle>Poslední faktura</DetailSectionTitle>
          <DetailRows>
            <DetailRow>
              <DetailRowLabel>
                <TabularFigure>{latest.number ?? ''}</TabularFigure>
              </DetailRowLabel>
              <DetailRowValue>
                <span>{latest.items[0]?.description ?? ''}</span>
                <TabularFigure>
                  {`${formatAmountWithCurrency(latest.total)} · ${formatDate(latest.issueDate)}`}
                </TabularFigure>
              </DetailRowValue>
            </DetailRow>
          </DetailRows>
        </DetailSection>
        <div mix={actionsStyle}>
          <ButtonLink
            href={routes.customers.recurrence.fromInvoice.href({ id, invoiceId: latest.id })}
          >
            {tied`Použít tuto fakturu`}
          </ButtonLink>
          <ButtonLink href={routes.customers.recurrence.pick.href({ id })} variant="outline">
            {tied`Vybrat jinou fakturu`}
          </ButtonLink>
          <ButtonLink href={blankHref} tone="neutral" variant="ghost">
            {tied`Zadat položky ručně`}
          </ButtonLink>
        </div>
      </div>
    )
  }
}
