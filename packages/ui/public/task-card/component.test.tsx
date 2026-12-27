import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AvatarStack } from '../avatar-stack/component.tsx'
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
    assert.match(html, /<article class="rmxc-[^"]+"><a href="\/16" class="rmxc-[^"]+">/)
    assert.match(html, /<span data-late="" class="rmxc-[^"]+">do 28\. 11\. · po termínu<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks no day that is still ahead', async () => {
    assert.doesNotMatch(
      await renderToString(<TaskCardDue>do 31. 12.</TaskCardDue>),
      /<span data-late/,
    )
  })
})
