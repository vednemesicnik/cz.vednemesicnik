import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'

export type PanelSignOutProps = {
  /** The app's sign-out address, which answers `POST` only. */
  action: string
}

/* The design system's `.vdm-sidebar__form` (`ds/components/bundle.css`): the form adds no
   box, so the button lines up as a row of the foot. */
const formStyle = css({ display: 'contents' })

/* The design system's `.vdm-sidebar__link`, `.vdm-sidebar__row` and `button.vdm-sidebar__row`
   (u6432mlm, puutrqhh): the box, hit area and hover of an item, the text in line with the name
   above it. Its rule for a row right before it is left out, so its place is the same whatever precedes it. In focus it
   lies over the rows beside it, which stand closer than the ring reaches (`34b`). */
const buttonStyle = css({
  appearance: 'none',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '13px',
  lineHeight: 'inherit',
  margin: '0 -8px',
  padding: '7px 8px',
  textAlign: 'left',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '[data-panel][data-menu] &': {
    alignItems: 'center',
    boxSizing: 'border-box',
    display: 'flex',
    minHeight: '44px',
  },
})

/**
 * _Odhlásit se_: a button in a form, never a link, which somebody else's page or a browser
 * fetching ahead could follow, drawn as one of the panel's rows.
 */
export function PanelSignOut(handle: Handle<PanelSignOutProps>) {
  return () => (
    <form action={handle.props.action} method="post" mix={formStyle}>
      <CsrfField />
      <button mix={buttonStyle} type="submit">
        Odhlásit se
      </button>
    </form>
  )
}
