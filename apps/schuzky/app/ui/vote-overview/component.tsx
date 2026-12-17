import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { VoteCell } from '@vednemesicnik/ui/public/vote-cell/component.tsx'

import { BEGUN_LABEL } from '../../domain/public/estimate-words.ts'
import {
  type OverviewColumn,
  type OverviewRow,
  VOTE_LABELS,
  VOTE_VALUES,
} from '../../domain/votes.ts'
import { longDay, shortDay, timeRange } from '../../domain/time.ts'
import { routes } from '../../routes.ts'

export type VoteOverviewProps = {
  /** What a screen reader calls the table: the section's heading as the viewer reads it. */
  caption: string
  columns: OverviewColumn[]
  durationMinutes: number
  /** Where a removable row's ⋯ leads (`17h`). */
  meetingKey: string
  /** The organiser's _Vybrat_ under each date, where its confirmation asks (`14a`); none without. */
  pickHref?: (slotId: string) => string
  rows: OverviewRow[]
}

/* As wide as its columns, never wider than the page, which grows with it (`31a`); where the page
   is narrower it scrolls sideways while the names stay (`32a`), focusable so a keyboard scrolls
   it too. */
const regionStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  inlineSize: 'fit-content',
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

/*
 * A date's column, padding included: 132 px (`31a`), on a phone 116 px, the narrowest in which
 * _obsazeno_ with its calendar icon still fits the vote cell, so one date shows whole beside the
 * names from a 320 px window (`32a`).
 */
const DATE_WIDTH = {
  minWidth: '132px',
  width: '132px',
  [PHONE]: { minWidth: '116px', width: '116px' },
}

/* Every cell: a hairline under it, the leading date's column tinted, the viewer's row too. */
const cellStyle = css({
  ...DATE_WIDTH,
  backgroundColor: 'var(--bg-primary)',
  borderBottom: '1px solid var(--border)',
  boxSizing: 'border-box',
  /* A height the row overrides, so the cell's box can take 100% of it. */
  height: '1px',
  padding: '8px 10px',
  verticalAlign: 'middle',
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
  '[data-viewer] > &': { backgroundColor: 'var(--bg-secondary)' },
})

/* Every vote cell of a row as tall as the tallest, as the design system's cell stretches. */
const cellBoxStyle = css({ display: 'flex', height: '100%' })

const columnHeadStyle = css({
  ...DATE_WIDTH,
  backgroundColor: 'var(--bg-secondary)',
  borderBottom: '1px solid var(--border)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-regular)',
  padding: '8px 10px',
  textAlign: 'center',
  verticalAlign: 'middle',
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

/* The first column stays while the rest scroll, on the page's fill so nothing shows through. It
   is 240 px, padding included (`31a`), and 136 px on a phone, where a 320 px window still holds
   it beside one whole date (`32a`). */
const rowHeadStyle = css({
  backgroundColor: 'var(--bg-primary)',
  borderBottom: '1px solid var(--border)',
  boxSizing: 'border-box',
  fontWeight: 'var(--font-weight-regular)',
  insetInlineStart: 0,
  minWidth: '240px',
  padding: '8px 10px',
  position: 'sticky',
  textAlign: 'start',
  verticalAlign: 'middle',
  width: '240px',
  zIndex: 1,
  [PHONE]: { minWidth: '136px', width: '136px' },
  /* Every sticky name cell is a stacking context painted in row order, so the open ⋯ menu
     (`17h`) lifts its own cell over the rows below it. */
  '&:has([data-action-menu][open])': { zIndex: 2 },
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

/* On a phone the name takes the whole line, and ⋯ wraps under it (`32b`). */
const personStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '10px',
  minWidth: 0,
  [PHONE]: { flexWrap: 'wrap', rowGap: '4px' },
})

/* The avatar repeats the initials of the name beside it, so a phone gives its room to the name
   (`32a`). */
const avatarSlotStyle = css({ display: 'flex', flexShrink: 0, [PHONE]: { display: 'none' } })

/* ⋯ stays at the row's end, in the column that stands while the dates scroll (`17h`). */
const rowMenuStyle = css({ flexShrink: 0, marginInlineStart: 'auto' })

const personTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',
  [PHONE]: { flexBasis: '100%' },
})

