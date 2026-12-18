import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { BrandHead } from '@vednemesicnik/ui/public/brand-head/component.tsx'
import { FootedPage } from '@vednemesicnik/ui/public/footed-page/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

import { APPLICANTS_MANUAL } from './applicants-manual.ts'

export type RequestFrameProps = { children?: RemixNode }

/* `.wrap` and, on a phone, `.pwrap` (`10e`): one column of 640 px in the middle. */
const columnStyle = css({
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  margin: '0 auto',
  maxWidth: '640px',
  padding: '40px 24px 48px',
  width: '100%',
  [PHONE]: { gap: '20px', padding: '24px 20px 32px' },
})

/**
 * The applicant's form page (`10a`, `10e`): the association's mark over one column, and at the
 * page's end the way to the applicants' chapter of the manual (`30b`).
 */
export function RequestFrame(handle: Handle<RequestFrameProps>) {
  return () => (
    <FootedPage manualHref={APPLICANTS_MANUAL}>
      <BrandHead appName="Účty" />
      <main mix={columnStyle}>{handle.props.children}</main>
    </FootedPage>
  )
}
