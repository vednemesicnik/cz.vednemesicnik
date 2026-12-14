/**
 * A text from outside (an error's message, what Google answered) as one bounded line for the log:
 * every character that would break the line becomes a space, and the length is capped. The caller
 * keeps tokens and secrets out of it.
 */
export function logLine(text: string): string {
  return [...text]
    .map((char) => {
      let code = char.codePointAt(0) ?? 0
      let isBreaking = code < 0x20 || (code >= 0x7f && code <= 0x9f)
      return isBreaking || code === 0x2028 || code === 0x2029 ? ' ' : char
    })
    .join('')
    .slice(0, 200)
}
