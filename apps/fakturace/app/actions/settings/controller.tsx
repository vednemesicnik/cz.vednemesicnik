import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { readSignatureFile, storeSignature } from '../../data/signature-storage.server.ts'
import type { SignInDirectory } from '../../data/sqlite-session-storage.server.ts'
import type { AccountId } from '../../domain/account.ts'
import {
  readCodeListsForm,
  toCodeListsFormValues,
  validateCodeListsForm,
} from '../../domain/code-lists-form.ts'
import { formatLastSeen, hoursSinceInstant, now } from '../../domain/dates.ts'
import type { Settings } from '../../domain/invoice.ts'
import { DEFAULT_ISSUER_LABEL, organisationName, readIssuerLabel } from '../../domain/invoice.ts'
import {
  applyEmailForm,
  noSettingsErrors,
  readEmailForm,
  readInvoicingForm,
  readOrganizationForm,
  readSignatureUpload,
  toSettingsFormValues,
  validateInvoicingForm,
  validateOrganizationForm,
} from '../../domain/public/settings-form.ts'
import { unsignedIssuingPlans } from '../../domain/recurrence.ts'
import { requireEditor } from '../../middleware/auth.server.ts'
import { defaultDatabaseBackup } from '../../middleware/backups.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { SignIns } from '../../middleware/sessions.server.ts'
import { SignatureFiles } from '../../middleware/signature-files.server.ts'
import { serializeTheme } from '../../middleware/theme.server.ts'
import { routes } from '../../routes.ts'
import { QuestionSurface } from '../../ui/question-surface/component.tsx'
import { Theme, parseTheme, themeLabel } from '../../ui/theme.ts'
import { flashToast } from '../../ui/toast.tsx'
import { AccountPage, revokeOthersQuestion, type SignInRow } from './account.tsx'
import type { BackupStatus } from './backup-status.ts'
import { BackupPage } from './backup.tsx'
import { CodeListsPage } from './code-lists.tsx'
import { EmailPage } from './email.tsx'
import { HubPage } from './hub.tsx'
import { InvoicingPage } from './invoicing.tsx'
import { OrganizationPage } from './organization.tsx'
import { describeUserAgent, hasDeviceName } from './user-agent.ts'

/**
 * How many standing orders are writing invoices with no signature strip on them.
 *
 * Zero unless both halves hold — nobody appointed **and** a rule that issues — because the
 * state is only worth saying when it has a consequence. Asked of the repository rather than
 * remembered, since either half can change without this screen being involved: an account
 * named here disappears when Workspace hands its address to somebody else.
 */
async function readUnsignedPlans(
  repository: InvoiceRepository,
  settings: Settings,
): Promise<number> {
  if (settings.signingAccountId !== null) return 0

  return unsignedIssuingPlans(await repository.listRecurrencePlans())
}

/**
 * Asks Drive when the last snapshot landed, for the readout the backup section carries and
 * the tag the rozcestník carries.
 *
 * Asked live rather than remembered from the last scheduled run: the run is hourly and this
 * is the page somebody opens *because* they want to know, so a cached answer would be
 * showing them the thing they came to check as it was up to an hour ago.
 *
 * A service that cannot be reached is its own state, never an empty archive — see
 * `BackupStatus`. It also never fails the page: neither screen that draws it depends on
 * Drive for anything else on them.
 */
async function readBackupStatus(): Promise<BackupStatus> {
  let answer = await defaultDatabaseBackup().latest()
  if (!answer.ok) return { kind: 'unknown', message: answer.message }
  if (answer.snapshot === null) return { kind: 'none' }

  return {
    hours: hoursSinceInstant(answer.snapshot.on),
    kind: 'latest',
    name: answer.snapshot.name,
    on: answer.snapshot.on,
    sizeBytes: answer.snapshot.sizeBytes,
  }
}

/**
 * The preferences that apply on the click, and the only things `preference` can be asked
 * to do.
 *
 * The whole safety of that action is this table: it writes without validating anything, so
 * what it may write has to be a closed set rather than whatever key arrived.
 *
 * `back` is where a scriptless submission lands: a preference belongs to exactly one screen,
 * and there is nowhere else to send somebody.
 */
