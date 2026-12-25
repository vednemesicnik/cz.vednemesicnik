import type { Handle } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { CalloutActions } from '../callout-actions/component.tsx'
import { Callout } from '../callout/component.tsx'
import { tied } from '../typography.ts'

export type AccountBannerProps = {
  /** Whether the page itself holds the account's card, under `#accounts`. */
  isByCard: boolean
  /** The page of Settings that holds the card. */
  settingsHref: string
  status: 'disconnected' | 'not-connected'
  /** What to do and what does not work until then. */
  text: string
}

/**
 * The banner over the screens of whoever connects the app's Google account, while the app cannot
 * work as it. Warning while the account was never connected, because it waits for them and nothing
 * went wrong; error once Google stopped accepting it. No close: it lasts as long as the state
 * does. By the card the action jumps to it instead of opening the page it is already on.
 */
export function AccountBanner(handle: Handle<AccountBannerProps>) {
  return () => {
    let { isByCard, settingsHref, status, text } = handle.props
    return (
      <Callout tone={status === 'not-connected' ? 'warning' : 'error'}>
        <p style={{ margin: '0 0 8px' }}>{text}</p>
        <CalloutActions>
          {/* A whole page, so the browser itself jumps to the card. */}
          <ButtonLink
            data-rmx-document
            href={isByCard ? '#accounts' : `${settingsHref}#accounts`}
            size="sm"
            variant="outline"
          >
            {isByCard ? tied`Přejít k účtu` : 'Do Nastavení'}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
