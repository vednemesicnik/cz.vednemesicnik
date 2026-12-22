import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { actionsStyle, boxStyle, endSlotStyle } from '../../../ui/request-detail-style.ts'
import { CHECKING_ACCEPTANCE } from './roster-words.ts'

/* `.lead2` in `22-Prihlasky.dc.html`. */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.55,
  margin: 0,
  padding: '16px 20px',
  textWrap: 'pretty',
})

/* One under the other from the start: a waiting label is longer, and would wrap the row mid-wait. */
const stackedStyle = css({ [PHONE]: { alignItems: 'flex-start', flexDirection: 'column' } })

/**
 * What a waiting enrolment is decided by (`22b`), or finished once its acceptance is unconfirmed
 * (`22k`). A dialog that asks the roster first is opened by a form of its own rather than a link,
 * so its button can say what the ten seconds are for; it decides nothing, so it is a `GET`.
 */
export function DecisionBox(handle: Handle<{ isUnconfirmed: boolean; requestId: string }>) {
  return () => {
    let { isUnconfirmed, requestId } = handle.props
    let { askAccept, askRefuse } = routes.admin.enrolments
    return (
      <section aria-label="Rozhodnutí" mix={boxStyle}>
        <p mix={leadStyle}>
          {isUnconfirmed
            ? tied`Přihláška čeká na dokončení přijetí.`
            : tied`Před rozhodnutím se se zájemcem spojte. Výsledek mu pak aplikace pošle e-mailem.`}
        </p>
        <div mix={[actionsStyle, stackedStyle]}>
          <form action={askAccept.href({ id: requestId })} method="get">
            <PendingSubmit
              label={isUnconfirmed ? tied`Dokončit přijetí` : tied`Přijmout do redakce`}
              pendingLabel={isUnconfirmed ? CHECKING_ACCEPTANCE : tied`Hledá se v soupisce…`}
              size="md"
            />
          </form>
          <span mix={endSlotStyle}>
            {isUnconfirmed ? (
              <form action={askRefuse.href({ id: requestId })} method="get">
                <PendingSubmit
                  label="Nepřijmout"
                  pendingLabel={CHECKING_ACCEPTANCE}
                  size="md"
                  tone="danger"
                  variant="ghost"
                />
              </form>
            ) : (
              <ButtonLink href={askRefuse.href({ id: requestId })} tone="danger" variant="ghost">
                Nepřijmout
              </ButtonLink>
            )}
          </span>
        </div>
      </section>
    )
  }
}
