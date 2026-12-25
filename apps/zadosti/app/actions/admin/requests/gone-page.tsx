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

type GoneWords = {
  /** For somebody who decides this kind alone. */
  alone: string
  /** One sentence among those of the other kinds. */
  among: string
}

const CHECK_ADDRESS = tied`Zkontrolujte adresu.`

/**
 * The kinds that say why a request may be gone: a donation goes with its decision, an enrolment six
 * months after it, an application for membership twelve months after it was sent.
 */
const WORDS: ReadonlyMap<string, GoneWords> = new Map([
  [
    DONATION_KIND.id,
    {
      alone: tied`Pokud jste přišli z upozornění, žádost už je nejspíš vyřízená. Vyřízené žádosti o potvrzení o daru se mažou.`,
      among: tied`Vyřízené žádosti o potvrzení o daru se mažou.`,
    },
  ],
  [
    ENROLMENT_KIND.id,
    {
      alone: tied`Přihlášky se mažou šest měsíců po rozhodnutí.`,
      among: tied`Přihlášky do redakce se mažou šest měsíců po rozhodnutí.`,
    },
  ],
  [
    MEMBERSHIP_KIND.id,
    {
      alone: tied`Pokud jste přišli z upozornění, přihláška už je nejspíš smazaná. Maže se 12 měsíců po odeslání, když do té doby není zapsané přijetí.`,
      among: tied`Přihlášky do spolku se mažou 12 měsíců po odeslání, když do té doby není zapsané přijetí.`,
    },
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
 */
export function GonePage(handle: Handle<{ kindIds: readonly string[] }>) {
  return () => {
    let { kindIds } = handle.props
    let [onlyKind, ...others] = kindIds
    let isAlone = others.length === 0
    let sentences = kindIds.map((id) => WORDS.get(id)?.[isAlone ? 'alone' : 'among'])
    let title = 'Žádost tu není'
    return (
      <Document title={title}>
        <CardPage>
          <SoloCard appName="Žádosti" title={title}>
            <SoloCardText>{[CHECK_ADDRESS, ...sentences].join(' ')}</SoloCardText>
            <ButtonLink
              data-rmx-document
              href={
                isAlone && onlyKind !== undefined
                  ? listHref({ kind: onlyKind, state: 'waiting' })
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
