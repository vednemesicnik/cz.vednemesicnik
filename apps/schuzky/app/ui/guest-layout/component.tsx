import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { BrandHead } from '@vednemesicnik/ui/public/brand-head/component.tsx'
import { BrandHeadEnd } from '@vednemesicnik/ui/public/brand-head-end/component.tsx'
import { FootedPage } from '@vednemesicnik/ui/public/footed-page/component.tsx'
import { GROWING_PAGE_COLUMN, PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { INVITED_MANUAL } from '../invited-manual.ts'
import { TALLEST_TOAST } from '../tallest-toast.ts'

export type GuestLayoutProps = {
  children?: RemixNode
  /**
   * The address the invitation went to, whose vote the page casts; none for a visitor through
   * the open link, who is nobody until the e-mail confirms them (`17c`).
   */
  email?: string
  /** A page as wide as its widest block, up to the window (`31a`). */
  isGrowing?: boolean
  /**
   * Whether voting still runs, so the row says _Hlasujete jako_; once it ends it says only whose
   * link it is, _Host_ (`13h`, `14e`; copy `qid6ne56`). Voting unless said otherwise.
   */
  isVoting?: boolean
  /** The report the previous request left for this page. */
  toast?: PageToast
}

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/* The meeting's page grows with its overview of votes (`31a`). */
const growingMainStyle = css({ ...GROWING_PAGE_COLUMN, ...TOAST_ROOM })

/**
 * A guest's page (`13b`): no panel and no _Odhlásit se_, since the link opens this one meeting
 * and nothing else; the brand row above says whose vote it is, so a forwarded link shows, and
 * the page ends with the way to the invited's chapter of the manual (`30b`).
 */
export function GuestLayout(handle: Handle<GuestLayoutProps>) {
  return () => {
    let { children, email, isGrowing = false, isVoting = true, toast } = handle.props
    return (
      <FootedPage manualHref={INVITED_MANUAL}>
        <BrandHead appName="Schůzky">
          {email === undefined ? null : (
            <BrandHeadEnd>
              {isVoting ? 'Hlasujete jako ' : 'Host · '}
              <strong>{email}</strong>
            </BrandHeadEnd>
          )}
        </BrandHead>
        <main mix={isGrowing ? growingMainStyle : mainStyle}>
          {children}
          <PageToasts tallest={TALLEST_TOAST} toast={toast} />
        </main>
      </FootedPage>
    )
  }
}
