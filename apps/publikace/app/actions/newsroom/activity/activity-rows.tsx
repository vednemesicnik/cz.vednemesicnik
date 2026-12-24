import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ChangeTint } from '@vednemesicnik/ui/public/change-tint/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { MARKED_BLOCK_ATTRIBUTE, MARKED_BLOCK_ROOM } from '@vednemesicnik/ui/public/marked-block.ts'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { WAITING_INK } from '@vednemesicnik/ui/public/waiting-ink.ts'
import type { ActivityFilter } from '../../../domain/activity-list.ts'
import {
  ACTIVITY_FILTER_LABELS,
  type ActivityFact,
  activityFacts,
  CONFIRM_ACTIVITY_LABEL,
  confirmActivityName,
  FACT_LABELS,
} from '../../../domain/activity-overview-text.ts'
import type { OverviewEntry } from '../../../domain/activity-overview.ts'
import { routes } from '../../../routes.ts'
import { personHref } from '../list-address.ts'
import { Emails } from '../person-rows.tsx'
import { type ActivityView, confirmHref } from './activity-address.ts'

export type ActivityRowsProps = {
  changedId: string | null
  /** The first day of the round that runs. */
  current: Temporal.PlainDate
  focusedId: string | null
  shown: readonly OverviewEntry[]
  today: Temporal.PlainDate
  view: ActivityView
}

/* The drawing's tracks (`18a`–`18c`), whose minimums fit beside the panel in a 1024 px window. */
const COLUMNS: Record<ActivityFilter, string> = {
  'not-asked': 'minmax(240px, 1fr) minmax(240px, 1fr)',
  outside: 'minmax(200px, 1fr) 110px 120px 180px',
  staying: 'minmax(240px, 1fr) 160px',
  unreachable: 'minmax(200px, 1fr) minmax(220px, 1fr) 172px',
  waiting: 'minmax(200px, 1fr) 150px 116px 172px',
}

/** The filters whose people an editor answers for. */
const HAS_ACTION: readonly ActivityFilter[] = ['unreachable', 'waiting']

const PHONE = '@media (max-width: 767.98px)'
const desktopOnlyStyle = css({ [PHONE]: { display: 'none' } })
const phoneOnlyStyle = css({ display: 'none', [PHONE]: { display: 'block' } })

const factStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,

  '& > [data-day]': { fontVariantNumeric: 'tabular-nums' },
  '& > [data-tone="quiet"]': { color: 'var(--text-tertiary)' },
  '& > [data-tone="urgent"]': WAITING_INK,
})

const noteStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

const listStyle = css({ listStyle: 'none', margin: 0, padding: 0 })

const phoneRowStyle = css({
  alignItems: 'flex-start',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '10px',
  lineHeight: 1.45,
  padding: '14px 0',
  ...MARKED_BLOCK_ROOM,

  'li:first-child > &': { borderTop: '1px solid var(--border)' },
})

const phoneNameStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-xs)',
  gap: '3px',
  maxWidth: '100%',
  overflowWrap: 'anywhere',

  '& > a': {
    color: 'var(--text-primary)',
    fontSize: '14px',
    fontWeight: 'var(--font-weight-semibold)',
    textDecoration: 'none',
    width: 'fit-content',
  },
  '& > a:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '& > span': { color: 'var(--text-secondary)' },
})

const phoneFactsStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  margin: 0,
  width: '100%',

  '& > div': { display: 'grid', gap: '12px', gridTemplateColumns: '128px minmax(0, 1fr)' },
  '& dt': { color: 'var(--text-secondary)', fontSize: '13px' },
  '& dd': { margin: 0, minWidth: 0 },
})

