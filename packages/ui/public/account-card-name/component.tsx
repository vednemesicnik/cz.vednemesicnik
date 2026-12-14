import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class and children, since the look and the text are its own. */
export type AccountCardNameProps = Omit<Props<'span'>, 'children' | 'class'> & {
  email: string
}

/* The design system's `.vdm-account__name`. */
const nameStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',

  '& strong': {
    fontSize: '15px',
    fontWeight: 'var(--font-weight-semibold)',
    lineHeight: 1.35,
  },
})

/* `__domain`. */
const domainStyle = css({ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.45 })

/** The account's address on two lines, always divided at the `@`, which stays with the name. */
export function AccountCardName(handle: Handle<AccountCardNameProps>) {
  return () => {
    let { email, mix, ...attributes } = handle.props
    let nameEnd = email.lastIndexOf('@') + 1

    return (
      <span {...attributes} mix={[nameStyle, mix]}>
        <strong>{nameEnd === 0 ? email : email.slice(0, nameEnd)}</strong>
        {nameEnd === 0 ? null : <span mix={domainStyle}>{email.slice(nameEnd)}</span>}
      </span>
    )
  }
}
