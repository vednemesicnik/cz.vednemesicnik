import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { BoardColumn } from '../board-column/component.tsx'
import { BoardColumnHead } from '../board-column-head/component.tsx'
import { BoardColumnTitle } from '../board-column-title/component.tsx'
import { BoardEmpty } from '../board-empty/component.tsx'
import { BoardList } from '../board-list/component.tsx'
import { HeadingCount } from '../heading-count/component.tsx'
import { Board } from './component.tsx'

describe('Board', () => {
  it('names each column by its own title and count, over its cards or its sentence', async () => {
    let html = await renderToString(
      <Board>
        <BoardColumn>
          <BoardColumnHead>
            <BoardColumnTitle>
              K řešení<HeadingCount>1</HeadingCount>
            </BoardColumnTitle>
          </BoardColumnHead>
          <BoardList>
            <li>Karta</li>
          </BoardList>
        </BoardColumn>
        <BoardColumn>
          <BoardColumnHead>
            <BoardColumnTitle>
              Hotovo<HeadingCount>0</HeadingCount>
            </BoardColumnTitle>
          </BoardColumnHead>
          <BoardEmpty>Žádný úkol.</BoardEmpty>
        </BoardColumn>
      </Board>,
    )
    let named = [...html.matchAll(/<section aria-labelledby="([^"]+)"/g)].map(([, id]) => id)
    let titles = [...html.matchAll(/<h2 id="([^"]+)"/g)].map(([, id]) => id)
    assert.equal(new Set(named).size, 2)
    assert.deepEqual(named, titles)
    assert.match(html, /K řešení <span class="rmxc-[^"]+">1<\/span><\/h2>/)
    assert.match(html, /<ol class="rmxc-[^"]+"><li>Karta<\/li><\/ol>/)
    assert.match(html, /<p class="rmxc-[^"]+">Žádný úkol\.<\/p>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('narrows its columns by its own width, not by the window’s', async () => {
    let html = await renderToString(
      <Board>
        <BoardColumn />
      </Board>,
    )
    assert.match(html, /container-type: inline-size/)
    assert.match(html, /@container \(width < 900px\)/)
  })
})
