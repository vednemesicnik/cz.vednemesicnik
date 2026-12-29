import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  readCodeListsForm,
  toCodeListsFormValues,
  validateCodeListsForm,
} from './code-lists-form.ts'
import { MAX_UNIT_LENGTH } from './public/units.ts'

describe('the code lists form', () => {
  it('round-trips the stored list through the textarea', () => {
    let values = toCodeListsFormValues(['ks', 'hod', 'výtisk'])

    assert.equal(values.units, 'ks\nhod\nvýtisk')
    assert.deepEqual(readCodeListsForm(new URLSearchParams({ units: values.units })), values)
  })

  it('cleans blanks and duplicates without complaining about them', () => {
    // Nobody needs to be told that an empty line is empty.
    let result = validateCodeListsForm({ units: 'ks\n\n Ks \nhod\n' })

    assert.equal(result.ok, true)
    assert.deepEqual(result.ok ? result.units : [], ['ks', 'hod'])
  })

  it('refuses a description dressed as a unit, rather than dropping it silently', () => {
    // Dropped without a word, this would be noticed on the invoice and nowhere else.
    let result = validateCodeListsForm({ units: `ks\n${'x'.repeat(MAX_UNIT_LENGTH + 1)}` })

    assert.equal(result.ok, false)
    assert.match(result.ok ? '' : (result.errors.units ?? ''), /moc dlouhé/)
  })

  it('refuses an empty list', () => {
    // A line has to say something in the MJ column, and "" is not a unit.
    let result = validateCodeListsForm({ units: '\n  \n' })

    assert.equal(result.ok, false)
    assert.match(result.ok ? '' : (result.errors.units ?? ''), /aspoň jednu/)
  })
})
