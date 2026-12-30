import { AccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import { accountBannerText } from '@vednemesicnik/server-kit/app-account/connection-words.ts'
import { AccountBanner as Banner } from '@vednemesicnik/ui/public/account-banner/component.tsx'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { WITHOUT_ACCOUNT } from '../../domain/app-account.ts'
import { routes } from '../../routes.ts'

/* The pages of Settings without the account's card. A refused form and a question draw the page
   with it at addresses of their own. */
const PAGES_WITHOUT_CARD = [
  routes.settings.changes,
  routes.settings.email,
  routes.settings.jobs.index,
  routes.settings.units,
].map((page) => page.href())

/** Whether the page at `pathname` is Settings itself, which holds the account's card. */
function hasAccountCard(pathname: string): boolean {
  return (
    pathname.startsWith(routes.settings.index.href()) &&
    !PAGES_WITHOUT_CARD.includes(pathname) &&
    !pathname.startsWith(`${routes.settings.jobs.index.href()}/`)
  )
}

/** The banner over every page of an administrator while the app cannot work as its account. */
export function AccountBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let account = context.get(AccountStatus)
    if (account === null || account.status === 'connected') return null

    let { expectedEmail, status } = account
    return (
      <Banner
        isByCard={hasAccountCard(context.url.pathname)}
        settingsHref={routes.settings.index.href()}
        status={status}
        text={accountBannerText(status, expectedEmail, WITHOUT_ACCOUNT)}
      />
    )
  }
}
