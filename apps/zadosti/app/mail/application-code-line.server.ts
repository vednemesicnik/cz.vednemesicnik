import { escapeHtml, LABEL_STYLE, paragraph } from './html.server.ts'

/* Spaced less than the code that is typed over by hand: this one is only quoted. */
const APPLICATION_CODE_STYLE =
  "margin:0 0 16px;font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;font-size:22px;font-weight:700;letter-spacing:0.04em"

/** The code an application for membership is named by, under its label. */
export function applicationCodeLine(applicationCode: string): string {
  return `${paragraph('Kód přihlášky:', LABEL_STYLE)}<p style="${APPLICATION_CODE_STYLE}">${escapeHtml(applicationCode)}</p>`
}
