import type { Handle, Props, RemixNode } from 'remix/component'

import { IconChevronDown } from '../icon-chevron-down/component.tsx'
import { tallyOpenStyle, type TallyTone } from '../tally-count-style.ts'

export type TallyOpenProps = Omit<
  Props<'button'>,
  'aria-controls' | 'aria-expanded' | 'children' | 'class' | 'type'
> & {
  children?: RemixNode
  /** The id of the `TallyWho` it opens, in the page only while open. */
  controls: string
  isOpen: boolean
  tone: TallyTone
}

/** A count of a `Tally` that shows who it counts, in a `TallyWho` under the row. */
export function TallyOpen(handle: Handle<TallyOpenProps>) {
  return () => {
    let { children, controls, isOpen, mix, tone, ...attributes } = handle.props
    return (
      <button
        {...attributes}
        aria-controls={isOpen ? controls : undefined}
        aria-expanded={isOpen ? 'true' : 'false'}
        data-tally-count=""
        data-tone={tone}
        mix={[tallyOpenStyle, mix]}
        type="button"
      >
        {children}
        <IconChevronDown size="1em" />
      </button>
    )
  }
}
