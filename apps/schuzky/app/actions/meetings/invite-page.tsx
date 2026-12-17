import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import {
  FULL_MESSAGE,
  invitedCountText,
  type InviteeChoice,
  MAX_INVITEES,
  roomText,
} from '../../domain/public/invitees.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { messageStyle } from '../../ui/message-style.ts'
import { Document } from '../document.tsx'
import { actionsStyle, columnStyle, headStyle, noteStyle } from './form-style.ts'
import { INVITE_TEXT } from './invitation-text.ts'
import { InviteePicker } from './public/invitee-picker.tsx'
import { PeopleBox } from './public/people-box.tsx'

/** Over the form: why nothing was sent. */
export type InviteCallout = { message: string; tone: 'error' | 'info' | 'warning' }

export type InvitePageProps = {
  /** The chips the picker is drawn with. */
  choices: InviteeChoice[]
  /** Without the `@`. */
  domain: string
  /** At the field. */
  error?: string
  formCallout?: InviteCallout
  /** The page answers a send, so the message in place of the form is read first. */
  isAfterSend: boolean
  meeting: Meeting
  /** E-mails the organiser may still send today. */
  remainingEmails: number
  /** In place of the form while none of the day's e-mails is left. */
  spent?: string
  toast?: PageToast
  /** What was typed and not yet a chip. */
  typed: string
  user: SignedInUser
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '28px' })

const backStyle = css({ alignSelf: 'flex-start' })

const sendStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

/**
 * _Pozvat další_ (`14l`, `14m`): who is invited and how many more fit, the picker of `12a`, and
 * under it whom the invitation goes to. A full meeting, or a day with no e-mail left, says so in
 * place of the form.
 */
export function InvitePage(handle: Handle<InvitePageProps>) {
  return () => {
    let {
      choices,
      domain,
      error,
      formCallout,
      isAfterSend,
      meeting,
      remainingEmails,
      spent,
      toast,
      typed,
      user,
    } = handle.props
    let back = routes.meetings.show.href({ key: meeting.key })
    let invited = meeting.invitees.map(({ email, name }) => ({ email, name }))
    let isFull = invited.length >= MAX_INVITEES
    let instead: InviteCallout | undefined = isFull
      ? { message: tied`${FULL_MESSAGE}`, tone: 'info' }
      : spent === undefined
        ? undefined
        : { message: spent, tone: 'warning' }

    return (
      <Document title="Pozvat další">
        <Layout active="meetings" title="Pozvat další" toast={toast} user={user}>
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={back}>{meeting.title}</ParentLink>
              <PageTitle>Pozvat další</PageTitle>
            </div>

            {instead === undefined ? null : (
              <div
                autofocus={isAfterSend || undefined}
                mix={messageStyle}
                tabIndex={isAfterSend ? -1 : undefined}
              >
                <Callout tone={instead.tone}>{instead.message}</Callout>
              </div>
            )}

            <PeopleBox
              domain={domain}
              listLabel="pozvané"
              note={isFull ? undefined : tied`${roomText(invited.length)}`}
              people={invited}
              title={tied`${invitedCountText(invited.length)}`}
            />

            {instead === undefined ? (
              <>
                {formCallout === undefined ? null : (
                  <div autofocus mix={messageStyle} tabIndex={-1}>
                    <Callout tone={formCallout.tone}>{formCallout.message}</Callout>
                  </div>
                )}
                {/* A whole page loads (`data-rmx-document`), as _Nová schůzka_'s. */}
                <form
                  action={routes.meetings.sendInvite.href({ key: meeting.key })}
                  data-rmx-document
                  method="post"
                  mix={formStyle}
                  noValidate
                >
                  <CsrfField />
                  <RequiredLegend />
                  <InviteePicker
                    choices={choices}
                    directoryHref={routes.meetings.directory.href()}
                    domain={domain}
                    error={error}
                    hasFocus={error !== undefined && formCallout === undefined}
                    meeting={{ invited, kind: 'running', remainingEmails }}
                    typed={typed}
                  />
                  <div mix={sendStyle}>
                    <p mix={noteStyle}>{INVITE_TEXT.note}</p>
                    <div mix={actionsStyle}>
                      <PendingSubmit label="Pozvat" pendingLabel="Odesílá se…" size="md" />
                      <ButtonLink href={back} tone="neutral" variant="ghost">
                        Zpět na schůzku
                      </ButtonLink>
                    </div>
                  </div>
                </form>
              </>
            ) : (
              <ButtonLink href={back} mix={backStyle} variant="outline">
                Zpět na schůzku
              </ButtonLink>
            )}
          </div>
        </Layout>
      </Document>
    )
  }
}
