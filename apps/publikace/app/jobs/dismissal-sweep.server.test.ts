import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { rosterDismissals } from '../data/schema.generated.ts'
import { now, stamp } from '../domain/time.ts'
import { createTestApp } from '../test-app.server.ts'
import { startDismissalSweep } from './dismissal-sweep.server.ts'

describe('the sweep of dismissed proposals', () => {
  it('deletes at the start what is older than twelve months and keeps the rest', async () => {
    let app = await createTestApp()
    try {
      let monthsAgo = (months: number) =>
        stamp(now().toZonedDateTimeISO('UTC').subtract({ months }).toInstant())
      for (let [id, email, dismissedAt] of [
        ['cdismissedold00000000000', 'stara@external.test', monthsAgo(13)],
        ['cdismissedfresh000000000', 'nova@external.test', monthsAgo(11)],
      ] as const) {
        await app.database.create(rosterDismissals, {
          contribution: 'article',
          dismissed_at: dismissedAt,
          email,
          id,
        })
      }
      let errors: unknown[] = []
      let sweep = startDismissalSweep({
        database: app.database,
        reportError: (error) => {
          errors.push(error)
        },
      })
      await sweep.stop()

      let left = await app.database.findMany(rosterDismissals)
      assert.deepEqual(
        left.map(({ email }) => email),
        ['nova@external.test'],
      )
      assert.equal(errors.length, 0)
    } finally {
      await app.close()
    }
  })
})
