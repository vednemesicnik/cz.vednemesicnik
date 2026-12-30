import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { InvoiceEvent, RefusedSigner } from '../../../domain/invoice.ts'

/** Why a standing order did not issue under its signer, after the dash of the history's line. */
export function signerInHistory({ name, standing }: RefusedSigner): string {
  return standing === 'outside'
    ? tied`účet ${name} nebyl v žádné ze skupin s přístupem`
    : tied`členství účtu ${name} nešlo ověřit`
}

/**
 * What the band of a draft says of its signer (`7p`): the step first, then the reason, as it stood
 * on the day.
 *
 * `null` for a signer the rule never waited for: the address was missing that day, so the draft was
 * left at once and the unanswered check was not the reason.
 */
export function signerInBand(created: Pick<InvoiceEvent, 'detail' | 'signer'>): string | null {
  let { detail, signer } = created
  if (signer === null) return null
  if (signer.standing === 'outside') {
    return tied`Vystavte fakturu sami. Na dokladu bude vaše jméno a podpis, pokud ho máte nahraný. Účet ${signer.name}, který za spolek podepisuje, nebyl při pokusu o vystavení v žádné ze skupin s přístupem.`
  }
  if (detail !== '') return null
  return tied`Vystavte fakturu sami. Na dokladu bude vaše jméno a podpis, pokud ho máte nahraný. Celých 24 hodin se nepodařilo ověřit, jestli je účet ${signer.name}, který za spolek podepisuje, v některé ze skupin s přístupem.`
}

/** The same with the customer's address missing too, which stops a person as well. */
export function signerWithoutAddress({ name, standing }: RefusedSigner): string {
  let start =
    'Doplňte adresu odběratele a fakturu vystavte sami. Pravidlu opakování chyběla adresa.'
  return standing === 'outside'
    ? tied`${start} Účet ${name}, který za spolek podepisuje, navíc nebyl v žádné ze skupin s přístupem.`
    : tied`${start} Navíc se nepodařilo ověřit členství účtu ${name}, který za spolek podepisuje.`
}
