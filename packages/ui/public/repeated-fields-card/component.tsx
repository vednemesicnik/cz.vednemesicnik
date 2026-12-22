import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, a role and its name, which the card pairs itself. */
export type RepeatedFieldsCardProps = Omit<Props<'div'>, 'aria-labelledby' | 'class' | 'role'> & {
  /** The title's id where the page focuses it by a key of its own. */
  titleId?: string
}

/** What the card's `RepeatedFieldsCardTitle` reads: the id the card is named by. */
export type RepeatedFieldsCardContext = { titleId: string }

/* The design system's `.vdm-repeat__item--card`. */
const cardStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  minWidth: 0,
  padding: '14px',
})

/**
 * An item of `RepeatedFields` that holds more than one field: an author's name and address. A
 * group named by its `RepeatedFieldsCardTitle`, which stands in a `RepeatedFieldHead` beside the
 * `Button` that removes the item.
 */
export function RepeatedFieldsCard(
  handle: Handle<RepeatedFieldsCardProps, RepeatedFieldsCardContext>,
) {
  let ownTitleId = `repeated-fields-card-title-${handle.id}`

  return () => {
    let { mix, titleId = ownTitleId, ...attributes } = handle.props
    handle.context.set({ titleId })
    return (
      <div
        {...attributes}
        aria-labelledby={titleId}
        data-repeated-fields-card=""
        mix={[cardStyle, mix]}
        role="group"
      />
    )
  }
}
