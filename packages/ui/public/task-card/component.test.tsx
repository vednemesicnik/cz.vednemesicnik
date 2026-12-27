import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AvatarStack } from '../avatar-stack/component.tsx'
import {
  BOARD_SAVING_ATTRIBUTE,
  CARD_AWAY_ATTRIBUTE,
  CARD_LIFTED_ATTRIBUTE,
} from '../board-marks.ts'
import { Button } from '../button/component.tsx'
import { TaskCardActions } from '../task-card-actions/component.tsx'
import { TaskCardDue } from '../task-card-due/component.tsx'
import { TaskCardMeta } from '../task-card-meta/component.tsx'
import { TaskCardNumber } from '../task-card-number/component.tsx'
import { TaskCardPeople } from '../task-card-people/component.tsx'
import { TaskCardTitle } from '../task-card-title/component.tsx'
import { TaskCard } from './component.tsx'

describe('TaskCard', () => {
  it('draws the link to the task, its facts and its people', async () => {
    let html = await renderToString(
      <TaskCard>
        <TaskCardTitle href="/16">Připravit stánek</TaskCardTitle>
        <TaskCardMeta>
          <TaskCardNumber>#16</TaskCardNumber>
          <TaskCardDue isLate>do 28. 11. · po termínu</TaskCardDue>
        </TaskCardMeta>
        <TaskCardPeople>
          <AvatarStack names={['Jana Nováková']} />
          Vy
        </TaskCardPeople>
      </TaskCard>,
    )
    assert.match(
      html,
      /<article data-task-card="" class="rmxc-[^"]+"><a href="\/16" class="rmxc-[^"]+">/,
    )
    assert.match(html, /<span data-late="" class="rmxc-[^"]+">do 28\. 11\. · po termínu<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a card that was just changed and one the viewer may drag', async () => {
    let html = await renderToString(<TaskCard isChanged isMovable />)
    assert.match(html, /<article data-changed="" data-movable="" data-task-card=""/)
    for (let mark of [
      BOARD_SAVING_ATTRIBUTE,
      CARD_AWAY_ATTRIBUTE,
      CARD_LIFTED_ATTRIBUTE,
      'data-movable',
    ]) {
      assert.match(html, new RegExp(`\\[${mark}\\]`), `no style reads ${mark}`)
    }
  })

  it('marks what holds its buttons, for their tap area on a phone', async () => {
    let html = await renderToString(
      <TaskCardActions>
        <Button size="sm" variant="outline">
          Začít
        </Button>
      </TaskCardActions>,
    )
    assert.match(html, /<div data-task-card-actions="" class="rmxc-[^"]+"><button/)
    assert.match(html, /\[data-task-card-actions\]/)
  })

  it('marks no day that is still ahead', async () => {
    assert.doesNotMatch(
      await renderToString(<TaskCardDue>do 31. 12.</TaskCardDue>),
      /<span data-late/,
    )
  })
})
