import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<section>` takes but a class, since the look is the section's own. */
export type DetailSectionProps = Omit<Props<'section'>, 'class'>

/* The design system's `.vdm-detail-section`: its head, then its content 12 px under it. */
const sectionStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '12px',
  minWidth: 0,
})

/**
 * The design system's `AdminDetailSection`: a section of a detail or a settings page, named by
 * its `DetailSectionTitle` (`aria-labelledby`), with what stands beside the title in
 * `DetailSectionHead`.
 */
export function DetailSection(handle: Handle<DetailSectionProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <section {...attributes} mix={[sectionStyle, mix]} />
  }
}
