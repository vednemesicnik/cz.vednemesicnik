import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SignInTextProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-signin__text`. */
const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.55,
  margin: 0,
  textAlign: 'center',
  textWrap: 'pretty',
})

/**
 * A sentence of a `SignInCard` under its title: what happened, what comes next. Its attributes
 * reach the `<p>` as they are, a `mix` included.
 */
export function SignInText(handle: Handle<SignInTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-sign-in-text="" mix={[textStyle, mix]} />
  }
}
