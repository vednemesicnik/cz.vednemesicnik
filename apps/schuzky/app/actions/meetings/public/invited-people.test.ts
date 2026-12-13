import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { INVITED_EVENT, invitedIn, tellInvited } from './invited-people.ts'

const EVA = { email: 'eva.mala@vednemesicnik.test', name: 'Eva Malá' }
const JAKUB = { email: 'jakub.novak@vednemesicnik.test', name: 'Jakub Novák' }

describe('tellInvited', () => {
  it('tells the form of every change of the people or of how far they are known', () => {
    let form = new EventTarget() as HTMLFormElement
    let heard: string[] = []
    form.addEventListener(INVITED_EVENT, () => {
      let invited = invitedIn(form)
      heard.push(`${invited?.status} ${invited?.people.length}`)
    })
    assert.equal(invitedIn(form), undefined)
    tellInvited(form, { people: [JAKUB], status: 'known' })
    tellInvited(form, { people: [{ ...JAKUB }], status: 'known' })
    tellInvited(form, { people: [JAKUB], status: 'loading' })
    tellInvited(form, { people: [JAKUB], status: 'unlisted' })
    tellInvited(form, { people: [JAKUB, EVA], status: 'known' })
    assert.deepEqual(heard, ['known 1', 'loading 1', 'unlisted 1', 'known 2'])
  })
})
