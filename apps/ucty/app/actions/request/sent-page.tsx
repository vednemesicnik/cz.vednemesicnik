import type { Handle } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'

import { APPLICANTS_MANUAL } from './applicants-manual.ts'
import type { EntrySource } from '../../domain/entry-sources.ts'
import { Document } from '../document.tsx'

export type SentPageProps = {
  email: string
  /** `10c` for a new request; `10d` with the date the waiting one was sent. */
  outcome: { kind: 'sent' } | { kind: 'waiting'; since: string }
  source: EntrySource | null
}

/**
 * `10c` and `10d`: after the right code. Each says only the next step, who writes and where. A
 * person another app sent here reads how to get back to it; nothing links back, since the app
 * holds no way into what they came from.
 */
export function SentPage(handle: Handle<SentPageProps>) {
  return () => {
    let { email, outcome, source } = handle.props
    let back = source === null ? null : <SoloCardText>{source.returnHint}</SoloCardText>

    return (
      <Document title={outcome.kind === 'sent' ? 'Žádost je odeslaná' : 'Žádost už čeká'}>
        <CardPage manualHref={APPLICANTS_MANUAL}>
          {outcome.kind === 'sent' ? (
            <SoloCard title="Žádost je odeslaná">
              <SoloCardText>{tied`Zpráva o vyřízení žádosti se odešle na ${email}.`}</SoloCardText>
              {back}
            </SoloCard>
          ) : (
            <SoloCard title="Žádost už čeká">
              <SoloCardText>
                {tied`Žádost s kontaktním e-mailem ${email} čeká na vyřízení od ${outcome.since}.`}
              </SoloCardText>
              {back}
            </SoloCard>
          )}
        </CardPage>
      </Document>
    )
  }
}
