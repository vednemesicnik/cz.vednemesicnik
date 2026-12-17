import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Guide, GuideStore } from '../../data/guides.server.ts'
import type { Membership } from '../../domain/membership.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import type { PageContext } from '../settings/change-steps.ts'
import { canRead, canWrite, SHARED_KEY, sharedPath, visibilityKey } from './guide-access.ts'
import {
  GuideFormPage,
  type GuideFormPageProps,
  type VisibilityOption,
} from './guide-form-page.tsx'
import { GuidePage } from './guide-page.tsx'
import {
  SHARED_OPTION_NAME,
  sectionOptionDetail,
  sectionOptionName,
  sharedOptionDetail,
} from './guide-words.ts'
import { MissingGuidePage } from './missing-guide-page.tsx'

/** What every action of `/guides` is handed. */
export type GuideDependencies = {
  guides: GuideStore
  /** The app's origin, `https://portal.vednemesicnik.cz`, which a shared guide's address starts with. */
  origin: string
}

/** The choices of _Kdo ho uvidí_ the person may make: their writable sections, then shared. */
export function visibilityOptions(membership: Membership, key: string): VisibilityOption[] {
  let options: VisibilityOption[] = membership.sections
    .filter((section) => canWrite(membership, section.id))
    .map((section) => ({
      detail: sectionOptionDetail(section.groupEmail),
      key: visibilityKey(section.id),
      name: sectionOptionName(section.name),
    }))
  if (canWrite(membership, null)) {
    options.push({
      detail: sharedOptionDetail(sharedPath(key === '' ? '…' : key)),
      key: SHARED_KEY,
      name: SHARED_OPTION_NAME,
    })
  }
  return options
}

/**
 * Where a new guide starts (`13b`): the section whose members keep content, the narrowest choice
 * for who writes it, so publishing is a step taken on purpose.
 */
export function initialVisibility(membership: Membership): string {
  let keeper = membership.sections.find((section) => section.keepsContent)
  return keeper === undefined ? SHARED_KEY : visibilityKey(keeper.id)
}

/** The host a URL's origin names, as the page shows an address: without its scheme. */
export function hostOf(origin: string): string {
  return new URL(origin).host
}

/** `12e`, answered with 404 for a guide that is missing or that the person may not read. */
export function renderMissing(context: PageContext, person: SignedInPerson): Promise<Response> {
  return Promise.resolve(context.render(<MissingGuidePage person={person} />, { status: 404 }))
}

/** A guide's page (`12b`, `12c`), with the delete's question over it (`13d`). */
export async function renderGuide(
  context: PageContext,
  { guides, origin }: GuideDependencies,
  person: SignedInPerson,
  membership: Membership,
  guide: Guide,
  isDeleting = false,
): Promise<Response> {
  let section = membership.sections.find(({ id }) => id === guide.sectionId)
  let path = sharedPath(guide.key)
  return context.render(
    <GuidePage
      canWrite={canWrite(membership, guide.sectionId)}
      guide={guide}
      history={await guides.history(guide.id)}
      isDeleting={isDeleting}
      person={person}
      sectionName={section?.name ?? null}
      sharedAddress={
        guide.sectionId === null
          ? { shown: `${hostOf(origin)}${path}`, value: `${origin}${path}` }
          : null
      }
      toast={takeToast(context)}
    />,
  )
}

/** The form of a guide (`13a`–`13c`, `13e`), with the choices the person may make. */
export function renderGuideForm(
  context: PageContext,
  { origin }: GuideDependencies,
  membership: Membership,
  props: Omit<GuideFormPageProps, 'host' | 'options'>,
  init?: ResponseInit,
): Response | Promise<Response> {
  let key = props.guide?.key ?? props.values.key
  return context.render(
    <GuideFormPage {...props} host={hostOf(origin)} options={visibilityOptions(membership, key)} />,
    init,
  )
}

/** The guide under `key` if the person may read it, else `null`, as if it did not exist. */
export async function readableGuide(
  guides: GuideStore,
  membership: Membership,
  key: string | undefined,
): Promise<Guide | null> {
  if (key === undefined) return null
  let guide = await guides.find(key)
  return canRead(membership, guide) ? guide : null
}
