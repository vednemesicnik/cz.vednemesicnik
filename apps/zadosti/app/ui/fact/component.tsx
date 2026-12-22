import type { Handle, RemixNode } from 'remix/component'

/** One fact of a request, a `<dt>` and its `<dd>`, in a `<dl>` with `factsStyle`. */
export function Fact(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <>
      <dt>{handle.props.label}</dt>
      <dd>{handle.props.children}</dd>
    </>
  )
}
