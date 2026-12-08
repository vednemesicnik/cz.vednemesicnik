import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SegmentedChoiceOption } from '../segmented-choice-option/component.tsx'
import { SegmentedChoice } from './component.tsx'

describe('SegmentedChoice', () => {
  it('draws a named radio group of options', async () => {
    let html = await renderToString(
      <SegmentedChoice aria-label="Co přidat">
        <SegmentedChoiceOption checked name="kind" value="account">
          Účet
        </SegmentedChoiceOption>
        <SegmentedChoiceOption name="kind" value="group">
          Skupinu
        </SegmentedChoiceOption>
      </SegmentedChoice>,
    )
    assert.match(
      html,
      /<div aria-label="Co přidat" data-segmented-choice="" role="radiogroup" class="rmxc-[^"]+"><label data-segmented-choice-option="" class="rmxc-[^"]+"><input checked name="kind" value="account" type="radio" class="rmxc-[^"]+" \/> Účet<\/label><label [^>]+><input name="kind" value="group" type="radio" class="rmxc-[^"]+" \/> Skupinu<\/label><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws the chosen option and its focus from its own style', async () => {
    let html = await renderToString(<SegmentedChoiceOption name="kind" value="account" />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(input:checked\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(input:focus-visible\)/)
  })
})
