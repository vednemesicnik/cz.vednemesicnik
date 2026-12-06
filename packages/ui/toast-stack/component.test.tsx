import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Toast } from '../public/toast/component.tsx'
import { ToastAlerts } from '../toast-alerts/component.tsx'
import { ToastStatuses } from '../toast-statuses/component.tsx'
import { ToastText } from '../public/toast-text/component.tsx'
import { ToastStack } from './component.tsx'

describe('ToastStack', () => {
  it('holds an alert region and a status region', async () => {
    let html = await renderToString(
      <ToastStack>
        <ToastAlerts>
          <Toast tone="error">
            <ToastText>Nepovedlo se.</ToastText>
          </Toast>
        </ToastAlerts>
        <ToastStatuses />
      </ToastStack>,
    )
    assert.match(
      html,
      /<div data-toast-stack="" class="rmxc-[^"]+"><div role="alert" class="rmxc-[^"]+"><div data-tone="error" data-toast=""/,
    )
    assert.match(html, /<div role="status" class="rmxc-[^"]+"><\/div><\/div>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('lets an empty region take its gap back', async () => {
    let html = await renderToString(<ToastStack />)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*& > :not\(\[data-toast\]\):not\(:has\(\[data-toast\]:not\(\[hidden\]\)\)\)/,
    )
  })
})
