import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  checkTask,
  lineLength,
  summaryMessage,
  summaryTitle,
  type TaskInput,
  textLength,
} from './task-form.ts'

const URL_START = 'https://web.external.test/'

function input(changes: Partial<TaskInput>): TaskInput {
  return { description: '', dueOn: '', links: [], title: 'Zaplatit doménu', ...changes }
}

/** The keys of the errors, in order; empty for a form that passes. */
function errorKeys(changes: Partial<TaskInput>): string[] {
  let check = checkTask(input(changes))
  return check.ok ? [] : check.errors.map(({ key }) => key)
}

describe('checkTask', () => {
  it('keeps a title alone, with nothing for what was left out', () => {
    assert.deepEqual(checkTask(input({ title: '  Zaplatit   doménu ' })), {
      content: { description: null, dueOn: null, links: [], title: 'Zaplatit doménu' },
      ok: true,
    })
  })

  it('takes every text at its limit and refuses one character more', () => {
    let url = URL_START.padEnd(2000, 'a')
    assert.deepEqual(
      errorKeys({
        description: 'a'.repeat(4000),
        links: [{ label: 'a'.repeat(80), url }],
        title: 'a'.repeat(120),
      }),
      [],
    )
    assert.deepEqual(
      errorKeys({
        description: 'a'.repeat(4001),
        links: [{ label: 'a'.repeat(81), url: `${url}a` }],
        title: 'a'.repeat(121),
      }),
      ['title', 'description', 'link-1-url', 'link-1-label'],
    )
  })

  it('counts characters and not bytes, and a line end once', () => {
    assert.equal(textLength('Žluť 🎉'), 6)
    assert.equal(textLength('a\r\nb'), 3)
    assert.equal(lineLength(' a   b '), 3)
    assert.deepEqual(errorKeys({ title: 'ž'.repeat(120) }), [])
  })

  it('wants a title that says something', () => {
    assert.deepEqual(errorKeys({ title: ' \n ' }), ['title'])
  })

  it('refuses every address but https with a host', () => {
    for (let url of ['http://web.external.test', 'javascript:alert(1)', 'https://', 'web.test']) {
      assert.deepEqual(errorKeys({ links: [{ label: '', url }] }), ['link-1-url'], url)
    }
  })

  it('leaves out an empty card and numbers the ones after it as the form shows them', () => {
    let empty = { label: ' ', url: '' }
    let check = checkTask(input({ links: [empty, { label: '', url: URL_START }] }))
    assert.deepEqual(check.ok && check.content.links, [{ label: null, url: URL_START }])
    assert.deepEqual(errorKeys({ links: [empty, { label: 'Tabulka', url: '' }] }), ['link-2-url'])
  })

  it('takes five links and refuses the sixth', () => {
    let links = Array.from({ length: 6 }, () => ({ label: '', url: URL_START }))
    assert.deepEqual(errorKeys({ links: links.slice(1) }), [])
    assert.deepEqual(errorKeys({ links }), ['links'])
  })

  it('refuses a day that does not exist', () => {
    assert.deepEqual(errorKeys({ dueOn: '2026-12-31' }), [])
    for (let dueOn of ['2026-02-31', '31. 12. 2026', '2026-13-01', '0026-12-31']) {
      assert.deepEqual(errorKeys({ dueOn }), ['due-on'], dueOn)
    }
  })
})

describe('the summary of errors', () => {
  it('counts them in Czech', () => {
    assert.equal(summaryTitle(1), 'Úkol se neuložil — 1 chyba')
    assert.equal(summaryTitle(2), 'Úkol se neuložil — 2 chyby')
    assert.equal(summaryTitle(5), 'Úkol se neuložil — 5 chyb')
  })

  it('says which link an error is about', () => {
    assert.equal(summaryMessage({ key: 'link-2-url', message: 'Zpráva.' }), 'Odkaz 2: Zpráva.')
    assert.equal(summaryMessage({ key: 'title', message: 'Zpráva.' }), 'Zpráva.')
  })
})
