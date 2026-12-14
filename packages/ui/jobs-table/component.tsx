import type { Handle } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { Button } from '../public/button/component.tsx'
import { ButtonLink } from '../public/button-link/component.tsx'
import { JOBS_TITLE, SHOW_JOB_LABEL, START_LABEL } from '../public/job-labels.ts'
import { StatusTag, type StatusTone } from '../public/status-tag/component.tsx'
import { Table } from '../public/table/component.tsx'
import { TableActionsHeader } from '../public/table-actions-header/component.tsx'
import { TableRow } from '../public/table-row/component.tsx'
import { TableRowTitle } from '../public/table-row-title/component.tsx'

/** A job in the table: its name with what it does, when it runs, and the tag of its last run. */
export type JobRowView = {
  name: string
  /** _Zobrazit_ for a job somebody first needs to look at (`14d`). */
  showHref: string | null
  /** Where _Spustit teď_ posts, for a job that does not run and can be started (`14d`). */
  startAction: string | null
  /** `null` when it is not known yet, as of a job whose interval comes with its first report. */
  schedule: string | null
  summary: string
  tag: { detail?: string; label: string; tone: StatusTone }
}

export type JobsTableProps = { rows: readonly JobRowView[] }

/* `14d`'s grid, 1.6 : 0.9 : 1.5, so the digest's longer line wraps only after its full stop
   (`tlb36tk0`); the tag's line wraps in its own column. Their minimums, three gaps of 12 px and
   the row's 2 × 8 px come to 712 px, within the 719 px from which the table no longer scrolls
   (`11a`). */
const COLUMNS = 'minmax(250px, 1.6fr) minmax(130px, 0.9fr) minmax(170px, 1.5fr) 110px'

/** The jobs of _Úlohy na pozadí_ (`14d`), a row each. */
export function JobsTable(handle: Handle<JobsTableProps>) {
  return () => {
    let { rows } = handle.props

    return (
      <Table label={JOBS_TITLE}>
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">Úloha</span>
          <span role="columnheader">Kdy</span>
          <span role="columnheader">Poslední běh</span>
          <TableActionsHeader />
        </TableRow>
        {rows.map((row, index) => (
          <TableRow columns={COLUMNS} isLast={index === rows.length - 1}>
            <TableRowTitle sub={row.summary} title={row.name} />
            <span role="cell">{row.schedule ?? ''}</span>
            <span role="cell">
              <StatusTag detail={row.tag.detail} tone={row.tag.tone}>
                {row.tag.label}
              </StatusTag>
            </span>
            <div role="cell">
              {row.showHref === null ? null : (
                <ButtonLink href={row.showHref} size="sm" variant="outline">
                  {SHOW_JOB_LABEL}
                  <span class="vdm-sr-only"> {row.name}</span>
                </ButtonLink>
              )}
              {row.startAction === null ? null : (
                <form action={row.startAction} method="post">
                  <CsrfField />
                  <Button size="sm" type="submit" variant="outline">
                    {START_LABEL}
                    <span class="vdm-sr-only"> {row.name}</span>
                  </Button>
                </form>
              )}
            </div>
          </TableRow>
        ))}
      </Table>
    )
  }
}
