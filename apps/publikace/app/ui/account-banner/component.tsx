import { accountBannerText } from '@vednemesicnik/server-kit/app-account/connection-words.ts'
import { AccountBanner as Banner } from '@vednemesicnik/ui/public/account-banner/component.tsx'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { WITHOUT_ACCOUNT } from '../../domain/drive-account.ts'
import { routes } from '../../routes.ts'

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

/** The banner over every screen of the editors-in-chief while the app cannot act on Drive (`14g`, `14c`). */
export function AccountBanner(handle: Handle<AccountBannerProps>) {
  return () => {
    let { expectedEmail, status } = handle.props
    if (status === 'connected') return null

    return (
      <Banner
        isByCard={hasAccountCard(getContext().url.pathname)}
        settingsHref={routes.settings.index.href()}
        status={status}
        text={accountBannerText(status, expectedEmail, WITHOUT_ACCOUNT)}
      />
    )
  }
}
