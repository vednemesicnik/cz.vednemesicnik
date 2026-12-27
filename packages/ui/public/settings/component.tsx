import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the column's own. */
export type SettingsProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-settings`: the measure of a form at the page's left edge. The hairline
   over a section that stands straight in it is drawn by `DetailSection`. */
const settingsStyle = css({
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '28px',
  maxWidth: 'var(--editor-main-width)',
  minWidth: 0,
  width: '100%',
})

/**
 * The column of an app's Settings page: the `PageTitle` without a sentence under it, then a
 * `DetailSection` for each part. A `Callout` about the whole page goes above the title. What
 * a section is made of and the order of the sections are in `docs/components.md`.
 */
export function Settings(handle: Handle<SettingsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-settings="" mix={[settingsStyle, mix]} />
  }
}
