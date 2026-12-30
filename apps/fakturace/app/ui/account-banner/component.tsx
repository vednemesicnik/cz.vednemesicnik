import { AccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import { accountBannerText } from '@vednemesicnik/server-kit/app-account/connection-words.ts'
import { AccountBanner as Banner } from '@vednemesicnik/ui/public/account-banner/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { WITHOUT_ACCOUNT } from '../../domain/app-account.ts'
import { routes } from '../../routes.ts'
import { SharedLook } from '../shared-look/component.tsx'

const bannerRowStyle = css({ marginBottom: '18px' })

/** The banner over every page of an administrator while the app cannot work as its account. */
export function AccountBanner(_handle: Handle) {
  return () => {
    let context = getContext()
    let account = context.get(AccountStatus)
    if (account === null || account.status === 'connected') return null

    let settingsHref = routes.settings.index.href()
    let { expectedEmail, status } = account
    return (
      <div mix={bannerRowStyle}>
        <SharedLook>
          <Banner
            isByCard={context.url.pathname === settingsHref}
            settingsHref={settingsHref}
            status={status}
            text={accountBannerText(status, expectedEmail, WITHOUT_ACCOUNT)}
          />
        </SharedLook>
      </div>
    )
  }
}
