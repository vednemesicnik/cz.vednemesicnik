import type { PreferenceOption } from './preference-island.tsx'

/*
 * Beside the island rather than inside it: `remix/component-hmr` compares every non-component export
 * by identity across a swap, so a function standing next to the component is what stops that
 * component being swapped in place.
 */

/**
 * What to say when a choice did not stick.
 *
 * `9g` fixes the shape as **what failed — what holds now**, and the second half is not
 * politeness: clicks collapse while a request is in flight, so the position the switch
 * fell back to may be two clicks old. A sentence that named only the failure would leave
 * somebody reading a position they never chose.
 *
 * The value is quoted from the button, word for word — *"Ano"* included, where it reads
 * awkwardly. The sentence is a pointer, not prose: the same word has to be findable two
 * centimetres above it. And the preference is named even though its label is right there,
 * because `role="alert"` is read without its surroundings. `subject` is that name in the
 * accusative the sentence needs — *Vzhled*, *QR platbu* — because Czech will not let the
 * label above the switch be reused as it stands.
 *
 * A switch whose label is the start of a sentence has no noun to lend, and the substitute
 * would be a word from inside the app rather than off the screen. That one is impersonal
 * and names **where** the value holds instead: *"Nepodařilo se uložit — na dokladu zůstává
 * Vystavil."* Both halves stay, because the second is what the specimen above it was
 * drawing.
 */
export function couldNotSave(
  sentence: { holds?: string; subject?: string },
  options: readonly PreferenceOption[],
  value: string,
): string {
  let label = options.find((option) => option.value === value)?.label
  let failed =
    sentence.subject === undefined
      ? 'Nepodařilo se uložit'
      : `${sentence.subject} se nepodařilo uložit`

  /* No half is better than an empty one. Unreachable today — the caller only ever passes a
     value the server confirmed, and the server only ever confirms one it was offered. */
  if (label === undefined) return `${failed}.`

  return `${failed} — ${sentence.holds === undefined ? '' : `${sentence.holds} `}zůstává ${label}.`
}
