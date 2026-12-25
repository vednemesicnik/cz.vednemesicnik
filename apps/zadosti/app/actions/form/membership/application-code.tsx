import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* `.codebox` in `10-Zadost-spolek.dc.html`, centred as the card around it is. */
const boxStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  padding: '14px 16px',
  textAlign: 'center',
})

const smallStyle = css({ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5 })

/* The code itself is the box's largest text; `CopyButton` draws it in the size around it. */
const codeStyle = css({ fontSize: '22px', fontWeight: 700, lineHeight: 1.3 })

/** What the application is named by (`10w`), to copy: nobody opens the last page a second time. */
export function ApplicationCode(handle: Handle<{ code: string }>) {
  return () => {
    let { code } = handle.props
    return (
      <div mix={boxStyle}>
        <span mix={smallStyle}>{tied`Kód přihlášky`}</span>
        <span mix={codeStyle}>
          <CopyButton shown={code} value={code} />
        </span>
        <span mix={smallStyle}>
          {tied`Při dotazu uveďte kód přihlášky. Spolek ji podle něj snáz najde.`}
        </span>
      </div>
    )
  }
}
