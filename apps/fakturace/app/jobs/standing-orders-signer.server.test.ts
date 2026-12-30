import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { AUTHOR, customer, emptyState, plan } from '../data/test-data.server.ts'
import {
  addTestAdministrator,
  openTestStore,
  TEST_ADMINISTRATOR,
} from '../data/test-repository.server.ts'
import type { SignerStanding } from '../domain/scheduled-act.ts'
import type { InvoicePdf } from '../gas/invoice-pdf.server.ts'
import { runStandingOrders } from './standing-orders.server.ts'

/* A run over the check of the person who signs for the association. */

const MORNING = Temporal.Instant.from('2026-08-01T02:00:00Z')

async function aJob() {
  let { database, repository, signatures } = await openTestStore(emptyState())
  await addTestAdministrator(database, MORNING)
  let owner = await repository.createCustomer(customer(), AUTHOR)
  await repository.createRecurrencePlan(owner.id, plan(), AUTHOR)
  let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', MORNING)
  await repository.appointSigner(TEST_ADMINISTRATOR, hana.id)

  let asked: string[] = []
  let rendered: string[] = []
  let pdf: InvoicePdf = {
    async fetchPdf() {
      throw new Error('not used here')
    },
    async render({ number }) {
      rendered.push(number)
      return {
        fileId: `drive-${number}`,
        fileUrl: `https://drive.external.test/${number}`,
        ok: true,
        sha256: 'a'.repeat(64),
      }
    },
  }
  let run = async (standing: SignerStanding, at = MORNING) => {
    let askSignerStanding = async (email: string) => {
      asked.push(email)
      return standing
    }
    let { error, summary } = await runStandingOrders(
      { askSignerStanding, pdf, reportError: () => {}, repository, signatures },
      at,
    )
    return { error, summary: JSON.parse(summary ?? '') }
  }
  return { asked, owner, rendered, repository, run }
}

describe('a run of the standing orders under the signer', () => {
  it('issues under a member, and asks no more once nothing is due', async () => {
    let { asked, rendered, run } = await aJob()

    assert.equal((await run('member')).error, null)
    await run('member')

    assert.deepEqual(asked, ['hana@vednemesicnik.test'])
    assert.deepEqual(rendered, ['20260001'])
  })

  it('is in order after leaving a draft under somebody in no group, and counts it', async () => {
    let { rendered, run } = await aJob()

    let { error, summary } = await run('outside')

    assert.equal(error, null)
    assert.deepEqual(summary.drafts, { outside: 1, unverified: 0 })
    assert.deepEqual(rendered, [])
  })

  it('fails while an invoice waits, files what is missing meanwhile, and gives up in a day', async () => {
    let { owner, rendered, repository, run } = await aJob()
    await run('member')
    let [filed] = await repository.listInvoices(2026)
    await repository.createRecurrencePlan(owner.id, plan({ name: 'Druhý kroužek' }), AUTHOR)

    let waiting = await run('unverified')

    assert.ok(waiting.error?.includes('could not be checked'))
    assert.equal(waiting.summary.waitsFor, 'Hana Vzorová')
    assert.deepEqual(rendered, [filed?.number])

    let given = await run('unverified', MORNING.add({ hours: 24 }))
    assert.equal(given.error, null)
    assert.equal(given.summary.waitsFor, null)
    assert.deepEqual(given.summary.drafts, { outside: 0, unverified: 1 })
  })

  it('does not blame the check for a draft whose customer has no address', async () => {
    let { repository, run } = await aJob()
    let [owner] = await repository.listCustomers()
    await repository.updateCustomer(owner!.id, customer({ street: '', zip: '' }), AUTHOR)

    let { error, summary } = await run('unverified')

    assert.equal(error, null)
    assert.deepEqual(summary.drafts, { outside: 0, unverified: 0 })
  })
})
