import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SlotRows, type SlotRowsProps } from './slot-rows.tsx'

/** The rows as the server draws them at 18:05 in Prague on 13 December 2026. */
function drawn(props: Partial<SlotRowsProps>): Promise<string> {
  return renderToString(
    <SlotRows
      availability={{ href: '/new/availability', organiser: 'jakub.novak@vednemesicnik.test' }}
      minDay="2026-12-13"
      now={Date.parse('2026-12-13T17:05:00Z')}
      rowErrors={{}}
      rows={[]}
      {...props}
    />,
  )
}

describe('SlotRows', () => {
  it('keeps an empty place for the estimate, which describes the row’s time', async () => {
    let html = await drawn({ rows: [{ day: '2026-12-20', time: '18:00' }] })
    assert.match(html, /<input(?=[^>]*name="slot_time")[^>]*aria-describedby="slot-estimate-0"/)
    assert.match(html, /<div data-estimate="empty" id="slot-estimate-0"[^>]*><div data-tally=""/)
    assert.match(html, /role="status"[^>]*><\/span>/)
  })

  it('says which dates have begun, before any script', async () => {
    let html = await drawn({
      rows: [
        { day: '2026-12-13', time: '18:00' },
        { day: '2026-12-13', time: '18:10' },
      ],
    })
    assert.match(html, /<div data-estimate="begun" id="slot-estimate-0"/)
    assert.match(html, /<div data-estimate="empty" id="slot-estimate-1"/)
  })
})
