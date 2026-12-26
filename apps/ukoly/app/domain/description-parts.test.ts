import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { descriptionParts } from './description-parts.ts'

/** The addresses found in a description. */
function links(description: string): string[] {
  return descriptionParts(description)
    .filter(({ isLink }) => isLink)
    .map(({ text }) => text)
}

describe('descriptionParts', () => {
  it('gives back every character, the addresses as links', () => {
    let description = 'Postup:\nhttps://granty.external.test/navod a https://web.external.test.'
    assert.deepEqual(descriptionParts(description), [
      { isLink: false, text: 'Postup:\n' },
      { isLink: true, text: 'https://granty.external.test/navod' },
      { isLink: false, text: ' a ' },
      { isLink: true, text: 'https://web.external.test' },
      { isLink: false, text: '.' },
    ])
  })

  it('leaves the punctuation of the sentence out of the address', () => {
    assert.deepEqual(links('(viz https://web.external.test/a), konec'), [
      'https://web.external.test/a',
    ])
    assert.deepEqual(links('„https://web.external.test/a“'), ['https://web.external.test/a'])
    assert.deepEqual(links('“https://web.external.test/a” a https://web.external.test/b…'), [
      'https://web.external.test/a',
      'https://web.external.test/b',
    ])
    assert.deepEqual(links('((https://web.external.test/a_(b)))'), [
      'https://web.external.test/a_(b)',
    ])
    assert.deepEqual(links('https://web.external.test/Mercury_(planet)'), [
      'https://web.external.test/Mercury_(planet)',
    ])
  })

  it('makes a link of nothing but an https: address', () => {
    assert.deepEqual(links('http://web.external.test javascript:alert(1) https:// www.x.test'), [])
    assert.deepEqual(descriptionParts(''), [])
  })
})
