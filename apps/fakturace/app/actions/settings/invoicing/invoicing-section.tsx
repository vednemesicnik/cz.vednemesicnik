import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { groupedIban } from '../../../domain/iban.ts'
import type { Settings } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { days } from '../../../ui/public/plurals.ts'
import { SettingRow, textValue } from '../values/setting-row.tsx'

const hrefOf = (value: string) => routes.settings.invoicing.ask.href({ value })

const QR_NOTE = tied`Z IBANu se vytváří QR kód pro platbu na dokladu.`

/** _Vystavování faktur_ (`9a`): what a document says about being paid. */
export function InvoicingSection(handle: Handle<{ settings: Settings }>) {
  return () => {
    let { invoice, supplier } = handle.props.settings
    let { accountNumber, iban } = supplier
    /* The number may be left out, and the IBAN alone then says where to pay. */
    let shownAccount = accountNumber === '' && iban !== '' ? groupedIban(iban) : accountNumber

    return (
      <DetailSection titleId="invoicing-title">
        <DetailSectionTitle>{tied`Vystavování faktur`}</DetailSectionTitle>
        <AccessLead>
          {tied`Faktura dostane číslo při vystavení. Pak už ho nelze změnit. Každý rok začíná číslování 1. ledna znovu.`}
        </AccessLead>
        <DetailRows>
          <SettingRow
            href={hrefOf('bank-account')}
            label={tied`Bankovní účet`}
            missing={tied`Zatím žádný.`}
            note={
              accountNumber === '' || iban === ''
                ? QR_NOTE
                : `${tied`IBAN ${groupedIban(iban)}.`} ${QR_NOTE}`
            }
            thing={tied`bankovní účet`}
          >
            {textValue(shownAccount)}
          </SettingRow>
          <SettingRow href={hrefOf('due-days')} label="Splatnost" thing="splatnost">
            <span>{days(invoice.dueDays)}</span>
          </SettingRow>
          <SettingRow
            href={hrefOf('footer')}
            label={tied`Text v patičce faktury`}
            missing={tied`Zatím žádný.`}
            thing={tied`text v patičce faktury`}
          >
            {textValue(invoice.footer)}
          </SettingRow>
          <SettingRow
            href={hrefOf('payment-qr')}
            label={tied`QR platba na faktuře`}
            thing={tied`QR platbu na faktuře`}
          >
            <span>{invoice.qrOnInvoice ? 'Ano' : 'Ne'}</span>
          </SettingRow>
        </DetailRows>
      </DetailSection>
    )
  }
}
