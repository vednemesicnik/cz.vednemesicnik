import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { Document } from '../../document.tsx'

export type EnrolmentSentPageProps = {
  email: string
  /** A new enrolment, or the one already waiting, with the date it started to. */
  outcome: { kind: 'sent' } | { kind: 'waiting'; since: string }
}

/* The magazine itself, which somebody who came by a leaflet may not know yet. */
const MAGAZINE_URL = 'https://vednemesicnik.cz'

/**
 * `10p`: after the right code. It says who decides and that the result comes either way, and
 * nothing of the newsroom's roster: somebody already on it gets the same card.
 */
export function EnrolmentSentPage(handle: Handle<EnrolmentSentPageProps>) {
  return () => {
    let { email, outcome } = handle.props
    let title = outcome.kind === 'sent' ? 'Přihláška je odeslaná' : 'Přihláška už čeká'

    return (
      <Document title={title}>
        <CardPage>
          <SoloCard title={title}>
            {outcome.kind === 'sent' ? (
              <>
                <SoloCardText>
                  {tied`O přijetí do redakce rozhodne šéfredakce. Předtím vás může kontaktovat.`}
                </SoloCardText>
                <SoloCardText>
                  {tied`Výsledek se odešle na `}
                  <EmailAddress email={email} />
                  {tied`, i když vás redakce nepřijme.`}
                </SoloCardText>
              </>
            ) : (
              <>
                <SoloCardText>
                  {tied`Od ${outcome.since} čeká na rozhodnutí šéfredakce přihláška s kontaktním e-mailem `}
                  <EmailAddress email={email} />
                  {tied`. Další přihláška nevznikla. Platí údaje z první přihlášky.`}
                </SoloCardText>
                <SoloCardText>
                  {tied`Výsledek se na tuto adresu odešle, i když vás redakce nepřijme.`}
                </SoloCardText>
              </>
            )}
            <ButtonLink href={MAGAZINE_URL} variant="outline">
              Číst články
            </ButtonLink>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
