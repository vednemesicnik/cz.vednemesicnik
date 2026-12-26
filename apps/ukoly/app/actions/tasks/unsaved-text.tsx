import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { formatPlainDate } from '@vednemesicnik/server-kit/prague-time.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { TaskInput } from '../../domain/public/task-form.ts'

const foldStyle = css({
  marginTop: '8px',

  '& > summary': {
    color: 'var(--text-primary)',
    cursor: 'pointer',
    fontWeight: 'var(--font-weight-medium)',
    width: 'fit-content',
  },
  '& > summary:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/* `.mine` of `15c`, on the ground a callout leaves it. */
const textStyle = css({
  background: 'var(--bg-primary)',
  borderRadius: 'var(--radius-md)',
  fontSize: '14px',
  lineHeight: 1.5,
  margin: '8px 0 0',
  overflowWrap: 'anywhere',
  padding: '12px 16px',
  whiteSpace: 'pre-line',
})

/** `Termín: 31. 12. 2026`; what is no date stands as it was sent. */
function deadlineLine(dueOn: string): string {
  if (dueOn === '') return 'Bez termínu'
  let isDay = /^\d{4}-\d{2}-\d{2}$/.test(dueOn) && !Number.isNaN(Date.parse(dueOn))
  return tied`Termín: ${isDay ? formatPlainDate(Temporal.PlainDate.from(dueOn)) : dueOn}`
}

/** What a person wrote into a task's form and the app did not save, open for them to copy (`15c`). */
export function UnsavedText(handle: Handle<{ values: TaskInput }>) {
  return () => {
    let { description, dueOn, links, title } = handle.props.values
    let lines = [
      description.trim(),
      ...links.map(({ label, url }) => [label, url].filter((part) => part !== '').join(': ')),
      deadlineLine(dueOn),
    ].filter((line) => line !== '')

    return (
      <details mix={foldStyle} open>
        <summary>Vaše neuložené znění</summary>
        <p mix={textStyle}>
          {title.trim() === '' ? null : <b>{`${title.trim()}\n`}</b>}
          {lines.join('\n')}
        </p>
      </details>
    )
  }
}
