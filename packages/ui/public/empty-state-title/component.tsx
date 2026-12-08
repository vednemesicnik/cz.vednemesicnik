import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* With no sentence under it, the next step keeps the 12 px it has after a sentence (tlb36tk0);
   as the last part it adds no space below. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
  textWrap: 'pretty',

  '&:not(:has(+ [data-empty-state-text]))': { marginBottom: '12px' },
  '[data-empty-state] > &:last-child': { marginBottom: 0 },
})

/** The first line of an `EmptyState`: _Zatím tu není žádné vydání_. */
export function EmptyStateTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => <p mix={titleStyle}>{handle.props.children}</p>
}
