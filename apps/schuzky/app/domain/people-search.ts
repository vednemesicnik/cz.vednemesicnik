/** Folds diacritics and case, so `redl` finds _Redl_ and `kral` finds _Králová_. */
export function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

type Named = { email: string; name: string | null }

const CZECH = new Intl.Collator('cs')

/**
 * Who of `people` a typed query finds: everybody whose name or address has each of its words,
 * without regard to diacritics and case. The domain, which everybody shares, counts only for a word
 * with an `@` in it. Those with every word at the start of a name's or an
 * address's part come first, and people who match alike stand in Czech order.
 */
export function matching<T extends Named>(people: readonly T[], query: string): T[] {
  let words = folded(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []

  let found: { person: T; startsParts: boolean }[] = []
  for (let person of people) {
    let email = folded(person.email)
    let text = `${folded(person.name ?? '')} ${email.slice(0, email.indexOf('@'))}`
    let has = (word: string) => (word.includes('@') ? email : text).includes(word)
    if (!words.every(has)) continue
    let parts = [email, ...text.split(/[\s._-]+/)]
    found.push({
      person,
      startsParts: words.every((word) => parts.some((part) => part.startsWith(word))),
    })
  }
  return found
    .sort(
      (left, right) =>
        Number(right.startsParts) - Number(left.startsParts) ||
        CZECH.compare(
          left.person.name ?? left.person.email,
          right.person.name ?? right.person.email,
        ),
    )
    .map(({ person }) => person)
}
