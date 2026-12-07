import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

const actionStyle = css({ alignItems: 'center', display: 'flex', flex: 'none', gap: '8px' })

/** The action beside the title of a `ListHeader`: _Nové vydání_. */
export function ListHeaderAction(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={actionStyle}>{handle.props.children}</div>
}
