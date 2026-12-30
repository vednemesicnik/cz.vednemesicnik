import { AccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import { accountBannerText } from '@vednemesicnik/server-kit/app-account/connection-words.ts'
import { AccountBanner as Banner } from '@vednemesicnik/ui/public/account-banner/component.tsx'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { WITHOUT_ACCOUNT } from '../../domain/app-account.ts'
import { routes } from '../../routes.ts'

/**
 * The banner over every screen of the administrator while no admission can be recorded for want of
 * the app's account (`20z`). Settings and its dialogs hold the account's card.
 */
export function AccountBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let account = context.get(AccountStatus)
    if (account === null || account.status === 'connected') return null

    let { expectedEmail, status } = account
    let settingsHref = routes.admin.settings.index.href()
    return (
      <Banner
        isByCard={context.url.pathname.startsWith(settingsHref)}
        settingsHref={settingsHref}
        status={status}
        text={accountBannerText(status, expectedEmail, WITHOUT_ACCOUNT)}
      />
    )
  }
}
