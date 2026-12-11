import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type PanelProps = {
  children?: RemixNode
  /**
   * The panel as the phone's menu over the whole screen (`11e`), inside the `<dialog>` the top
   * bar opens: rows of 44 px and _Zavřít_ in the row of the mark.
   */
  isMenu?: boolean
}

export type PanelContext = { isMenu: boolean }

/* The design system's `.vdm-sidebar` and `.vdm-sidebar--menu` (`ds/components/bundle.css`). The parts
   read the menu from `[data-panel][data-menu]` in their own styles. */
const panelStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  borderRight: '1px solid var(--border)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '24px',
  minHeight: '100%',
  padding: '20px 12px',
  width: '224px',

  '&[data-menu]': {
    borderRight: 0,
    gap: '16px',
    minHeight: '100dvh',
    padding: '0 12px 20px',
    width: '100%',
  },
})

/**
 * The sidebar of an app's administrators, as `Panel.dc.html` draws it in every app: the
 * design system's `AdminSidebar`. Its parts are `PanelBrand`, `PanelNav` with `PanelItem` and
 * `PanelSeparator`, and `PanelFoot` with `PanelUser` and `PanelSignOut`; which sections an app
 * has is the app's.
 */
export function Panel(handle: Handle<PanelProps, PanelContext>) {
  return () => {
    let isMenu = handle.props.isMenu === true
    handle.context.set({ isMenu })

    return (
      <aside
        aria-label="Panel aplikace"
        data-menu={isMenu ? '' : undefined}
        data-panel=""
        mix={panelStyle}
      >
        {handle.props.children}
      </aside>
    )
  }
}
