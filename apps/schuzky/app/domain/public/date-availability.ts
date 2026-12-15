/*
 * What the two forms that propose dates ask about the invitees' calendars and what they are told
 * (`12a`, `14f`). In `public/`, since the date rows read in the browser what the server answers.
 */

/** What the calendars say of one proposed date. */
export type DateAvailability = {
  /** The addresses of whoever is busy then, the organiser's included. */
  busy: string[]
  /** As the form sent it, so the row it belongs to is found by it. */
  day: string
  /** How many are free. */
  free: number
  /** As the form sent it. */
  time: string
  /** How many it is not known of: guests, calendars not shared and calendars that did not answer. */
  unknown: number
}

/** What either availability endpoint answers. */
export type AvailabilityAnswer = {
  /** Complete dates still ahead, each once; the form's other rows have none. */
  dates: DateAvailability[]
  /** Some calendar did not answer in time, so asking again may say more. */
  isSilent: boolean
}
