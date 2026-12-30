import { css } from 'remix/component'

/** The sections of a customer's facts, two beside each other where two fit (`Odběratel 1a`, `1l`). */
export const customerSectionsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '28px 48px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
})