function Fact(handle: Handle<{ fact: ActivityFact; personId: string }>) {
  return () => {
    let { fact, personId } = handle.props
    let { isDay, mend, note, tone, value } = fact
    return (
      <span mix={factStyle}>
        <span data-day={isDay === true ? '' : undefined} data-tone={tone}>
          {value}
        </span>
        {note === undefined ? null : (
          <span mix={noteStyle}>
            {note}
            {mend === undefined ? null : (
              <>
                {' '}
                <Link href={routes.newsroom.askEdit.href({ id: personId })}>{mend}</Link>
              </>
            )}
          </span>
        )}
      </span>
    )
  }
}

/** _Zapsat, že pokračuje_, at once and without a dialog; the toast offers _Vrátit_ (`18d`). */
function Confirm(handle: Handle<{ name: string; roundId: string; view: ActivityView }>) {
  return () => {
    let { name, roundId, view } = handle.props
    return (
      <form action={confirmHref(roundId, view)} data-rmx-reset-scroll="false" method="post">
        <CsrfField />
        <Button aria-label={confirmActivityName(name)} size="sm" type="submit" variant="outline">
          {CONFIRM_ACTIVITY_LABEL}
        </Button>
      </form>
    )
  }
}

/** The people of a filter: a table, and under 768 px a list with the facts under each name. */
export function ActivityRows(handle: Handle<ActivityRowsProps>) {
  return () => {
    let { changedId, current, focusedId, shown, today, view } = handle.props
    let { filter } = view
    let columns = COLUMNS[filter]
    let labels = FACT_LABELS[filter]
    let hasAction = HAS_ACTION.includes(filter)
    let rows = shown.map((entry) => ({
      ...entry,
      facts: activityFacts(entry, { current, filter, today }),
      isChanged: entry.person.id === changedId,
      isFocused: entry.person.id === focusedId,
    }))
    return (
      <>
        <div mix={desktopOnlyStyle}>
          <Table label={ACTIVITY_FILTER_LABELS[filter]}>
            <TableRow columns={columns} isHead>
              <span role="columnheader">Jméno</span>
              {labels.map((label) => (
                <span role="columnheader">{label}</span>
              ))}
              {hasAction ? <TableActionsHeader /> : null}
            </TableRow>
            {rows.map(({ facts, isChanged, isFocused, person, roundId }, index) => (
              <TableRow
                columns={columns}
                isChanged={isChanged}
                isLast={index === rows.length - 1}
                key={person.id}
              >
                <TableRowTitle
                  href={personHref(person)}
                  isFocused={isFocused}
                  sub={<Emails emails={person.emails} />}
                  title={person.name}
                />
                {facts.map((fact) => (
                  <span role="cell">
                    <Fact fact={fact} personId={person.id} />
                  </span>
                ))}
                {hasAction ? (
                  <span role="cell">
                    {roundId === null ? null : (
                      <Confirm name={person.name} roundId={roundId} view={view} />
                    )}
                  </span>
                ) : null}
              </TableRow>
            ))}
          </Table>
        </div>
        <div mix={phoneOnlyStyle}>
          <ul aria-label={ACTIVITY_FILTER_LABELS[filter]} mix={listStyle} role="list">
            {rows.map(({ facts, isChanged, isFocused, person, roundId }) => (
              <li key={person.id}>
                <ChangeTint
                  hasOverhang
                  isChanged={isChanged}
                  mix={phoneRowStyle}
                  {...{ [MARKED_BLOCK_ATTRIBUTE]: '' }}
                >
                  <div mix={phoneNameStyle}>
                    <a autofocus={isFocused ? true : undefined} href={personHref(person)}>
                      {person.name}
                    </a>
                    <Emails emails={person.emails} />
                  </div>
                  <dl mix={phoneFactsStyle}>
                    {facts.map((fact, index) => (
                      <div>
                        <dt>{labels[index]}</dt>
                        <dd>
                          <Fact fact={fact} personId={person.id} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {roundId === null ? null : (
                    <Confirm name={person.name} roundId={roundId} view={view} />
                  )}
                </ChangeTint>
              </li>
            ))}
          </ul>
        </div>
      </>
    )
  }
}
