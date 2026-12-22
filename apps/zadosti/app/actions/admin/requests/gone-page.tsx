import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { DONATION_KIND, ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { Document } from '../../document.tsx'
import { listHref } from './list-href.ts'

type GoneWords = { back: string; text: string; title: string }

/**
 * The kinds that say why a request may be gone, in the order they are asked for: a donation goes
 * with its decision, an enrolment six months after it.
 */
const WORDS = {
  [DONATION_KIND.id]: {
    back: tied`Na žádosti`,
    text: tied`Zkontrolujte adresu. Pokud jste přišli z upozornění, žádost už je nejspíš vyřízená. Vyřízené žádosti o potvrzení o daru se mažou.`,
    title: 'Žádost tu není',
  },
  [ENROLMENT_KIND.id]: {
    back: tied`Na přihlášky`,
    text: tied`Zkontrolujte adresu. Přihlášky se mažou šest měsíců po rozhodnutí.`,
    title: 'Přihláška tu není',
  },
} satisfies Record<string, GoneWords>

export const GONE_KINDS: readonly string[] = Object.keys(WORDS)

/**
 * `21e`: an address with no request to open, for whoever decides a kind whose requests get
 * deleted. The whole group gets the notice, and whoever opens it later may find the request gone,
 * which a plain _Stránka nenalezena_ would make look like a broken link.
 *
 * @param props.kindId One of `GONE_KINDS`.
 */
export function GonePage(handle: Handle<{ kindId: string }>) {
  return () => {
    let { kindId } = handle.props
    let words = WORDS[kindId]
    return (
      <Document title={words.title}>
        <CardPage>
          <SoloCard appName="Žádosti" title={words.title}>
            <SoloCardText>{words.text}</SoloCardText>
            <ButtonLink data-rmx-document href={listHref({ kind: kindId, state: 'waiting' })}>
              {words.back}
            </ButtonLink>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
