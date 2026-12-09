import type { Handle } from 'remix/component'

export type AccessAddressProps = {
  email: string
}

/**
 * An address in an access list, which may break before the `@` first and anywhere after it, as
 * the design system's access list has it.
 */
export function AccessAddress(handle: Handle<AccessAddressProps>) {
  return () => {
    let [local, domain] = handle.props.email.split('@')
    return domain === undefined ? (
      <>{local}</>
    ) : (
      <>
        {local}
        <wbr />@{domain}
      </>
    )
  }
}
