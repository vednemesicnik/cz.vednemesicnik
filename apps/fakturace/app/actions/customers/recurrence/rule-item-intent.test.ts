import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { emptyRecurrenceFormValues } from '../../../domain/recurrence-form.ts'
import { applyItemIntent } from './rule-item-intent.ts'

let item = (description: string) => ({ description, quantity: '1', unit: 'ks', unitPrice: '100' })
let values = { ...emptyRecurrenceFormValues('ks'), items: [item('Dílna'), item('Tisk')] }

function descriptions(intent: string, from = values): string[] | undefined {
  return applyItemIntent(intent, from, ['hod'])?.items.map(({ description }) => description)
}

describe('applyItemIntent', () => {
  it('adds an item at the end, with a unit Settings offer', () => {
    assert.deepEqual(descriptions('add-item'), ['Dílna', 'Tisk', ''])
    assert.equal(applyItemIntent('add-item', values, ['hod'])?.items[2]?.unit, '')
    assert.equal(applyItemIntent('add-item', values, ['ks'])?.items[2]?.unit, 'ks')
  })

  it('removes the one it names, and never the last one left', () => {
    assert.deepEqual(descriptions('remove-item:0'), ['Tisk'])
    assert.deepEqual(descriptions('remove-item:0', { ...values, items: [item('Tisk')] }), ['Tisk'])
  })

  it('puts a mark at the end of the description, and only one there is', () => {
    assert.deepEqual(descriptions('mark:1:mesic'), ['Dílna', 'Tisk{mesic}'])
    assert.deepEqual(descriptions('mark:1:tyden'), ['Dílna', 'Tisk'])
  })

  it('leaves the save alone', () => {
    assert.equal(descriptions(''), undefined)
  })
})
