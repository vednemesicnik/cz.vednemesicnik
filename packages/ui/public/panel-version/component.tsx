import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { NewTabMark } from '../new-tab-mark/component.tsx'
import { tied } from '../typography.ts'
import { type PanelVersionValue, versionLink } from './version-link.ts'

export type PanelVersionProps = {
  /** The build that runs, or `null` where production has no version to show. */
  version: PanelVersionValue | null
}

/* The design system's `.vdm-sidebar__version` (`ds/components/bundle.css`, 2h61bu5l): quieter than the
   rows above it, the hover only on the link, the whole width at 44 px in the menu, and 2 px under
   `PanelManual` like a second row of its group (`30a`). The line's own gap spaces the icon, so
   the mark's margin goes. In focus it lies over the row above, which stands closer than the ring
   reaches (`34b`). */
const versionStyle = css({
  alignItems: 'center',
  alignSelf: 'flex-start',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-tertiary)',
  display: 'inline-flex',
  fontSize: '12px',
  gap: '4px',
  lineHeight: 1.5,
  margin: '0 -8px',
  padding: '7px 8px',
  textDecoration: 'none',

  '&:is(a)': {
    transition: 'background-color var(--transition-fast), color var(--transition-fast)',
  },
  '&:is(a):hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '& svg': { flex: 'none', marginLeft: 0 },
  '[data-panel-manual] + &': { marginTop: '-8px' },
  '[data-panel][data-menu] &': { alignSelf: 'stretch', minHeight: '44px' },
})

/**
 * The design system's `.vdm-sidebar__version`, the last line of the panel's foot under _Odhlásit
 * se_ and _Manuál_ (2h61bu5l, `30a`): _Verze ‹1.1.1›_ linking to the release's notes, or _Verze ‹commit›_ linking to
 * the commit when no tag stands for it, in a new tab; _Vývojové prostředí_ as plain text outside
 * production; nothing when production has no version.
 */
export function PanelVersion(handle: Handle<PanelVersionProps>) {
  return () => {
    let { version } = handle.props
    if (version === null) return null
    let link = versionLink(version)
    if (link === null) {
      return <span mix={versionStyle}>{tied`Vývojové prostředí`}</span>
    }
    return (
      <a href={link.href} mix={versionStyle} rel="noopener" target="_blank">
        {tied`Verze ${link.value}`}
        <NewTabMark />
      </a>
    )
  }
}
