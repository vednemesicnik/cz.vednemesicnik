import type { Handle } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/card-page/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/sign-in-card/component.tsx'
import { SignInText } from '@vednemesicnik/ui/sign-in-text/component.tsx'

import type { EntrySource } from '../../domain/entry-sources.ts'
import { Document } from '../document.tsx'

export type SentPageProps = {
  email: string
  /** `10c` for a new request; `10d` with the date the waiting one was sent. */
  outcome: { kind: 'sent' } | { kind: 'waiting'; since: string }
  source: EntrySource | null
}

/**
 * `10c` and `10d`: after the right code. Each says only the next step, who writes and where; the
 * way back is there only for a person another app sent here.
 */
export function SentPage(handle: Handle<SentPageProps>) {
  return () => {
    let { email, outcome, source } = handle.props
    let back =
      source === null ? null : (
        <ButtonLink href={source.url} isFullWidth>
          {source.label}
        </ButtonLink>
      )

    return (
      <Document title={outcome.kind === 'sent' ? 'Žádost je odeslaná' : 'Žádost už čeká'}>
        <CardPage>
          {outcome.kind === 'sent' ? (
            <SignInCard title="Žádost je odeslaná">
              <SignInText>{tied`Zpráva o vyřízení žádosti se odešle na ${email}.`}</SignInText>
              {back}
            </SignInCard>
          ) : (
            <SignInCard title="Žádost už čeká">
              <SignInText>
                {tied`Žádost s kontaktním e-mailem ${email} čeká na vyřízení od ${outcome.since}.`}
              </SignInText>
              {back}
            </SignInCard>
          )}
        </CardPage>
      </Document>
    )
  }
}
