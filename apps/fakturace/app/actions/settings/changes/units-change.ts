/** At most this many units stand on each side of the sentence. */
const SHOWN_UNITS = 3

/** _kurz, strana_, or _kurz, strana, sloupek a 2 další_. */
function listed(units: readonly string[]): string {
  let rest = units.length - SHOWN_UNITS
  if (rest <= 0) return units.join(', ')
  return `${units.slice(0, SHOWN_UNITS).join(', ')} a\u00a0${rest} ${rest < 5 ? 'další' : 'dalších'}`
}

/** What a changed list of units gained and lost: _Přidáno: kurz, strana; odebráno: balení_. */
export function unitsChange(former: readonly string[], current: readonly string[]): string {
  let added = current.filter((unit) => !former.includes(unit))
  let removed = former.filter((unit) => !current.includes(unit))
  if (added.length === 0 && removed.length === 0) return 'Změněny měrné jednotky'
  if (added.length === 0) return `Odebráno: ${listed(removed)}`
  if (removed.length === 0) return `Přidáno: ${listed(added)}`
  return `Přidáno: ${listed(added)}; odebráno: ${listed(removed)}`
}
