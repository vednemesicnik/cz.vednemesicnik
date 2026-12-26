import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { DONATION_KIND, ENROLMENT_KIND, MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'
import { listHref } from './list-href.ts'
import type { QueueView } from './queue-view.ts'

const CHECK_ADDRESS = tied`Zkontrolujte adresu.`

/**
 * The kinds that say why a request may be gone: a donation goes with its decision, an enrolment six
 * months after it, an application for membership with its end, or twelve months after it was sent.
 */
const WORDS: ReadonlyMap<string, string> = new Map([
  [DONATION_KIND.id, tied`Vyřízené žádosti o potvrzení o daru se mažou.`],
  [ENROLMENT_KIND.id, tied`Přihlášky do redakce se mažou šest měsíců po rozhodnutí.`],
  [
    MEMBERSHIP_KIND.id,
    tied`Přihlášky do spolku tu po zapsání přijetí ani po uzavření bez přijetí nezůstávají. Jinak se smažou 12 měsíců po odeslání.`,
  ],
])

/** The kinds somebody decides whose requests get deleted. */
export function goneKindsOf(decides: (kindId: string) => boolean): string[] {
  return [...WORDS.keys()].filter(decides)
}

/**
 * `21e`, `23d`: an address with no request to open, for whoever decides a kind whose requests get
 * deleted. The whole group gets the notice, and whoever opens it later may find the request gone,
 * which a plain _Stránka nenalezena_ would make look like a broken link. The page does not know
 * which kind the address led to, so it says how each kind the person decides goes.
 *
 * @param props.kindIds From `goneKindsOf`, one at least.
 * @param props.view Where in the queue the address came from, when it can be no other queue.
 */
export function GonePage(handle: Handle<{ kindIds: readonly string[]; view?: QueueView | null }>) {
  return () => {
    let { kindIds, view } = handle.props
    let [onlyKind, ...others] = kindIds
    let sentences = kindIds.map((id) => WORDS.get(id))
    let title = 'Žádost tu není'
    return (
      <Document title={title}>
        <CardPage>
          <SoloCard appName="Žádosti" title={title}>
            <SoloCardText>{[CHECK_ADDRESS, ...sentences].join(' ')}</SoloCardText>
            <ButtonLink
              data-rmx-document
              href={
                onlyKind !== undefined && others.length === 0
                  ? listHref({ kind: onlyKind, ...(view ?? { state: 'waiting' }) })
                  : routes.admin.index.href()
              }
            >
              {tied`Na žádosti`}
            </ButtonLink>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
