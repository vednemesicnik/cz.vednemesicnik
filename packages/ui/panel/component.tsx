import type { Handle, RemixNode } from 'remix/component'

export type PanelProps = {
  children?: RemixNode
  /**
   * The panel as the phone's menu over the whole screen (`11e`), inside the `<dialog>` the top
   * bar opens: rows of 44 px and _Zavřít_ in the row of the mark.
   */
  isMenu?: boolean
}

export type PanelContext = { isMenu: boolean }

/**
 * The sidebar of an app's administrators, as `Panel.dc.html` draws it in every app: the
 * design system's `AdminSidebar`, whose `components.css` styles the markup unchanged. Its parts
 * are `PanelBrand`, `PanelNav` with `PanelItem` and `PanelSeparator`, and `PanelFoot` with
 * `PanelUser` and `PanelSignOut`; which sections an app has is the app's.
 */
export function Panel(handle: Handle<PanelProps, PanelContext>) {
  return () => {
    let isMenu = handle.props.isMenu === true
    handle.context.set({ isMenu })

    return (
      <aside
        aria-label="Panel aplikace"
        class={isMenu ? 'vdm-sidebar vdm-sidebar--menu' : 'vdm-sidebar'}
      >
        {handle.props.children}
      </aside>
    )
  }
}
