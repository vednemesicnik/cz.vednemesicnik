import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { SegmentedChoice } from '@vednemesicnik/ui/public/segmented-choice/component.tsx'
import { SegmentedChoiceOption } from '@vednemesicnik/ui/public/segmented-choice-option/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  FIELDS,
  MAX_OTHER_DURATION,
  type MeetingFormValues,
  MIN_OTHER_DURATION,
} from '../../domain/meeting-form.ts'
import { shortInputStyle } from './form-style.ts'

export type DurationFieldProps = {
  error?: string
  /** The page opens on it: it is the first one refused. */
  hasFocus: boolean
  values: Pick<MeetingFormValues, 'duration' | 'durationOther'>
}

/*
 * _Jiná_ opens the field for minutes, by the radio's own state: no script decides it. The
 * wrapper marks itself, and the minutes stand hidden until the radio is checked.
 */
const durationStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  '& [data-other-duration]': { display: 'none' },
  '&:has(input[value="other"]:checked) [data-other-duration]': { display: 'flex' },
})

/* The switch as wide as its options, not the column, as Settings' _Účet_ / _Skupinu_. */
const choiceStyle = css({ alignSelf: 'flex-start' })

const DURATION_LABELS: readonly { label: string; value: string }[] = [
  { label: '0,5 h', value: '30' },
  { label: '1 h', value: '60' },
  { label: '1,5 h', value: '90' },
  { label: '2 h', value: '120' },
  { label: 'Jiná', value: 'other' },
]

/** _Délka schůzky_ (`12a`): the usual lengths, and any other in minutes. */
export function DurationField(handle: Handle<DurationFieldProps>) {
  return () => {
    let { error, hasFocus, values } = handle.props
    return (
      <div mix={durationStyle}>
        <FieldGroup autofocus={hasFocus || undefined} error={error} id="duration" tabIndex={-1}>
          <FieldGroupLegend>Délka schůzky</FieldGroupLegend>
          <SegmentedChoice mix={choiceStyle}>
            {DURATION_LABELS.map(({ label, value }) => (
              <SegmentedChoiceOption
                defaultChecked={values.duration === value}
                name={FIELDS.duration}
                value={value}
              >
                {label}
              </SegmentedChoiceOption>
            ))}
          </SegmentedChoice>
        </FieldGroup>
        <Field
          data-other-duration=""
          hint={tied`${MIN_OTHER_DURATION} až ${MAX_OTHER_DURATION} celých minut.`}
          id="duration-other"
        >
          <FieldLabel>Délka v minutách</FieldLabel>
          <FieldInput
            defaultValue={values.durationOther}
            inputmode="numeric"
            max={MAX_OTHER_DURATION}
            min={MIN_OTHER_DURATION}
            mix={shortInputStyle}
            name={FIELDS.durationOther}
            type="number"
          />
        </Field>
      </div>
    )
  }
}
