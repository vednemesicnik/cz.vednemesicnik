import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { settleBeforeClosing } from './closing.server.ts'

describe('settleBeforeClosing', () => {
  it('waits for all the work, a failed one included', async () => {
    let finished: string[] = []
    let quick = Promise.reject(new Error('the source failed'))
    let slow = new Promise<void>((resolve) => {
      setTimeout(() => {
        finished.push('slow')
        resolve()
      }, 20)
    })
    await settleBeforeClosing([quick, slow])
    assert.deepEqual(finished, ['slow'])
  })

  it('goes on without work that never ends', async () => {
    let keepsTheProcess = setTimeout(() => {}, 1000)
    await settleBeforeClosing([new Promise(() => {})], 10)
    clearTimeout(keepsTheProcess)
  })
})
