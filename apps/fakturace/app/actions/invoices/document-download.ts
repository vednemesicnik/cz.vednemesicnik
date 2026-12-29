import { ContentDisposition } from 'remix/headers'

/**
 * The two headers that turn fetched bytes into a file the browser saves.
 *
 * `7k` settles what this route is for: *"Uložený doklad existuje od vystavení —
 * nevytváří se na vyžádání, jen se vydá ke stažení."* So there is nothing to render
 * here and nothing to decide — only how to describe bytes somebody else produced.
 */

/**
 * What the bytes actually are, read off the name the service returned.
 *
 * `FetchedPdf` carries no media type, and the real service and the fake one do not agree on it:
 * `createFakeGasServices` files real HTML named `.html` rather than a file with the
 * wrong bytes inside. Hardcoding `application/pdf` would undo that honesty at the last
 * step, so the extension decides — and an unrecognised one gets the type that promises
 * nothing.
 */
export function contentTypeFor(name: string): string {
  let lowered = name.toLowerCase()

  if (lowered.endsWith('.pdf')) return 'application/pdf'
  if (lowered.endsWith('.html')) return 'text/html; charset=utf-8'
  return 'application/octet-stream'
}

/**
 * The name the file already has on Drive, spelled the way RFC 6266 wants it.
 *
 * Both parameters, because a name from Drive can carry anything a person typed: the
 * plain `filename` is what a recipient predating RFC 8187 reads, `filename*` is what
 * everything since prefers, and the two disagreeing is the documented reason to send
 * both. `ContentDisposition` quotes a value only when it holds `"`, `;` or a space, so
 * the percent-encoded splat goes out bare — which is the one thing RFC 6266 is strict
 * about.
 *
 * The name rides on `inline` too, and not out of symmetry: it names the browser's tab and
 * fills in its own Save button, so leaving it off makes both anonymous.
 */
function dispositionFor(type: 'attachment' | 'inline', name: string): string {
  return new ContentDisposition({
    filename: name,
    filenameSplat: `UTF-8''${encodeURIComponent(name)}`,
    type,
  }).toString()
}

/** `attachment` — the file lands in the downloads folder. The menu's *Stáhnout PDF*. */
export function attachmentDisposition(name: string): string {
  return dispositionFor('attachment', name)
}

/**
 * `inline` — the browser shows the file with its own viewer instead of saving it.
 *
 * The other half of one route. `7k` separates *Náhled* (redrawn from data) from
 * *Stáhnout PDF* (the filed file); `8b` splits the second again, into keeping a copy and
 * looking at one before sending. Same bytes, same path, one header apart.
 */
export function inlineDisposition(name: string): string {
  return dispositionFor('inline', name)
}
