import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { buttonClass } from './button-class.ts'

describe('buttonClass', () => {
  it('draws a solid primary unless told otherwise', () => {
    assert.equal(buttonClass({}), 'vdm-btn vdm-btn--primary')
  })

  it('gives a solid the class of its tone alone', () => {
    assert.equal(buttonClass({ tone: 'danger' }), 'vdm-btn vdm-btn--danger')
    assert.equal(buttonClass({ tone: 'neutral' }), 'vdm-btn vdm-btn--neutral')
  })

  it('leaves a neutral outline or ghost without a class of its tone', () => {
    assert.equal(buttonClass({ variant: 'outline' }), 'vdm-btn vdm-btn--outline')
    assert.equal(buttonClass({ tone: 'neutral', variant: 'ghost' }), 'vdm-btn vdm-btn--ghost')
  })

  it('adds the tone of a coloured outline or ghost after its variant', () => {
    assert.equal(
      buttonClass({ tone: 'danger', variant: 'ghost' }),
      'vdm-btn vdm-btn--ghost vdm-btn--danger',
    )
    assert.equal(
      buttonClass({ tone: 'primary', variant: 'outline' }),
      'vdm-btn vdm-btn--outline vdm-btn--primary',
    )
  })

  it('ends with the size and the full width', () => {
    assert.equal(
      buttonClass({ isFullWidth: true, size: 'lg', tone: 'secondary', variant: 'outline' }),
      'vdm-btn vdm-btn--outline vdm-btn--secondary vdm-btn--lg vdm-btn--full-width',
    )
    assert.equal(buttonClass({ size: 'md' }), 'vdm-btn vdm-btn--primary')
  })
})
