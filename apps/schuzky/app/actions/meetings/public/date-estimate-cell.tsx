import type { Handle } from 'remix/component'
import { css, on } from 'remix/component'
import { Tally } from '@vednemesicnik/ui/public/tally/component.tsx'
import { TallyCount } from '@vednemesicnik/ui/public/tally-count/component.tsx'
import { TallyNote } from '@vednemesicnik/ui/public/tally-note/component.tsx'
import { TallyOpen } from '@vednemesicnik/ui/public/tally-open/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { WaitLine } from '@vednemesicnik/ui/public/wait-line/component.tsx'

import {
  BEGUN_LABEL,
  countText,
  ESTIMATE_MISSING,
  shownCounts,
} from '../../../domain/public/estimate-words.ts'
import { DELAYS, type DateEstimate } from './date-estimates.ts'

/** What stands beside one date row (`12d`). */
export type RowEstimate =
  | DateEstimate
  /** The row holds no whole date, or nothing has been asked yet. */
  | { status: 'empty' }
  | { status: 'begun' }

export type DateEstimateCellProps = {
  /** `2. termín`, for the name of the count that opens. */
  dateName: string
  estimate: RowEstimate
  /** What the row's _Začátek_ names as its description. */
  id: string
  isOpen: boolean
  onToggle: () => void
  /** Changes when the row starts to wait anew, so the line counts its delay from then. */
  waitKey: number
  /** The id of the names under the row. */
  whoId: string
}

/* As tall as the fields, or a line under them in a narrow form, whatever it holds. With no script
   nothing ever comes but the word for a date that has begun. */
const cellStyle = css({
  alignItems: 'center',
  display: 'grid',
  gridColumn: 3,
  minHeight: '44px',
  '@container (max-width: 634px)': { gridColumn: '1 / -1', gridRow: 2, minHeight: '32px' },
  '@media (scripting: none)': { '&:not([data-estimate="begun"])': { display: 'none' } },
})

/* A question that is answered at once shows no line: it comes 300 ms after the app is asked. */
const waitStyle = css({
  '@keyframes schuzky-wait': { from: { visibility: 'hidden' }, to: { visibility: 'hidden' } },
  animation: `schuzky-wait ${DELAYS.rest + 300}ms`,
})

/** What the calendars say of one date: the counts, or what stands in their place (`12d`). */
export function DateEstimateCell(handle: Handle<DateEstimateCellProps>) {
  return () => {
    let { dateName, estimate, id, isOpen, onToggle, waitKey, whoId } = handle.props
    let said = estimate.status === 'known' ? estimate.said : null
    return (
      <div data-estimate={estimate.status} id={id} mix={cellStyle}>
        <Tally>
          {estimate.status === 'waiting' ? (
            <WaitLine key={waitKey} mix={waitStyle} place="edge" />
          ) : null}
          {estimate.status === 'begun' ? <TallyNote>{tied`${BEGUN_LABEL}`}</TallyNote> : null}
          {estimate.status === 'failed' ? (
            <TallyNote>
              <span aria-hidden="true">—</span>
              <span class="vdm-sr-only">{ESTIMATE_MISSING}</span>
            </TallyNote>
          ) : null}
          {said === null
            ? null
            : shownCounts(said).map(({ count, tone }) => {
                let text = countText(count, tone)
                return tone === 'busy' ? (
                  <TallyOpen
                    aria-label={`${text}, ${dateName}`}
                    controls={whoId}
                    isOpen={isOpen}
                    key={tone}
                    mix={on('click', onToggle)}
                    tone={tone}
                  >
                    {text}
                  </TallyOpen>
                ) : (
                  <TallyCount key={tone} tone={tone}>
                    {text}
                  </TallyCount>
                )
              })}
        </Tally>
      </div>
    )
  }
}
