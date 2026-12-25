import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type AccountNeededProps = {
  /** Who can connect the account; `null` for somebody who can do it themselves. */
  administrator: string | null
  /** An admission that was begun waits to be finished, not to be recorded (`23g`). */
  isFinishing: boolean
}

/** In place of the button that writes to Google while the app has no connected account (`23f`). */
export function AccountNeeded(handle: Handle<AccountNeededProps>) {
  return () => {
    let { administrator, isFinishing } = handle.props
    return (
      <Callout tone="warning">
        <CalloutTitle>
          {isFinishing ? tied`Přijetí teď nejde dokončit` : tied`Přijetí teď nejde zapsat`}
        </CalloutTitle>
        <span>
          {administrator === null ? (
            tied`Připojte v Nastavení účet aplikace. Přihláška čeká dál.`
          ) : (
            <>
              {tied`Požádejte správce (`}
              <EmailAddress email={administrator} />
              {tied`) o připojení účtu aplikace v Nastavení. Přihláška čeká dál.`}
            </>
          )}
        </span>
      </Callout>
    )
  }
}
