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

  it('gives no cross to the only date, and one to each of two (`12f`)', async () => {
    let first = { day: '2026-12-20', time: '18:00' }
    assert.doesNotMatch(await drawn({ rows: [first] }), /Odebrat/)
    let two = await drawn({ rows: [first, { day: '2026-12-27', time: '18:00' }] })
    assert.match(two, /aria-label="Odebrat 1\. termín"/)
    assert.match(two, /aria-label="Odebrat 2\. termín"/)
  })

  it('gives a cross to the only new date while it holds something (`14f`)', async () => {
    let filled = await drawn({ areOnlyNew: true, rows: [{ day: '2026-12-20', time: '' }] })
    assert.match(filled, /aria-label="Odebrat nový termín 1"/)
    assert.doesNotMatch(await drawn({ areOnlyNew: true }), /Odebrat/)
  })

  it('focuses the first field with an error, and only when asked to', async () => {
    let rows = [
      { day: '2026-12-20', time: '18:00' },
      { day: '2026-12-21', time: '' },
      { day: '', time: '' },
    ]
    let rowErrors: SlotRowsProps['rowErrors'] = {
      1: { field: 'time', message: 'Zvolte čas začátku.' },
      2: { field: 'day', message: 'Zvolte den.' },
    }
    let html = await drawn({ hasFocus: true, rowErrors, rows })
    assert.equal(html.match(/autofocus/g)?.length, 1)
    assert.match(html, /<input(?=[^>]*id="slot-time-1")[^>]*autofocus/)
    assert.doesNotMatch(await drawn({ rowErrors, rows }), /autofocus/)
  })

  it('shows neither the buttons nor the estimate where no script runs', async () => {
    let html = await drawn({ rows: [{ day: '2026-12-13', time: '18:00' }] })
    assert.match(html, /<div data-needs-script="" data-repeated-rows=""/)
    /* The column's name goes; the word for a date that has begun stays. */
    assert.equal(html.match(/data-needs-script="" data-repeated-row-fact=""/g)?.length, 1)
  })
})
