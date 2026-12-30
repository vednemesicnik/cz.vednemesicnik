import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowText } from '@vednemesicnik/ui/public/detail-row-text/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Settings } from '../../../domain/invoice.ts'
import { supplierAddress } from '../../../domain/settings-fields.ts'
import { routes } from '../../../routes.ts'
import { SettingRow, textValue } from '../values/setting-row.tsx'

const hrefOf = (value: string) => routes.settings.organization.ask.href({ value })

/** _Údaje spolku_ (`9a`): who the association is on every document it issues. */
export function OrganizationSection(handle: Handle<{ settings: Settings }>) {
  return () => {
    let { invoice, supplier } = handle.props.settings
    let { email, web } = supplier

    return (
      <DetailSection titleId="organization-title">
        <DetailSectionTitle>{tied`Údaje spolku`}</DetailSectionTitle>
        <AccessLead>
          {tied`Uložením změníte údaje dodavatele ve všech konceptech, ale vystavené faktury zůstanou beze změny.`}
        </AccessLead>
        <DetailRows>
          <SettingRow
            href={hrefOf('name')}
            label="Název"
            missing={tied`Zatím žádný.`}
            thing={tied`název spolku`}
          >
            {textValue(supplier.name)}
          </SettingRow>
          <SettingRow
            href={hrefOf('address')}
            label="Adresa"
            missing={tied`Zatím žádná.`}
            thing={tied`adresu spolku`}
          >
            {textValue(supplierAddress(supplier))}
          </SettingRow>
          <SettingRow
            href={hrefOf('company-number')}
            label="IČO"
            missing={tied`Zatím žádné.`}
            thing={tied`IČO spolku`}
          >
            {textValue(supplier.ico)}
          </SettingRow>
          <SettingRow
            href={hrefOf('contact')}
            label={tied`Web a e‑mail`}
            missing={tied`Zatím žádný.`}
            thing={tied`web a e‑mail spolku`}
          >
            {web === '' && email === '' ? null : (
              <>
                {web === '' ? null : <span>{web}</span>}
                {email === '' ? null : (
                  <span>
                    <EmailAddress email={email} />
                  </span>
                )}
              </>
            )}
          </SettingRow>
          <SettingRow
            href={hrefOf('registration')}
            label={tied`Zápis ve spolkovém rejstříku`}
            missing={tied`Zatím žádný.`}
            thing={tied`zápis ve spolkovém rejstříku`}
          >
            {textValue(supplier.registration)}
          </SettingRow>
          {/* Nothing stores it: the document prints that the association pays no VAT. */}
          <DetailRow>
            <DetailRowLabel>{tied`Režim DPH`}</DetailRowLabel>
            <DetailRowValue>
              <span>{tied`Neplátce DPH`}</span>
              <DetailRowText>{tied`Aplikace podporuje pouze režim neplátce DPH.`}</DetailRowText>
            </DetailRowValue>
          </DetailRow>
          <SettingRow
            href={hrefOf('vat-note')}
            label={tied`Poznámka k DPH`}
            missing={tied`Zatím žádná.`}
            thing={tied`poznámku k DPH`}
          >
            {textValue(invoice.vatNote)}
          </SettingRow>
        </DetailRows>
      </DetailSection>
    )
  }
}
