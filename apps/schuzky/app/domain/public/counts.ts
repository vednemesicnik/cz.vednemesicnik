/* Counted nouns in Czech, in `public/` since the invitee picker counts in the browser. */

/** The Czech form of a noun after a count: one, two to four, five and more. */
export function counted(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one
  if (count >= 2 && count <= 4) return few
  return many
}

/** `1 e-mail`, `2 e-maily`, `5 e-mailů`. */
export function emailsText(count: number): string {
  return `${count} ${counted(count, 'e-mail', 'e-maily', 'e-mailů')}`
}

/** `1 e-mailu`, `2 e-mailů`: a count of e-mails after _u_. */
export function emailsGenitive(count: number): string {
  return `${count} ${count === 1 ? 'e-mailu' : 'e-mailů'}`
}

/** `1 pozvánku`, `3 pozvánky`, `14 pozvánek`: a count of invitations as an object. */
export function invitationsText(count: number): string {
  return `${count} ${counted(count, 'pozvánku', 'pozvánky', 'pozvánek')}`
}

/** `1 pozvánky`, `2 pozvánek`: a count of invitations after _u_. */
export function invitationsGenitive(count: number): string {
  return `${count} ${count === 1 ? 'pozvánky' : 'pozvánek'}`
}

/** `jednomu člověku`, `4 lidem`: whom an e-mail goes to. */
export function peopleDative(count: number): string {
  return count === 1 ? 'jednomu člověku' : `${count} lidem`
}
