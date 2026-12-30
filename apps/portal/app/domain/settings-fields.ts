/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them: the
 * name and the group of each section, which section Portál knows the members of the association by,
 * the order of the sections, and the administrators. A section is named by its row's ID, since its
 * name can change and is free for another section once it is removed.
 */

/** The field an administrator added or removed is recorded under. */
export const ADMINISTRATOR_FIELD = 'administrator'

/** The field of the mark, whose value is the name of the section that carries it. */
export const KEEPER_SECTION_FIELD = 'keeper-section'

/** The field of the sections' order, whose value `sectionOrderValue()` writes. */
export const SECTION_ORDER_FIELD = 'section-order'

const NAME_SUFFIX = '-name'
const GROUP_SUFFIX = '-group'

/** What a recorded field is about. */
export type RecordedField =
  | { kind: 'administrator' }
  | { kind: 'keeper-section' }
  | { kind: 'section-group'; sectionId: string }
  | { kind: 'section-name'; sectionId: string }
  | { kind: 'section-order' }

/** The field of a section's name, which holds nothing before the section is added and once it is removed. */
export function sectionNameField(sectionId: string): string {
  return `${sectionId}${NAME_SUFFIX}`
}

export function sectionGroupField(sectionId: string): string {
  return `${sectionId}${GROUP_SUFFIX}`
}

/** Reads a recorded field back; `null` for one the app does not write. */
export function recordedField(field: string): RecordedField | null {
  if (field === ADMINISTRATOR_FIELD) return { kind: 'administrator' }
  if (field === KEEPER_SECTION_FIELD) return { kind: 'keeper-section' }
  if (field === SECTION_ORDER_FIELD) return { kind: 'section-order' }
  if (field.endsWith(NAME_SUFFIX)) {
    return { kind: 'section-name', sectionId: field.slice(0, -NAME_SUFFIX.length) }
  }
  if (field.endsWith(GROUP_SUFFIX)) {
    return { kind: 'section-group', sectionId: field.slice(0, -GROUP_SUFFIX.length) }
  }
  return null
}
