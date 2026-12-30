import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { dayOf, formatDate } from '../../../domain/dates.ts'
import type { Author } from '../../../domain/person.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { authorName } from '../../../ui/author-name.ts'

type Mark = { at: Temporal.Instant; by: Author }

const marksStyle = css({
  alignItems: 'baseline',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gap: '8px 20px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  lineHeight: 'var(--line-height-xs)',
  margin: 0,

  '& > dt': {
    color: 'var(--color-ink-soft)',
    fontSize: 'var(--font-size-2xs)',
    lineHeight: 'var(--line-height-2xs)',
  },
  '& > dd': { margin: 0, overflowWrap: 'anywhere' },
})

const missingStyle = css({ color: 'var(--color-ink-soft)' })

/** _3. 7. 2026 · Marek Hrubý_: when something was done to a rule, and by whom. */
export function RuleMark(handle: Handle<{ mark: Mark; personNames: PersonNames }>) {
  return () => {
    let { mark, personNames } = handle.props
    return (
      <>
        <span class="num">{formatDate(dayOf(mark.at))}</span>
        {' · '}
        <PersonName {...authorName(mark.by, personNames)} />
      </>
    )
  }
}

/** The end of a rule's panel (`1i`, `1k`): who created it and who changed it last. */
export function RuleMarks(
  handle: Handle<{ personNames: PersonNames; plan: Pick<RecurrencePlan, 'created' | 'updated'> }>,
) {
  return () => {
    let { personNames, plan } = handle.props
    let shown = (mark: Mark | null) =>
      mark === null ? (
        <dd mix={missingStyle}>nezaznamenáno</dd>
      ) : (
        <dd>
          <RuleMark mark={mark} personNames={personNames} />
        </dd>
      )
    return (
      <dl mix={marksStyle}>
        <dt>Založeno</dt>
        {shown(plan.created)}
        <dt>Změněno</dt>
        {shown(plan.updated)}
      </dl>
    )
  }
}
