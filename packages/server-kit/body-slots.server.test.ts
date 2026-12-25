import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { createBodySlots } from './body-slots.server.ts'

describe('the places of uploads', () => {
  it('run so many at once, in order, and are given back by one that fails', async () => {
    let withBodySlot = createBodySlots(2)
    let started: number[] = []
    let ends: PromiseWithResolvers<void>[] = []
    let runs = [0, 1, 2, 3].map((index) => {
      let end = Promise.withResolvers<void>()
      ends.push(end)
      return withBodySlot(async () => {
        started.push(index)
        await end.promise
        return index
      })
    })
    let results = Promise.allSettled(runs)

    await Promise.resolve()
    assert.deepEqual(started, [0, 1])

    ends[1]?.reject(new Error('cut'))
    await runs[1]?.catch(() => undefined)
    await Promise.resolve()
    assert.deepEqual(started, [0, 1, 2])

    for (let end of ends) end.resolve()
    assert.deepEqual(
      (await results).map(({ status }) => status),
      ['fulfilled', 'rejected', 'fulfilled', 'fulfilled'],
    )
    assert.equal(await withBodySlot(async () => 'free again'), 'free again')
  })
})
