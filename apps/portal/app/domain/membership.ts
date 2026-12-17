import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { Section } from '../data/sections.server.ts'

/**
 * What a person's groups open, from the service's answer for each section's group
 * (`security.md` § Who sees what). Fail-closed: only a _member_ opens a section, and a group the
 * service does not know (`unknown-group`) opens nothing, for that section alone.
 */
export type Membership = {
  /** Whether some section's group could not be checked now (`10c`): not "in no group". */
  isUnsettled: boolean
  /**
   * Whether the person is a member of the association: in the group of the section marked to keep
   * the guides and the links (product decisions 8, 20). `false` while no section carries the mark.
   */
  keepsContent: boolean
  /** The sections whose group answered _member_, in their order. */
  sections: Section[]
}

/** The membership read off one answer per section, the answers in the sections' order. */
export function membershipOf(
  sections: readonly Section[],
  answers: readonly MembershipAnswer[],
): Membership {
  let open = sections.filter((_, index) => answers[index]?.status === 'member')
  return {
    isUnsettled: answers.some((answer) => answer.status === 'unavailable'),
    keepsContent: open.some((section) => section.keepsContent),
    sections: open,
  }
}

/**
 * Whether the person may change what belongs to a section, or with `null` what is for everybody
 * and the shared guides (`security.md` § Who may change what): a member of the association, and
 * for a section also in its group.
 */
export function canKeep(membership: Membership, sectionId: string | null): boolean {
  if (!membership.keepsContent) return false
  return sectionId === null || membership.sections.some((section) => section.id === sectionId)
}
