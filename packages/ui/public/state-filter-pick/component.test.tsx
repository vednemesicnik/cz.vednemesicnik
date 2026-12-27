import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { StateFilter } from '../state-filter/component.tsx'
import type { StateFilterPickProps } from './component.tsx'

const PICK: StateFilterPickProps = {
  action: '/list',
  label: 'Lidé',
  name: 'who',
  options: [
    { count: 3, countWord: 'věci', isChosen: true, label: 'Jana Nováková', value: 'jana' },
    { count: 0, countWord: 'věcí', isChosen: false, label: 'Tomáš Dvořák', value: 'tomas' },
  ],
  submitLabel: 'Zobrazit',
}

async function drawn(pick: StateFilterPickProps): Promise<string> {
  let items = [{ href: '/list', isActive: pick.chosen === undefined, label: 'Vše' }]
  let html = await renderToString(<StateFilter items={items} label="Čí" pick={pick} />)
  return html.replaceAll(/ class="rmxc-[^"]+"/g, '')
}

describe('StateFilterPick', () => {
  it('sends the ticked values in a form that needs no script', async () => {
    let html = await drawn(PICK)
    assert.match(html, /<details><summary>Lidé<svg/)
    assert.match(html, /<form action="\/list" [^>]*method="get">/)
    assert.match(html, /<legend class="vdm-sr-only">Lidé<\/legend>/)
    assert.match(html, /<input (?=[^>]*checked)(?=[^>]*name="who")(?=[^>]*value="jana")[^>]*>/)
    assert.doesNotMatch(html, /<input (?=[^>]*checked)(?=[^>]*value="tomas")[^>]*>/)
    assert.match(html, /<button [^>]*type="submit"[^>]*>Zobrazit/)
  })

  it('gives a count its word for a screen reader', async () => {
    assert.match(
      await drawn(PICK),
      /<span>Tomáš Dvořák<\/span><span>0<span class="vdm-sr-only"> věcí<\/span><\/span>/,
    )
  })

  it('says what is chosen and is then the current item', async () => {
    let html = await drawn({
      ...PICK,
      chosen: { count: 3, countLabel: 'Počet věcí', text: 'Jana Nováková' },
    })
    assert.match(html, /<summary aria-current="true">/)
    let said = /<summary[^>]*>(.*?)<svg/.exec(html)?.[1]?.replaceAll(/<[^>]+>/g, '')
    assert.equal(said, 'Lidé: Jana Nováková. Počet věcí: 3')
    assert.equal(html.match(/<[a-z]+ [^>]*aria-current/g)?.length, 1)
  })
})
