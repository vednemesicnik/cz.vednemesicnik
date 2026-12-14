import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'

import {
  type CalendarOption,
  consequenceText,
  PICK_CALENDAR_TEXT,
  shareCalendarText,
} from '../../domain/association-calendar.ts'
import { routes } from '../../routes.ts'
import { messageStyle } from '../../ui/message-style.ts'
import { CALENDAR_ID } from './calendar-section.tsx'

/** The field of the picked calendar, by Google's id. */
export const CALENDAR_FIELD = 'calendar'

/** `16i`: the calendars to pick from, with the sentence after a save that did not go through. */
export type CalendarQuestion = {
  /** The calendar picked before: its id where the name is not enough, and whether the app may write
      into it now. */
  current: { idShown: string | null; isWritable: boolean; name: string } | null
  /** Why the calendars did not load, or the last save did not go through. */
  error: string | null
  /** The form came without a calendar. */
  isMissing: boolean
  /** `null` when Google did not say. */
  options: readonly CalendarOption[] | null
  /** The choice as the refused send left it; nothing is picked on arrival. */
  selected: string | null
}

export type CalendarDialogProps = {
  /** `schuzky.app@…`, whom a calendar is shared with. */
  accountEmail: string
  question: CalendarQuestion
}

const BACK = `${routes.settings.index.href()}#${CALENDAR_ID}`

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

const nameStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
  overflowWrap: 'anywhere',
})

/* The only calendar, in the place of the choices. */
const onlyStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '2px',
  overflowWrap: 'anywhere',
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  display: 'block',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-regular)',
})

/* An id has no space to break at. */
const idStyle = css({ overflowWrap: 'anywhere' })

/** What a calendar is picked by, a line each. */
function detailsOf({ description, hasMeet, id, needsId }: CalendarOption): string[] {
  return [description, hasMeet ? null : PICK_CALENDAR_TEXT.noMeet, needsId ? id : null].filter(
    (line) => line !== null,
  )
}

/** The calendars, or the only one as a text, since one is no choice. */
function Choices(handle: Handle<{ hasFocus: boolean; label: string; question: CalendarQuestion }>) {
  return () => {
    let { hasFocus, label, question } = handle.props
    let options = question.options ?? []
    let [first] = options
    let only = options.length === 1 ? first : undefined
    return (
      <FieldGroup error={question.isMissing ? PICK_CALENDAR_TEXT.missing : undefined}>
        <FieldGroupLegend>{label}</FieldGroupLegend>
        {only === undefined ? (
          <RadioRowGroup>
            {options.map((option) => (
              <RadioRow
                autofocus={(hasFocus && option === first) || undefined}
                checked={option.id === question.selected}
                name={CALENDAR_FIELD}
                value={option.id}
              >
                {option.name}
                {detailsOf(option).map((line) => (
                  <RadioRowDetail>{line}</RadioRowDetail>
                ))}
              </RadioRow>
            ))}
          </RadioRowGroup>
        ) : (
          <div mix={onlyStyle}>
            <input name={CALENDAR_FIELD} type="hidden" value={only.id} />
            {only.name}
            {detailsOf(only).map((line) => (
              <span mix={noteStyle}>{line}</span>
            ))}
          </div>
        )}
      </FieldGroup>
    )
  }
}

/**
 * _Vybrat kalendář spolku_ and _Změnit kalendář spolku_ (`16i`). Nothing is picked on arrival, since
 * the choice says where the whole association's meetings go. The focus starts on the first calendar,
 * on the sentence after a failure, and on _Zpět_ where Enter would send the only calendar or there is
 * none.
 */
export function CalendarDialog(handle: Handle<CalendarDialogProps>) {
  return () => {
    let { accountEmail, question } = handle.props
    let { current, error } = question
    let offered = question.options ?? []
    let hasOptions = offered.length > 0
    let isEmpty = question.options?.length === 0
    let action = current === null ? 'Vybrat kalendář' : 'Změnit kalendář'
    let change: Parameters<typeof consequenceText>[0] =
      current === null ? 'first' : current.isWritable ? 'change' : 'change-from-lost'

    let body = (
      <>
        <DialogTitle>{action} spolku</DialogTitle>
        <DialogBody>
          {error === null ? null : (
            <div autofocus mix={messageStyle} tabIndex={-1}>
              <Callout tone="error">{error}</Callout>
            </div>
          )}
          {current === null ? null : (
            <DialogText>
              Dosavadní kalendář: <span mix={nameStyle}>{current.name}</span>
              {current.idShown === null ? null : (
                <span mix={[noteStyle, idStyle]}>{current.idShown}</span>
              )}
            </DialogText>
          )}
          {hasOptions ? (
            <>
              <Choices
                hasFocus={error === null}
                label={current === null ? 'Kalendář' : 'Nový kalendář'}
                question={question}
              />
              <DialogText>{consequenceText(change)}</DialogText>
            </>
          ) : null}
          {isEmpty ? (
            <>
              <DialogText>
                <strong mix={nameStyle}>
                  {current === null ? PICK_CALENDAR_TEXT.none : PICK_CALENDAR_TEXT.noOther}
                </strong>
              </DialogText>
              <DialogText>{shareCalendarText(accountEmail)}</DialogText>
            </>
          ) : null}
        </DialogBody>
      </>
    )

    return (
      <Dialog maxWidth="520px">
        {hasOptions ? (
          // A whole page loads, since `autofocus` only takes effect when a document loads.
          <form
            action={routes.settings.calendar.save.href()}
            data-rmx-document
            method="post"
            mix={formStyle}
          >
            <CsrfField />
            {body}
            <DialogActions>
              <PendingSubmit
                cancel={{
                  hasFocus: error === null && offered.length === 1,
                  href: BACK,
                  label: 'Zpět',
                }}
                label={action}
                pendingLabel={PICK_CALENDAR_TEXT.pending}
                size="sm"
              />
            </DialogActions>
          </form>
        ) : (
          <div mix={formStyle}>
            {body}
            <DialogActions>
              <DialogCancel autofocus={error === null || undefined} href={BACK}>
                Zpět
              </DialogCancel>
              <ButtonLink
                data-rmx-document
                href={routes.settings.calendar.ask.href()}
                size="sm"
                variant="outline"
              >
                {PICK_CALENDAR_TEXT.reload}
              </ButtonLink>
            </DialogActions>
          </div>
        )}
      </Dialog>
    )
  }
}
