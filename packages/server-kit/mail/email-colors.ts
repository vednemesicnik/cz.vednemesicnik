/**
 * Every colour an e-mail built from these parts sets, by what it is for. A mail client reads neither a
 * stylesheet nor a custom property, so a token of the design system stands here by its value, and
 * `email-colors.test.ts` holds each to `packages/ui/ds/tokens.json`.
 *
 * Text sets no colour but a quote's, so a client in dark mode has nothing to repaint. A filled area
 * sets its text's colour together with its ground, on the same element: the pair stays readable
 * whether the client keeps it or turns it.
 */
export const EMAIL_COLORS = {
  buttonGround: '#7c3aed',
  buttonText: '#ffffff',
  cardGround: '#f0f4f8',
  cardLine: '#6b7280',
  cardText: '#121418',
  /** The outline button's border, the line between items and the rule beside a quote. */
  line: '#cad5e2',
  /** Somebody's message quoted under an answer, as a mail client greys one. */
  quoteText: '#4b5563',
} as const
