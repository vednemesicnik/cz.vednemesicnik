import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { disconnectedBanner, notConnectedBanner } from '../../domain/app-account.ts'
import { AccountStatus } from '../../middleware/app-account.server.ts'
import { routes } from '../../routes.ts'

/** Whether the page at `pathname` is Settings itself, which holds the account's card. */
function hasAccountCard(pathname: string): boolean {
  return (
    pathname.startsWith(routes.settings.index.href()) &&
    !pathname.startsWith(routes.settings.jobs.index.href())
  )
}

/**
 * The banner over every screen of an administrator while the app cannot work as its account
 * (`16c`). Warning while the account was never connected, because it waits for them and nothing
 * went wrong; error once Google stopped accepting it. No close: it lasts as long as the state does.
 */
export function AccountBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let account = context.get(AccountStatus)
    if (account === null || account.status === 'connected') return null

    let { expectedEmail, status } = account
    let isNew = status === 'not-connected'
    let isByCard = hasAccountCard(context.url.pathname)

    return (
      <Callout tone={isNew ? 'warning' : 'error'}>
        <p style={{ margin: '0 0 8px' }}>
          {isNew ? notConnectedBanner(expectedEmail) : disconnectedBanner(expectedEmail)}
        </p>
        <CalloutActions>
          {/* A whole page, so the browser itself jumps to the card. */}
          <ButtonLink
            data-rmx-document
            href={isByCard ? '#accounts' : `${routes.settings.index.href()}#accounts`}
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
