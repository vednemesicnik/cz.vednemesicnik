import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ListHeaderActionProps = {
  children?: RemixNode
  /** For an action that only a script answers: without one it is not drawn. */
  needsScript?: boolean
}

const actionStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: 'none',
  gap: '8px',
  '[data-wraps] > &': { flex: '0 1 auto', flexWrap: 'wrap' },
  '@media (scripting: none)': { '&[data-needs-script]': { display: 'none' } },
})

/** The action beside the title of a `ListHeader`: _Nové vydání_. */
export function ListHeaderAction(handle: Handle<ListHeaderActionProps>) {
  return () => {
    let { children, needsScript = false } = handle.props
    return (
      <div data-needs-script={needsScript ? '' : undefined} mix={actionStyle}>
        {children}
      </div>
    )
  }
}
