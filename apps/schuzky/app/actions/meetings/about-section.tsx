import type { Handle, RemixNode } from 'remix/component'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'

import {
  FIELDS,
  type MeetingFormErrors,
  type MeetingFormValues,
} from '../../domain/meeting-form.ts'
import { partStyle } from './form-style.ts'

export type AboutSectionProps = {
  /** What the form asks about the meeting beside the three fields. */
  children?: RemixNode
  /** The line under the description: its limit, and where else it is read. */
  descriptionHint: string
  errors: Pick<MeetingFormErrors, 'description' | 'place' | 'title'>
  /** The field the page opens on, the first one refused. */
  focused?: string
  values: Pick<MeetingFormValues, 'description' | 'place' | 'title'>
}

/** _O schůzce_ (`12a`, `14f`): the title, the description and the place. */
export function AboutSection(handle: Handle<AboutSectionProps>) {
  return () => {
    let { children, descriptionHint, errors, focused, values } = handle.props
    return (
      <DetailSection mix={partStyle}>
        <DetailSectionTitle>O schůzce</DetailSectionTitle>
        <Field error={errors.title} id="title" isRequired>
          <FieldLabel>Název</FieldLabel>
          <FieldInput
            autofocus={focused === 'title' || undefined}
            defaultValue={values.title}
            name={FIELDS.title}
          />
        </Field>
        <Field error={errors.description} hint={descriptionHint} id="description" isOptional>
          <FieldLabel>Popis</FieldLabel>
          <FieldTextarea
            autofocus={focused === 'description' || undefined}
            defaultValue={values.description}
            name={FIELDS.description}
            rows={4}
          />
        </Field>
        <Field error={errors.place} id="place" isOptional>
          <FieldLabel>Místo</FieldLabel>
          <FieldInput
            autofocus={focused === 'place' || undefined}
            defaultValue={values.place}
            name={FIELDS.place}
          />
        </Field>
        {children}
      </DetailSection>
    )
  }
}
