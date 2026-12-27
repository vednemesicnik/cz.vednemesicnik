import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class, since the look is the list's own. */
export type AccessListProps = Omit<Props<'ul'>, 'class'> & {
  /**
   * For a list whose rows may carry two buttons: narrower than 480 px, the buttons of every row
   * stand on a line of their own under its text. A tag stays at the row's end.
   */
  stacksActions?: boolean
}

/* The design system's `.vdm-access`: the rows one under another, without a list's marks. With
   `--actions` it is the container whose 480 px its rows, their who and their end each read. */
const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  listStyle: 'none',
  margin: 0,
  minWidth: 0,
  padding: 0,

  '&[data-stacks-actions]': { container: 'access-list / inline-size' },
})

/**
 * The design system's access list: who may do what in an app's Settings, one `AccessRow` for
 * each Google account or group.
 */
export function AccessList(handle: Handle<AccessListProps>) {
  return () => {
    let { mix, stacksActions, ...attributes } = handle.props
    return (
      <ul
        {...attributes}
        data-stacks-actions={stacksActions === true ? '' : undefined}
        mix={[listStyle, mix]}
      />
    )
  }
}
