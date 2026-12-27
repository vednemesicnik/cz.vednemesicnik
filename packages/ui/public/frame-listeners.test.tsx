import { setImmediate as nextTurn } from 'node:timers/promises'

import * as assert from 'remix/assert'
import type { RemixNode } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenu } from './action-menu/component.tsx'
import { DialogDismiss } from './dialog-dismiss/component.tsx'
import { MenuButton } from './menu-button/component.tsx'
import { PendingSubmit } from './pending-submit/component.tsx'
import { StateFilter } from './state-filter/component.tsx'

/** One more than the listeners of one type Node lets a target have before it warns. */
const COUNT = 11

/** The names of the warnings Node gives while the server draws one page of `COUNT` islands. */
async function warningsOf(island: (index: number) => RemixNode): Promise<string[]> {
  let names: string[] = []
  let note = (warning: Error) => void names.push(warning.name)
  process.on('warning', note)
  try {
    await renderToString(<div>{Array.from({ length: COUNT }, (_, index) => island(index))}</div>)
    /* Node hands a warning over only after the code that caused it. */
    await nextTurn()
  } finally {
    process.off('warning', note)
  }
  return names
}

describe('the listeners for page changes', () => {
  it('are not added on the server by `ActionMenu`', async () => {
    let items = [{ href: '/issues/new', isSameTab: true, label: 'Nové vydání' }]
    let names = await warningsOf((index) => (
      <ActionMenu items={items} key={index} label="Další akce" />
    ))
    assert.deepEqual(names, [])
  })

  it('are not added on the server by `DialogDismiss`', async () => {
    let names = await warningsOf((index) => (
      <div key={index}>
        <DialogDismiss />
      </div>
    ))
    assert.deepEqual(names, [])
  })

  it('are not added on the server by `MenuButton`', async () => {
    assert.deepEqual(await warningsOf((index) => <MenuButton controls="menu" key={index} />), [])
  })

  it('are not added on the server by the pick of `StateFilter`', async () => {
    let pick = { action: '/', label: 'Lidé', name: 'who', options: [], submitLabel: 'Zobrazit' }
    let names = await warningsOf((index) => (
      <StateFilter items={[]} key={index} label="Čí" pick={pick} />
    ))
    assert.deepEqual(names, [])
  })

  it('are not added on the server by `watchOwnWaitEnd`', async () => {
    let names = await warningsOf((index) => (
      <PendingSubmit key={index} label="Uložit" pendingLabel="Ukládá se…" />
    ))
    assert.deepEqual(names, [])
  })
})
