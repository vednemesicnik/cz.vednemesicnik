import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DetailHeaderNoteProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-detail-header__note`. */
const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  minWidth: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',

  '@container detail-header (width >= 732px)': { paddingBlock: '10px' },
})

/**
 * The one sentence in `DetailHeaderActions` where a role can do nothing with the record. It says
 * who can: _Publikovat může Koordinátor._
 */
export function DetailHeaderNote(handle: Handle<DetailHeaderNoteProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-detail-header-note="" mix={[noteStyle, mix]} />
  }
}
