import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { textOf, visibleTextOf } from './plain-text.ts'

describe('textOf', () => {
  it('keeps the words of two elements apart, on one line', () => {
    assert.equal(textOf('<b>Vydání</b><i>Stav</i>\n  <p>Články</p>').trim(), 'Vydání Stav Články')
  })

  it('leaves no space of a tag before punctuation or inside quotation marks and brackets', () => {
    assert.equal(
      textOf('Odebrat „<b>Mapa obce</b>“<i>?</i> Ano (<b>hned</b>), <b>dnes</b>; <b>nebo ne</b>.'),
      'Odebrat „Mapa obce“? Ano (hned), dnes; nebo ne.',
    )
  })

  it('reads a non-breaking space as a plain one, written as a character or an entity', () => {
    assert.equal(textOf('v\u00a0knihovně a&nbsp;ve škole'), 'v knihovně a ve škole')
  })

  it('reads an escaped angle bracket as typed, never as a tag', () => {
    assert.equal(textOf('<b>Zahrada &lt;na&gt; střeše</b>').trim(), 'Zahrada <na> střeše')
  })

  it('keeps an address whole where EmailAddress lets it break', () => {
    assert.equal(
      textOf('tereza.vlkova<wbr/><span class="domain">@external.test</span>').trim(),
      'tereza.vlkova@external.test',
    )
    assert.equal(textOf('tereza.vlkova<wbr>@external.test'), 'tereza.vlkova@external.test')
  })

  it('keeps the words of a screen reader', () => {
    assert.equal(
      textOf('Otevřít<span class="vdm-sr-only"> v nové kartě</span>').trim(),
      'Otevřít v nové kartě',
    )
  })
})

describe('visibleTextOf', () => {
  it('leaves out the words of a screen reader and reads the rest as textOf does', () => {
    assert.equal(
      visibleTextOf(
        'Otevřít „<b>Mapa</b>“<span class="vdm-sr-only">\nv nové kartě</span>, <b>nebo ne</b>',
      ).trim(),
      'Otevřít „Mapa“, nebo ne',
    )
  })

  it('keeps a status line a screen reader announces', () => {
    assert.equal(
      visibleTextOf('<p role="status" class="vdm-sr-only">Nově má 1 článek</p>').trim(),
      'Nově má 1 článek',
    )
  })
})
