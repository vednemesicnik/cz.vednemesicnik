import type { NoticeAnswer } from '@vednemesicnik/ui/public/notice-check/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { createAction } from 'remix/router'

import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { today } from '../../../domain/dates.ts'
import { countIssuingPlans } from '../../../domain/recurrence.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { recurrencePlansGenitive } from '../../../ui/public/plurals.ts'
import type { SignaturesDependencies } from './dependencies.ts'

/** No group is listed, so nobody can be in one: it matters once a rule has an invoice to issue. */
function withoutGroup(name: string, issuingPlans: number): string | null {
  if (issuingPlans === 0) return null
  return tied`V sekci Přístup přidejte skupinu, ve které je účet ${name}. Faktury z ${recurrencePlansGenitive(issuingPlans)} zatím zůstávají jako koncepty.`
}

function outsideGroups(name: string, issuingPlans: number): string {
  let sentence = tied`Zkontrolujte skupiny v sekci Přístup a výběr podepisujícího. ${name} už není v žádné ze skupin s přístupem.`
  if (issuingPlans === 0) return sentence
  return tied`${sentence} Faktury z ${recurrencePlansGenitive(issuingPlans)} proto zůstávají jako koncepty.`
}

/**
 * Whether whoever signs for the association is still in an access group (`9n`), for the page that
 * asks once it is drawn. A service that does not answer says nothing about it, so neither does this.
 */
export function createCheckSignatoryAction({
  accessGroups,
  askSignerStanding,
}: Pick<SignaturesDependencies, 'accessGroups' | 'askSignerStanding'>) {
  function answer(text: string | null): Response {
    let body: NoticeAnswer = { notice: text === null ? null : { text, tone: 'warning' } }
    return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
  }

  return createAction(routes.settings.signatures.checkSignatory, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let repository = context.get(Repository) as InvoiceRepository
      let { signingPersonId } = await repository.getSettings()
      let signer = signingPersonId === null ? null : await repository.getPerson(signingPersonId)
      if (signer === null) return answer(null)

      let [groups, plans] = await Promise.all([
        accessGroups.emails(),
        repository.listRecurrencePlans(),
      ])
      let issuingPlans = countIssuingPlans(plans, today())
      if ([...groups].length === 0) return answer(withoutGroup(signer.displayName, issuingPlans))

      let standing = await askSignerStanding(signer.email)
      return answer(standing === 'outside' ? outsideGroups(signer.displayName, issuingPlans) : null)
    },
  })
}
