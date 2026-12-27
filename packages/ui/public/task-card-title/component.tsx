import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the title's own, and a role. */
export type TaskCardTitleProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/* The design system's `.vdm-taskcard__title`. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
  textDecoration: 'none',
  textWrap: 'pretty',
  width: 'fit-content',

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

/** The title of a `TaskCard`, the link to its task: always whole, however many lines it takes. */
export function TaskCardTitle(handle: Handle<TaskCardTitleProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <a {...attributes} mix={[titleStyle, mix]} />
  }
}
