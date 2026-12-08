import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class and a role: an `aria-label` names the choice. */
export type SegmentedChoiceProps = Omit<Props<'div'>, 'class' | 'role'>

/* The design system's `.vdm-seg`: the options side by side on a tray. */
const choiceStyle = css({
  backgroundColor: 'var(--bg-tertiary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  gap: '2px',
  padding: '3px',
})

/**
 * Two to four short options in a form, one `SegmentedChoiceOption` each. The chosen one is a
 * page-colour plate, not a coloured fill: colour belongs to actions. A list filter is
 * `StateFilter`, not this.
 */
export function SegmentedChoice(handle: Handle<SegmentedChoiceProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-segmented-choice="" mix={[choiceStyle, mix]} role="radiogroup" />
    )
  }
}
