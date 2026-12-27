import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { TaskContent } from './public/task-form.ts'
import { editedDetail } from './task-event.ts'

const BEFORE: TaskContent = {
  description: 'Do konce roku.',
  dueOn: '2026-12-31',
  links: [{ label: 'Tabulka', url: 'https://web.external.test/a' }],
  title: 'Zaplatit doménu',
}

describe('what an edit changed', () => {
  it('is nothing for the same content', () => {
    assert.equal(editedDetail(BEFORE, structuredClone(BEFORE)), null)
  })

  it('keeps the texts and the deadline it replaced, but only names the links', () => {
    let after = { description: null, dueOn: null, links: [], title: 'Prodloužit doménu' }
    assert.deepEqual(editedDetail(BEFORE, after), {
      changed: ['title', 'description', 'links', 'deadline'],
      deadline: { from: '2026-12-31', to: null },
      previous: { description: 'Do konce roku.', title: 'Zaplatit doménu' },
    })
  })

  it('tells a label and an order of links from the same links', () => {
    let [link] = BEFORE.links
    let other = { label: null, url: 'https://web.external.test/b' }
    let two = { ...BEFORE, links: [link!, other] }
    for (let links of [
      [{ ...link!, label: null }, other],
      [other, link!],
    ]) {
      assert.deepEqual(editedDetail(two, { ...two, links }), { changed: ['links'], previous: {} })
    }
  })
})
