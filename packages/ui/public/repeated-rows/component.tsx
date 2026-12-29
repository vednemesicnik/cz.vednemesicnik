import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowsProps = Omit<Props<'div'>, 'class'> & {
  /**
   * For rows with a text that needs the whole width of a narrow list, an item's description beside
   * its unit and price: there the columns' names move to the fields, each of which then has a
   * `RepeatedRowName`, and the text stands in a `RepeatedRowWide`.
   */
  isNamed?: boolean
  /** Rows come and go by a script only, so without one no button of the list is shown. */
  needsScript?: boolean
}

/* The design system's `.vdm-repeat--rows`: the container whose width the rows read, with `__add`
   as the button that stands straight in it. */
const listStyle = css({
  container: 'repeated-rows / inline-size',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  minWidth: 0,
  '& > button': { alignSelf: 'flex-start' },
})

/**
 * Repeated fields a person compares down a column to decide which to keep, in a form not sent yet:
 * proposed dates with the estimate from calendars. Items nobody compares are `RepeatedFields`.
 *
 * It holds a `RepeatedRowsGrid`, a sentence about its values when there is one, and the `Button`
 * that adds a row (`outline`, `sm`).
 *
 * Whoever adds and removes moves the focus: into the new row, and after a removal into the row
 * that took its place, else into the last one.
 */
export function RepeatedRows(handle: Handle<RepeatedRowsProps>) {
  return () => {
    let { isNamed = false, mix, needsScript = false, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        data-named={isNamed ? '' : undefined}
        data-needs-script={needsScript ? '' : undefined}
        data-repeated-rows=""
        mix={[listStyle, mix]}
      />
    )
  }
}
