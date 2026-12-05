import type { Handle, RemixNode } from 'remix/component'

export type ParentLinkProps = {
  /** The name of the page one level up, _Žádosti_. */
  children?: RemixNode
  href: string
}

/**
 * The design system's `ParentLink`: the way one level up, above a page's title. The `‹` stays
 * outside the underline, which runs under the name only (jnd2p832).
 */
export function ParentLink(handle: Handle<ParentLinkProps>) {
  return () => (
    <a class="vdm-parentlink" href={handle.props.href}>
      <span aria-hidden="true">‹</span>
      <span>{handle.props.children}</span>
    </a>
  )
}
