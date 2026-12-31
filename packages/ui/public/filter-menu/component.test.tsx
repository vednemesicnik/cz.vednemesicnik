import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FilterBar } from '../filter-bar/component.tsx'
import { FilterMenu } from './component.tsx'

async function drawn(): Promise<string> {
  let html = await renderToString(
    <FilterBar>
      <FilterMenu
        items={[
          { href: '/list', isActive: false, label: '2026' },
          { href: '/list?year=2025', isActive: true, label: '2025' },
        ]}
        label="Rok"
      />
    </FilterBar>,
  )
  return html.replaceAll(/ class="rmxc-[^"]+"/g, '')
}

describe('FilterMenu', () => {
  it('says the question and its answer on the button', async () => {
    let said = /<summary>(.*?)<svg/.exec(await drawn())?.[1]?.replaceAll(/<[^>]+>/g, '')
    assert.equal(said, 'Rok: 2025')
  })

  it('offers every answer as an address, with the chosen one marked', async () => {
    let html = await drawn()
    assert.match(html, /<ul (?=[^>]*aria-label="Rok")(?=[^>]*role="list")[^>]*>/)
    assert.match(html, /<a [^>]*href="\/list"[^>]*><span>2026<\/span><\/a>/)
    assert.match(
      html,
      /<a (?=[^>]*aria-current="true")(?=[^>]*href="\/list\?year=2025")[^>]*><svg.*?<\/svg><span>2025<\/span><\/a>/,
    )
    assert.equal(html.match(/ aria-current="true"/g)?.length, 1)
  })

  it('hangs its panel from the bar it stands in', async () => {
    assert.match(await drawn(), /<div data-filter-bar=""><!--[^>]*--><details data-filter-menu="">/)
  })
})
