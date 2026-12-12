import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { VoteCell, type VoteCellTone } from './component.tsx'

describe('VoteCell', () => {
  it('draws an answer in its tone, with its words', async () => {
    let html = await renderToString(<VoteCell tone="yes">Můžu</VoteCell>)
    assert.match(html, /<span data-tone="yes" data-vote-cell="" class="rmxc-[^" ]+">Můžu<\/span>$/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks the calendar’s estimate with the calendar icon, and nothing else', async () => {
    let tones: VoteCellTone[] = ['busy', 'free', 'maybe', 'no', 'unknown', 'yes']
    for (let tone of tones) {
      let html = await renderToString(<VoteCell tone={tone}>slovo</VoteCell>)
      assert.match(html, new RegExp(`&\\[data-tone="${tone}"\\]`))
      assert.equal(html.includes('<svg'), tone === 'free' || tone === 'busy', tone)
    }
  })
})
