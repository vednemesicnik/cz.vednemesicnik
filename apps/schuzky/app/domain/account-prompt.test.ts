import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { hasAccountPrompt } from './account-prompt.ts'
import type { MeetingState } from './meeting-state.ts'

describe('hasAccountPrompt', () => {
  it('is for a guest alone, by a personal link alone', () => {
    let shown = (viewer: 'domain' | 'guest' | 'visitor', kind: 'domain' | 'guest') =>
      hasAccountPrompt({ invitee: { kind }, isSignedIn: false, state: 'voting', viewer })

    assert.equal(shown('guest', 'guest'), true)
    assert.equal(shown('guest', 'domain'), false)
    assert.equal(shown('domain', 'domain'), false)
    assert.equal(shown('domain', 'guest'), false)
    assert.equal(shown('visitor', 'guest'), false)
  })

  it('is not for somebody signed in, on a personal link either', () => {
    assert.equal(
      hasAccountPrompt({
        invitee: { kind: 'guest' },
        isSignedIn: true,
        state: 'voting',
        viewer: 'guest',
      }),
      false,
    )
  })

  it('stands until the meeting is cancelled or over', () => {
    let shown = (state: MeetingState) =>
      hasAccountPrompt({ invitee: { kind: 'guest' }, isSignedIn: false, state, viewer: 'guest' })

    assert.equal(shown('voting'), true)
    assert.equal(shown('pick'), true)
    assert.equal(shown('confirmed'), true)
    assert.equal(shown('cancelled'), false)
    assert.equal(shown('past'), false)
  })
})
