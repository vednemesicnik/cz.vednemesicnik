import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the title's own, and a role: a link stays a link. */
export type OrderRowTitleProps = Omit<Props<'a'>, 'children' | 'class' | 'role'> & {
  /** The item's name; the line may break after each of its slashes. */
  children: string
  href: string
}

/* The design system's `a.vdm-order__title`. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
  textDecoration: 'none',
  textWrap: 'pretty',

  '&:hover': {
    color: 'var(--link-strong)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/** The name of an `OrderRow`, a link to where the item is changed. */
export function OrderRowTitle(handle: Handle<OrderRowTitleProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <a {...attributes} mix={[titleStyle, mix]}>
        {children.split('/').map((part, index) =>
          index === 0 ? (
            part
          ) : (
            <>
              /<wbr />
              {part}
            </>
          ),
        )}
      </a>
    )
  }
}
