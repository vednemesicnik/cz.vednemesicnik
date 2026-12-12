import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class and children, since the look and the text are its own. */
export type EmailAddressProps = Omit<Props<'span'>, 'children' | 'class'> & {
  email: string
}

/* The design system's `.vdm-email-address`. */
const addressStyle = css({ overflowWrap: 'anywhere' })

/* `__domain`. An inline block is not divided while it fits a line, so the whole domain moves to
   the next one; with a `<wbr>` alone the browser fills the first line and leaves `.test` behind. */
const domainStyle = css({ display: 'inline-block', maxWidth: '100%' })

/**
 * An address drawn as text, broken where a person would split it: before the `@` first, then
 * before the domain's last dot when the domain alone is wider than the line, and anywhere only
 * when even that does not fit. Copied, it is still one string.
 */
export function EmailAddress(handle: Handle<EmailAddressProps>) {
  return () => {
    let { email, mix, ...attributes } = handle.props
    let at = email.lastIndexOf('@')
    let domain = at === -1 ? '' : email.slice(at)
    let dot = domain.lastIndexOf('.')

    return (
      <span {...attributes} mix={[addressStyle, mix]}>
        {at === -1 ? (
          email
        ) : (
          <>
            {email.slice(0, at)}
            <wbr />
            <span mix={domainStyle}>
              {dot === -1 ? (
                domain
              ) : (
                <>
                  {domain.slice(0, dot)}
                  <wbr />
                  {domain.slice(dot)}
                </>
              )}
            </span>
          </>
        )}
      </span>
    )
  }
}
