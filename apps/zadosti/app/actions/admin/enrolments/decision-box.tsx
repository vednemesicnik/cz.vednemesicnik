import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import {
  actionsStyle,
  boxStyle,
  endSlotStyle,
  leadStyle,
  stackedStyle,
} from '../../../ui/request-detail-style.ts'
import { CHECKING_ACCEPTANCE } from './roster-words.ts'
import {
  type OpenedRequest,
  type QueueView,
  requestHref,
  viewParameters,
} from '../requests/queue-view.ts'

/** The way back to the queue, which a `GET` form drops from its `action`. */
function ViewFields(handle: Handle<{ view: QueueView | null }>) {
  return () =>
    Object.entries(viewParameters(handle.props.view)).map(([name, value]) => (
      <input key={name} name={name} type="hidden" value={value} />
    ))
}

/**
 * What a waiting enrolment is decided by (`22b`), or finished once its acceptance is unconfirmed
 * (`22k`). A dialog that asks the roster first is opened by a form of its own rather than a link,
 * so its button can say what the ten seconds are for; it decides nothing, so it is a `GET`.
 */
export function DecisionBox(handle: Handle<{ isUnconfirmed: boolean; opened: OpenedRequest }>) {
  return () => {
    let { isUnconfirmed, opened } = handle.props
    let { askAccept, askRefuse } = routes.admin.enrolments
    return (
      <section aria-label="Rozhodnutí" mix={boxStyle}>
        <p mix={leadStyle}>
          {isUnconfirmed
            ? tied`Přihláška čeká na dokončení přijetí.`
            : tied`Před rozhodnutím se se zájemcem spojte. Výsledek mu pak aplikace pošle e-mailem.`}
        </p>
        <div mix={[actionsStyle, stackedStyle]}>
          <form action={requestHref(opened, askAccept)} method="get">
            <ViewFields view={opened.view} />
            <PendingSubmit
              label={isUnconfirmed ? tied`Dokončit přijetí` : tied`Přijmout do redakce`}
              pendingLabel={isUnconfirmed ? CHECKING_ACCEPTANCE : tied`Hledá se v soupisce…`}
              size="md"
            />
          </form>
          <span mix={endSlotStyle}>
            {isUnconfirmed ? (
              <form action={requestHref(opened, askRefuse)} method="get">
                <ViewFields view={opened.view} />
                <PendingSubmit
                  label="Nepřijmout"
                  pendingLabel={CHECKING_ACCEPTANCE}
                  size="md"
                  tone="danger"
                  variant="ghost"
                />
              </form>
            ) : (
              <ButtonLink href={requestHref(opened, askRefuse)} tone="danger" variant="ghost">
                Nepřijmout
              </ButtonLink>
            )}
          </span>
        </div>
      </section>
    )
  }
}
