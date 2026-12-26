import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { requestKinds } from './request-kinds.ts'

describe('requestKinds', () => {
  it('names each kind’s own form by the path the routes have', () => {
    assert.deepEqual(
      requestKinds({ hasRoster: true }).map(({ formPath, id }) => [id, formPath]),
      [
        ['account', routes.form.account.index.href()],
        ['donation', routes.form.donation.index.href()],
        ['enrolment', routes.form.enrolment.index.href()],
        ['membership', routes.form.membership.index.href()],
      ],
    )
  })
})
