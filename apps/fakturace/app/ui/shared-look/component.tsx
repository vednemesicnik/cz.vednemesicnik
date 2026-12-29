import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/*
 * The values of `@vednemesicnik/ui` for the names the app's own token sheet (`../tokens.ts`) holds
 * with values of its own. Only what the shared parts drawn here read.
 */
const sharedLookStyle = css({
  /* The one value that stays the app's: its dark page is lighter than the shared one, and the
     shared hairline would not show on it. */
  '--border': 'var(--color-divider)',
  '--font-size-lg': 'calc(1rem * pow(var(--type-scale-ratio), 1))',
  '--font-size-sm': '0.875rem',
  '--font-size-xl': 'calc(1rem * pow(var(--type-scale-ratio), 2))',
  '--font-size-xs': '0.75rem',
  '--line-height-lg': '1.5',
  '--line-height-md': '1.5',
  '--line-height-sm': '1.5',
  '--radius-lg': '0.5rem',
  '--radius-md': '0.375rem',
  '--radius-sm': '0.25rem',
  '--shadow-lg':
    '0 10px 15px -3px light-dark(rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.55)), 0 4px 6px -2px light-dark(rgba(0, 0, 0, 0.03), rgba(0, 0, 0, 0.4))',
  '--shadow-md':
    '0 4px 6px -1px light-dark(rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.5)), 0 2px 4px -1px light-dark(rgba(0, 0, 0, 0.04), rgba(0, 0, 0, 0.4))',
  '--shadow-sm':
    '0 1px 3px 0 light-dark(rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.5)), 0 1px 2px 0 light-dark(rgba(0, 0, 0, 0.04), rgba(0, 0, 0, 0.4))',
})

/**
 * Around the parts of `@vednemesicnik/ui` on a page of Fakturace, which look here as in every other
 * app: the app's token sheet comes after the shared one, so without this a shared part would take
 * the app's radii, sizes and shadows. #1954 draws the whole app on the shared tokens and takes it
 * away.
 */
export function SharedLook(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={sharedLookStyle}>{handle.props.children}</div>
}
