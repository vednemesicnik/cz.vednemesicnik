import {
  CALENDAR_SILENT,
  countsMessage,
  FAILED_MESSAGE,
  recountedMessage,
} from '../../../domain/public/estimate-words.ts'
import type { DateEstimate } from './date-estimates.ts'

/**
 * What a screen reader hears once an answer came (`12d`), one date by its counts and several by how
 * many there are; `''` when the answer changed nothing.
 *
 * @param changed - The dates the answer changed, each by its name, _2. termín_.
 */
export function estimateMessage(changed: readonly { estimate: DateEstimate; name: string }[]) {
  if (changed.some(({ estimate }) => estimate.status === 'failed')) return FAILED_MESSAGE
  let counted = changed.flatMap(({ estimate, name }) =>
    estimate.status === 'known' && estimate.said !== null
      ? [{ isSilent: estimate.isSilent, name, said: estimate.said }]
      : [],
  )
  let [first] = counted
  if (first === undefined) return ''
  let message =
    counted.length === 1 ? countsMessage(first.name, first.said) : recountedMessage(counted.length)
  return counted.some(({ isSilent }) => isSilent) ? `${message} ${CALENDAR_SILENT}` : message
}
