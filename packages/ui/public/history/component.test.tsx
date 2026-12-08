import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { HistoryItem } from '../history-item/component.tsx'
import { History } from './component.tsx'

describe('History', () => {
  it('draws each event with its time and who did it', async () => {
    let html = await renderToString(
      <History label="Historie žádosti">
        <HistoryItem time="2. 12. 2026, 18:05" who="Marie Horáková">
          Opraveno jméno
        </HistoryItem>
      </History>,
    )
    assert.match(
      html,
      /<ol aria-label="Historie žádosti" data-history="" class="rmxc-[^"]+"><li data-history-item="" class="rmxc-[^"]+"><span data-history-time="" class="rmxc-[^"]+">2\. 12\. 2026, 18:05<\/span><span data-history-event="" class="rmxc-[^"]+">Opraveno jméno<span data-history-who="" class="rmxc-[^"]+"> · Marie Horáková<\/span><\/span><\/li><\/ol>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('leaves out who for an event nobody did by hand', async () => {
    let html = await renderToString(
      <HistoryItem time="2. 12. 2026, 18:05">Kontaktní e-mail ověřen kódem</HistoryItem>,
    )
    assert.doesNotMatch(html, /data-history-who/)
  })

  it('puts the time above the event in a history narrower than 480 px', async () => {
    let html = await renderToString(
      <History>
        <HistoryItem time="2. 12. 2026, 18:05">Událost</HistoryItem>
      </History>,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*container-type: inline-size/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*@container \(max-width: 479\.98px\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*overflow-wrap: anywhere/)
  })
})
