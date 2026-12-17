import { Session } from 'remix/session'

import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { revisedAnnouncement } from '../../domain/final-version-replacement.ts'
import {
  MISSING_ADDRESS_ARTICLES_TEXT,
  missingAddressTitle,
  TO_SETTINGS_LABEL,
} from '../../domain/handover.ts'
import type { Issue } from '../../domain/issue.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { keepToasts, Toasts } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { FinalVersionDialogProps } from '../../ui/final-version-dialog/component.tsx'
import { CHECK_RELOAD_COOKIE, TOAST_CLOSED_COOKIE } from '../../ui/public/detail-checks.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import type { ArticleFixView } from './article-fix-dialogs.tsx'
import { linkAndArticles } from './article-rows.ts'
import { artworksOf } from './artworks-view.ts'
import { filterOf } from './detail-href.ts'
import { takeGroupChanged, takeLinkChanged, takeSettled } from './detail-marks.ts'
import {
  type ArticleRowView,
  DetailPage,
  type DiscardView,
  type DocCheckView,
  type MissingAddressView,
} from './detail-page.tsx'
import { loadInCookie, takeCheckReload } from './detail-reload.ts'
import type { GroupFixView, NewGroupDialogView } from './group-fix-dialogs.tsx'
import { groupsOf } from './groups-view.ts'
import type { IssueStepDialogView } from './issue-parts.tsx'
import { issueMissingView } from './missing-folders-view.ts'
import { articlesOf } from './page-context.ts'
import { printOf } from './print-section.ts'
import { driveView, type PageContext, takeIssueFixed } from './render.tsx'

export async function renderDetail(
  context: PageContext & { auth: { identity: Person } },
  issue: Issue,
  options: {
    discarding?: DiscardView
    fixing?: ArticleFixView
    groupFixing?: GroupFixView
    isFolderGone?: boolean
    /** `02d` over the detail, with the key of the link it shows. */
    renewing?: { shownKey: string }
    /**
     * The detail itself, which asks Drive about approved texts (`12q`) and the folders on record
     * as missing (`12j`) once it stands.
     */
    isShown?: boolean
    newGroup?: NewGroupDialogView
    replacing?: FinalVersionDialogProps
    status?: number
    step?: IssueStepDialogView
  } = {},
): Promise<Response> {
  let session = context.get(Session) as Session | undefined
  let fixed = takeIssueFixed(context)
  /* The reload a check started asks nothing again, and draws again the toasts of the load that
     asked: the flash was used up by that load, and the same toast drawn where it stands neither
     fades in again nor is announced twice. */
  let named = loadInCookie(context.request, CHECK_RELOAD_COOKIE)
  let closed = loadInCookie(context.request, TOAST_CLOSED_COOKIE)
  let reload = takeCheckReload(named, closed, session, issue.name)
  let load = options.isShown === true && reload === null ? newKey() : null
  let arrival =
    load === null
      ? null
      : { href: routes.issues.checkMarkedFolders.href({ name: issue.name }), load }
  let toasts = reload?.toasts ?? (context.get(Toasts) as readonly ToastMessage[])
  if (load !== null) keepToasts(session, load, toasts)
  let { articles, link } = await linkAndArticles(
    context,
    issue,
    takeLinkChanged(session, issue.name),
    takeSettled(session),
    new Set(reload?.revised ?? []),
    arrival,
  )
  let response = await context.render(
    <DetailPage
      articles={articles}
      missingAddress={await missingAddressOf(context, articles)}
      artworks={await artworksOf(context, issue, filterOf(context))}
      discarding={options.discarding}
      docCheck={await docCheckOf(context, issue, articles, load)}
      fixing={options.fixing}
      driveAccount={await driveView(context)}
      groupFixing={options.groupFixing}
      groups={await groupsOf(
        context,
        issue,
        {
          id: takeGroupChanged(session),
          isHeadingFocused: fixed?.focus === 'groups' && fixed.issueId === issue.id,
        },
        arrival,
      )}
      isFolderGone={options.isFolderGone}
      renewing={options.renewing}
      isTitleFocused={fixed?.focus === 'title' && fixed.issueId === issue.id}
      isArticlesFocused={fixed?.focus === 'articles' && fixed.issueId === issue.id}
      issue={issue}
      issueMissing={issueMissingView(issue, arrival)}
      link={link}
      newGroup={options.newGroup}
      person={context.auth.identity}
      print={await printOf(context, issue)}
      replacing={options.replacing}
      step={options.step}
      toasts={toasts}
    />,
    options.status === undefined ? undefined : { status: options.status },
  )
  /* The answer clears the cookies, so a load after it is an ordinary one even when the page never
     got to clear them; that the record is read once is what makes the reload count once. */
  for (let [cookie, value] of [
    [CHECK_RELOAD_COOKIE, named],
    [TOAST_CLOSED_COOKIE, closed],
  ] as const) {
    if (value !== null) {
      response.headers.append('Set-Cookie', `${cookie}=; Path=/issues; Max-Age=0; SameSite=Strict`)
    }
  }
  return response
}

/**
 * The detail's own revision check (`12q`) on an open issue: the sentence for a screen reader on
 * the load that shows what it found, and the check itself on a load that asks (`load`), never
 * with no approved text. A dialog's page and a check's own reload ask nothing.
 */
async function docCheckOf(
  context: PageContext,
  issue: Issue,
  rows: readonly ArticleRowView[],
  load: string | null,
): Promise<DocCheckView | null> {
  if (issue.closedAt !== null) return null
  let revised = rows.filter((row) => row.isChanged).length
  let hasTargets =
    load !== null && (await articlesOf(context).articles.listDocCheckTargets(issue.id)).length > 0
  return {
    announcement: revised === 0 ? null : revisedAnnouncement(revised),
    check:
      load === null || !hasTargets
        ? null
        : { href: routes.issues.checkDocRevisions.href({ name: issue.name }), load },
  }
}

/**
 * The warning over _Články_ while the proofreaders have no address and something here waits for
 * them (`12l`): before the first handover it would warn of nothing.
 */
async function missingAddressOf(
  context: PageContext & { auth: { identity: Person } },
  rows: readonly ArticleRowView[],
): Promise<MissingAddressView | undefined> {
  if (!rows.some((row) => row.cancelHandoverAction !== null)) return undefined
  if ((await articlesOf(context).proofreaders.find()) !== null) return undefined
  let isAdmin = context.auth.identity.isAdmin
  return {
    action: isAdmin
      ? { href: `${routes.settings.index.href()}#proofreading`, label: TO_SETTINGS_LABEL }
      : undefined,
    text: MISSING_ADDRESS_ARTICLES_TEXT,
    title: missingAddressTitle(isAdmin),
  }
}
