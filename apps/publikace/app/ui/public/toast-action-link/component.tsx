import type { Handle, RemixNode } from 'remix/component'

export type ToastActionLinkProps = {
  children?: RemixNode
  href: string
}

/**
 * A `Toast`'s action that only opens a page, such as _Otevřít stránku_ (`32c`): a link drawn as
 * the toast's action button. Its underline goes inline, because `css()` loses to the design
 * system's own rule for links. An action that writes is `ToastActionForm`.
 */
export function ToastActionLink(handle: Handle<ToastActionLinkProps>) {
  return () => (
    <a class="vdm-toast__action" href={handle.props.href} style={{ textDecoration: 'none' }}>
      {handle.props.children}
    </a>
  )
}
