import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { dialledNumber, isPhoneNumber } from './phone-number.ts'

describe('isPhoneNumber', () => {
  it('takes a Czech number however it is spaced', () => {
    for (let typed of ['604123456', '604 123 456', '604\u00a0123\u00a0456', '604-123-456']) {
      assert.equal(isPhoneNumber(typed), true, typed)
    }
  })

  it('takes a number with an international prefix', () => {
    for (let typed of [
      '+420 604 123 456',
      '00420604123456',
      '+421 905 123 456',
      '+44 (0)20 7946 0958',
      '+1 202-555-0143',
    ]) {
      assert.equal(isPhoneNumber(typed), true, typed)
    }
  })

  it('refuses what is no whole number', () => {
    for (let typed of [
      '',
      '604 123 45',
      '604 123 4567',
      '420 604 123 456',
      '+420',
      '+420 604 123 45',
      '+420 604 123 4567',
      '00420 604 123 45',
      '+0420 604 123 456',
      '604 123 456 večer',
      '604+123456',
      `604123456${' '.repeat(40)}`,
    ]) {
      assert.equal(isPhoneNumber(typed), false, typed)
    }
  })
})

describe('dialledNumber', () => {
  it('writes every shape the form takes as another app dials it', () => {
    let numbers = {
      '+421 905 123 456': '+421905123456',
      '+44 (0)20 7946 0958': '+442079460958',
      '00420 604 123 456': '+420604123456',
      '604 123 456': '+420604123456',
      '604-123-456': '+420604123456',
    }
    for (let [typed, dialled] of Object.entries(numbers)) {
      assert.equal(dialledNumber(typed), dialled, typed)
    }
  })
})
