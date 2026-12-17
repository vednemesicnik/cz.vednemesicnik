import {
  createJobRunStore as createRunStore,
  type JobRunStore,
} from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'

export type { JobRunStore }

/** The runs of the background jobs and who started one by hand (`16d`). */
export function createJobRunStore(database: Database): JobRunStore {
  return createRunStore(database, { newId: newRowId })
}
