/** `všem 9 pozvaným včetně 3 hostů`: whom Google writes to about an event (`14c`, `14q`). */
export function eventGuestsText({ guests, invited }: { guests: number; invited: number }): string {
  let all = `všem ${invited} pozvaným`
  if (guests === 0) return all
  return `${all} včetně ${guests} ${guests === 1 ? 'hosta' : 'hostů'}`
}
