import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Queue } from '@vednemesicnik/ui/public/queue/component.tsx'
import { SUGGESTIONS_LABEL, SUGGESTIONS_LEAD } from '../../domain/suggestion-list.ts'
import type { SuggestionsView } from '../../domain/suggestions.ts'
import type { ListView } from './list-address.ts'
import { SuggestionCard } from './suggestion-card.tsx'

/* The canvas' `.intro`: over the cards alone, under the page's own lead. */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
  maxWidth: 'var(--detail-main-width)',
  textWrap: 'pretty',
})

/** The proposals for the roster, one card for each address (`16l`, `16o`, `16t`). */
export function SuggestionQueue(
  handle: Handle<{
    settledAt: Temporal.Instant | null
    shown: SuggestionsView['shown']
    view: ListView
  }>,
) {
  return () => {
    let { settledAt, shown, view } = handle.props
    return (
      <>
        <p mix={leadStyle}>{SUGGESTIONS_LEAD}</p>
        <Queue aria-label={SUGGESTIONS_LABEL}>
          {shown.map(({ isSettled, suggestion }) => (
            <SuggestionCard
              key={suggestion.id}
              settledAt={isSettled ? settledAt : null}
              suggestion={suggestion}
              view={view}
            />
          ))}
        </Queue>
      </>
    )
  }
}
