import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from './component.tsx'

describe('Button', () => {
  it('draws a medium button of its emphasis, of type button', async () => {
    let html = await renderToString(<Button emphasis="primary">Uložit</Button>)
    assert.equal(html, '<button type="button" class="vdm-btn vdm-btn--primary">Uložit</button>')
  })

  it('adds the size and the full width', async () => {
    let small = await renderToString(
      <Button emphasis="danger" size="sm" type="submit">
        Odebrat
      </Button>,
    )
    assert.match(small, /type="submit" class="vdm-btn vdm-btn--danger vdm-btn--sm">Odebrat</)

    let large = await renderToString(
      <Button emphasis="outline" isFullWidth size="lg">
        Poslat
      </Button>,
    )
    assert.match(large, /class="vdm-btn vdm-btn--outline vdm-btn--lg vdm-btn--full-width"/)
  })

  it('waits with the spinner and the pending label, locked', async () => {
    let html = await renderToString(
      <Button emphasis="primary" isPending pendingLabel="Ukládá se…" type="submit">
        Uložit
      </Button>,
    )
    assert.match(html, /<button disabled type="submit"/)
    assert.match(html, /><span aria-hidden="true" class="vdm-spinner"><\/span>Ukládá se…<\/button>/)
    assert.doesNotMatch(html, /Uložit/)
  })

  it('is locked without a spinner when only disabled', async () => {
    let html = await renderToString(
      <Button disabled emphasis="ghost" size="sm">
        Zrušit
      </Button>,
    )
    assert.match(html, /disabled/)
    assert.doesNotMatch(html, /vdm-spinner/)
    assert.match(html, />Zrušit<\/button>/)
  })

  it('passes the attributes of a `<button>` through', async () => {
    let html = await renderToString(
      <Button
        aria-describedby="about"
        data-own-wait
        emphasis="outline"
        name="isAdmin"
        type="submit"
        value="1"
      >
        Nastavit
      </Button>,
    )
    assert.match(html, /aria-describedby="about"/)
    assert.match(html, /data-own-wait/)
    assert.match(html, /name="isAdmin"/)
    assert.match(html, /value="1"/)
  })
})
