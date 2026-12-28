import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/**
 * The design's segmented control as a real radio group, for use inside a form.
 *
 * `Segmented` next door is the same shape drawn with links, and it stays that way: it
 * filters a list at a URL, so a link says what it means. This one is answering a question
 * on a form that gets saved in one go — period, what the day produces, how the rule ends —
 * where a link would have to invent an address for a half-filled rule.
 *
 * Native radios, no script. The chosen option is a white card because `:has(:checked)`
 * paints the label its input sits in; without that support the group still works and only
 * loses the fill, which is why the radio itself is hidden rather than removed — it keeps
 * its focus ring on the label through `:focus-visible`.
 */

const groupStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: '10px',
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: '2px',
  padding: '3px',
})

const optionStyle = css({
  borderRadius: '7px',
  color: 'var(--color-neutral-700)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  padding: '5px 11px',
  whiteSpace: 'nowrap',

  '&:hover': {
    background: 'var(--color-hover-quiet)',
    color: 'var(--color-text)',
  },

  '&:has(input:checked)': {
    background: 'var(--color-surface-raised)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-text)',
  },

  '&:has(input:focus-visible)': {
    outline: '2px solid var(--color-accent)',
    outlineOffset: '1px',
  },

  '& > input': {
    height: 0,
    margin: 0,
    opacity: 0,
    position: 'absolute',
    width: 0,
  },
})

export type ChoiceOption = {
  label: string
  value: string
}

export type ChoiceProps = {
  /** Names the group for assistive tech. The visible `<label>` above it, normally. */
  label: string
  name: string
  options: ChoiceOption[]
  /** The option whose radio is checked. No match means none is — which is a state. */
  value: string
}

export function Choice(handle: Handle<ChoiceProps>) {
  return () => {
    let { label, name, options, value } = handle.props

    return (
      <div aria-label={label} mix={groupStyle} role="radiogroup">
        {options.map((option) => (
          <label key={option.value} mix={optionStyle}>
            <input checked={option.value === value} name={name} type="radio" value={option.value} />
            {option.label}
          </label>
        ))}
      </div>
    )
  }
}
