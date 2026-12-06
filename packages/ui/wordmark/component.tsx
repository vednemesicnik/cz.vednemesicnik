import type { Handle } from 'remix/component'
import { css } from 'remix/component'

const PLAIN = [...'Vedne']
const MIRRORED = [...'měsíčník']

/* The design system's `.vdm-wordmark`, `__letters` and `__l` (`ds/components.css`), the
   mirrored letters with `--flip` and `--turned`, read from `data-mirror`. */
const wordmarkStyle = css({
  color: 'var(--text-primary)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  letterSpacing: 0,
  lineHeight: 'var(--headline-line-height)',
  margin: 0,
})

const lettersStyle = css({ display: 'inline-flex' })

const letterStyle = css({
  display: 'inline-block',

  '&[data-mirror]': {
    backfaceVisibility: 'visible',
    transform: 'rotateY(180deg)',
    transition: 'transform var(--transition-slow)',
  },
})

export type WordmarkProps = {
  /** `p` where the name stands as a line of its own, as on the sign-in card. */
  as?: 'p' | 'span'
  /** Font size in pixels. The panel draws it at 14, the sign-in card at 28. */
  size?: number
  /** The panel sets 600; the design system's own default is 700. */
  weight?: number
}

/**
 * The magazine's name with _měsíčník_ mirrored letter by letter, in the text colour.
 *
 * The design system's `Wordmark` with `tone="text"`, in its final, turned state. The
 * animation and the gradient tone belong to the public web; the Remix apps draw the name still.
 * The letters are hidden from a screen reader, which reads the name once from the
 * visually-hidden span instead of letter by letter.
 */
export function Wordmark(handle: Handle<WordmarkProps>) {
  return () => {
    let { as = 'span', size = 14, weight = 600 } = handle.props
    let Tag = as

    /* The size and weight are the caller's numbers, so they stay on the element. */
    return (
      <Tag mix={wordmarkStyle} style={{ fontSize: `${size}px`, fontWeight: weight }}>
        <span class="vdm-sr-only">Vedneměsíčník</span>
        <span aria-hidden="true" mix={lettersStyle}>
          {PLAIN.map((letter) => (
            <span mix={letterStyle}>{letter}</span>
          ))}
          {MIRRORED.map((letter) => (
            <span data-flip="1" data-mirror="1" mix={letterStyle}>
              {letter}
            </span>
          ))}
        </span>
      </Tag>
    )
  }
}
