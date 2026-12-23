import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the title's own, and a role: a link stays a link. */
type TitleLinkProps = Omit<Props<'a'>, 'children' | 'class' | 'role'> & {
  /** The item's name; the line may break after each of its slashes. */
  children: string
  href: string
}

/** A link to where the item is changed, or its name alone, in a list being ordered. */
export type OrderRowTitleProps =
  | TitleLinkProps
  | (Pick<TitleLinkProps, 'children'> & { href?: undefined })

/* The design system's `.vdm-order__title`, and what its `a` adds. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
  textDecoration: 'none',
  textWrap: 'pretty',
  width: 'fit-content',

  '&[href]:hover': {
    color: 'var(--link-strong)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
  '&[href]:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/** After a slash the line may break, which a browser does not do by itself. */
function breaking(name: string) {
  return name.split('/').map((part, index) =>
    index === 0 ? (
      part
    ) : (
      <>
        /<wbr />
        {part}
      </>
    ),
  )
}

/** The name of an `OrderRow`. */
export function OrderRowTitle(handle: Handle<OrderRowTitleProps>) {
  return () => {
    if (handle.props.href === undefined) {
      return <span mix={titleStyle}>{breaking(handle.props.children)}</span>
    }
    let { children, mix, ...attributes } = handle.props
    return (
      <a {...attributes} mix={[titleStyle, mix]}>
        {breaking(children)}
      </a>
    )
  }
}
