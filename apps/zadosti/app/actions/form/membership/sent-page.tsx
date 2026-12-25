import { membershipMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'
import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { Document } from '../../document.tsx'
import { MAGAZINE_URL } from '../magazine.ts'
import { ApplicationCode } from './application-code.tsx'

export type MembershipSentPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  email: string
  /** The application just sent, or the one already waiting, with the date it started to. */
  outcome: { applicationCode: string; kind: 'sent' } | { kind: 'waiting'; since: string }
}

/** `10w` after the application is sent, `10s` when another from the address waits already. */
export function MembershipSentPage(handle: Handle<MembershipSentPageProps>) {
  return () => {
    let { domain, email, outcome } = handle.props
    let title = outcome.kind === 'sent' ? tied`Přihláška je odeslaná` : tied`Přihláška už čeká`
    let mailbox = <EmailAddress email={membershipMailbox(domain)} />

    return (
      <Document isUnlisted title={title}>
        <CardPage>
          <SoloCard title={title}>
            {outcome.kind === 'sent' ? (
              <>
                <SoloCardText>
                  {tied`O přijetí rozhodne spolek. Odesláním přihlášky členství nevzniká.`}
                </SoloCardText>
                <SoloCardText>
                  {tied`Pokud vás spolek přijme, pošle vám potvrzení na `}
                  <EmailAddress email={email} />.
                </SoloCardText>
                <ApplicationCode code={outcome.applicationCode} />
                <SoloCardText>
                  {tied`S dotazy pište na `}
                  {mailbox}.
                </SoloCardText>
              </>
            ) : (
              <>
                <SoloCardText>
                  {tied`Od ${outcome.since} čeká na rozhodnutí spolku přihláška s kontaktním e-mailem `}
                  <EmailAddress email={email} />
                  {tied`. Další přihláška nevznikla. Platí údaje z původní přihlášky.`}
                </SoloCardText>
                <SoloCardText>
                  {tied`Potřebujete v ní něco opravit? Napište na `}
                  {mailbox}.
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
