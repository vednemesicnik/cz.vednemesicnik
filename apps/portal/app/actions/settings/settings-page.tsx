import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { AccessAddForm } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AdministratorRow } from '@vednemesicnik/ui/public/administrator-row/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { OrderingItems } from '@vednemesicnik/ui/ordering-items/component.tsx'
import {
  ORDER_DONE_LABEL,
  ORDER_LABEL,
  orderingTitle,
} from '@vednemesicnik/ui/public/order-words.ts'
import { isMovedItemGone, type OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import type { Section } from '../../data/sections.server.ts'
import { calendarDate } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { ORDER_SECTIONS_QUERY, routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { RemovalDialog, type RemovalQuestion } from './removal-dialog.tsx'
import { SectionDialog, type SectionQuestion } from './section-dialog.tsx'
import { EveryoneRow, SectionRow } from './section-row.tsx'
import {
  ADMINISTRATORS_LEAD,
  EVERYONE_NOT_ORDERED,
  NO_KEEPER_TEXT,
  NO_KEEPER_TITLE,
  SECTIONS_TITLE,
  sectionsLead,
} from './section-words.ts'

/** What the add form of the administrators was sent with, when the server refused it. */
export type AdminForm = { error: string; value: string }

export type SettingsPageProps = {
  adminForm?: AdminForm
  administrators: readonly Administrator[]
  /** Without the `@`. */
  domain: string
  /** Whether the address asks to order the sections, a mode of two sections at least (`20a`). */
  isOrderAsked: boolean
  /** The move that brought the page here, for this one load. */
  move: OrderMove | null
  person: SignedInPerson
  question?: RemovalQuestion
  sectionQuestion?: SectionQuestion
  sections: readonly Section[]
  toast?: PageToast
  /** How many links each section holds that are not removed, `null` for _Pro všechny_. */
  linkCounts: ReadonlyMap<string | null, number>
  /** The ids of the sections whose group the membership service no longer knows (`20d`). */
  unknownGroups: ReadonlySet<string>
}

/* The page column and the parts of Nastavení, as Schůzky's: a form, so the design system's form
   measure at the page's left edge. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* The head's buttons side by side, as on Odkazy. */
const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

/* The hairline between the parts, as the design system's detail column draws it. */
const partStyle = css({ borderTop: '1px solid var(--border)', paddingTop: '24px' })

/**
 * Nastavení (`20a`–`20d`): the sections with their groups and _Pro všechny_, then the
 * administrators with their add form; while no section carries the mark, the warning of `20c` over
 * them. In the sections' order mode each section is moved by a button or a drag, without its buttons
 * and notes, and a sentence stands in place of _Pro všechny_, which no order moves. A section's
 * dialog or a removal's question stands over the page at its own address (`20b`). Only an
 * administrator reaches it.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      adminForm,
      administrators,
      domain,
      isOrderAsked,
      move,
      person,
      question,
      sectionQuestion,
      linkCounts,
      sections,
      toast,
      unknownGroups,
    } = handle.props
    let keeper = sections.find((section) => section.keepsContent)
    let keeperName = keeper?.name ?? null
    let isLast = administrators.length <= 1
    let isOrdering = isOrderAsked && sections.length > 1
    let hasMove = isOrderAsked && move !== null
    let isMovedGone = isOrderAsked && isMovedItemGone(move, sections)

    return (
      <Document title="Nastavení">
        <Layout
          active="settings"
          isInert={question !== undefined || sectionQuestion !== undefined}
          pageHref={adminForm === undefined ? undefined : routes.settings.index.href()}
          person={person}
          title="Nastavení"
          toast={toast}
        >
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <PageTitle>Nastavení</PageTitle>
            </div>

            {keeper === undefined ? (
              <Callout tone="warning">
                <CalloutTitle>{NO_KEEPER_TITLE}</CalloutTitle>
                {NO_KEEPER_TEXT}
              </Callout>
            ) : null}

            <DetailSection mix={partStyle} titleId="sections-title">
              <DetailSectionHead>
                <DetailSectionTitle isFocused={hasMove && !isOrdering}>
                  {isOrdering ? orderingTitle(SECTIONS_TITLE) : SECTIONS_TITLE}
                </DetailSectionTitle>
                <DetailSectionActions>
                  {isOrdering ? (
                    <ButtonLink
                      autofocus={isMovedGone ? true : undefined}
                      href={`${routes.settings.index.href()}#sections-title`}
                      size="sm"
                      variant="outline"
                    >
                      {ORDER_DONE_LABEL}
                    </ButtonLink>
                  ) : (
                    <span mix={actionsStyle}>
                      {sections.length > 1 ? (
                        <ButtonLink
                          href={`${routes.settings.index.href()}${ORDER_SECTIONS_QUERY}#sections-title`}
                          size="sm"
                          variant="ghost"
                        >
                          {ORDER_LABEL}
                        </ButtonLink>
                      ) : null}
                      <ButtonLink
                        data-rmx-document
                        href={routes.settings.sections.add.href()}
                        size="sm"
                        variant="outline"
                      >
                        Přidat sekci
                      </ButtonLink>
                    </span>
                  )}
                </DetailSectionActions>
              </DetailSectionHead>
              <AccessLead>{sectionsLead(keeperName)}</AccessLead>
              {isOrdering ? (
                <>
                  <OrderingItems
                    id="sections-order"
                    items={sections.map(({ groupEmail, id, name }) => ({
                      action: routes.settings.sections.move.href({ id }),
                      anchor: `section-${id}`,
                      detail: <EmailAddress email={groupEmail} />,
                      id,
                      name,
                    }))}
                    label={SECTIONS_TITLE}
                    move={move}
                  />
                  <AccessLead>{EVERYONE_NOT_ORDERED}</AccessLead>
                </>
              ) : (
                <AccessList>
                  {sections.map((section) => (
                    <SectionRow
                      isUnknownGroup={unknownGroups.has(section.id)}
                      links={linkCounts.get(section.id) ?? 0}
                      section={section}
                    />
                  ))}
                  <EveryoneRow links={linkCounts.get(null) ?? 0} />
                </AccessList>
              )}
            </DetailSection>

            <DetailSection mix={partStyle} titleId="admins-title">
              <DetailSectionTitle>Správci</DetailSectionTitle>
              <AccessLead>{ADMINISTRATORS_LEAD}</AccessLead>
              <AccessList>
                {administrators.map((administrator) => (
                  <AdministratorRow
                    addedBy={administrator.addedByName ?? administrator.addedBy}
                    addedOn={calendarDate(administrator.addedAt)}
                    displayName={administrator.displayName}
                    email={administrator.email}
                    isSelf={administrator.email === person.email}
                    removeHref={
                      isLast || administrator.email === person.email
                        ? undefined
                        : routes.settings.admins.askRemove.href({ id: administrator.id })
                    }
                  />
                ))}
              </AccessList>
              <AccessAddForm
                accountHint={tied`Jen adresa @${domain}. Přidaný účet bude správcem.`}
                action={routes.settings.admins.add.href()}
                domain={domain}
                error={adminForm?.error}
                isAccountOnly
                value={adminForm?.value}
              />
            </DetailSection>
          </div>
        </Layout>
        {question === undefined ? null : <RemovalDialog question={question} />}
        {sectionQuestion === undefined ? null : (
          <SectionDialog domain={domain} question={sectionQuestion} />
        )}
      </Document>
    )
  }
}
