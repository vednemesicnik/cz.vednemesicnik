import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { donationsMailbox } from '../../../domain/mailboxes.ts'
import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'

export type DonationSentPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  email: string
  /** A new request, or the one already waiting, with the date it started to. */
  outcome: { kind: 'sent' } | { kind: 'waiting'; since: string }
  year: number
}

/**
 * `10m`: after the right code. The confirmation comes by e-mail and the app shows the donor
 * nothing more, so the card says where it comes, when to ask and whom. A request is for one year.
 */
export function DonationSentPage(handle: Handle<DonationSentPageProps>) {
  return () => {
    let { domain, email, outcome, year } = handle.props
    let mailbox = donationsMailbox(domain)
    let title = outcome.kind === 'sent' ? 'Žádost je odeslaná' : 'Žádost už čeká'

    return (
      <Document title={title}>
        <CardPage>
          <SoloCard title={title}>
            {outcome.kind === 'sent' ? (
              <SoloCardText>
                {tied`Na adresu `}
                <EmailAddress email={email} />
                {tied` spolek pošle potvrzení o daru za rok ${year} nebo vysvětlení, proč ho nemůže vystavit.`}
              </SoloCardText>
            ) : (
              <SoloCardText>
                {tied`Žádost o potvrzení o daru za rok ${year} čeká na vyřízení od ${outcome.since}. Další žádost se nevytvořila. Na adresu `}
                <EmailAddress email={email} />
                {tied` spolek pošle potvrzení nebo vysvětlení, proč ho nemůže vystavit.`}
              </SoloCardText>
            )}
            <SoloCardText>
              {tied`Pokud potřebujete něco opravit nebo do dvou týdnů od podání žádosti nic nepřijde, napište na `}
              <Link href={`mailto:${mailbox}`}>
                <EmailAddress email={mailbox} />
              </Link>
              .
            </SoloCardText>
            <ButtonLink href={routes.form.donation.index.href()} variant="outline">
              {tied`Požádat za jiný rok`}
            </ButtonLink>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
