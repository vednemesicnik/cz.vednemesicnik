import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Guide, GuideEvent } from '../../data/guides.server.ts'
import { calendarDate } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { GuideBody } from '../../ui/guide-body/component.tsx'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { eventTime } from './event-time.ts'
import {
  BACK_LABEL,
  DELETE_ITEM_LABEL,
  DELETE_LABEL,
  DELETE_SHARED_TEXT,
  DELETE_TEXT,
  deleteTitle,
  EDIT_LABEL,
  EVENT_LABELS,
  GUIDES_TITLE,
  guideMeta,
  HISTORY_KEPT,
  historySummary,
  MORE_ACTIONS_LABEL,
  SHARED_NOTE,
  whoOf,
} from './guide-words.ts'

export type GuidePageProps = {
  /** Whether the person may change and delete it, who then sees _Upravit_ and _⋯_. */
  canWrite: boolean
  guide: Guide
  history: readonly GuideEvent[]
  /** The delete's question stands over the page at its own address (`13d`). */
  isDeleting?: boolean
  person: SignedInPerson
  /** The section's name, `null` for a shared guide. */
  sectionName: string | null
  /** The shared guide's address as shown and as copied; `null` for a section's guide. */
  sharedAddress: { shown: string; value: string } | null
  toast?: PageToast
}

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* The title and its buttons on one row; the buttons go under the title once it has less than
   320 px beside them (`12d`). The title is never shortened. */
const headStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px 16px',
  justifyContent: 'space-between',
})

const titleStyle = css({ flex: '1 1 320px', minWidth: 0 })

const actionsStyle = css({ alignItems: 'center', display: 'flex', flex: 'none', gap: '8px' })

const metaStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: '-12px 0 0',
})

const sharedStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '6px',
  lineHeight: 1.5,
  maxWidth: '680px',
})

const sharedNoteStyle = css({ color: 'var(--text-secondary)', margin: 0 })

const historyStyle = css({
  borderTop: '1px solid var(--border)',
  maxWidth: '680px',
  paddingTop: '16px',

  '& > summary': {
    color: 'var(--text-primary)',
    cursor: 'pointer',
    fontSize: 'var(--font-size-md)',
    fontWeight: 'var(--font-weight-semibold)',
    minHeight: '44px',
  },
})

const historyNoteStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-sm)',
  margin: '8px 0 0',
})

/** The question of a delete (`13d`), over the guide's page; focus starts on _Zpět_. */
function DeleteDialog(handle: Handle<{ guide: Guide }>) {
  return () => {
    let { guide } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{deleteTitle(guide.title)}</DialogTitle>
        <DialogBody>
          <DialogText>{DELETE_TEXT}</DialogText>
          {guide.sectionId === null ? <DialogText>{DELETE_SHARED_TEXT}</DialogText> : null}
        </DialogBody>
        <DialogActionsForm action={routes.guides.remove.href({ key: guide.key })}>
          <DialogCancel autofocus href={routes.guides.show.href({ key: guide.key })}>
            {BACK_LABEL}
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            {DELETE_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/**
 * A guide to read (`12b`, `12c`): its title with the actions of whoever may change it, who changed
 * it last and for whom it is, a shared guide's address to copy, the text in the measure of
 * `Prose`, and its history closed at the end.
 */
export function GuidePage(handle: Handle<GuidePageProps>) {
  return () => {
    let { canWrite, guide, history, isDeleting, person, sectionName, sharedAddress, toast } =
      handle.props
    let key = guide.key

    return (
      <Document title={guide.title}>
        <Layout
          active="guides"
          isInert={isDeleting === true}
          person={person}
          title={guide.title}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={routes.guides.index.href()}>{GUIDES_TITLE}</ParentLink>
            <div mix={headStyle}>
              <PageTitle mix={titleStyle}>{guide.title}</PageTitle>
              {canWrite ? (
                <div mix={actionsStyle}>
                  <ButtonLink href={routes.guides.edit.href({ key })} size="sm" variant="outline">
                    {EDIT_LABEL}
                  </ButtonLink>
                  <ActionMenu
                    items={[
                      {
                        href: routes.guides.askDelete.href({ key }),
                        isDocument: true,
                        isSameTab: true,
                        label: DELETE_ITEM_LABEL,
                        tone: 'danger',
                      },
                    ]}
                    label={MORE_ACTIONS_LABEL}
                  />
                </div>
              ) : null}
            </div>
            <p mix={metaStyle}>
              {guideMeta(calendarDate(guide.updatedAt), whoOf(guide.updatedBy), sectionName)}
            </p>
            {sharedAddress === null ? null : (
              <div mix={sharedStyle}>
                <p mix={sharedNoteStyle}>{SHARED_NOTE}</p>
                <CopyButton isCode shown={sharedAddress.shown} value={sharedAddress.value} />
              </div>
            )}
            <GuideBody body={guide.body} />
            <details mix={historyStyle}>
              <summary>{historySummary(history.length)}</summary>
              <History>
                {history.map((event) => (
                  <HistoryItem time={eventTime(event.at)} who={whoOf(event.actor)}>
                    {EVENT_LABELS[event.kind]}
                  </HistoryItem>
                ))}
              </History>
              <p mix={historyNoteStyle}>{HISTORY_KEPT}</p>
            </details>
          </div>
        </Layout>
        {isDeleting === true ? <DeleteDialog guide={guide} /> : null}
      </Document>
    )
  }
}
