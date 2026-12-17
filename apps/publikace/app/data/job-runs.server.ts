import { createJobRunStore as createRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import type { Database } from 'remix/data-table'

import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

export type { JobRunStore }

/** The runs the background jobs report (`14d`), with rows named as Publikace names its own. */
export function createJobRunStore(database: Database): JobRunStore {
  return createRunStore(database, { newId: newRowId })
}
