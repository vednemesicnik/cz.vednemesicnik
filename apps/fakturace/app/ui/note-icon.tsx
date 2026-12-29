import type { Handle } from 'remix/component'

/**
 * The mark that says a document carries an internal note.
 *
 * One shape in two places, because the design says so (`7l` for the row under the detail's
 * head, `3a` and `3d` for the invoice table): the reader has to recognise the second from the
 * first, and two hand-copied path sets would drift the moment either was touched.
 *
 * It carries no colour and no spacing — `currentColor` and the surrounding rule decide both,
 * which is what lets the same file be a quiet grey mark in a table cell and a slightly larger
 * one beside a sentence.
 *
 * **`label` decides whether this is content or decoration.** In the table the icon is the only
 * thing saying the note exists, so it is announced; beside the row's own words it would be the
 * same fact twice, so it is hidden. There is no default: a caller has to have thought about it.
 */
export function NoteIcon(handle: Handle<{ label: string | null; size: number }>) {
  return () => {
    let { label, size } = handle.props

    return (
      <svg
        aria-hidden={label === null ? 'true' : undefined}
        aria-label={label ?? undefined}
        height={size}
        role={label === null ? undefined : 'img'}
        viewBox="0 0 16 16"
        width={size}
      >
        <path
          d="M3.4 2.4h9.2v7.8l-3.3 3.4H3.4z"
          fill="none"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="1.3"
        />
        <path
          d="M12.4 10.2H9.3v3.4"
          fill="none"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="1.3"
        />
        <path
          d="M5.8 5.6h4.4M5.8 7.8h2.8"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="1.3"
        />
      </svg>
    )
  }
}
