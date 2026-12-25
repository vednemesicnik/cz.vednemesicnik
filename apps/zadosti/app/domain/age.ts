const AGE_OF_MAJORITY = 18

/**
 * Whether somebody is under 18 on a day: the statutes ask for a guardian's signature from an
 * applicant who is on the day the application is sent. They come of age on their birthday; whoever
 * was born on 29 February, on 1 March of a common year.
 *
 * @param birthDate `2009-05-14`, as it is stored.
 * @param today The day on the association's clock.
 */
export function isMinorOn(birthDate: string, today: Temporal.PlainDate): boolean {
  let year = String(today.year - AGE_OF_MAJORITY).padStart(4, '0')
  /* As text, since 29 February of a common year is a day `Temporal` would move. */
  return birthDate > `${year}${today.toString().slice(4)}`
}
