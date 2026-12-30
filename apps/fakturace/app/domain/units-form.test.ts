import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { MAX_UNIT_LENGTH, MAX_UNITS } from './public/units.ts'
import { checkUnitRows, readUnitRows, UNIT_FIELD } from './units-form.ts'

describe('the list of units', () => {
  it('reads every row in its order, the empty ones too', () => {
    let form = new FormData()
    for (let unit of ['ks', '', 'hod']) form.append(UNIT_FIELD, unit)

    assert.deepEqual(readUnitRows(form), ['ks', '', 'hod'])
  })

  it('cleans blanks and duplicates without complaining about them', () => {
    assert.deepEqual(checkUnitRows(['ks', '  ', ' Ks ', 'hod']), { ok: true, units: ['ks', 'hod'] })
  })

  it('refuses a description dressed as a unit at its own row, rather than dropping it', () => {
    let result = checkUnitRows(['ks', 'x'.repeat(MAX_UNIT_LENGTH + 1)])

    assert.equal(result.ok, false)
    assert.deepEqual(result.ok ? [] : Object.keys(result.errors), ['1'])
  })

  it('refuses an empty list at the first row', () => {
    let result = checkUnitRows(['', ' '])

    assert.equal(result.ok, false)
    assert.deepEqual(result.ok ? [] : Object.keys(result.errors), ['0'])
  })

  it('refuses the first unit over the limit', () => {
    let rows = Array.from({ length: MAX_UNITS + 2 }, (_, index) => `j${index}`)
    let result = checkUnitRows(['', ...rows])

    assert.deepEqual(result.ok ? [] : Object.keys(result.errors), [String(MAX_UNITS + 1)])
  })
})
