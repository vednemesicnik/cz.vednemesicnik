import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { MANUAL_PATH } from '../manual-path.ts'
import { NewTabMark } from '../new-tab-mark/component.tsx'

/* The design system's `.vdm-sidebar__link`, `.vdm-sidebar__row` and `.vdm-sidebar__manual`
   (`ds/components/bundle.css`, `30a`): the box, hit area and hover of the account rows, so
   somebody new or stuck finds it, and no active state, since the manual is no section of the
   app. It follows _Odhlásit se_'s form at the foot's 10 px gap, so no rule closes it up to a row
   before it. The line's own gap spaces the new-tab icon, so the mark's margin goes. In focus it
   lies over the rows beside it, which stand closer than the ring reaches (`34b`). */
const linkStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  display: 'flex',
  fontSize: '13px',
  gap: '4px',
  margin: '0 -8px',
  padding: '7px 8px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '& svg': { flex: 'none', marginLeft: 0 },
  '[data-panel][data-menu] &': { boxSizing: 'border-box', minHeight: '44px' },
})

/**
 * _Manuál_, the row of the panel's foot under `PanelSignOut` and right above `PanelVersion`
 * (`30a`): the app's manual in a new tab, read rarely like the version, so the two close the
 * foot as one group about the app.
 */
export function PanelManual(_handle: Handle) {
  return () => (
    <a data-panel-manual="" href={MANUAL_PATH} mix={linkStyle} rel="noopener" target="_blank">
      Manuál
      <NewTabMark />
    </a>
  )
}
