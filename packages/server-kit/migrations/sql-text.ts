/** SQLite's words that cannot name a table or a column without quotes. */
const RESERVED = new Set(
  `add all alter and as autoincrement between case check collate commit constraint create default
  deferrable delete distinct drop else escape except exists foreign from group having if in index
  insert intersect into is isnull join limit not nothing notnull null on or order primary
  references returning select set table then to transaction union unique update using values when
  where`.split(/\s+/),
)

/** A name as SQL takes it, in quotes only where it needs them. */
export function identifier(name: string): string {
  return /^[a-z_][a-z0-9_]*$/i.test(name) && !RESERVED.has(name.toLowerCase())
    ? name
    : `"${name.replaceAll('"', '""')}"`
}

const LITERAL_COMMENT_QUOTED_OR_SPACE =
  /('(?:[^']|'')*')|--[^\n]*|\/\*[\s\S]*?\*\/|"((?:[^"]|"")*)"|\s+/g

/** SQL without its comments; a `--` inside a text stays. */
export function withoutComments(sql: string): string {
  return sql.replace(LITERAL_COMMENT_QUOTED_OR_SPACE, (match) =>
    /^(--|\/\*)/.test(match) ? ' ' : match,
  )
}

/*
 * SQL without what does not change its meaning. SQLite keeps an object's SQL as it was written, and
 * `ALTER TABLE … RENAME` puts the new name in quotes, so the text alone differs after a rebuild.
 */
function squeezed(sql: string): string {
  return sql.replace(
    LITERAL_COMMENT_QUOTED_OR_SPACE,
    (_, literal: string | undefined, quoted: string | undefined) => literal ?? quoted ?? '',
  )
}

/** Every `CHECK (…)` of a definition, without comments. */
export function checksOf(sql: string): string[] {
  let text = withoutComments(sql).replace(/\s+/g, ' ')
  return [...text.matchAll(/\bCHECK \(|\bCHECK\(/gi)].map(({ index }) => {
    let end = text.indexOf('(', index)
    let depth = 0
    /* A parenthesis inside a text closes nothing. */
    for (let [token] of text.slice(end).matchAll(/'(?:[^']|'')*'|[()]|[^'()]+/g)) {
      end += token.length
      if (token === '(') depth += 1
      if (token === ')') depth -= 1
      if (depth === 0) break
    }
    return text.slice(index, end)
  })
}

/** Whether two definitions say the same, however they are spaced, quoted and commented. */
export function isSameSql(one: string, other: string): boolean {
  return squeezed(one) === squeezed(other)
}
