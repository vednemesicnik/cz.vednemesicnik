import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { emptyState } from './test-data.server.ts'
import { openTestStore } from './test-repository.server.ts'

const MAREK = 'marek@vednemesicnik.test'
const EVA = 'eva@vednemesicnik.test'
const MORNING = Temporal.Instant.from('2026-08-03T06:00:00Z')

describe('people', () => {
  it('are created at the first sign-in and recognised at the second', async () => {
    let { repository } = await openTestStore(emptyState())

    let first = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let second = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    assert.notEqual(first.id, '')
    assert.equal(second.id, first.id)
    assert.equal(second.email, MAREK)
    let people = await repository.listPeople()
    assert.equal(people.filter(({ email }) => email === MAREK).length, 1)
  })

  /* The address is who somebody is here, and Google may write it in any case. */
  it('are one person however the address is written', async () => {
    let { repository } = await openTestStore(emptyState())

    let first = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let second = await repository.recordSignIn('Marek@Vednemesicnik.test', 'Marek Vzorový', MORNING)

    assert.equal(second.id, first.id)
    assert.equal(second.email, MAREK)
  })

  it('take the name of the latest sign-in, unless it is to be kept', async () => {
    let { repository } = await openTestStore(emptyState())
    let keepsKnownName = true

    let first = await repository.recordSignIn(MAREK, 'Marek z Googlu', MORNING, { keepsKnownName })
    let named = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let kept = await repository.recordSignIn(MAREK, 'Marek z Googlu', MORNING, { keepsKnownName })

    assert.equal(first.displayName, 'Marek z Googlu')
    assert.equal(named.displayName, 'Marek Vzorový')
    assert.equal(kept.displayName, 'Marek Vzorový')
  })

  it('are two for two addresses', async () => {
    let { repository } = await openTestStore(emptyState())

    let marek = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let eva = await repository.recordSignIn(EVA, 'Eva Vzorová', MORNING)

    assert.notEqual(eva.id, marek.id)
  })

  it('carry the signature they sign with', async () => {
    let { repository, signatures } = await openTestStore(emptyState())
    let { id } = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    let key = await signatures.store(new Uint8Array([1, 2, 3]))
    await repository.savePersonSignature(id, { fileName: 'podpis.png', key })

    assert.deepEqual((await repository.getPerson(id))?.signature, { fileName: 'podpis.png', key })
  })

  /* Signing in again brings the name up to date and touches nothing the person put there —
     otherwise every morning would blank the signature. */
  it('keep the signature when they sign in again', async () => {
    let { repository, signatures } = await openTestStore(emptyState())
    let { id } = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let key = await signatures.store(new Uint8Array([1, 2, 3]))
    await repository.savePersonSignature(id, { fileName: 'podpis.png', key })

    let again = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    assert.equal(again.signature?.key, key)
  })

  /* A signature is a reference to an image, and one that names none would print as a gap. */
  it('refuse a signature whose image is not kept', async () => {
    let { repository } = await openTestStore(emptyState())
    let { id } = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    await assert.rejects(() =>
      repository.savePersonSignature(id, { fileName: 'podpis.png', key: 'a'.repeat(64) }),
    )
  })

  it('keep their signature from somebody who administers no more', async () => {
    let { repository, signatures } = await openTestStore(emptyState())
    let { id } = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)
    let key = await signatures.store(new Uint8Array([1, 2, 3]))
    await repository.savePersonSignature(id, { fileName: 'podpis.png', key })

    assert.equal(await repository.removeSignature('jana@vednemesicnik.test', id), false)

    assert.equal((await repository.getPerson(id))?.signature?.key, key)
  })

  it('issue under Vystavil until they say otherwise', async () => {
    let { repository } = await openTestStore(emptyState())
    let marek = await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    assert.equal(marek.issuerLabel, 'Vystavil')
    assert.equal((await repository.getPerson(marek.id))?.issuerLabel, 'Vystavil')
  })

  it('keep the form they issue under across a sign-in', async () => {
    let { repository } = await openTestStore(emptyState())
    let { id } = await repository.recordSignIn(EVA, 'Eva Vzorová', MORNING)

    await repository.savePersonIssuerLabel(id, 'Vystavila')

    assert.equal((await repository.getPerson(id))?.issuerLabel, 'Vystavila')
    let again = await repository.recordSignIn(EVA, 'Eva Vzorová', MORNING)
    assert.equal(again.issuerLabel, 'Vystavila')
  })

  it('take the name Google gives them now', async () => {
    let { repository } = await openTestStore(emptyState())
    await repository.recordSignIn(MAREK, 'Marek Vzorový', MORNING)

    let renamed = await repository.recordSignIn(MAREK, 'Marek Vzorový ml.', MORNING)

    assert.equal(renamed.displayName, 'Marek Vzorový ml.')
  })
})
