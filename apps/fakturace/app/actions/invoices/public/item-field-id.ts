import type { ItemErrorField } from '../../../domain/public/invoice-items.ts'

/** Where a field points with `aria-describedby`, and what the subrow's sentence answers to. */
export function errorId(key: string, field: ItemErrorField): string {
  return `${key}-${field}-error`
}

/**
 * What a bullet in the block above the form jumps to — the cell itself, not its sentence.
 *
 * Exported because the page above builds the same links: a bullet that guessed at this
 * spelling would be a promise to show the reader something and then not keep it.
 */
export function itemFieldId(key: string, field: ItemErrorField): string {
  return `${key}-${field}`
}
