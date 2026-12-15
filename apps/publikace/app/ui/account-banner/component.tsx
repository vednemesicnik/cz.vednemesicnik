import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { disconnectedBanner, notConnectedBanner } from '../../domain/drive-account.ts'
import { routes } from '../../routes.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type AccountBannerProps = {
  /** `publikace.app@…`: the account the sentence names. */
  expectedEmail: string
  status: 'connected' | 'disconnected' | 'not-connected'
}

/**
 * Whether the page at `pathname` is Settings itself, which holds the account's card: its
 * dialogs are drawn over it, the background jobs' pages are not.
 */
function hasAccountCard(pathname: string): boolean {
  return (
    pathname.startsWith(routes.settings.index.href()) &&
    !pathname.startsWith(routes.settings.jobs.index.href())
  )
}

/**
 * The banner over every screen of the editors-in-chief while the app cannot act on Drive
 * (`14g`, `14c`). Warning while the account was never connected, because it waits for you and
 * nothing went wrong; error once Google stopped accepting it. No close: it lasts as long as the
 * state does. By the card the action jumps to it instead of opening the page it is already on.
 */
export function AccountBanner(handle: Handle<AccountBannerProps>) {
  return () => {
    let { expectedEmail, status } = handle.props
    if (status === 'connected') return null

    let isByCard = hasAccountCard(getContext().url.pathname)
    let href = isByCard ? '#accounts' : `${routes.settings.index.href()}#accounts`

    return (
      <Callout tone={status === 'not-connected' ? 'warning' : 'error'}>
        <p style={{ margin: '0 0 8px' }}>
          {status === 'not-connected'
            ? notConnectedBanner(expectedEmail)
            : disconnectedBanner(expectedEmail)}
        </p>
        <CalloutActions>
          {/* A whole page, so the browser itself jumps to the card. */}
          <ButtonLink data-rmx-document href={href} size="sm" variant="outline">
            {isByCard ? tied`Přejít k účtu` : 'Do Nastavení'}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
