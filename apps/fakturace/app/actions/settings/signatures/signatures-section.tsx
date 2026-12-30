import { AccessAccountWho } from '@vednemesicnik/ui/public/access-account-who/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessHeading } from '@vednemesicnik/ui/public/access-heading/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailRowActions } from '@vednemesicnik/ui/public/detail-row-actions/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowText } from '@vednemesicnik/ui/public/detail-row-text/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { NoticeCheck } from '@vednemesicnik/ui/public/notice-check/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { SettingsListHead } from '@vednemesicnik/ui/public/settings-list-head/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { Person } from '../../../domain/person.ts'
import { routes } from '../../../routes.ts'
import { recurrencePlansIssuing } from '../../../ui/public/plurals.ts'

export type SignaturesSectionProps = {
  /**
   * New on every load that asks the membership service about the signer once the page stands; `null`
   * with nobody appointed and under a dialog.
   */
  checkLoad: string | null
  /** How many rules still have an invoice to issue. */
  issuingPlans: number
  /** The address of the person who looks. */
  self: string
  /** Everybody with a stored signature, in name order. */
  signed: readonly Person[]
  /** Who signs for the association. */
  signer: Person | null
}

const { signatures } = routes.settings

/** _Za spolek podepisuje_: whose name and signature an invoice of a standing order carries. */
function SignerRow(handle: Handle<{ signer: Person | null }>) {
  return () => {
    let { signer } = handle.props
    return (
      <DetailRows>
        <DetailRow>
          <DetailRowLabel>{tied`Za spolek podepisuje`}</DetailRowLabel>
          <DetailRowValue>
            <span>{signer === null ? 'Zatím nikdo.' : signer.displayName}</span>
            <DetailRowText>
              {tied`Platí jen pro faktury, které vystaví pravidlo opakování. Na dokladu se vytiskne jméno vybrané osoby a její podpis, pokud je nahraný. Bez výběru se nevytiskne ani jedno.`}
            </DetailRowText>
          </DetailRowValue>
          <DetailRowActions>
            <SettingsAction
              href={signatures.askSignatory.href()}
              thing="podepisujícího"
              variant={signer === null ? 'outline' : 'ghost'}
            >
              {signer === null ? 'Vybrat' : 'Změnit'}
            </SettingsAction>
          </DetailRowActions>
        </DetailRow>
      </DetailRows>
    )
  }
}

/**
 * _Podpisy_ (`9a`, `9n`): who signs for the association, and whose signature is stored. The images
 * are not shown: they are their owners' (`docs/signature.md`).
 */
export function SignaturesSection(handle: Handle<SignaturesSectionProps>) {
  return () => {
    let { checkLoad, issuingPlans, self, signed, signer } = handle.props

    return (
      <DetailSection titleId="signatures-title">
        <DetailSectionTitle>Podpisy</DetailSectionTitle>
        <AccessLead>
          {tied`Změna jména nebo podpisu se projeví až při vystavení faktury. Vystavené faktury zůstanou beze změny.`}
        </AccessLead>
        <SignerRow signer={signer} />
        {signer === null && issuingPlans > 0 ? (
          <Callout tone="warning">
            {tied`${recurrencePlansIssuing(issuingPlans)} faktury bez jména a podpisu.`}
          </Callout>
        ) : null}
        {checkLoad === null ? null : (
          <NoticeCheck
            csrfToken={getCsrfToken(getContext())}
            href={signatures.checkSignatory.href()}
            load={checkLoad}
          />
        )}
        <SettingsListHead>
          <AccessHeading>Uložené podpisy</AccessHeading>
          <AccessLead>
            {tied`Každý si podpis nahrává sám na stránce Váš podpis. Obrázek tu není vidět. Odebrat ho můžete, třeba když člověk ze spolku odejde.`}
          </AccessLead>
        </SettingsListHead>
        {signed.length === 0 ? (
          <EmptyState>
            <EmptyStateText>Zatím žádné.</EmptyStateText>
          </EmptyState>
        ) : (
          <AccessList>
            {signed.map(({ displayName, email, id }) => (
              <AccessRow data-rmx-key={id}>
                <AccessAccountWho email={email} isSelf={email === self} name={displayName}>
                  {id === signer?.id ? tied`podepisuje za spolek` : undefined}
                </AccessAccountWho>
                <AccessEnd>
                  <SettingsAction
                    href={signatures.askRemove.href({ id })}
                    thing={`podpis: ${displayName}`}
                    tone="danger"
                  >
                    Odebrat
                  </SettingsAction>
                </AccessEnd>
              </AccessRow>
            ))}
          </AccessList>
        )}
      </DetailSection>
    )
  }
}
