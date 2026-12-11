import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PendingSubmit } from './component.tsx'

/** The submit's opening tag, whatever the island's frame around it. */
function submitOf(html: string): string {
  let match = /<button[^>]*type="submit"[^>]*>/.exec(html)
  assert.ok(match, html)
  return match[0]
}

describe('PendingSubmit', () => {
  it('names the submit by `accessibleLabel`', async () => {
    let html = await renderToString(
      <PendingSubmit
        accessibleLabel="Předat ke korektuře článek Úvodník"
        label="Předat ke korektuře"
        pendingLabel="Předává se…"
        variant="outline"
      />,
    )
    assert.match(submitOf(html), /aria-label="Předat ke korektuře článek Úvodník"/)
  })

  it('marks the submit with where _Zrušit_ leads, and _Zrušit_ as the way out Esc presses', async () => {
    let html = await renderToString(
      <PendingSubmit
        cancel={{ href: '/vydani', label: 'Zrušit' }}
        label="Vytvořit vydání"
        pendingLabel="Vydání se vytváří…"
      />,
    )
    assert.match(submitOf(html), /data-return="\/vydani"/)
    assert.match(
      html,
      /<a href="\/vydani" data-dialog-cancel="" data-size="sm"[^>]*data-variant="ghost"[^>]*>Zrušit<\/a>/,
    )
  })

  it('draws a submit locked until change usable, for a page without the runtime', async () => {
    let html = await renderToString(
      <PendingSubmit isLockedUntilChange label="Uložit změnu" pendingLabel="Odesílá se hlas…" />,
    )
    assert.doesNotMatch(submitOf(html), /disabled/)
  })

  it('leaves the return mark out without a way back', async () => {
    let html = await renderToString(<PendingSubmit label="Odeslat" pendingLabel="Odesílá se…" />)
    assert.doesNotMatch(submitOf(html), /data-return/)
  })

  it('picks the label by the value the server drew into the field', async () => {
    let changedLabel = { field: 'name', label: 'Uložit a přejmenovat složku', stored: 'Rozhovory' }
    let same = await renderToString(
      <PendingSubmit
        changedLabel={{ ...changedLabel, drawn: ' Rozhovory ' }}
        label="Uložit"
        pendingLabel="Ukládá se…"
      />,
    )
    assert.match(same, />Uložit<\/button>/)

    let renamed = await renderToString(
      <PendingSubmit
        changedLabel={{ ...changedLabel, drawn: 'rozhovory' }}
        label="Uložit"
        pendingLabel="Ukládá se…"
      />,
    )
    assert.match(renamed, />Uložit a přejmenovat složku<\/button>/)
  })
})
