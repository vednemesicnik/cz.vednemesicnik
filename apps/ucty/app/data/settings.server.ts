import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

export type Settings = {
  /**
   * Where a new request's notice goes and the Reply-To of the e-mails to the applicant
   * (product decision 6): the stored address, or `admin@` on the domain while none is stored.
   */
  noticeEmail: string
}

/** Settings' one row, with the domain that names the default notice address. */
export async function readSettings(database: Database, domain: string): Promise<Settings> {
  let result = await database.exec(sql`SELECT notice_email FROM settings WHERE id = 1`)
  let stored = result.rows?.[0]?.['notice_email']
  return {
    noticeEmail: typeof stored === 'string' && stored !== '' ? stored : `admin@${domain}`,
  }
}
