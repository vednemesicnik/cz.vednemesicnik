import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/page-column.ts'
import { VdmLogo } from '@vednemesicnik/ui/vdm-logo/component.tsx'

export type RequestFrameProps = { children?: RemixNode }

/* `.brand` in `navrh.css`: the mark and the two names above a hairline, no panel (`10a`). */
const brandStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  gap: '10px',
  padding: '16px 20px 12px',
})

const namesStyle = css({
  display: 'flex',
  flexDirection: 'column',
  lineHeight: 1.2,
  '& > :first-child': { fontSize: '14px', fontWeight: 600 },
  '& > :last-child': { color: 'var(--text-secondary)', fontSize: '12px' },
})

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
    <>
      <header mix={brandStyle}>
        <VdmLogo size={30} />
        <span mix={namesStyle}>
          <span>Vedneměsíčník</span>
          <span>Účty</span>
        </span>
      </header>
      <main mix={columnStyle}>{handle.props.children}</main>
    </>
  )
}
