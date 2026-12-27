import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AvatarStack } from './component.tsx'

const NAMES = ['Jana Nováková', 'Tomáš Dvořák', 'Eliška Procházková', 'Marie Horáková']

/** What the stack shows, face by face. */
async function faces(names: readonly string[]): Promise<string[]> {
  let html = await renderToString(<AvatarStack names={names} />)
  assert.match(html, /<span aria-hidden="true" data-avatar-stack=""/)
  return [...html.matchAll(/>([^<>{}]+)<\/span>/g)].map(([, text]) => text ?? '')
}

describe('AvatarStack', () => {
  it('shows up to three faces and counts the rest', async () => {
    assert.deepEqual(await faces(NAMES.slice(0, 1)), ['JN'])
    assert.deepEqual(await faces(NAMES.slice(0, 3)), ['JN', 'TD', 'EP'])
    assert.deepEqual(await faces(NAMES), ['JN', 'TD', 'EP', '+1'])
  })
})
