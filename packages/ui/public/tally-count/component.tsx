import type { Handle, Props } from 'remix/component'

import { tallyCountStyle, type TallyTone } from '../tally-count-style.ts'

export type TallyCountProps = Omit<Props<'span'>, 'class'> & { tone: TallyTone }

/** One count of a `Tally`, its number with the app's word: _6 volno_. */
export function TallyCount(handle: Handle<TallyCountProps>) {
  return () => {
    let { mix, tone, ...attributes } = handle.props
    return (
      <span {...attributes} data-tally-count="" data-tone={tone} mix={[tallyCountStyle, mix]} />
    )
  }
}