const PREFERENCES: Record<string, { back: string }> = {
  'issuer-label': { back: routes.settings.account.href() },
  qr: { back: routes.settings.invoicing.href() },
  theme: { back: routes.settings.account.href() },
}

/** `message` because the only 404 here is a question this account has no reason to be asked. */
function notFound(message: string): Response {
  return new Response(message, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 404,
  })
}

/**
 * One text for every section that has a button.
 *
 * The fields look identical before and after a save, so without a word there is no telling
 * one from a reload. Which section it was is what the heading says — `9g` keeps the toast
 * from repeating it, and four sections naming the same act four ways would be four things
 * to keep in step for no gain.
 */
function flashSaved(context: Parameters<typeof flashToast>[0]): void {
  flashToast(context, { message: 'Nastavení uloženo' })
}

/**
 * This account's live sign-ins, in the words the block prints.
 *
 * The row being read from is found by comparing session ids rather than by anything the
 * browser sent: two windows of the same browser send the same `User-Agent` and would be
 * indistinguishable, and the whole point of the tag is that exactly one row carries it.
 */
async function readSignIns(
  directory: SignInDirectory,
  accountId: AccountId,
  currentId: string | undefined,
): Promise<SignInRow[]> {
  let signIns = await directory.listSignIns(accountId, now())

  return signIns.map((signIn) => ({
    current: signIn.id === currentId,
    device: describeUserAgent(signIn.userAgent),
    id: signIn.id,
    lastSeen: formatLastSeen(signIn.lastSeenAt),
  }))
}

