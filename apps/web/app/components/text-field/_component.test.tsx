// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { TextFieldControl } from '~/components/text-field-control'
import { TextFieldHint } from '~/components/text-field-hint'
import { TextFieldLabel } from '~/components/text-field-label'

import { TextField } from './_component'

afterEach(() => {
  cleanup()
})

describe('TextField', () => {
  test('required marks the label and the input', () => {
    render(
      <TextField id={'email'} required>
        <TextFieldLabel>E-mail</TextFieldLabel>
        <TextFieldControl />
      </TextField>,
    )

    expect(screen.getByText('*')).toBeTruthy()
    expect(screen.getByRole('textbox').hasAttribute('required')).toBe(true)
  })

  test('isRequiredMarkHidden keeps the input required without the asterisk', () => {
    render(
      <TextField id={'code'} required>
        <TextFieldLabel isRequiredMarkHidden>Kód</TextFieldLabel>
        <TextFieldControl />
      </TextField>,
    )

    expect(screen.queryByText('*')).toBeNull()
    expect(screen.getByRole('textbox').hasAttribute('required')).toBe(true)
  })

  test('optional says so in the label and stays off the input', () => {
    render(
      <TextField id={'phone'}>
        <TextFieldLabel optional>Telefon</TextFieldLabel>
        <TextFieldControl />
      </TextField>,
    )

    const input = screen.getByRole('textbox', { name: 'Telefon (nepovinné)' })

    expect(input.hasAttribute('optional')).toBe(false)
    expect(input.hasAttribute('required')).toBe(false)
  })

  test('the field id wins over one passed to the control', () => {
    render(
      <TextField id={'name'}>
        <TextFieldLabel>Jméno</TextFieldLabel>
        <TextFieldControl id={'other'} />
      </TextField>,
    )

    expect(screen.getByRole('textbox', { name: 'Jméno' }).id).toBe('name')
  })

  test('errors mark the input invalid and show under it', () => {
    render(
      <TextField errors={['Zadejte rok.']} id={'year'}>
        <TextFieldLabel>Rok</TextFieldLabel>
        <TextFieldControl />
      </TextField>,
    )

    expect(
      screen.getByRole('textbox', { name: 'Rok' }).getAttribute('aria-invalid'),
    ).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('Zadejte rok.')
  })

  test('the errors stand right under the input, the hint after them', () => {
    render(
      <TextField errors={['Zadejte rok.']} id={'year'}>
        <TextFieldLabel>Rok</TextFieldLabel>
        <TextFieldControl />
        <TextFieldHint>Čtyři číslice.</TextFieldHint>
      </TextField>,
    )

    const input = screen.getByRole('textbox', { name: 'Rok' })
    const error = screen.getByRole('alert')
    const hint = screen.getByText('Čtyři číslice.')

    expect(input.nextElementSibling?.contains(error)).toBe(true)
    expect(
      error.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(input.getAttribute('aria-describedby')).toBe('year-error year-hint')
    expect(
      screen.getByRole('textbox', {
        description: 'Zadejte rok. Čtyři číslice.',
      }),
    ).toBe(input)
  })

  test("Conform's error id is named once, ids of the caller's own after it", () => {
    render(
      <TextField errors={['Zadejte rok.']} id={'year'}>
        <TextFieldLabel>Rok</TextFieldLabel>
        <TextFieldControl aria-describedby={'year-error year-note'} />
      </TextField>,
    )

    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBe(
      'year-error year-note year-hint',
    )
  })

  test('without errors the input is not described by them', () => {
    render(
      <TextField id={'year'}>
        <TextFieldLabel>Rok</TextFieldLabel>
        <TextFieldControl />
      </TextField>,
    )

    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBe(
      'year-hint',
    )
  })

  test('the hint describes the input', () => {
    render(
      <TextField id={'name'}>
        <TextFieldLabel>Název</TextFieldLabel>
        <TextFieldControl />
        <TextFieldHint>Bez roku.</TextFieldHint>
      </TextField>,
    )

    expect(
      screen.getByRole('textbox', { description: 'Bez roku.' }),
    ).toBeTruthy()
  })

  test('a read-only input keeps its label and hint and is not required', () => {
    render(
      <TextField id={'name'}>
        <TextFieldLabel>Jméno</TextFieldLabel>
        <TextFieldControl readOnly value={'Jana Nová'} />
        <TextFieldHint>Mění se jinde.</TextFieldHint>
      </TextField>,
    )

    const input = screen.getByRole('textbox', {
      description: 'Mění se jinde.',
      name: 'Jméno',
    })

    expect(input.hasAttribute('readonly')).toBe(true)
    expect(input.hasAttribute('disabled')).toBe(false)
    expect(input.hasAttribute('required')).toBe(false)
  })
})
