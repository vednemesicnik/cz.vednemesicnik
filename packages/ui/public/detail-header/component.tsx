import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<header>` takes but a class, since the look is the header's own. */
export type DetailHeaderProps = Omit<Props<'header'>, 'class'>

/*
 * The design system's `.vdm-detail-header`: its own width, never the window's, decides where the
 * actions stand. Being a size container it has no width of its own, so its parent stretches it.
 */
const headerStyle = css({
  alignItems: 'flex-start',
  container: 'detail-header / inline-size',
  display: 'flex',
  flexWrap: 'wrap',
  fontFamily: 'var(--font-family)',
  gap: '16px 24px',

  /* Some browsers make a size container a stacking context, which would put an open menu under
     what follows the header. */
  '&:has([data-action-menu][open])': { position: 'relative', zIndex: 'var(--z-nav-dropdown)' },
})

/**
 * The design system's header of one record: `DetailHeaderAbout`, then `DetailHeaderActions` where
 * something can be done with the record. `ParentLink` stands above it and is not part of it.
 */
export function DetailHeader(handle: Handle<DetailHeaderProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <header {...attributes} data-detail-header="" mix={[headerStyle, mix]} />
  }
}
