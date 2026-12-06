import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { buttonAttributes } from './button-style.ts'

describe('buttonAttributes', () => {
  it('draws a medium solid primary unless told otherwise', () => {
    assert.deepEqual(buttonAttributes({}), {
      'data-full-width': undefined,
      'data-size': 'md',
      'data-tone': 'primary',
      'data-variant': 'solid',
    })
  })

  it('gives an outline or a ghost the neutral tone unless told otherwise', () => {
    assert.equal(buttonAttributes({ variant: 'outline' })['data-tone'], 'neutral')
    assert.equal(buttonAttributes({ variant: 'ghost' })['data-tone'], 'neutral')
    assert.equal(buttonAttributes({ tone: 'danger', variant: 'ghost' })['data-tone'], 'danger')
  })

  it('marks the full width with an empty attribute', () => {
    assert.equal(buttonAttributes({ isFullWidth: true })['data-full-width'], '')
  })
})
