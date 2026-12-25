import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { BrandHead } from '@vednemesicnik/ui/public/brand-head/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

export type RequestFrameProps = {
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`10x`), so focus
   * and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
}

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

/** The applicant's form page (`10a`, `10e`): the association's mark over one column. */
export function RequestFrame(handle: Handle<RequestFrameProps>) {
  return () => (
    <div inert={handle.props.isInert === true ? true : undefined}>
      <BrandHead appName="Žádosti" />
      <main mix={columnStyle}>{handle.props.children}</main>
    </div>
  )
}