export default createController(routes.settings, {
  middleware: [requireEditor()],
  actions: {
    async index(context) {
      let repository = context.get(Repository)
      let [settings, backup] = await Promise.all([repository.getSettings(), readBackupStatus()])

      return context.render(
        <HubPage
          appearance={themeLabel(context.get(Theme))}
          backup={backup}
          dueDays={settings.invoice.dueDays}
          editor={context.auth.identity}
          nobodySigns={(await readUnsignedPlans(repository, settings)) > 0}
          orgName={organisationName(settings)}
          unitCount={settings.units.length}
        />,
      )
    },

    async account(context) {
      let repository = context.get(Repository)
      let [account, settings, signIns] = await Promise.all([
        repository.getAccount(context.auth.identity.id),
        repository.getSettings(),
        readSignIns(context.get(SignIns), context.auth.identity.id, context.get(Session)?.id),
      ])

      return context.render(
        <AccountPage
          editor={context.auth.identity}
          issuerLabel={account?.issuerLabel ?? DEFAULT_ISSUER_LABEL}
          orgName={organisationName(settings)}
          signature={account?.signature ?? null}
          signIns={signIns}
        />,
      )
    },

    /**
     * The question *Ukončit ostatní přihlášení* asks, at the address its answer posts to.
     *
     * `10a` (90 Adresy a routování) gives the act its own path, and this is the page a browser
     * running no script reaches there. Fewer than two other sign-ins and there is no question
     * to ask — the same condition the card is drawn under, answered here as a `404` because
     * the address stands for a question that does not exist.
     */
    async askRevokeOtherSessions(context) {
      let repository = context.get(Repository)
      let [settings, signIns] = await Promise.all([
        repository.getSettings(),
        readSignIns(context.get(SignIns), context.auth.identity.id, context.get(Session)?.id),
      ])

      let others = signIns.filter((signIn) => !signIn.current).length
      if (others < 2) return notFound('Tolik přihlášení k ukončení není.')

      return context.render(
        <QuestionSurface
          breadcrumbs={[
            { href: routes.settings.index.href(), label: 'Nastavení' },
            { href: routes.settings.account.href(), label: 'Váš účet' },
            { label: 'Ukončit ostatní přihlášení' },
          ]}
          closeHref={routes.settings.account.href()}
          editor={context.auth.identity}
          orgName={organisationName(settings)}
          question={revokeOthersQuestion(others)}
          section="settings"
        />,
      )
    },

    /**
     * Ends one sign-in that is not this one.
     *
     * The row is read before it is deleted, and that read does two jobs: it names the
     * device for the toast, and it is the authorization — `listSignIns` is scoped by
     * account, so an id belonging to somebody else is simply not in the answer. A miss is
     * a redirect rather than a 404: the likeliest cause is the button being pressed twice,
     * and the screen it lands on already shows the truth.
     */
    async revokeSession(context) {
      let directory = context.get(SignIns)
      let account = context.auth.identity.id
      let signIns = await directory.listSignIns(account, now())

      let target = signIns.find((signIn) => signIn.id === context.formData.get('session'))
      // Ending your own is signing out, and there is a door for that three blocks up.
      if (target === undefined || target.id === context.get(Session)?.id) {
        return redirect(routes.settings.account.href(), 303)
      }

      // Only when there was one to end. The row can go between the list and the delete —
      // it expired, or another tab ended it — and a toast for an act that did not happen
      // is exactly the kind of false witness `9g` gives the toast to avoid.
      if (await directory.endSignIn(account, target.id)) {
        let device = describeUserAgent(target.userAgent)
        flashToast(context, {
          message: hasDeviceName(device)
            ? `Přihlášení na ${device} ukončeno`
            : 'Přihlášení ukončeno',
        })
      }

      return redirect(routes.settings.account.href(), 303)
    },

    /**
     * Ends every sign-in but this one.
     *
     * The refusal below two is the same rule the button is drawn by, said again where it
     * cannot be got round: the question has an address of its own, so it can be kept, shared
     * and pressed long after the second browser has expired on its own.
     *
     * No toast, on purpose (`9g`). The question already said the count, a moment earlier and
     * before anything happened, and what is left on the screen is a list with one row in it.
     */
    async revokeOtherSessions(context) {
      let directory = context.get(SignIns)
      let account = context.auth.identity.id
      let current = context.get(Session)?.id

      let signIns = await directory.listSignIns(account, now())
      let others = signIns.filter((signIn) => signIn.id !== current)

      if (current !== undefined && others.length >= 2) {
        await directory.endOtherSignIns(account, current)
      }

      return redirect(routes.settings.account.href(), 303)
    },

    async backup(context) {
      let [settings, backup] = await Promise.all([
        context.get(Repository).getSettings(),
        readBackupStatus(),
      ])

      return context.render(
        <BackupPage
          backup={backup}
          editor={context.auth.identity}
          orgName={organisationName(settings)}
        />,
      )
    },

    async organization(context) {
      let repository = context.get(Repository)
      let [accounts, settings] = await Promise.all([
        repository.listAccounts(),
        repository.getSettings(),
      ])

      return context.render(
        <OrganizationPage
          accounts={accounts}
          editor={context.auth.identity}
          errors={noSettingsErrors()}
          orgName={organisationName(settings)}
          unsignedPlans={await readUnsignedPlans(repository, settings)}
          values={toSettingsFormValues(settings)}
        />,
      )
    },

    async saveOrganization(context) {
      let repository = context.get(Repository)
      let [accounts, current] = await Promise.all([
        repository.listAccounts(),
        repository.getSettings(),
      ])
      let values = readOrganizationForm(context.formData, current)

      /* The same list the picker was drawn from decides which id may be stored — read here
         rather than trusted from the body, because a `<select>` is a suggestion. */
      let result = validateOrganizationForm(
        values,
        current,
        accounts.map((account) => account.id),
      )
      if (!result.ok) {
        return context.render(
          <OrganizationPage
            accounts={accounts}
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(current)}
            unsignedPlans={await readUnsignedPlans(repository, current)}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.saveSettings(result.settings)
      flashSaved(context)

      return redirect(routes.settings.organization.href(), 303)
    },

    async invoicing(context) {
      let settings = await context.get(Repository).getSettings()

      return context.render(
        <InvoicingPage
          editor={context.auth.identity}
          errors={noSettingsErrors()}
          orgName={organisationName(settings)}
          values={toSettingsFormValues(settings)}
        />,
      )
    },

    async saveInvoicing(context) {
      let repository = context.get(Repository)
      let current = await repository.getSettings()
      let values = readInvoicingForm(context.formData, current)

      let result = validateInvoicingForm(values, current)
      if (!result.ok) {
        return context.render(
          <InvoicingPage
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(current)}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.saveSettings(result.settings)
      flashSaved(context)

      return redirect(routes.settings.invoicing.href(), 303)
    },

    async email(context) {
      let settings = await context.get(Repository).getSettings()

      return context.render(
        <EmailPage
          editor={context.auth.identity}
          orgName={organisationName(settings)}
          values={toSettingsFormValues(settings)}
        />,
      )
    },

    async saveEmail(context) {
      let repository = context.get(Repository)
      let current = await repository.getSettings()

      await repository.saveSettings(
        applyEmailForm(readEmailForm(context.formData, current), current),
      )
      flashSaved(context)

      return redirect(routes.settings.email.href(), 303)
    },

    async codeLists(context) {
      let settings = await context.get(Repository).getSettings()

      return context.render(
        <CodeListsPage
          editor={context.auth.identity}
          errors={{}}
          orgName={organisationName(settings)}
          values={toCodeListsFormValues(settings.units)}
        />,
      )
    },

    async saveCodeLists(context) {
      let repository = context.get(Repository)
      let current = await repository.getSettings()
      let values = readCodeListsForm(context.formData)

      let result = validateCodeListsForm(values)
      if (!result.ok) {
        return context.render(
          <CodeListsPage
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(current)}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.saveSettings({ ...current, units: result.units })
      flashSaved(context)

      return redirect(routes.settings.codeLists.href(), 303)
    },

    /**
     * Every preference that applies on the click, behind one whitelisted key.
     *
     * The two it carries store themselves in different places — the theme in a cookie, QR
     * platba in the settings row — so the key decides the write. What they share is the
     * shape: no validation to fail, and a position that is its own confirmation, which is
     * why neither gets a toast (`9g`, row *Nic*).
     *
     * **Two answers, because there are two callers.** A submitted form needs somewhere to
     * land, and gets the redirect the key names. The island has already painted the choice
     * and wants nothing back — so when it says as much in `Accept`, it gets `204`.
     *
     * That is not a convenience: it is what lets the island tell success from failure. With
     * only a redirect to go on, `requireEditor()` bouncing an expired session to the sign-in
     * page is a 303 too, and a fetch cannot see past it — the switch would move, the page
     * would repaint, and nothing would be stored. `9g` says the position of the switch is
     * the whole confirmation, so the position has to be able to be wrong.
     */
    async preference(context) {
      let key = String(context.formData.get('preference') ?? '')

      /*
       * `Object.hasOwn`, never a bare lookup: `PREFERENCES` is an object literal, so it
       * inherits `toString`, `constructor` and `valueOf`, and `PREFERENCES[key]` hands those
       * back as truthy — `preference=toString` would walk past a `!== undefined` check.
       *
       * The dispatch below turns the same submission away a second time. Both are kept
       * because they fail differently: this one keeps an inherited key out of the table, and
       * that one keeps a *listed* key that nothing knows how to write from inheriting the
       * write belonging to whichever arm happens to be last.
       */
      if (!Object.hasOwn(PREFERENCES, key)) {
        return new Response('Neznámá předvolba.', {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          status: 400,
        })
      }

      let value = String(context.formData.get('value') ?? '')
      let headers: HeadersInit = {}

      /*
       * Dispatched on the key rather than on "not the theme", so a third preference added to
       * the table above lands here and is turned away instead of quietly inheriting the
       * write belonging to `qr`.
       */
      if (key === 'theme') {
        /* Anything that is not one of the two stored values means "podle systému", which is
           the absence of a cookie rather than a third value, so an unrecognised submission
           lands on the same expiry the third button sends. */
        headers = { 'Set-Cookie': await serializeTheme(parseTheme(value)) }
      } else if (key === 'issuer-label') {
        /* The one preference that belongs to the person rather than to the association, so
           it is written to their account row and never to the settings singleton. */
        await context
          .get(Repository)
          .saveAccountIssuerLabel(context.auth.identity.id, readIssuerLabel(value))
      } else if (key === 'qr') {
        let repository = context.get(Repository)
        let current = await repository.getSettings()
        await repository.saveSettings({
          ...current,
          // Anything but an explicit "no" prints the code: the app has always printed one,
          // and a submission that lost the word should not silently turn it off.
          invoice: { ...current.invoice, qrOnInvoice: value !== 'no' },
        })
      } else {
        return new Response('Neznámá předvolba.', {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          status: 400,
        })
      }

      if (context.request.headers.get('Accept')?.includes('application/json') === true) {
        return new Response(null, { headers, status: 204 })
      }

      return redirect(PREFERENCES[key]!.back, { headers, status: 303 })
    },

    /**
     * The signature's bytes, for the `<img>` on the account and on the invoice preview.
     *
     * Addressed by content and not by account, because the preview of a document has to
     * show the signature frozen onto it by whoever issued it — keying this to the person
     * asking would blank exactly that.
     *
     * Behind `requireEditor()` like everything else here, so the caching is `private`:
     * this is a person's own signature, and a shared cache has no business holding a copy.
     * `immutable` for a year is safe in a way it usually is not — the key *is* the content,
     * so the answer cannot change without the URL changing.
     */
    async signatureImage(context) {
      let file = await readSignatureFile(context.params.key, context.get(SignatureFiles))

      if (file === null) {
        return new Response('Podpis nenalezen.', {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          status: 404,
        })
      }

      /*
       * The stream rather than the file: what the store hands back is a `LazyFile`, which
       * `Response` does not recognise as a body and stringifies — a `TypeError` on every
       * request for a signature that exists. Handing it `.stream()` is the store's own
       * instruction, and the length is added because a stream has none of its own.
       */
      return new Response(file.stream(), {
        headers: {
          'Cache-Control': 'private, max-age=31536000, immutable',
          'Content-Length': String(file.size),
          'Content-Type': 'image/png',
        },
      })
    },

    /**
     * The signature has its own route and its own form: a failed upload must never disturb
     * anything else on the account, and re-uploading an image must never risk rewriting a
     * preference.
     */
    async signature(context) {
      let repository = context.get(Repository)
      let account = context.auth.identity.id
      let [current, stored] = await Promise.all([
        repository.getSettings(),
        repository.getAccount(account),
      ])

      let renderError = async (message: string) =>
        context.render(
          <AccountPage
            editor={context.auth.identity}
            issuerLabel={stored?.issuerLabel ?? DEFAULT_ISSUER_LABEL}
            orgName={organisationName(current)}
            signature={stored?.signature ?? null}
            signatureError={message}
            signIns={await readSignIns(
              context.get(SignIns),
              context.auth.identity.id,
              context.get(Session)?.id,
            )}
          />,
          { status: 400 },
        )

      /*
       * Removing forgets the signature; it deliberately does not delete the file.
       *
       * Every invoice issued while it was set froze its key into `issuing_parties`, and
       * those rows are the document as the customer received it. Deleting the bytes here
       * would reach backwards and blank the signature on every one of them — which is
       * exactly what freezing the issuing party exists to prevent. An orphaned 500 kB PNG
       * is the cheaper mistake, and re-uploading the same image lands on the same key.
       */
      if (context.formData.get('intent') === 'remove') {
        await repository.saveAccountSignature(account, null)
        // The image does disappear from the page, so the outcome is visible — but the
        // *reason* it is gone is not, and "did I click remove or did it fail?" is the
        // question a person asks when something vanishes.
        flashToast(context, { message: 'Podpis odebrán' })

        return redirect(routes.settings.account.href(), 303)
      }

      let uploaded = context.formData.get('signature')
      if (!(uploaded instanceof File) || uploaded.size === 0) {
        return renderError('Vyberte soubor s podpisem.')
      }

      let result = readSignatureUpload(new Uint8Array(await uploaded.arrayBuffer()))
      if (!result.ok) {
        return renderError(result.error)
      }

      await repository.saveAccountSignature(account, {
        fileName: uploaded.name,
        key: await storeSignature(result.bytes, uploaded.name, context.get(SignatureFiles)),
      })

      flashToast(context, { message: 'Podpis uložen' })

      return redirect(routes.settings.account.href(), 303)
    },
  },
})
