import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { durationText } from './meeting-page.tsx'

describe('the words of saving (pstomi96)', () => {
  it('gives a length in hours by the half hour and in minutes under an hour', () => {
    assert.equal(durationText(30), '30 minut')
    assert.equal(durationText(45), '45 minut')
    assert.equal(durationText(60), '1 hodina')
    assert.equal(durationText(90), '1,5 hodiny')
    assert.equal(durationText(150), '2,5 hodiny')
    assert.equal(durationText(300), '5 hodin')
    assert.equal(durationText(75), '75 minut')
  })
})
