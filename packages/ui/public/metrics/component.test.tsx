import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { MetricLabel } from '../metric-label/component.tsx'
import { MetricMeta } from '../metric-meta/component.tsx'
import { MetricValue } from '../metric-value/component.tsx'
import { Metric } from '../metric/component.tsx'
import { Metrics } from './component.tsx'

describe('Metrics', () => {
  it('is a list of terms, each figure named by its label', async () => {
    let html = await renderToString(
      <Metrics aria-label="Souhrn">
        <Metric>
          <MetricLabel>Nezaplaceno</MetricLabel>
          <MetricValue>116 400,00 Kč</MetricValue>
          <MetricMeta>3 faktury</MetricMeta>
        </Metric>
      </Metrics>,
    )
    assert.match(
      html,
      /<dl aria-label="Souhrn" data-metrics="" class="rmxc-[^"]+"><div data-metric=""/,
    )
    assert.match(html, /<dt class="rmxc-[^"]+">Nezaplaceno<\/dt><dd class="rmxc-[^"]+"><span/)
    assert.match(html, />116 400,00 Kč<\/span><\/dd><dd class="rmxc-[^"]+">3 faktury<\/dd>/)
  })

  it('wraps the figures and keeps the digits as wide as each other', async () => {
    let html = await renderToString(
      <Metrics>
        <Metric>
          <MetricValue>1</MetricValue>
        </Metric>
      </Metrics>,
    )
    assert.match(html, /flex-wrap: wrap;[^}]*gap: 16px 44px/)
    assert.match(html, /font-size: var\(--font-size-2xl\)/)
    assert.match(html, /font-variant-numeric: tabular-nums/)
  })
})
