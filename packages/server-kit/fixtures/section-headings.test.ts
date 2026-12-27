import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { readSectionHeadings } from './section-headings.ts'

describe('readSectionHeadings', () => {
  it('reads the headings in the order of their sections', () => {
    let html =
      '<h1>Nastavení</h1><section aria-labelledby="a"><h2 id="a">Přístup</h2><h3>Správci</h3></section>' +
      '<section id="jobs" aria-labelledby="b"><h2 class="x" id="b">Úlohy <span>2</span></h2></section>'
    assert.deepEqual(readSectionHeadings(html), ['Přístup', 'Úlohy 2'])
  })

  it('throws on a section no heading names', () => {
    assert.throws(() => readSectionHeadings('<section><h2 id="a">Přístup</h2></section>'))
    assert.throws(() =>
      readSectionHeadings('<section aria-labelledby="b"><h2 id="a">A</h2></section>'),
    )
  })
})
