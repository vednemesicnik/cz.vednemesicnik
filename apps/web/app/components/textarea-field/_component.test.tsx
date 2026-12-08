// @vitest-environment jsdom
import type { FieldMetadata } from '@conform-to/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { TextareaFieldControl } from '~/components/textarea-field-control'
import { TextareaFieldCounter } from '~/components/textarea-field-counter'
import { TextareaFieldHint } from '~/components/textarea-field-hint'
import { TextareaFieldLabel } from '~/components/textarea-field-label'

import { TextareaField } from './_component'

const createField = (errors?: string[]) =>
  ({
    errorId: 'bio-error',
    errors,
    id: 'bio',
    name: 'bio',
    required: false,
  }) as FieldMetadata<string>

afterEach(() => {
  cleanup()
})

describe('TextareaField', () => {
  test('the errors stand right under the textarea, the hint after them', () => {
    render(
      <TextareaField field={createField(['Zkraťte bio.'])}>
        <TextareaFieldLabel>Bio</TextareaFieldLabel>
        <TextareaFieldControl />
        <TextareaFieldHint>Zatím se na webu nezobrazuje.</TextareaFieldHint>
        <TextareaFieldCounter>512 / 500</TextareaFieldCounter>
      </TextareaField>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Bio' })
    const error = screen.getByRole('alert')
    const hint = screen.getByText('Zatím se na webu nezobrazuje.')

    expect(textarea.nextElementSibling?.contains(error)).toBe(true)
    expect(
      error.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(textarea.getAttribute('aria-describedby')).toBe(
      'bio-error bio-hint bio-counter',
    )
    expect(
      screen.getByRole('textbox', {
        description: 'Zkraťte bio. Zatím se na webu nezobrazuje. 512 / 500',
      }),
    ).toBe(textarea)
  })

  test('without errors the textarea is described by the hint and the counter', () => {
    render(
      <TextareaField field={createField()}>
        <TextareaFieldLabel>Bio</TextareaFieldLabel>
        <TextareaFieldControl />
        <TextareaFieldHint>Zatím se na webu nezobrazuje.</TextareaFieldHint>
      </TextareaField>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Bio' })

    expect(textarea.getAttribute('aria-describedby')).toBe(
      'bio-hint bio-counter',
    )
    expect(textarea.getAttribute('aria-invalid')).toBeNull()
  })
})
