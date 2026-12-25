import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Admission } from '../../../data/admissions.server.ts'
import { calendarDay, calendarMoment } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import {
  actionsStyle,
  boxStyle,
  endSlotStyle,
  factsStyle,
  leadStyle,
} from '../../../ui/request-detail-style.ts'
import { AccountNeeded } from './account-needed.tsx'
import { FINISH_LABEL, OPEN_SHEET_LABEL } from './admission-words.ts'
import { calloutSlotStyle, ruledStyle, stackedEndStyle } from './decision-styles.ts'
import type { Readiness } from './pages.tsx'

export type AdmissionBoxProps = {
  admission: Admission
  readiness: Readiness
  requestId: string
  /** The members' sheet, or `null` where the deployment has none. */
  sheetHref: string | null
}

const rowFactStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
})

function fileText({ fileStoredAt }: Admission): string {
  return fileStoredAt === null ? tied`není jasné, zda je uložené` : tied`uložené na sdíleném disku`
}

function rowText({ fileStoredAt, isUnanswered, rowWrittenAt }: Admission): string {
  if (rowWrittenAt !== null) return tied`zapsaný`
  /* The row is written only once the declaration is stored. */
  return fileStoredAt !== null && isUnanswered ? tied`není jasné, zda je zapsaný` : tied`chybí`
}

/**
 * An admission that was begun, step by step: what is done, and the one thing left to do
 * (`23g`, `23h`). It stands over the details, since there is nothing to compare any more.
 */
export function AdmissionBox(handle: Handle<AdmissionBoxProps>) {
  return () => {
    let { admission, readiness, requestId, sheetHref } = handle.props
    let { decidedOn, person, rowWrittenAt, startedAt } = admission
    let isWritten = rowWrittenAt !== null
    let { admit, askFinish } = routes.admin.memberships
    return (
      <section aria-label="Přijetí" mix={boxStyle}>
        <dl mix={factsStyle}>
          <Fact label={tied`Datum rozhodnutí`}>{calendarDay(decidedOn)}</Fact>
          <Fact label={tied`Zápis začal`}>
            {calendarMoment(startedAt)}
            {person === null ? null : ` · ${person}`}
          </Fact>
          <Fact label="Prohlášení">{fileText(admission)}</Fact>
          <Fact label={tied`Řádek v tabulce členů`}>
            <span mix={rowFactStyle}>
              <span>{rowText(admission)}</span>
              {sheetHref === null ? null : (
                <Link href={sheetHref} rel="noopener" target="_blank">
                  {OPEN_SHEET_LABEL}
                  <NewTabMark />
                </Link>
              )}
            </span>
          </Fact>
          <Fact label={tied`E-mail o přijetí`}>
            {isWritten ? tied`nepodařilo se odeslat` : tied`ještě neodešel`}
          </Fact>
        </dl>
        <p mix={[leadStyle, ruledStyle]}>
          {isWritten
            ? tied`Přihláška se tu smaže, až e-mail odejde, nebo až ji dokončíte bez něj.`
            : tied`Zápis může dokončit kdokoli ze skupiny, která vyřizuje přihlášky do spolku. Do té doby přihlášku nejde uzavřít a sama se nesmaže.`}
        </p>
        {isWritten ? (
          <div mix={actionsStyle}>
            <span mix={[endSlotStyle, stackedEndStyle]}>
              <ButtonLink href={askFinish.href({ id: requestId })} variant="ghost">
                {tied`Dokončit bez e-mailu`}
              </ButtonLink>
            </span>
          </div>
        ) : readiness.isReady ? (
          <form action={admit.href({ id: requestId })} method="post" mix={actionsStyle}>
            <CsrfField />
            <PendingSubmit
              label={FINISH_LABEL}
              pendingLabel={tied`Dokončuje se přijetí…`}
              size="md"
            />
          </form>
        ) : (
          <div mix={calloutSlotStyle}>
            <AccountNeeded administrator={readiness.administrator} isFinishing />
          </div>
        )}
      </section>
    )
  }
}
