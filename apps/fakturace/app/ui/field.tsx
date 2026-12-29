import type { Handle, Props, RemixNode } from 'remix/component'
import { attrs, css } from 'remix/component'

import { inputStyle } from './public/input-style.ts'

/**
 * A labelled form control, and the section heading that groups a few of them.
 *
 * Thin on purpose: `inputStyle` already styles the native element, so this only adds the
 * label, the error message, and the grid behaviour the invoice form needs. The control itself stays a plain `<input>`, which is what keeps the form
 * working with scripting off.
 *
 * Two rules from the design govern the shapes here:
 *
 * - the label is always above the field, never a placeholder standing in for one;
 * - a section is not a card. Cards are for a self-contained thing with its own
 *   actions — a customer, a saved template. Sections are separated by space and
 *   named by a small accent heading, which is what `Fieldset` renders.
 */

export const fieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

export const fullFieldStyle = css({ gridColumn: '1 / -1' })

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/** Rose, so "required" is legible as a mark rather than as punctuation. */
const requiredStyle = css({ color: 'var(--color-accent-2)' })

/**
 * The sentence under a control, wherever one is drawn.
 *
 * `9g`, card 4, row *U pole*: *„Věta stojí pod prvkem, zarovnaná s ním."* The question cards
 * draw their own fields rather than using `Field`, so the type is shared from here and the
 * two cannot come to disagree about what an error looks like.
 */
export const fieldErrorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/** The hint under a field: same size as the error, only grey. */
export const fieldHintStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

export const gridStyle = css({
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
})

/** A column of full-width fields — the design's default inside a form column. */
export const stackStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
})

const sectionStyle = css({
  border: 0,
  margin: '0 0 30px',
  minWidth: 0,
  padding: 0,

  '& > legend': {
    color: 'var(--color-accent)',
    fontSize: 'var(--font-size-2xs)',
    fontWeight: 600,
    lineHeight: 'var(--line-height-2xs)',
    marginBottom: '12px',
    padding: 0,
  },
})

/* Borrowed from the host element so the props stay in step with real HTML. */
type InputProps = Props<'input'>

export type FieldProps = {
  autocomplete?: InputProps['autocomplete']
  /** Readable but not editable, and submitting nothing — see the IČO of a foreign customer. */
  disabled?: boolean
  error?: string
  /** Shown under the field in grey — same size as the error, per the design. */
  hint?: string
  /** Datalist id for the native autocomplete. */
  list?: string
  label: string
  max?: string
  min?: string
  /** Tabular figures, for anything that is a number, a date or an account. */
  numeric?: boolean
  name: string
  required?: boolean
  step?: string
  type?: InputProps['type']
  value?: string
  width?: 'full' | 'normal'
}

export function Field(handle: Handle<FieldProps>) {
  return () => {
    let {
      autocomplete,
      disabled = false,
      error,
      hint,
      list,
      label,
      max,
      min,
      name,
      numeric = false,
      required = false,
      step,
      type = 'text',
      value = '',
      width = 'normal',
    } = handle.props

    let id = `field-${name.replace(/\./g, '-')}`
    let errorId = `${id}-error`

    return (
      <label mix={[fieldStyle, width === 'full' ? fullFieldStyle : null]} for={id}>
        <span mix={labelStyle}>
          {label}
          {required ? <span mix={requiredStyle}> *</span> : null}
        </span>

        {/*
          `type` and `list` go through the `attrs()` mixin rather than being JSX
          attributes.

          Remix types `<input>` as a discriminated union that encodes real ARIA
          rules — most visibly that an input carrying a `list` attribute is
          implicitly `role="combobox"` and therefore only valid for the text-like
          types. Discriminating that union needs a literal `type` at the call site,
          which a reusable wrapper like this one cannot have. `attrs()` is the
          framework's escape hatch for exactly that, and it keeps the constraint
          where it belongs: on the concrete elements that spell their type out.
        */}
        <input
          aria-describedby={error === undefined ? undefined : errorId}
          aria-invalid={error === undefined ? undefined : 'true'}
          autocomplete={autocomplete}
          class={numeric ? 'num' : undefined}
          disabled={disabled}
          id={id}
          max={max}
          min={min}
          mix={[inputStyle, attrs({ list, type })]}
          name={name}
          required={required}
          step={step}
          value={value}
        />

        {error === undefined ? null : (
          <span id={errorId} mix={fieldErrorStyle}>
            {error}
          </span>
        )}

        {error === undefined && hint !== undefined ? (
          <span mix={fieldHintStyle}>{hint}</span>
        ) : null}
      </label>
    )
  }
}

/* The browser's own arrow is kept, because it is the only thing that says this opens a list:
   `appearance: none` left a `<select>` looking exactly like the `<input>` above it, and there
   is no painted chevron here to put in its place. The design draws `.input` without the
   override for the same reason, and the invoice form's own picker never had it. */
export const selectStyle = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-sm)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
  minWidth: 0,
  padding: '6px 10px',

  '&:focus': {
    borderColor: 'var(--color-accent)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-focus) 18%, transparent)',
    outline: 'none',
  },

  '&:disabled': {
    background: 'var(--color-neutral-100)',
    borderColor: 'var(--color-line-control)',
    boxShadow: 'none',
    color: 'var(--color-ink-soft)',
    cursor: 'not-allowed',
  },
})

export type ChoiceFieldProps = {
  hint?: string
  label: string
  name: string
  options: { label: string; value: string }[]
  value: string
}

/**
 * A labelled `<select>`, matching `Field` beside it.
 *
 * A select rather than the segmented control the design draws elsewhere, and the reason is
 * the width: *E‑mailem s PDF v příloze* beside *Bankovním převodem* is past what a segmented
 * row can hold without wrapping into something that reads as two rows of unrelated things.
 */
export function SelectField(handle: Handle<ChoiceFieldProps>) {
  return () => {
    let { hint, label, name, options, value } = handle.props
    let id = `field-${name}`

    return (
      <label mix={fieldStyle} for={id}>
        <span mix={labelStyle}>{label}</span>
        <select id={id} mix={selectStyle} name={name}>
          {options.map((option) => (
            <option key={option.value} selected={option.value === value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {hint === undefined ? null : <span mix={fieldHintStyle}>{hint}</span>}
      </label>
    )
  }
}

export type FieldsetProps = {
  children?: RemixNode
  legend: string
}

export function Fieldset(handle: Handle<FieldsetProps>) {
  return () => {
    let { children, legend } = handle.props

    return (
      <fieldset mix={sectionStyle}>
        <legend>{legend}</legend>
        {children}
      </fieldset>
    )
  }
}
