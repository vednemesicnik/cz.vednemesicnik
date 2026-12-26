import type { Handle } from 'remix/component'
import { on } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { RepeatedFieldHead } from '@vednemesicnik/ui/public/repeated-field-head/component.tsx'
import { RepeatedFieldsCard } from '@vednemesicnik/ui/public/repeated-fields-card/component.tsx'
import { RepeatedFieldsCardTitle } from '@vednemesicnik/ui/public/repeated-fields-card-title/component.tsx'

import { type LinkInput, linkTitle, TASK_FIELDS } from '../../../domain/public/task-form.ts'
import { fieldId, removeLinkIntent } from './task-form-fields.ts'

export type LinkCardProps = {
  /** Which part of the card the server's answer starts on. */
  focusedPart: 'title' | 'url' | null
  /** While the form is on its way. */
  isLocked: boolean
  labelError: string | undefined
  /** Its place among the cards, from 1. */
  number: number
  onRemove: () => void
  urlError: string | undefined
  value: LinkInput
}

/** The id of a card's name, where the focus goes once the card before it is gone. */
export function linkCardTitleId(number: number): string {
  return `task-link-${number}`
}

/** The card of one link in the form of a task (`15a`): its address over its label. */
export function LinkCard(handle: Handle<LinkCardProps>) {
  return () => {
    let { focusedPart, isLocked, labelError, number, onRemove, urlError, value } = handle.props

    return (
      <RepeatedFieldsCard titleId={linkCardTitleId(number)}>
        <RepeatedFieldHead>
          <RepeatedFieldsCardTitle
            autofocus={focusedPart === 'title' ? true : undefined}
            tabIndex={-1}
          >
            {linkTitle(number)}
          </RepeatedFieldsCardTitle>
          <Button
            aria-label={`Odebrat odkaz ${number}`}
            disabled={isLocked}
            formNoValidate
            mix={on('click', (event) => {
              event.preventDefault()
              onRemove()
            })}
            name="intent"
            size="sm"
            type="submit"
            value={removeLinkIntent(number)}
            variant="ghost"
          >
            Odebrat
          </Button>
        </RepeatedFieldHead>
        <Field error={urlError} id={fieldId(`link-${number}-url`)}>
          <FieldLabel>Adresa</FieldLabel>
          <FieldInput
            autocomplete="off"
            autofocus={focusedPart === 'url' ? true : undefined}
            defaultValue={value.url}
            name={TASK_FIELDS.linkUrl}
            placeholder="https://"
            type="url"
          />
        </Field>
        <Field error={labelError} id={fieldId(`link-${number}-label`)} isOptional>
          <FieldLabel>Popisek</FieldLabel>
          <FieldInput autocomplete="off" defaultValue={value.label} name={TASK_FIELDS.linkLabel} />
        </Field>
      </RepeatedFieldsCard>
    )
  }
}
