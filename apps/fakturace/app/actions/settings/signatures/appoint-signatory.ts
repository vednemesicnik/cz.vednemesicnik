import { formText, roleLost } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import type { SignerStanding } from '../../../domain/scheduled-act.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import type { SignaturesDependencies } from './dependencies.ts'
import { NOBODY, SIGNATORY_FIELD } from './signatory-dialog.tsx'

const GONE = tied`Vyberte znovu. Původně vybraný člověk už v seznamu není.`

/** Why somebody cannot be appointed now, `null` when they can. */
function refusalOf(standing: SignerStanding, name: string): string | null {
  if (standing === 'member') return null
  return standing === 'outside'
    ? tied`Vyberte někoho jiného. ${name} není v žádné ze skupin s přístupem.`
    : tied`Zkuste výběr uložit za chvíli znovu. Členství teď nelze ověřit.`
}

/** The choice of who signs for the association, over the page (`9a`). */
export function createAskSignatoryAction({
  renderSettings,
}: Pick<SignaturesDependencies, 'renderSettings'>) {
  return createAction(routes.settings.signatures.askSignatory, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let repository = context.get(Repository) as InvoiceRepository
      let [people, settings] = await Promise.all([
        repository.listPeople(),
        repository.getSettings(),
      ])
      return renderSettings(context, context.auth.identity, {
        question: {
          error: null,
          kind: 'signatory',
          people,
          selected: settings.signingPersonId ?? NOBODY,
        },
      })
    },
  })
}

/**
 * Its _Uložit_. Somebody in none of the access groups is refused, since nothing would be issued under
 * them; the membership service is asked before the change, which holds the store's only connection.
 */
export function createAppointSignatoryAction({
  askSignerStanding,
  renderSettings,
}: Pick<SignaturesDependencies, 'askSignerStanding' | 'renderSettings'>) {
  return createAction(routes.settings.signatures.appointSignatory, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let editor = context.auth.identity
      let repository = context.get(Repository) as InvoiceRepository
      let selected = formText(context, SIGNATORY_FIELD)
      let refuse = async (error: string) =>
        renderSettings(
          context,
          editor,
          {
            question: { error, kind: 'signatory', people: await repository.listPeople(), selected },
          },
          { status: 400 },
        )

      let personId: string | null = null
      if (selected !== NOBODY) {
        let person = await repository.getPerson(selected)
        if (person === null) return refuse(GONE)
        let refusal = refusalOf(await askSignerStanding(person.email), person.displayName)
        if (refusal !== null) return refuse(refusal)
        personId = person.id
      }

      let result = await repository.appointSigner(editor.email, personId)
      if (result === 'not-admin') return roleLost(context, routes.invoices.index.href())
      if (result === 'gone') return refuse(GONE)

      flashToast(context, { message: 'Nastavení uloženo', tone: 'neutral' })
      return redirect(routes.settings.index.href(), 303)
    },
  })
}
