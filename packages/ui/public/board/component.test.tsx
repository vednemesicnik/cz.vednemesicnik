import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { BoardColumn } from '../board-column/component.tsx'
import { BoardColumnHead } from '../board-column-head/component.tsx'
import { BoardColumnTitle } from '../board-column-title/component.tsx'
import { BoardColumnTool } from '../board-column-tool/component.tsx'
import { BoardEmpty } from '../board-empty/component.tsx'
import { BoardList } from '../board-list/component.tsx'
import {
  BOARD_DRAGGING_ATTRIBUTE,
  COLUMN_DROP_ATTRIBUTE,
  COLUMN_LANDS_FIRST_ATTRIBUTE,
  COLUMN_WAITING_ATTRIBUTE,
  LANDS_AFTER_ATTRIBUTE,
} from '../board-marks.ts'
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

  it('leads from the head of a column to what can be done with all of it', async () => {
    let html = await renderToString(
      <Board>
        <BoardColumn id="column-ready">
          <BoardColumnHead>
            <BoardColumnTitle>K řešení</BoardColumnTitle>
            <BoardColumnTool href="?order=ready">Seřadit</BoardColumnTool>
          </BoardColumnHead>
        </BoardColumn>
      </Board>,
    )
    assert.match(html, /<section id="column-ready" aria-labelledby="/)
    assert.match(html, /<\/h2><a href="\?order=ready" class="rmxc-[^"]+">Seřadit<\/a><\/div>/)
  })

  it('draws what a drag says with its marks', async () => {
    let html = await renderToString(
      <Board>
        <BoardColumn>
          <BoardColumnHead />
          <BoardList />
        </BoardColumn>
      </Board>,
    )
    for (let mark of [
      BOARD_DRAGGING_ATTRIBUTE,
      COLUMN_DROP_ATTRIBUTE,
      COLUMN_LANDS_FIRST_ATTRIBUTE,
      COLUMN_WAITING_ATTRIBUTE,
      LANDS_AFTER_ATTRIBUTE,
    ]) {
      assert.match(html, new RegExp(`\\[${mark}[\\]=]`), `no style reads ${mark}`)
    }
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
