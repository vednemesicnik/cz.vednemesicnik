import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { VoteCell } from '@vednemesicnik/ui/public/vote-cell/component.tsx'

import {
  type OverviewColumn,
  type OverviewRow,
  VOTE_LABELS,
  VOTE_VALUES,
} from '../../domain/votes.ts'
import { shortDay, timeRange } from '../../domain/time.ts'

export type VoteOverviewProps = {
  columns: OverviewColumn[]
  durationMinutes: number
  rows: OverviewRow[]
}

/* Scrolls sideways on a narrow screen while the names stay (`13c`); focusable, so a keyboard
   scrolls it too. */
const regionStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  maxInlineSize: '100%',
  overflowX: 'auto',
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

const tableStyle = css({
  borderCollapse: 'separate',
  borderSpacing: 0,
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
})

/* Every cell: a hairline under it, the leading date's column tinted, the viewer's row too. */
const cellStyle = css({
  backgroundColor: 'var(--bg-primary)',
  borderBottom: '1px solid var(--border)',
  boxSizing: 'border-box',
  /* A height the row overrides, so the cell's box can take 100% of it. */
  height: '1px',
  minWidth: '132px',
  padding: '8px 10px',
  verticalAlign: 'middle',
  width: '132px',
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
  '[data-viewer] > &': { backgroundColor: 'var(--bg-secondary)' },
})

/* Every vote cell of a row as tall as the tallest, as the design system's cell stretches. */
const cellBoxStyle = css({ display: 'flex', height: '100%' })

const columnHeadStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  borderBottom: '1px solid var(--border)',
  color: 'var(--text-secondary)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-regular)',
  padding: '8px 10px',
  minWidth: '132px',
  textAlign: 'center',
  verticalAlign: 'middle',
  width: '132px',
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
})

/* The leading date's label, as the organiser's overview draws it (`13a`, `14a`). */
const leadingTagStyle = css({
  color: 'var(--link-strong)',
  display: 'block',
  fontSize: '11px',
  fontWeight: 'var(--font-weight-semibold)',
})

const columnDayStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontWeight: 'var(--font-weight-semibold)',
})

/* The first column stays while the rest scroll, on the page's fill so nothing shows through. */
const rowHeadStyle = css({
  backgroundColor: 'var(--bg-primary)',
  borderBottom: '1px solid var(--border)',
  fontWeight: 'var(--font-weight-regular)',
  insetInlineStart: 0,
  minWidth: '240px',
  padding: '8px 10px',
  position: 'sticky',
  textAlign: 'start',
  verticalAlign: 'middle',
  width: '240px',
  zIndex: 1,
  '[data-overview-head] &': {
    backgroundColor: 'var(--bg-secondary)',
    color: 'var(--text-secondary)',
    fontSize: '13px',
  },
  '[data-viewer] > &': { backgroundColor: 'var(--bg-secondary)' },
  '[data-overview-total] &': {
    borderBottom: 0,
    fontWeight: 'var(--font-weight-semibold)',
    verticalAlign: 'top',
  },
})

const personStyle = css({ alignItems: 'center', display: 'flex', gap: '10px', minWidth: 0 })

const personTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const noteStyle = css({ color: 'var(--text-secondary)', fontSize: '12px' })

/* `Celkem`: per date its three counts in the order of the choices, each with the choice's full
   name, the figures in a narrow column of their own (`13a`, kxeqmj6f). */
const totalCellStyle = css({
  backgroundColor: 'var(--bg-primary)',
  color: 'var(--text-secondary)',
  fontSize: '12px',
  lineHeight: 1.35,
  padding: '8px 10px',
  verticalAlign: 'top',
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
})

const totalLineStyle = css({
  alignItems: 'baseline',
  columnGap: '5px',
  display: 'grid',
  gridTemplateColumns: '2ch minmax(0, 1fr)',
  '& + &': { marginTop: '4px' },
})

const totalFigureStyle = css({
  color: 'var(--text-primary)',
  fontSize: '14px',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-semibold)',
  textAlign: 'right',
})

/**
 * The others' votes (`13a`): a row per invitee, a column per date, the vote cells and the totals.
 * The leading dates are tinted, and their heads say _Nejvíc Můžu_ above the date, not by colour alone.
 */
export function VoteOverview(handle: Handle<VoteOverviewProps>) {
  let captionId = `vote-overview-${handle.id}`

  return () => {
    let { columns, durationMinutes, rows } = handle.props
    let leading = (column: OverviewColumn) => (column.isLeading ? '' : undefined)
    return (
      <div aria-labelledby={captionId} mix={regionStyle} role="region" tabIndex={0}>
        <table mix={tableStyle}>
          <caption class="vdm-sr-only" id={captionId}>
            Hlasy ostatních
          </caption>
          <thead data-overview-head="">
            <tr>
              <th mix={rowHeadStyle} scope="col">
                Pozvaní
              </th>
              {columns.map((column) => (
                <th data-leading={leading(column)} mix={columnHeadStyle} scope="col">
                  {column.isLeading ? <span mix={leadingTagStyle}>Nejvíc Můžu</span> : null}
                  <span mix={columnDayStyle}>{shortDay(column.startsAt.toPlainDate())}</span>
                  {timeRange(column.startsAt, durationMinutes)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr data-viewer={row.isViewer ? '' : undefined}>
                <th mix={rowHeadStyle} scope="row">
                  <span mix={personStyle}>
                    <Avatar name={row.name} size={28} />
                    <span mix={personTextStyle}>
                      {row.name}
                      {row.note === '' ? null : <span mix={noteStyle}>{row.note}</span>}
                    </span>
                  </span>
                </th>
                {row.cells.map((cell, index) => (
                  <td data-leading={leading(columns[index]!)} mix={cellStyle}>
                    <span mix={cellBoxStyle}>
                      <VoteCell tone={cell.tone}>{cell.label}</VoteCell>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot data-overview-total="">
            <tr>
              <th mix={rowHeadStyle} scope="row">
                Celkem
              </th>
              {columns.map((column) => (
                <td data-leading={leading(column)} mix={totalCellStyle}>
                  {VOTE_VALUES.map((value) => (
                    <span mix={totalLineStyle}>
                      <span mix={totalFigureStyle}>{column[value]}</span>
                      <span>{VOTE_LABELS[value]}</span>
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    )
  }
}
