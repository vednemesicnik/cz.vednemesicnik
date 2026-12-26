import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the layout's own. */
export type DetailLayoutProps = Omit<Props<'div'>, 'class'>

/* As the design system's `.vdm-detail`: the width of the container picks the columns, so the
   grid is an element inside it. */
const containerStyle = css({ containerType: 'inline-size', minWidth: 0 })

/*
 * The design system's `.vdm-detail__grid`. The parts take the first row by `data-detail-layout`
 * in their own styles, whichever of them the page writes first.
 */
const gridStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: 'var(--detail-column-gap)',
  gridTemplateColumns: 'minmax(0, 1fr)',
  justifyContent: 'center',

  '@container (width >= 732px)': {
    columnGap: 'var(--detail-column-gap-narrow)',
    gridTemplateColumns:
      'minmax(var(--detail-main-min-width-narrow), var(--detail-main-width)) var(--detail-aside-width-narrow)',
  },
  '@container (width >= 900px)': {
    columnGap: 'var(--detail-column-gap)',
    gridTemplateColumns:
      'minmax(var(--detail-main-min-width), var(--detail-main-width)) var(--detail-aside-width)',
  },
})

/**
 * The design system's `AdminDetailLayout`: the texts of a thing in `DetailMain` and its facts in
 * `DetailAside` beside them. Narrower than 732 px the two stand in one column in the order they
 * are written, so a page whose facts a phone shows first writes `DetailAside` first.
 */
export function DetailLayout(handle: Handle<DetailLayoutProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <div {...attributes} mix={[containerStyle, mix]}>
        <div data-detail-layout="" mix={gridStyle}>
          {children}
        </div>
      </div>
    )
  }
}
