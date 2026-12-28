import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isRepositoryError, repositoryError } from './invoice-repository.ts'

/**
 * The three things a refusal has to keep being, now that a function makes it rather than a
 * constructor.
 *
 * The contract suite proves the rules refuse; these prove the value they refuse *with*. It
 * is the cheapest of the two to get wrong: a refusal that stopped being an `Error` would
 * still read correctly at every call site and would only show itself in a log nobody is
 * reading at the time.
 */
describe('a repository refusal', () => {
  it('is an Error, and carries a stack that names it', () => {
    let refusal = repositoryError('Koncept nemá PDF — nejdřív ho vystavte.')

    assert.ok(refusal instanceof Error, 'a thrown non-Error logs as [object Object]')
    assert.equal(refusal.message, 'Koncept nemá PDF — nejdřív ho vystavte.')
    assert.match(refusal.stack ?? '', /^RepositoryError: Koncept nemá PDF/)
    // More than the header: the frames are what tell a bug from a refusal.
    assert.ok((refusal.stack ?? '').includes('\n    at '))
  })

  it('has no repair unless one was named', () => {
    assert.equal(repositoryError('Fakturu nelze zrušit.').repair, null)
    assert.equal(
      repositoryError('Uložené PDF nesedí.', { repair: 'refile-document' }).repair,
      'refile-document',
    )
  })

  /* `9g`: what the screen does with a refusal depends on whether it is about a control, and
     the rule is the only thing that knows. A rule about the doklad names none. */
  it('is about no field unless one was named', () => {
    assert.equal(repositoryError('Fakturu nelze zrušit.').field, null)
    assert.equal(
      repositoryError('Vyplňte důvod odpisu — jde do historie dokladu.', { field: 'reason' }).field,
      'reason',
    )
  })

  /* The two are independent, so neither has to be passed to reach the other. */
  it('carries a field and a repair without either standing in the other’s way', () => {
    let refusal = repositoryError('Uložené PDF nesedí.', {
      field: 'body',
      repair: 'refile-document',
    })

    assert.equal(refusal.field, 'body')
    assert.equal(refusal.repair, 'refile-document')
  })
})

describe('telling a refusal from a bug', () => {
  it('recognises one this app made', () => {
    assert.ok(isRepositoryError(repositoryError('Fakturu nelze zrušit.')))
  })

  /* The whole point of the check: a bug rendered as a friendly sentence is a bug nobody sees. */
  it('refuses anything else that was thrown', () => {
    assert.ok(!isRepositoryError(new TypeError('undefined is not a function')))
    assert.ok(!isRepositoryError(new Error('Fakturu nelze zrušit.')))
    assert.ok(!isRepositoryError({ message: 'Fakturu nelze zrušit.', name: 'RepositoryError' }))
    assert.ok(!isRepositoryError('Fakturu nelze zrušit.'))
    assert.ok(!isRepositoryError(null))
  })
})
