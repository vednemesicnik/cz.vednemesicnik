import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Check } from './component.tsx'

describe('Check', () => {
  it('draws the box beside its words, described by its hint', async () => {
    let html = await renderToString(
      <Check checked hint="Vysvětlení" name="votes_visible">
        Pozvaní vidí hlasy
      </Check>,
    )
    let hintId = /<span data-check-hint="" id="([^"]+)"/.exec(html)?.[1]
    assert.ok(hintId)
    assert.match(
      html,
      new RegExp(
        `<label data-check="" class="rmxc-[^"]+"><input checked name="votes_visible" aria-describedby="${hintId}" type="checkbox" class="rmxc-[^"]+" />`,
      ),
    )
    assert.match(html, /<span>Pozvaní vidí hlasy<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('has no description without a hint', async () => {
    let html = await renderToString(<Check name="meet">Google Meet</Check>)
    assert.doesNotMatch(html, /aria-describedby/)
    assert.doesNotMatch(html, /<label [^>]*data-row/)
  })

  it('marks one of a list of boxes', async () => {
    let html = await renderToString(
      <Check isRow name="role">
        Redaktorka/redaktor
      </Check>,
    )
    assert.match(html, /<label data-check="" data-row="" /)
  })
})
