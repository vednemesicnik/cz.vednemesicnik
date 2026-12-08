import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'
import { VdmLogo } from '../vdm-logo/component.tsx'
import { Wordmark } from '../wordmark/component.tsx'

export type BrandHeadProps = {
  /** The app's name under the magazine's: _Publikace_, _Účty_. */
  appName: string
}

/* The design system's `.vdm-brandhead`: the row above a hairline, which scrolls away with the
   page. The design system's `__end` part has no use yet, so the row holds the brand alone. The
   name is the wordmark at the panel's size, its letters mirrored as everywhere the apps name the
   magazine. */
const headStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  gap: '10px',
  padding: '20px 32px 14px',
  [PHONE]: { padding: '16px 20px 12px' },
})

const namesStyle = css({ display: 'flex', flexDirection: 'column', lineHeight: 1.2 })

const appNameStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/**
 * The head of a page that stands without the panel: the magazine's mark, its name and the app's
 * under it, as a shared link's page and the applicant's form draw it.
 */
export function BrandHead(handle: Handle<BrandHeadProps>) {
  return () => (
    <header data-brand-head="" mix={headStyle}>
      <VdmLogo size={30} />
      <span mix={namesStyle}>
        <Wordmark />
        <span mix={appNameStyle}>{handle.props.appName}</span>
      </span>
    </header>
  )
}
