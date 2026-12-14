import type { Handle } from 'remix/component'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'

import { routes } from '../../routes.ts'
import { NO_CALENDAR_TEXT } from './confirm-text.ts'

/** `14af`: no date can be confirmed before an administrator picks the calendar. */
export type NoCalendarQuestion = { kind: 'no-calendar' }

/**
 * In place of `14c` while no calendar is picked (`14af`): why no date can be confirmed and who
 * mends it, with the way back alone, since nothing in the dialog would change it.
 */
export function NoCalendarDialog(handle: Handle<{ meetingKey: string }>) {
  return () => (
    <Dialog maxWidth="520px">
      <DialogTitle>{NO_CALENDAR_TEXT.title}</DialogTitle>
      <DialogBody>
        <DialogText>{NO_CALENDAR_TEXT.reason}</DialogText>
      </DialogBody>
      <DialogActions>
        <DialogCancel autofocus href={routes.meetings.show.href({ key: handle.props.meetingKey })}>
          Zpět
        </DialogCancel>
      </DialogActions>
    </Dialog>
  )
}
