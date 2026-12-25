import {
  ASSOCIATION_ID,
  ASSOCIATION_NAME,
} from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import { personalDataMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FileField } from '@vednemesicnik/ui/public/file-field/component.tsx'
import { tooLargeFileText } from '@vednemesicnik/ui/public/file-size.ts'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import {
  PENDING_SENT_ATTRIBUTE,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { SCAN_LIMIT, SCAN_TYPES } from '../../../domain/declaration-scan.ts'
import { routes } from '../../../routes.ts'
import { formStyle, noticesStyle, noticeStyle } from '../form-layout.ts'
import { refusalText } from '../form-refusal.ts'

/** Why an upload sent no application (`10u`). */
export type UploadRefusal =
  /** The file: none, one of another type, or one over the limit with its size when it is known. */
  | { kind: 'missing' }
  | { kind: 'type' }
  | { kind: 'too-large'; size: number | null }
  /** Too many sends from the network within the hour. */
  | { kind: 'network' }
  /** The declaration could not be stored, or did not arrive whole. */
  | { kind: 'unsaved' }

/** The name of the file's field. */
export const DECLARATION_FIELD = 'declaration'

/** The name of the hidden field with the fingerprint of the details the sheet states. */
export const DETAILS_FIELD = 'details'

const TYPE_ERROR = tied`Nahrajte soubor ve formátu PDF, JPEG nebo PNG. Formát vybraného souboru se nepodařilo rozpoznat.`

function fileErrorOf(refusal: UploadRefusal | null): string | undefined {
  switch (refusal?.kind) {
    case 'missing':
      return tied`Nahrajte podepsané prohlášení.`
    case 'type':
      return TYPE_ERROR
    case 'too-large':
      return tooLargeFileText(refusal.size, SCAN_LIMIT)
    default:
      return undefined
  }
}

/* Said only while the form is on its way: a photo over a slow network takes half a minute. */
const sendingStyle = css({
  display: 'none',
  [`[${PENDING_SENT_ATTRIBUTE}] &`]: { display: 'block' },
})

/** The signed declaration and what happens to it, the form that sends the application. */
export function UploadForm(
  handle: Handle<{
    /** The fingerprint of the details the page shows (`draft.ts`). */
    details: string
    domain: string
    /** The details were just corrected: a sheet chosen before states the old ones. */
    isCorrected: boolean
    /** A dialog stands over the page and says itself what happened to its own form. */
    isUnderDialog: boolean
    refusal: UploadRefusal | null
  }>,
) {
  return () => {
    let { details, domain, isCorrected, isUnderDialog, refusal } = handle.props
    let fileError = fileErrorOf(refusal)

    return (
      <form
        action={routes.form.membership.submit.href()}
        encType="multipart/form-data"
        method="post"
        mix={formStyle}
        noValidate
      >
        <input name={DETAILS_FIELD} type="hidden" value={details} />
        <RequiredLegend isOneField />
        <FileField
          error={fileError}
          hasFocus={fileError !== undefined}
          hint={tied`PDF, JPEG nebo PNG, nejvýš 8 MB. Stačí fotka z telefonu.`}
          id="signed-declaration"
          isEmptied={isCorrected || refusal?.kind === 'unsaved'}
          isRequired
          label="Podepsané prohlášení"
          limit={SCAN_LIMIT}
          name={DECLARATION_FIELD}
          typeError={TYPE_ERROR}
          types={[...SCAN_TYPES]}
        />
        <div mix={noticesStyle}>
          <p mix={noticeStyle}>
            {tied`O přijetí rozhodne spolek. Členství vzniká až přijetím. Pokud vás spolek přijme, pošle vám potvrzení e-mailem.`}
          </p>
          <p mix={noticeStyle}>
            {tied`Vaše údaje a nahraný soubor zpracovává spolek ${ASSOCIATION_NAME}, IČO ${ASSOCIATION_ID}. Používá je k vyřízení přihlášky a po přijetí k vedení členských záznamů. Po dobu členství uvidí každý s účtem @${domain} v seznamu členů jen vaše jméno a příjmení.`}
          </p>
          <p mix={noticeStyle}>
            {tied`Pokud spolek do 12 měsíců od odeslání přihlášky zapíše vaše přijetí, uchová přihlášku i nahraný soubor bez časového omezení, a to i po skončení členství. Pokud do té doby přijetí nezapíše, oba dokumenty smaže, i kdyby přihlášku ještě neprojednal.`}
          </p>
          <p mix={noticeStyle}>
            {tied`S dotazy ke zpracování údajů nebo s žádostí o smazání odeslané přihlášky pište na `}
            <EmailAddress email={personalDataMailbox(domain)} />.
          </p>
        </div>
        {isUnderDialog ? null : (
          <NoAnswerMessage
            messages={[
              {
                action: routes.form.membership.submit.href(),
                text: tied`Zkuste přihlášku odeslat znovu. Pokud už čeká na rozhodnutí, druhá přihláška nevznikne.`,
              },
            ]}
          />
        )}
        {refusal?.kind === 'network' ? (
          <div autofocus mix={replacedByNoAnswerStyle} role="alert" tabIndex={-1}>
            <Callout tone="error">{refusalText({ kind: 'network' })}</Callout>
          </div>
        ) : null}
        {refusal?.kind === 'unsaved' ? (
          <div autofocus mix={replacedByNoAnswerStyle} role="alert" tabIndex={-1}>
            <Callout tone="error">
              <CalloutTitle>{tied`Vyberte soubor znovu a odešlete přihlášku`}</CalloutTitle>
              {tied`Soubor se nepodařilo uložit. Údaje zůstaly vyplněné.`}
            </Callout>
          </div>
        ) : null}
        <PendingSubmit
          label="Odeslat přihlášku"
          pendingLabel={tied`Odesílá se přihláška…`}
          size="full-width"
        />
        <p mix={[noticeStyle, sendingStyle]}>
          {tied`Stránku nezavírejte. Nahrání souboru může chvíli trvat.`}
        </p>
      </form>
    )
  }
}
