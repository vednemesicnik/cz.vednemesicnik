import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The guest's name, at most this many characters as a person counts them (code points). */
export const MAX_GUEST_NAME = 100

/* The guest's name under its field (`13b`), as the copywriter worded it (thread rkfghral). */
export const GUEST_NAME_MESSAGES = {
  long: tied`Zkraťte jméno na nejvýš ${MAX_GUEST_NAME} znaků.`,
  missing: tied`Napište jméno.`,
}

/** A guest's name as typed with their vote (`13b`): trimmed, NFC, at most `MAX_GUEST_NAME`. */
export function checkGuestName(
  value: FormDataEntryValue | null,
): { ok: true; value: string } | { error: string; ok: false; value: string } {
  let typed = typeof value === 'string' ? value : ''
  let name = typed.normalize('NFC').trim()
  if (name === '') return { error: GUEST_NAME_MESSAGES.missing, ok: false, value: typed }
  if ([...name].length > MAX_GUEST_NAME) {
    return { error: GUEST_NAME_MESSAGES.long, ok: false, value: typed }
  }
  return { ok: true, value: name }
}
