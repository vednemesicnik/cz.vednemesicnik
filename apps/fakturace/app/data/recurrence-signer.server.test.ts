import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { SignerStanding } from '../domain/scheduled-act.ts'
import { createInvoiceRepository } from './invoice-repository.server.ts'
import {
  AUGUST,
  AUTHOR,
  customer,
  EDITOR,
  emptyState,
  plan,
  REFERENCE,
} from './test-data.server.ts'
import {
  addTestAdministrator,
  openTestStore,
  TEST_ADMINISTRATOR,
} from './test-repository.server.ts'

/* What a tick does under the person who signs for the association, by where they stand. */

const AT = Temporal.Instant.from('2026-08-01T02:00:00Z')

/** A rule due on `AUGUST`, and Hana, with a stored signature, appointed to sign. */
async function signed() {
  let store = await openTestStore(emptyState())
  let { database, repository, signatures } = store
  await addTestAdministrator(database, AT)
  let owner = await repository.createCustomer(customer(), AUTHOR)
  let rule = await repository.createRecurrencePlan(owner.id, plan(), AUTHOR)
  let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', AT)
  let key = await signatures.store(new Uint8Array([1, 2, 3]))
  await repository.savePersonSignature(hana.id, { fileName: 'podpis.png', key })
  await repository.appointSigner(TEST_ADMINISTRATOR, hana.id)

  let tick = (standing: SignerStanding, at = AT) =>
    repository.runDueRecurrences(AUGUST, { at, signer: { personId: hana.id, standing } })
  let waitingSince = async () => (await repository.getRecurrencePlan(rule.id))?.waitingSince ?? null
  return { ...store, hana, key, rule, tick, waitingSince }
}

describe('a tick under the signer', () => {
  it('names whom to ask about only when there is something to issue', async () => {
    let { hana, repository, rule } = await signed()

    assert.equal(await repository.findDueSigner(REFERENCE), null)
    assert.equal((await repository.findDueSigner(AUGUST))?.id, hana.id)

    await repository.updateRecurrencePlan(rule.id, plan({ outcome: 'draft' }), AUTHOR)
    assert.equal(await repository.findDueSigner(AUGUST), null)
  })

  it('leaves a draft that says who was in no group, and counts the day as had', async () => {
    let { repository, tick } = await signed()

    let [draft] = await tick('outside')

    assert.equal(draft?.status, 'draft')
    let stored = await repository.getInvoice(draft!.id)
    assert.deepEqual(stored?.history[0]?.signer, { name: 'Hana Vzorová', standing: 'outside' })
    assert.deepEqual(await tick('member'), [])
  })

  it('writes nothing while the check waits, then issues once it is answered', async () => {
    let { repository, tick, waitingSince } = await signed()

    assert.deepEqual(await tick('unverified'), [])
    assert.deepEqual(await tick('unverified', AT.add({ hours: 5 })), [])
    assert.deepEqual(await waitingSince(), AT)
    assert.deepEqual(await repository.listInvoices(2026), [])

    let [invoice] = await tick('member', AT.add({ hours: 6 }))
    assert.equal(invoice?.issuedBy, 'Hana Vzorová')
    assert.equal(await waitingSince(), null)
  })

  it('leaves a draft a day after the first unanswered check', async () => {
    let { tick, waitingSince } = await signed()
    await tick('unverified')

    let [draft] = await tick('unverified', AT.add({ hours: 24 }))

    assert.equal(draft?.history[0]?.signer?.standing, 'unverified')
    assert.equal(await waitingSince(), null)
  })

  it('issues nothing when somebody else was appointed while the check ran', async () => {
    let { repository, tick } = await signed()
    let jana = await repository.recordSignIn('jana@vednemesicnik.test', 'Jana Ukázková', AT)
    await repository.appointSigner(TEST_ADMINISTRATOR, jana.id)

    assert.deepEqual(await tick('member'), [])
    assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
  })

  it('starts the wait again for a new signer and for a rule somebody paused', async () => {
    let { hana, repository, rule, tick, waitingSince } = await signed()
    await tick('unverified')
    await repository.appointSigner(TEST_ADMINISTRATOR, null)
    assert.equal(await waitingSince(), null)

    await repository.appointSigner(TEST_ADMINISTRATOR, hana.id)
    await tick('unverified')
    await repository.pauseRecurrence(rule.id, AUTHOR)
    await tick('unverified', AT.add({ hours: 1 }))
    assert.equal(await waitingSince(), null)
  })

  it('still owes the invoice that waits when the rule gets another end meanwhile', async () => {
    let { database, rule, tick } = await signed()
    await tick('unverified')
    let nextDay = createInvoiceRepository(database, () => AUGUST.add({ days: 1 }))
    let end = { count: 12, kind: 'after-count' } as const
    await nextDay.updateRecurrencePlan(rule.id, plan({ end }), AUTHOR)

    assert.equal((await tick('member', AT.add({ hours: 12 }))).length, 1)
  })

  it('owes nothing for an earlier day the waiting rule is moved to', async () => {
    let { repository, rule, tick } = await signed()
    await tick('unverified')
    let startsOn = Temporal.PlainDate.from('2026-02-15')
    await repository.updateRecurrencePlan(rule.id, plan({ startsOn }), AUTHOR)

    assert.deepEqual(await tick('member', AT.add({ hours: 12 })), [])
  })

  it('issues without a name once nobody is appointed', async () => {
    let { repository } = await signed()
    await repository.appointSigner(TEST_ADMINISTRATOR, null)

    let [invoice] = await repository.runDueRecurrences(AUGUST)

    assert.equal(invoice?.status, 'issued')
    assert.equal(invoice?.issuedBy, '')
  })

  it('prints the name alone after the signature is removed, and an issued invoice keeps its own', async () => {
    let { hana, key, repository, rule, signatures, tick } = await signed()
    let [before] = await tick('member')

    assert.equal(await repository.removeSignature(TEST_ADMINISTRATOR, hana.id), true)
    await signatures.sweepSignatures(Temporal.Now.instant().add({ hours: 1 }))

    assert.equal((await repository.getInvoice(before!.id))?.issuer.signature?.key, key)
    assert.notEqual(await signatures.read(key), null)
    let [after] = await repository.runDueRecurrences(AUGUST.add({ months: 1 }), {
      signer: { personId: hana.id, standing: 'member' },
    })
    assert.equal(after?.issuedBy, 'Hana Vzorová')
    assert.equal(after?.issuer.signature, null)
    assert.equal((await repository.getRecurrencePlan(rule.id))?.issued, 2)
  })

  it('leaves a person’s own act with nothing about a signer', async () => {
    let { repository, tick } = await signed()
    let [draft] = await tick('outside')

    let issued = await repository.issueInvoice(draft!.id, EDITOR)

    assert.equal(issued.issuedBy, EDITOR.displayName)
    assert.equal(issued.history.at(-1)?.signer, null)
  })
})
