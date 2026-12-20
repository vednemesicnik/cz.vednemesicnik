import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Panel } from '../panel/component.tsx'
import { Button } from '../button/component.tsx'
import { VdmLogo } from '../vdm-logo/component.tsx'
import { Wordmark } from '../wordmark/component.tsx'

export type PanelBrandProps = {
  /** The app's name under the magazine's: _Publikace_, _Žádosti_. */
  children?: RemixNode
}

/* The design system's `.vdm-sidebar__head`, `__brand`, `__brandtext`, `__product` and `__close`
   (`ds/components/bundle.css`). In the menu the brand is a row of its own over the whole width. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const brandStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '10px',
  padding: '0 8px',

  '[data-panel][data-menu] &': {
    borderBottom: '1px solid var(--border)',
    margin: '0 -12px',
    padding: '12px 16px',
  },
})

const brandTextStyle = css({ display: 'flex', flexDirection: 'column', gap: '1px' })

const productStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

const closeStyle = css({ marginLeft: 'auto' })

/**
 * The panel's head: the magazine's mark and name over the app's, and in the phone's menu
 * _Zavřít_ beside them (`11e`).
 */
export function PanelBrand(handle: Handle<PanelBrandProps>) {
  return () => {
    let { isMenu } = handle.context.get(Panel)

    return (
      <div mix={headStyle}>
        <div mix={brandStyle}>
          <VdmLogo size={isMenu ? 28 : 30} />
          <div mix={brandTextStyle}>
            <Wordmark />
            <span mix={productStyle}>{handle.props.children}</span>
          </div>
          {/* `method="dialog"` closes the dialog it is in with no script, and the browser
              runtime leaves such a form alone. */}
          {isMenu ? (
            <form method="dialog" mix={closeStyle}>
              <Button size="sm" type="submit" variant="ghost">
                Zavřít
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    )
  }
}
