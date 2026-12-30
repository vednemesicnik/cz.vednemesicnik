import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { today } from '../../../domain/dates.ts'
import type { Editor } from '../../../middleware/auth.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import type { AppContext } from '../../../router.ts'
import { RulePage, type RulePageProps } from './rule-page.tsx'
import type { RuleRecord } from './rule-record.ts'

/** What the page reads of an action's context. Loose, since the actions' contexts differ. */
type PageContext = {
  auth: { identity: Editor }
  get(key: unknown): unknown
  render: AppContext['render']
}

/** Draws the page of a standing order, with the question an act asks over it. */
export async function renderRule(
  context: PageContext,
  record: RuleRecord,
  question?: RulePageProps['question'],
): Promise<Response> {
  let repository = context.get(Repository) as InvoiceRepository
  let [personNames, settings] = await Promise.all([
    repository.getPersonNames(),
    repository.getSettings(),
  ])
  let signer =
    settings.signingPersonId === null ? null : await repository.getPerson(settings.signingPersonId)

  return context.render(
    <RulePage
      editor={context.auth.identity}
      personNames={personNames}
      question={question}
      record={record}
      settings={settings}
      signerName={signer?.displayName ?? null}
      today={today()}
    />,
  )
}