const noteStyle = css({ color: 'var(--text-secondary)', fontSize: '12px' })

/* `Celkem`: per date its three counts in the order of the choices, each with the choice's full
   name, the figures in a narrow column of their own (`13a`). */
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

/* _Vybrat_, or _už začal_ in its place, in the middle of the column's foot (`14a`, `14b`). */
const pickCellStyle = css({
  backgroundColor: 'var(--bg-primary)',
  padding: '8px 10px',
  textAlign: 'center',
  verticalAlign: 'middle',
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
})

const begunStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

const totalFigureStyle = css({
  color: 'var(--text-primary)',
  fontSize: '14px',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-semibold)',
  textAlign: 'right',
})

/**
 * The others' votes (`13a`): a row per invitee, a column per date, the vote cells and the totals.
 * The leading dates are tinted, and their heads say _Nejvíc Můžu_ above the date, not by colour
 * alone; a confirmed meeting tints its chosen date under its own label instead (`14e`). The
 * organiser's overview ends with _Vybrat_ under each date that has not begun (`14a`, `14b`).
 */
export function VoteOverview(handle: Handle<VoteOverviewProps>) {
  let captionId = `vote-overview-${handle.id}`

  return () => {
    let { caption, columns, durationMinutes, meetingKey, pickHref, rows } = handle.props
    let leading = (column: OverviewColumn) =>
      column.isLeading || column.chosenLabel !== null ? '' : undefined
    return (
      <div aria-labelledby={captionId} mix={regionStyle} role="region" tabIndex={0}>
        <table mix={tableStyle}>
          <caption class="vdm-sr-only" id={captionId}>
            {caption}
          </caption>
          <thead data-overview-head="">
            <tr>
              <th mix={rowHeadStyle} scope="col">
                Pozvaní
              </th>
              {columns.map((column) => (
                <th data-leading={leading(column)} mix={columnHeadStyle} scope="col">
                  {column.isLeading ? <span mix={leadingTagStyle}>Nejvíc Můžu</span> : null}
                  {column.chosenLabel === null ? null : (
                    <span mix={leadingTagStyle}>{column.chosenLabel}</span>
                  )}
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
                    <span mix={avatarSlotStyle}>
                      <Avatar name={row.name} size={28} />
                    </span>
                    <span mix={personTextStyle}>
                      {row.isAddress ? <EmailAddress email={row.name} /> : row.name}
                      {row.note === '' ? null : <span mix={noteStyle}>{row.note}</span>}
                    </span>
                    {row.isRemovable ? (
                      <span mix={rowMenuStyle}>
                        <ActionMenu
                          items={[
                            {
                              href: routes.meetings.askRemoveInvitee.href({
                                id: String(row.inviteeId),
                                key: meetingKey,
                              }),
                              isDocument: true,
                              isSameTab: true,
                              label: 'Odebrat…',
                              tone: 'danger',
                            },
                          ]}
                          label={`Další akce ${row.name}`}
                        />
                      </span>
                    ) : null}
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
            {pickHref === undefined ? null : (
              <tr>
                <td mix={rowHeadStyle} />
                {columns.map((column) => (
                  <td data-leading={leading(column)} mix={pickCellStyle}>
                    {column.hasBegun ? (
                      <span mix={begunStyle}>{BEGUN_LABEL}</span>
                    ) : (
                      <ButtonLink
                        aria-label={`Vybrat ${longDay(column.startsAt.toPlainDate())}, ${timeRange(column.startsAt, durationMinutes)}`}
                        data-rmx-document
                        href={pickHref(column.slotId)}
                        size="sm"
                        variant={column.isLeading ? 'solid' : 'outline'}
                      >
                        Vybrat
                      </ButtonLink>
                    )}
                  </td>
                ))}
              </tr>
            )}
          </tfoot>
        </table>
      </div>
    )
  }
}
