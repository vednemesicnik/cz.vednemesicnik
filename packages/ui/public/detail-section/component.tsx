import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<section>` takes but a class and its name, which the section pairs itself. */
export type DetailSectionProps = Omit<Props<'section'>, 'aria-labelledby' | 'class'> & {
  /** The heading's id where the page or its tests reach the section by a key of their own. */
  titleId?: string
}

/** What the section's `DetailSectionTitle` reads: the id the section is named by. */
export type DetailSectionContext = { titleId: string }

/* The design system's `.vdm-detail-section`: its head, then its content 12 px under it. Straight in
   the column of a Settings page a hairline sets it off from what is above. */
const sectionStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '12px',
  minWidth: 0,

  '[data-settings] > &': { borderTop: '1px solid var(--border)', paddingTop: '24px' },
})

/**
 * The design system's `AdminDetailSection`: a section of a detail or a settings page, named by
 * its `DetailSectionTitle`, with what stands beside the title in `DetailSectionHead`.
 */
export function DetailSection(handle: Handle<DetailSectionProps, DetailSectionContext>) {
  let ownTitleId = `detail-section-title-${handle.id}`

  return () => {
    let { mix, titleId = ownTitleId, ...attributes } = handle.props
    handle.context.set({ titleId })
    return <section {...attributes} aria-labelledby={titleId} mix={[sectionStyle, mix]} />
  }
}
