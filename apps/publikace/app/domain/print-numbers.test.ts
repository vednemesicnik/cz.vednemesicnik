import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { lastPrintNumber, printName, printNumberOf } from './print-numbers.ts'

describe('the numbers of the artworks in a print folder', () => {
  it('names a copy by its number and the extension of its file', () => {
    assert.equal(printName(7, 'a1b2.jpeg'), 'obr-07.jpeg')
    assert.equal(printName(112, 'a1b2.png'), 'obr-112.png')
    assert.equal(printName(1, 'a1b2'), 'obr-01')
  })

  it('reads the number back, and none from a name somebody changed', () => {
    assert.equal(printNumberOf('obr-07.jpeg'), 7)
    assert.equal(printNumberOf('obr-112.png'), 112)
    assert.equal(printNumberOf('titulní.png'), 0)
  })

  it('goes on after the highest number, recorded or standing in the folder', () => {
    assert.equal(lastPrintNumber(4, ['obr-02.jpg', 'obr-03.jpg']), 4)
    assert.equal(lastPrintNumber(1, ['obr-02.jpg', 'titulní.png', 'obr-03.jpg']), 3)
    assert.equal(lastPrintNumber(0, []), 0)
  })
})
