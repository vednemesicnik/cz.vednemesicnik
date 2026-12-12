import type { DetailTexts } from '../../domain/detail-texts.ts'

/** Texts that were not saved, each by its field's label, in the form's order (`14n`). */
export function labelledTexts({
  description,
  place,
  title,
}: DetailTexts): { label: string; text: string }[] {
  return [
    { label: 'Název', text: title },
    { label: 'Popis', text: description },
    { label: 'Místo', text: place },
  ].flatMap(({ label, text }) => (text === undefined || text === '' ? [] : [{ label, text }]))
}
