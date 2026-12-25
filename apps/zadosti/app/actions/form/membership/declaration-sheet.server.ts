import {
  ASSOCIATION_ID,
  ASSOCIATION_NAME,
} from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { html } from 'remix/html-template'

import type { MembershipFormValues } from '../../../domain/membership-form.ts'

/*
 * The design system's document tokens (`--doc-*`) as values: the sheet stands alone, with no
 * stylesheet to wait for, so it prints whole the moment it is loaded.
 */
const STYLE = `
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:#fff}
.sheet{display:flex;flex-direction:column;width:210mm;height:296.9mm;margin:0 auto;padding:15mm 40pt;overflow:hidden;background:#fff;color:#1a1d24;font:400 11pt/1.5 Arial,Helvetica,sans-serif}
h1{margin:0;padding-bottom:9pt;border-bottom:1.5pt solid #1a1d24;font-size:21pt;font-weight:700;line-height:1.1;letter-spacing:-.4pt}
h2{margin:0;font-size:11pt;font-weight:700;line-height:1.35}
dl{display:grid;grid-template-columns:38mm minmax(0,1fr);row-gap:2mm;align-items:baseline;margin:8mm 0 0}
dd{margin:0;overflow-wrap:anywhere}
dt,.line,footer{color:#4b5563;font-size:9pt;line-height:1.35}
.statement{margin:8mm 0 0;text-wrap:pretty}
.signatures{display:flex;flex-direction:column;gap:10mm;margin-top:auto;padding-top:8mm}
.signature{display:grid;grid-template-columns:1fr 1fr;gap:12mm;padding-top:15mm}
.line{padding-top:1.5mm;border-top:.75pt solid #1a1d24}
footer{margin-top:10mm;padding-top:9pt;border-top:.75pt solid #e2ebf3}
@page{size:A4;margin:0}
`

/*
 * Kept by nobody, changed by nobody on the way (`no-transform`), and framed by the app alone,
 * whose signature page prints it. It runs no script and loads nothing.
 */
const HEADERS = {
  'Cache-Control': 'private, no-store, no-transform',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
  'Content-Type': 'text/html; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Robots-Tag': 'noindex',
}

/**
 * The declaration on one A4 sheet (`10y`), with the applicant's details and the lines to sign: a
 * guardian's too for a minor. A document of its own, so only the sheet lands on paper.
 */
export function declarationSheet(details: MembershipFormValues, isMinor: boolean): Response {
  let { address, birthDate, email, firstName, lastName, phone } = details
  let sheet = html`<!doctype html>
    <html lang="cs">
      <head>
        <meta charset="utf-8" />
        <meta content="width=794" name="viewport" />
        <meta content="noindex" name="robots" />
        <title>${tied`Přihláška do spolku`}</title>
        <style>
          ${html.raw`${STYLE}`}
        </style>
      </head>
      <body>
        <main class="sheet">
          <h1>${tied`Přihláška do spolku`}</h1>
          <dl>
            <dt>${tied`Jméno a příjmení`}</dt>
            <dd>${firstName} ${lastName}</dd>
            <dt>Datum narození</dt>
            <dd>${birthDate}</dd>
            <dt>Trvalé bydliště</dt>
            <dd>${address}</dd>
            <dt>E-mail</dt>
            <dd>${email}</dd>
            ${
              phone === ''
                ? ''
                : html`<dt>Telefon</dt>
                    <dd>${phone}</dd>`
            }
          </dl>
          <p class="statement">
            ${tied`Žádám o členství ve spolku ${ASSOCIATION_NAME} Ztotožňuji se s posláním spolku a mám zájem podílet se na jeho činnosti. Studuji nebo mám dokončené studium na jedné z českobudějovických středních škol. Znám stanovy spolku a souhlasím s nimi.`}
          </p>
          <div class="signatures">
            <div class="signature">
              <div class="line">${tied`Místo a datum`}</div>
              <div class="line">Podpis</div>
            </div>
            ${
              isMinor
                ? html`<section>
                    <h2>Zákonný zástupce</h2>
                    <div class="signature">
                      <div class="line">${tied`Jméno a příjmení`}</div>
                      <div class="line">Podpis</div>
                    </div>
                  </section>`
                : ''
            }
          </div>
          <footer>${ASSOCIATION_NAME} · IČO ${ASSOCIATION_ID}</footer>
        </main>
      </body>
    </html>`
  return new Response(String(sheet), { headers: HEADERS })
}
