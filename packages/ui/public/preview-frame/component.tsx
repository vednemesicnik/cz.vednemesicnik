import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type PreviewFrameProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-preview`: a dashed line 4 px outside what it frames, the mark of what
   readers do not see yet. An outline, so it takes no room and moves nothing. */
const frameStyle = css({
  outline: '2px dashed var(--preview-outline)',
  outlineOffset: '4px',
})

/**
 * The design system's preview frame around something drawn as it will be, before it is saved: a
 * guide's text under its form. Its attributes reach the `<div>` as they are, a `mix` included.
 */
export function PreviewFrame(handle: Handle<PreviewFrameProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-preview-frame="" mix={[frameStyle, mix]} />
  }
}
