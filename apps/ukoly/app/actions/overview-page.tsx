import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { LinkList } from '@vednemesicnik/ui/public/link-list/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { retryHref } from '../auth/membership.server.ts'
import type { Membership } from '../domain/membership.ts'
import { calendarDate } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { BoardRow } from '../ui/board-row/component.tsx'
import { Layout } from '../ui/layout/component.tsx'
import { MembershipUnsure } from '../ui/membership-unsure/component.tsx'
import { NoBoard } from '../ui/no-board/component.tsx'
import { Document } from './document.tsx'

export type OverviewPageProps = {
  /** Without the `@`. */
  domain: string
  membership: Membership
  person: SignedInPerson
  toast?: PageToast
}

/**
 * `/`, the overview: the boards of the person's groups, the closed ones last (`10d`). In no
 * group, the sentence of `10b` naming whom to write to; when a group could not be checked, the
 * strip of `10c` over the boards that could, which never says that the person has none.
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { domain, membership, person, toast } = handle.props
    let { boards, isUnsettled } = membership

    return (
      <Document title="Přehled">
        <Layout
          activePath={routes.home.href()}
          boards={boards}
          person={person}
          title="Přehled"
          toast={toast}
        >
          <PageTitle>Přehled</PageTitle>
          {isUnsettled ? (
            <MembershipUnsure about="overview" retryHref={retryHref(getContext().url)} />
          ) : null}
          {boards.length === 0 ? null : (
            <DetailSection>
              <DetailSectionTitle>Nástěnky</DetailSectionTitle>
              <ListBox>
                <LinkList>
                  {boards.map(({ closedAt, key, name }) => (
                    <BoardRow
                      detail={
                        closedAt === null
                          ? undefined
                          : tied`zavřená ${calendarDate(closedAt)} · jen ke čtení`
                      }
                      href={routes.board.href({ key })}
                      name={name}
                    />
                  ))}
                </LinkList>
              </ListBox>
            </DetailSection>
          )}
          {boards.length === 0 && !isUnsettled ? <NoBoard domain={domain} /> : null}
        </Layout>
      </Document>
    )
  }
}
