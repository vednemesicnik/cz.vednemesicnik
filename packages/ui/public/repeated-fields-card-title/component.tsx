import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { RepeatedFieldsCard } from '../repeated-fields-card/component.tsx'

/** Everything a `<span>` takes but a class and an id, which the card gives. */
export type RepeatedFieldsCardTitleProps = Omit<Props<'span'>, 'class' | 'id'>

/* As Publikace's canvas draws it (`20a`, `21a`): quieter than the labels of the card's fields.
   As wide as its text, so the focus ring goes round the words (`34b`). */
const titleStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-semibold)',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * The numbered name of a `RepeatedFieldsCard` (_Autor 2_), which names the group. Its attributes
 * reach the `<span>`: `tabIndex={-1}` where the page focuses the card.
 */
export function RepeatedFieldsCardTitle(handle: Handle<RepeatedFieldsCardTitleProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    let { titleId } = handle.context.get(RepeatedFieldsCard)
    return (
      <span
        {...attributes}
        data-repeated-fields-card-title=""
        id={titleId}
        mix={[titleStyle, mix]}
      />
    )
  }
}
