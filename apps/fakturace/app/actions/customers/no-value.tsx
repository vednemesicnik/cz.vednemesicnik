import { css, type Handle, type RemixNode } from 'remix/component'

const noValueStyle = css({ color: 'var(--text-secondary)' })

/** A value nobody filled in, said in words, so an empty place never reads as a fault. */
export function NoValue(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={noValueStyle}>{handle.props.children}</span>
}
