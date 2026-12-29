// noinspection JSUnusedGlobalSymbols

import {
  FormProvider,
  getFormProps,
  getInputProps,
  getSelectProps,
  useForm,
} from '@conform-to/react'
import { parseWithZod } from '@conform-to/zod/v4'
import { clsx } from 'clsx'
import {
  type MouseEvent,
  type SubmitEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from 'react'
import { href, useBlocker, useNavigate, useRevalidator } from 'react-router'
import type { z } from 'zod'
import { AdminDetailAside } from '~/components/admin/admin-detail-aside'
import { AdminDetailLayout } from '~/components/admin/admin-detail-layout'
import { AdminDetailMain } from '~/components/admin/admin-detail-main'
import { AdminDetailSection } from '~/components/admin/admin-detail-section'
import { AdminDetailSectionTitle } from '~/components/admin/admin-detail-section-title'
import { AdminModalDescription } from '~/components/admin/admin-modal-description'
import { AdminModalTitle } from '~/components/admin/admin-modal-title'
import { AdminPage } from '~/components/admin/admin-page'
import { AdminParagraph } from '~/components/admin/admin-paragraph'
import { AuthenticityTokenInput } from '~/components/authenticity-token-input'
import { ButtonLink } from '~/components/button-link'
import { Callout } from '~/components/callout'
import { CancelUploadDialog } from '~/components/cancel-upload-dialog'
import { ContentChangedDialog } from '~/components/content-changed-dialog'
import { ContentChangedDialogActions } from '~/components/content-changed-dialog-actions'
import { ContentDeletedDialog } from '~/components/content-deleted-dialog'
import { EditHoldDialog } from '~/components/edit-hold-dialog'
import { ErrorMessage } from '~/components/error-message'
import { FailedFile } from '~/components/failed-file'
import { FailedFileName } from '~/components/failed-file-name'
import { FileDropField } from '~/components/file-drop-field'
import { FileDropFieldHint } from '~/components/file-drop-field-hint'
import { FileDropFieldLabel } from '~/components/file-drop-field-label'
import { Form } from '~/components/form'
import { HoldTakenDialog } from '~/components/hold-taken-dialog'
import { Image } from '~/components/image'
import { LinkButton } from '~/components/link-button'
import { PageTitle } from '~/components/page-title'
import { Select } from '~/components/select'
import { SelectControl } from '~/components/select-control'
import { SelectLabel } from '~/components/select-label'
import { StatusTag } from '~/components/status-tag'
import { TextField } from '~/components/text-field'
import { TextFieldControl } from '~/components/text-field-control'
import { TextFieldHint } from '~/components/text-field-hint'
import { TextFieldLabel } from '~/components/text-field-label'
import { UploadStatus } from '~/components/upload-status'
import { EDIT_HOLD_CONFIG } from '~/config/edit-hold-config'
import { FORM_CONFIG } from '~/config/form-config'
import { type AutosaveSendResult, useAutosave } from '~/hooks/use-autosave'
import { useEditHold } from '~/hooks/use-edit-hold'
import { useFocusAtFix } from '~/hooks/use-focus-at-fix'
import { useReturnLink } from '~/hooks/use-return-link'
import { useTakenValues } from '~/hooks/use-taken-values'
import { useUploadFocus } from '~/hooks/use-upload-focus'
import { isSaveShortcut } from '~/utils/autosave/is-save-shortcut'
import { getReadOnlyNotice } from '~/utils/edit-hold/get-read-only-notice'
import { getFirstFileControl } from '~/utils/get-first-file-control'
import {
  getIssueNumberSuggestion,
  type IssueNumberSuggestion,
} from '~/utils/issue/get-issue-number-suggestion'
import { getIssuePublishedNumber } from '~/utils/issue/get-issue-published-number'
import { getIssueTitle } from '~/utils/issue/get-issue-title'
import { getNextFreeIssueOrder } from '~/utils/issue/get-next-free-issue-order'
import { slugify } from '~/utils/slugify'
import { formatEditHoldLine } from '../../../articles/utils/format-edit-hold-line'
import { getIssueFixTarget } from '../_index/utils/get-issue-fix-target'
import { ISSUE_NUMBER_FIELDS, schema } from './_schema'
import styles from './_styles.module.css'
import type { Route } from './+types/route'
import { createEditorSchema } from './utils/create-editor-schema'
import { formatIssueChangedDescription } from './utils/format-issue-changed-description'
import {
  formatIssueFilesSentence,
  type IssueFiles,
} from './utils/format-issue-files-sentence'
import { formatIssueHoldTakenDescription } from './utils/format-issue-hold-taken-description'
import { formatUnsavedIssueFields } from './utils/format-unsaved-issue-fields'
import { getIssueEditorSentence } from './utils/get-issue-editor-sentence'
import { getIssueSaveLineText } from './utils/get-issue-save-line-text'
import { getIssueWebPreview } from './utils/get-issue-web-preview'
import type { IssueNumberField } from './utils/get-taken-issue-number-message'
import {
  FAILED_SENTENCE,
  ORIGINAL_STAYED_SENTENCE,
  ORIGINAL_STAYS_SENTENCE,
  UPLOADING_LINE,
  UPLOADING_SENTENCE,
} from './utils/issue-file-sentences'
import { useIssueFileUpload } from './utils/use-issue-file-upload'

export { handle } from './_handle'
export { loader } from './_loader'
export { meta } from './_meta'

// What the save route answers (logs 0022, 0034, 0039).
type SaveResponse =
  | {
      status: 'saved'
      updatedAt: string
      takenNumber: string | null
      freeOrder: number | null
    }
  | { status: 'not-held'; heldByName: string | null }

// The name of the button Conform submits its intents with.
const CONFORM_INTENT_NAME = '__intent__'

// The tab's own fields are no change of the issue.
const SNAPSHOT_IGNORED_FIELDS = new Set<string>([
  FORM_CONFIG.authenticityToken.name,
  EDIT_HOLD_CONFIG.tabIdName,
])

// The labels a list of unsent details uses (copy ey73zhul).
const FIELD_LABELS = {
  authorId: 'Autor',
  name: 'Název',
  order: 'Pořadí v roce',
  supplement: 'Doplněk',
  year: 'Rok',
} as const

type FieldName = keyof typeof FIELD_LABELS
type FieldValues = Record<FieldName, string>

// The details in the form's order, as a list of unsent ones names them.
const FIELD_ORDER: FieldName[] = [
  'year',
  'order',
  'name',
  'supplement',
  'authorId',
]

// The closing sentence names the field changed last, after a value that
// can't be read (log 0034, copy zuq3hyhf).
const UNSAVED_NUMBER_CHANGE: Record<IssueNumberField, string> = {
  order: 'Změna pořadí se neuložila.',
  supplement: 'Změna doplňku se neuložila.',
  year: 'Změna roku se neuložila.',
}

// What the editor says once the hold went elsewhere (24h, 24i): which dialog,
// and which details stayed unsent.
type HoldLoss = {
  dialog: 'taken' | 'changed' | null
  holderName: string
  unsentLabels: string[]
}

// A field's value in the form, read as the input holds it.
const readValues = (formData: FormData | null): Partial<FieldValues> => {
  if (formData === null) return {}
  const values: Partial<FieldValues> = {}
  for (const field of FIELD_ORDER) {
    const value = formData.get(field)
    if (typeof value === 'string') values[field] = value.trim()
  }
  return values
}

const parseNumber = (value: string | undefined) => {
  const number = Number(value)
  return value === undefined || value.trim() === '' || !Number.isInteger(number)
    ? null
    : number
}

export default function RouteComponent({
  loaderData,
  params,
}: Route.ComponentProps) {
  const {
    authors,
    currentYear,
    isApprover,
    isOwn,
    issue,
    publishedNamesByNumber,
    takenOrdersByYear,
    visibleNamesByNumber,
  } = loaderData
  const navigate = useNavigate()
  const revalidator = useRevalidator()
  // The title the breadcrumb and the tab show, as last loaded.
  const loadedTitleRef = useRef(issue.title)
  loadedTitleRef.current = issue.title
  const formRef = useRef<HTMLFormElement>(null)
  const saveAction = href('/administration/archive/:issueId/save', {
    issueId: params.issueId,
  })

  // Autosave is set up after the hold; a closing page asks it through this.
  const leaveSaveRef = useRef<() => FormData | null>(() => null)

  // One tab edits at a time (07g, 24g).
  const editHold = useEditHold({
    action: href('/administration/archive/:issueId/edit-hold', {
      issueId: params.issueId,
    }),
    entity: 'issue',
    id: params.issueId,
    isEmpty: issue.isEmptyDraft,
    leaveSave: {
      action: saveAction,
      getFormData: () => leaveSaveRef.current(),
    },
    updatedAt: issue.updatedAt,
  })
  const isHolding = editHold.state.status === 'holding'
  const hasHeldRef = useRef(false)
  if (isHolding) hasHeldRef.current = true
  // Taken over or changed meanwhile: the editor only reads from now on (24h,
  // 24i) and gets the edit back with a reload.
  const lostHold =
    editHold.state.status === 'lost' || editHold.state.status === 'changed'
      ? editHold.state
      : null
  // The issue is gone for good (26m, log 0036).
  const isDeleted = editHold.state.status === 'deleted'
  const readOnlyNotice = getReadOnlyNotice(editHold.state, 'issue')
  // Changed meanwhile, and free to edit again here (24i).
  const canReloadChanged =
    editHold.state.status === 'changed' &&
    editHold.state.holder === null &&
    editHold.state.isEditable
  const [holdLoss, setHoldLoss] = useState<HoldLoss | null>(null)

  const listHref = href('/administration/archive')
  // Deleted, the detail is gone too (26m).
  const closeHref =
    issue.isEmptyDraft || isDeleted
      ? listHref
      : href('/administration/archive/:issueId', { issueId: params.issueId })
  // Back up to the detail or to the list as it was left (30i).
  const listReturn = useReturnLink(listHref)
  const closeReturn = useReturnLink(closeHref)

  const loadedValues: FieldValues = {
    authorId: issue.authorId,
    name: issue.name,
    order: issue.order === null ? '' : String(issue.order),
    supplement: issue.supplement,
    year: issue.year === null ? '' : String(issue.year),
  }

  // A locked fieldset leaves the form's data, so the heading, the preview and
  // the list of unsent details keep the values the editor last showed (07g).
  const shownValuesRef = useRef(loadedValues)

  // Numbers another issue holds as published (26d, log 0039); the schema
  // turns them into the error of the field changed last.
  const takenNumbers = useTakenValues([issue.takenNumber])
  // The field the editor changed last among the three that make the number;
  // before any change, *Doplněk* for a supplement and *Pořadí v roce*
  // otherwise, where the taken number's error stands (6dlnv2de).
  const lastNumberFieldRef = useRef<IssueNumberField>(
    issue.supplement === '' ? 'order' : 'supplement',
  )

  const [form, fields] = useForm<
    z.input<typeof schema>,
    z.output<typeof schema>
  >({
    defaultValue: loadedValues,
    id: 'edit-issue',
    // Parsed here, so a year or an order that can't be read is said at its
    // field (copy xrtebq3m), the save leaving it out (log 0034), and so is a
    // taken number, which saves.
    onValidate: ({ formData }) =>
      parseWithZod(formData, {
        schema: createEditorSchema(
          takenNumbers.has,
          lastNumberFieldRef.current,
        ),
      }),
    shouldRevalidate: 'onInput',
    shouldValidate: 'onBlur',
  })

  // A taken number's error shows at the field changed last once it counts
  // as validated (26d).
  const validateLastNumberField = () => {
    const field = lastNumberFieldRef.current
    if (field === 'year') form.validate({ name: fields.year.name })
    else if (field === 'order') form.validate({ name: fields.order.name })
    else form.validate({ name: fields.supplement.name })
  }

  // Taken when the page loads, the field says so once the editor holds the
  // edit: a locked fieldset leaves its fields out of the form (26d).
  const validateTakenNumber = useEffectEvent(() => {
    if (issue.takenNumber !== null) validateLastNumberField()
  })
  useEffect(() => {
    if (isHolding) validateTakenNumber()
  }, [isHolding])

  // The issue's last save, as the line under the heading says it (24e). A new
  // draft has none until its first save.
  const [savedAt, setSavedAt] = useState(() =>
    issue.isEmptyDraft ? null : new Date(issue.updatedAt),
  )
  const lastSavedAtRef = useRef(issue.updatedAt)
  // This editor's own saves: the dialogs of 24h and 24i speak of them.
  const [hasSaved, setHasSaved] = useState(false)
  const savedValuesRef = useRef<Partial<FieldValues>>(loadedValues)
  const acknowledgeSaved = (updatedAt: string) => {
    if (new Date(updatedAt) <= new Date(lastSavedAtRef.current)) return
    lastSavedAtRef.current = updatedAt
    editHold.acknowledgeSave(updatedAt)
    setSavedAt(new Date(updatedAt))
    setHasSaved(true)
  }

  // A free order to offer for a taken main issue (26d).
  const [freeOrder, setFreeOrder] = useState(issue.freeOrder)

  // One save of the whole form; the server takes it only from this tab.
  const send = async (
    formData: FormData,
    isRetry = false,
  ): Promise<AutosaveSendResult> => {
    let response: Response

    try {
      response = await fetch(saveAction, { body: formData, method: 'POST' })
    } catch {
      return 'offline'
    }

    // Deleted meanwhile (0036): the hold learns it and the editor only reads.
    if (response.status === 410) {
      await editHold.recheck()
      return 'failed'
    }

    // An expired session redirects to the sign-in page.
    if (response.redirected || (!response.ok && response.status !== 409)) {
      return 'failed'
    }

    let result: SaveResponse
    try {
      result = (await response.json()) as SaveResponse
    } catch {
      return 'failed'
    }

    // Refused: nobody holds it (the hold expired and was released meanwhile),
    // so it is taken back if nothing was saved since, and the save goes again
    // (24i); or someone does, and the editor learns who (24h).
    if (result.status === 'not-held') {
      if (result.heldByName === null) {
        if (!isRetry && (await editHold.retake())) return send(formData, true)
      } else {
        await editHold.recheck()
      }
      return 'failed'
    }

    // A number that can't be read stayed as it was stored (log 0034).
    const sentValues = readValues(formData)
    const parsed = parseWithZod(formData, { schema })
    const isNumberUnread =
      parsed.status !== 'success' &&
      Object.keys(parsed.error ?? {}).some((field) =>
        (ISSUE_NUMBER_FIELDS as readonly string[]).includes(field),
      )
    savedValuesRef.current = isNumberUnread
      ? {
          ...sentValues,
          order: savedValuesRef.current.order,
          supplement: savedValuesRef.current.supplement,
          year: savedValuesRef.current.year,
        }
      : sentValues
    acknowledgeSaved(result.updatedAt)
    setFreeOrder(result.freeOrder)
    // The number saved, and another issue holds it: the field changed last
    // says so until the number changes (26d, log 0039).
    if (result.takenNumber !== null) {
      takenNumbers.add(result.takenNumber)
      validateLastNumberField()
    }

    // A new title reaches the breadcrumb and the tab title.
    const savedYear = parseNumber(savedValuesRef.current.year)
    const savedOrder = parseNumber(savedValuesRef.current.order)
    const savedTitle = getIssueTitle(
      {
        name: savedValuesRef.current.name || null,
        order: savedOrder,
        supplement: savedValuesRef.current.supplement || null,
        year: savedYear,
      },
      visibleNamesByNumber[`${savedYear}/${savedOrder}`] ?? null,
    )
    if (savedTitle !== loadedTitleRef.current) void revalidator.revalidate()

    return 'saved'
  }

  const autosave = useAutosave({
    getFormData: () =>
      formRef.current === null ? null : new FormData(formRef.current),
    isEnabled: isHolding,
    send,
  })
  leaveSaveRef.current = autosave.getLeaveSave

  // The cover and the PDF: each saves on its own as it is picked (26c,
  // log 0029). Refused for the hold: as the whole-form save does (24h,
  // 24i).
  const filesAction = href('/administration/archive/:issueId/files', {
    issueId: params.issueId,
  })
  const handleFileNotHeld = async (heldByName: string | null) => {
    if (heldByName === null) return editHold.retake()
    await editHold.recheck()
    return false
  }
  const coverUpload = useIssueFileUpload({
    action: filesAction,
    hasFile: issue.cover !== null,
    kind: 'cover',
    onNotHeld: handleFileNotHeld,
    onSaved: acknowledgeSaved,
    storedKey: issue.cover?.sources.src ?? null,
    tabId: editHold.tabId,
  })
  const pdfUpload = useIssueFileUpload({
    action: filesAction,
    hasFile: issue.pdf !== null,
    kind: 'pdf',
    onNotHeld: handleFileNotHeld,
    onSaved: acknowledgeSaved,
    storedKey: issue.pdf?.id ?? null,
    tabId: editHold.tabId,
  })
  const uploadingFiles: IssueFiles = {
    cover: coverUpload.isUploading,
    pdf: pdfUpload.isUploading,
  }
  const coverInputRef = useRef<HTMLInputElement>(null)
  const pdfInputRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLElement>(null)
  const pdfRef = useRef<HTMLElement>(null)
  useUploadFocus(coverUpload.isUploading, coverRef)
  useUploadFocus(pdfUpload.isUploading, pdfRef)
  // A refused pick's sentence describes its field (26d).
  const rejectionIds = { cover: useId(), pdf: useId() }

  // The labels of the details that differ from this editor's last save; the
  // author only where the editor chooses it.
  const getUnsentLabels = () =>
    FIELD_ORDER.filter(
      (field) =>
        (field !== 'authorId' || authors !== null) &&
        shownValuesRef.current[field].trim() !==
          (savedValuesRef.current[field] ?? ''),
    ).map((field) => FIELD_LABELS[field])

  // The hold went elsewhere: nothing more goes out, and the editor says
  // which details stayed unsent (24h, 24i).
  const handleHoldLoss = useEffectEvent(async () => {
    const { state } = editHold
    if (state.status !== 'lost' && state.status !== 'changed') return

    const hasUnsentChanges = await autosave.stop()
    const unsentLabels = hasUnsentChanges ? getUnsentLabels() : []
    const isChangedDialog =
      state.status === 'changed' && unsentLabels.length > 0

    // Only an editor that held the edit lost it.
    setHoldLoss({
      dialog: !hasHeldRef.current
        ? null
        : isChangedDialog
          ? 'changed'
          : state.holder === null
            ? null
            : 'taken',
      holderName: state.holder?.name ?? '',
      unsentLabels,
    })
  })
  const lostStatus = lostHold?.status ?? null
  useEffect(() => {
    if (lostStatus !== null) void handleHoldLoss()
  }, [lostStatus])

  // Deleted: nothing more goes out, a file upload under way ends, and the
  // dialog says so every time, with the details that stayed unsent (26m).
  const [deletion, setDeletion] = useState<{
    isDialogOpen: boolean
    unsentLabels: string[]
  } | null>(null)
  const handleDeletion = useEffectEvent(async () => {
    // A takeover before the delete has nothing left to say (26m).
    setHoldLoss(null)
    coverUpload.abandon()
    pdfUpload.abandon()
    const hasUnsentChanges = await autosave.stop()
    setDeletion({
      isDialogOpen: true,
      unsentLabels: hasUnsentChanges ? getUnsentLabels() : [],
    })
  })
  useEffect(() => {
    if (isDeleted) void handleDeletion()
  }, [isDeleted])
  const closeHoldLossDialog = () =>
    setHoldLoss((current) =>
      current === null ? null : { ...current, dialog: null },
    )
  const reload = () => window.location.reload()

  // Every change of the form saves (24e), once the editor touched it.
  const hasInteractedRef = useRef(false)
  const markInteracted = () => {
    hasInteractedRef.current = true
  }
  const snapshot = JSON.stringify(form.value ?? {}, (key, value) =>
    SNAPSHOT_IGNORED_FIELDS.has(key) ? undefined : value,
  )
  const snapshotRef = useRef(snapshot)
  // Set by Použít N, whose change saves at once instead of after the pause.
  const isFlushOnChangeRef = useRef(false)
  const handleFormChange = useEffectEvent(() => {
    autosave.markChanged()
    if (!isFlushOnChangeRef.current) return
    isFlushOnChangeRef.current = false
    void autosave.flush()
  })
  useEffect(() => {
    if (snapshot === snapshotRef.current) return
    snapshotRef.current = snapshot
    if (hasInteractedRef.current) handleFormChange()
  }, [snapshot])

  // The platform's save shortcut saves at once (24e).
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform: string } })
        .userAgentData?.platform ?? navigator.platform

    if (!isSaveShortcut(event, platform)) return
    event.preventDefault()
    void autosave.flush()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => handleKeyDown(event)
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // The line's „dnes“ turns into a date after midnight.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  // Leaving sends what waits first. Offline or after a failure the leave
  // becomes a full page load, so the browser's own dialog asks (24e).
  const leaveTo = async (to: string, goInApp: () => void) => {
    if (await autosave.flush()) {
      goInApp()
    } else {
      window.location.assign(to)
    }
  }

  // Leaving cancels the uploads under way, so *Zavřít* and a link out ask
  // first while a file uploads (26c, bxy8xxqs). The dialog names the
  // failures from its opening on (moo05ljj). Both counts are kept here, read
  // ahead of a render.
  const uploadingCountRef = useRef(0)
  uploadingCountRef.current =
    Number(coverUpload.isUploading) + Number(pdfUpload.isUploading)
  const [pendingLeave, setPendingLeave] = useState<{
    to: string
    go: () => void
    stay: () => void
    failureCountsAtOpen: Record<keyof IssueFiles, number>
  } | null>(null)
  const askBeforeLeaving = (
    to: string,
    go: () => void,
    stay: () => void = () => {},
  ) =>
    setPendingLeave({
      failureCountsAtOpen: {
        cover: coverUpload.failureCount,
        pdf: pdfUpload.failureCount,
      },
      go,
      stay,
      to,
    })
  // The dialog's leave cancels what still uploads, and goes once the server
  // has heard of it; once none runs it only closes.
  const leaveDespiteUploads = () => {
    if (pendingLeave === null) return
    const cancelled = Promise.all([coverUpload.cancel(), pdfUpload.cancel()])
    uploadingCountRef.current = 0
    setPendingLeave(null)
    void cancelled
      .then(() => leaveTo(pendingLeave.to, pendingLeave.go))
      .finally(pendingLeave.stay)
  }
  const stayDespiteUploads = () => {
    pendingLeave?.stay()
    setPendingLeave(null)
  }

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      (autosave.hasUnsavedChanges() || uploadingCountRef.current > 0),
  )
  const handleBlocked = useEffectEvent(() => {
    if (blocker.state !== 'blocked') return
    const { pathname, search, hash } = blocker.location
    const to = `${pathname}${search}${hash}`
    const settle = () => {
      if (blocker.state === 'blocked') blocker.reset()
    }

    if (uploadingCountRef.current > 0) {
      askBeforeLeaving(to, () => blocker.proceed(), settle)
      return
    }
    void leaveTo(to, () => blocker.proceed()).finally(settle)
  })
  useEffect(() => {
    if (blocker.state === 'blocked') handleBlocked()
  }, [blocker.state])

  const { onSubmit: conformOnSubmit, ...formProps } = getFormProps(form)

  // Nothing posts the form: Enter in a field saves at once. Conform runs its
  // own `update` as a submit (the order following the year, Použít N); that
  // waits for the pause like typing.
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    const isConformIntent =
      event.nativeEvent.submitter?.getAttribute('name') === CONFORM_INTENT_NAME
    conformOnSubmit(event)
    event.preventDefault()
    if (!isConformIntent) void autosave.flush()
  }

  const handleClose = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (uploadingCountRef.current > 0) {
      askBeforeLeaving(closeReturn.href, () =>
        navigate(closeReturn.href, { state: closeReturn.state }),
      )
      return
    }
    void leaveTo(closeReturn.href, () =>
      navigate(closeReturn.href, { state: closeReturn.state }),
    )
  }

  // Only an order the offer set in this editor follows the year: a typed one,
  // or one loaded from an earlier save, stays (log 0034). Never for a
  // supplement, which takes its issue's order (26c).
  const isOrderFollowingRef = useRef(false)
  const handleYearInput = () => {
    lastNumberFieldRef.current = 'year'
    const input = formRef.current?.elements.namedItem(fields.year.name)
    const year = parseNumber(
      input instanceof HTMLInputElement ? input.value : undefined,
    )
    if (
      !isOrderFollowingRef.current ||
      (fields.supplement.value ?? '') !== '' ||
      year === null
    ) {
      return
    }
    form.update({
      name: fields.order.name,
      value: String(getNextFreeIssueOrder(takenOrdersByYear[year] ?? [])),
    })
  }
  const handleOrderInput = () => {
    lastNumberFieldRef.current = 'order'
    isOrderFollowingRef.current = false
  }
  const handleSupplementInput = () => {
    lastNumberFieldRef.current = 'supplement'
  }

  const isLocked = !isHolding
  const isReadOnly = lostHold !== null || isDeleted

  if (!isLocked) {
    shownValuesRef.current = {
      authorId: fields.authorId.value ?? '',
      name: fields.name.value ?? '',
      order: fields.order.value ?? '',
      supplement: fields.supplement.value ?? '',
      year: fields.year.value ?? '',
    }
  }
  const shownValues = shownValuesRef.current

  const year = parseNumber(shownValues.year)
  const order = parseNumber(shownValues.order)
  const name = shownValues.name.trim() || null
  const supplement = shownValues.supplement.trim() || null
  const number = `${year}/${order}`

  const title = getIssueTitle(
    { name, order, supplement, year },
    visibleNamesByNumber[number] ?? null,
  )
  // Another issue holds the number shown as published (log 0039); a
  // supplement that can't be read has its own error.
  const supplementSlug = supplement === null ? '' : slugify(supplement)
  const isNumberTaken =
    year !== null &&
    order !== null &&
    (supplement === null || supplementSlug !== '') &&
    takenNumbers.has(getIssuePublishedNumber({ order, supplementSlug, year }))
  const webPreview = getIssueWebPreview({
    isNumberTaken,
    name,
    order,
    publishedMainIssueName: publishedNamesByNumber[number] ?? null,
    publishedNumber: issue.publishedNumber,
    storedPdfFileName: issue.pdf?.fileName ?? null,
    supplement,
    year,
  })

  const saveLine = getIssueSaveLineText({
    now,
    savedAt,
    // Without the hold nothing goes out: the line says the last save (24h).
    status:
      !isHolding &&
      (autosave.status === 'pending' || autosave.status === 'saving')
        ? 'idle'
        : autosave.status,
  })

  // The files have their own words beside it (26c, 26j).
  const uploadingLine = formatIssueFilesSentence(uploadingFiles, UPLOADING_LINE)

  // The only sign of saving, without a toast (24e); while only reading, who
  // edits it now, or that it is free again (24h).
  const renderSaveLine = () =>
    // The last line, with nothing to offer (24e, 26m).
    isDeleted ? (
      <p className={styles.saveLine}>smazáno</p>
    ) : lostHold !== null && lostHold.holder !== null ? (
      <p className={styles.saveLine}>
        {formatEditHoldLine({
          holderName: lostHold.holder.name,
          isOwn: false,
          now,
          since: new Date(lostHold.holder.since),
        })}
      </p>
    ) : lostHold?.isEditable ? (
      <p className={styles.saveLine}>
        Číslo lze znovu upravovat
        <ButtonLink onClick={reload} type={'button'}>
          Pokračovat v úpravě
        </ButtonLink>
      </p>
    ) : autosave.status === 'failed' ? (
      <p className={styles.saveLine} role={'alert'}>
        <span className={styles.saveFailure}>{saveLine}</span>
        <ButtonLink onClick={autosave.retry} type={'button'}>
          Zkusit znovu
        </ButtonLink>
      </p>
    ) : (
      <p className={styles.saveLine}>
        {uploadingLine === null ? saveLine : `${saveLine} · ${uploadingLine}`}
      </p>
    )

  const editorSentence = getIssueEditorSentence({
    isOwn,
    isSubmitted: issue.submission !== null,
  })

  // A value that can't be read leaves the number unsaved (log 0034). One
  // error says so, for the field changed last (copy zuq3hyhf): under that
  // field, or under the first one that can't be read when it reads well.
  // A taken number reads well, so its error stands alone (26d).
  const numberErrors: Record<IssueNumberField, string[] | undefined> = {
    order: fields.order.errors,
    supplement: fields.supplement.errors,
    year: fields.year.errors,
  }
  const closingField: IssueNumberField | undefined = isNumberTaken
    ? undefined
    : numberErrors[lastNumberFieldRef.current] !== undefined
      ? lastNumberFieldRef.current
      : (['year', 'order', 'supplement'] as const).find(
          (field) => numberErrors[field] !== undefined,
        )
  const withUnsavedChange = (field: IssueNumberField) =>
    field === closingField
      ? numberErrors[field]?.map(
          (error) =>
            `${error} ${UNSAVED_NUMBER_CHANGE[lastNumberFieldRef.current]}`,
        )
      : numberErrors[field]

  // The button goes once its value is in, so the focus moves to the field
  // that got the value last, not to the top of the page (26c).
  const focusNumberField = (field: IssueNumberField) => {
    const input = formRef.current?.elements.namedItem(fields[field].name)
    if (input instanceof HTMLInputElement) input.focus()
  }

  // Opened from the missing-content dialog, the editor opens at its first
  // sentence (26e, 6dlnv2de); a taken number's error stands at Pořadí v
  // roce, or Doplněk for a supplement, as the field changed last says.
  useFocusAtFix(isHolding, () => {
    const target = getIssueFixTarget({
      hasCover: issue.cover !== null,
      hasPdf: issue.pdf !== null,
      isNumberTaken: issue.takenNumber !== null,
      order: issue.order,
      supplement: issue.supplement === '' ? null : issue.supplement,
      year: issue.year,
    })
    if (target === null) return

    if (target === 'cover' || target === 'pdf') {
      const container = (target === 'cover' ? coverRef : pdfRef).current
      if (container !== null) getFirstFileControl(container)?.focus()
    } else {
      focusNumberField(target)
    }
  })

  // A free order for a taken one: filled in and saved (26d, as 24d).
  const applyFreeOrder = (value: number) => {
    isOrderFollowingRef.current = false
    lastNumberFieldRef.current = 'order'
    form.update({ name: fields.order.name, value: String(value) })
    isFlushOnChangeRef.current = true
    focusNumberField('order')
  }

  // A new issue has no number until one is confirmed: the next free one is
  // offered, filled in and saved on a click (log 0034, design 26c).
  const numberSuggestion = getIssueNumberSuggestion({
    currentYear,
    order: shownValues.order,
    supplement: shownValues.supplement,
    takenOrdersByYear,
    year: shownValues.year,
  })
  const applyNumberSuggestion = (suggestion: IssueNumberSuggestion) => {
    if (suggestion.kind !== 'order') {
      form.update({ name: fields.year.name, value: String(suggestion.year) })
    }
    if (suggestion.kind === 'year') {
      lastNumberFieldRef.current = 'year'
    } else {
      lastNumberFieldRef.current = 'order'
      // A computed order follows the year, as one set by the year does.
      isOrderFollowingRef.current = true
      form.update({ name: fields.order.name, value: String(suggestion.order) })
    }
    isFlushOnChangeRef.current = true
    focusNumberField(suggestion.kind === 'year' ? 'year' : 'order')
  }

  // The line under Rok and Pořadí v roce: a free order for a taken number
  // first, then the offer with what it offers (26c, 26d).
  const renderNumberOffer = () => {
    if (isReadOnly) return null

    if (isNumberTaken && supplement === null && freeOrder !== null) {
      return (
        <ButtonLink onClick={() => applyFreeOrder(freeOrder)} type={'button'}>
          Použít {freeOrder}
        </ButtonLink>
      )
    }

    if (numberSuggestion === null) return null

    // Copy k5m0j1ag: „Další“ continues after the last order without hinting
    // at a gap; „Rok:“ stays true in an editor left open over New Year.
    const { intro, value } =
      numberSuggestion.kind === 'number'
        ? {
            intro: 'Další číslo:',
            value: `${numberSuggestion.order}/${numberSuggestion.year}`,
          }
        : numberSuggestion.kind === 'order'
          ? {
              intro: `Další pořadí pro rok ${numberSuggestion.year}:`,
              value: String(numberSuggestion.order),
            }
          : { intro: 'Rok:', value: String(numberSuggestion.year) }

    return (
      <>
        <span className={styles.numberOfferIntro}>{intro}</span>
        <ButtonLink
          onClick={() => applyNumberSuggestion(numberSuggestion)}
          type={'button'}
        >
          Použít {value}
        </ButtonLink>
      </>
    )
  }

  // What still uploads and what stays (26c); once none runs, how it ended
  // (copy 2j4knkrm).
  const renderLeaveDialog = ({
    failureCountsAtOpen,
  }: NonNullable<typeof pendingLeave>) => {
    const isUploading = coverUpload.isUploading || pdfUpload.isUploading
    const replacingFiles: IssueFiles = {
      cover: coverUpload.upload?.replaces ?? false,
      pdf: pdfUpload.upload?.replaces ?? false,
    }
    const failedFiles: IssueFiles = {
      cover: coverUpload.failureCount > failureCountsAtOpen.cover,
      pdf: pdfUpload.failureCount > failureCountsAtOpen.pdf,
    }
    const failedReplacements: IssueFiles = {
      cover: failedFiles.cover && (coverUpload.failure?.replaces ?? false),
      pdf: failedFiles.pdf && (pdfUpload.failure?.replaces ?? false),
    }
    const kept = isUploading
      ? formatIssueFilesSentence(replacingFiles, ORIGINAL_STAYS_SENTENCE)
      : formatIssueFilesSentence(failedReplacements, ORIGINAL_STAYED_SENTENCE)

    return (
      <CancelUploadDialog
        isUploading={isUploading}
        onLeave={leaveDespiteUploads}
        onStay={stayDespiteUploads}
      >
        <AdminModalDescription>
          {isUploading
            ? formatIssueFilesSentence(uploadingFiles, UPLOADING_SENTENCE)
            : (formatIssueFilesSentence(failedFiles, FAILED_SENTENCE) ??
              'Nahrávání je dokončeno.')}
        </AdminModalDescription>
        {kept !== null && <AdminModalDescription>{kept}</AdminModalDescription>}
      </CancelUploadDialog>
    )
  }

  // Under a field: a refused pick, or a failed upload with what to do next
  // (26d). A failed replacement keeps the stored file above it.
  const renderFileProblem = (
    kind: keyof IssueFiles,
    failedFileName: string,
  ) => {
    const fileUpload = kind === 'cover' ? coverUpload : pdfUpload
    const inputRef = kind === 'cover' ? coverInputRef : pdfInputRef
    if (fileUpload.failure === null) {
      return (
        fileUpload.rejection !== null && (
          <div id={rejectionIds[kind]}>
            <ErrorMessage>{fileUpload.rejection}</ErrorMessage>
          </div>
        )
      )
    }
    const { failure } = fileUpload
    return (
      <FailedFile>
        <FailedFileName>{failedFileName}</FailedFileName>
        <ErrorMessage>{failure.sentence}</ErrorMessage>
        {failure.replaces && (
          <p className={styles.uploaded}>{ORIGINAL_STAYED_SENTENCE[kind]}</p>
        )}
        {!isLocked && !fileUpload.isCancelling && (
          <div className={styles.fileActions}>
            {failure.canRetry && (
              <ButtonLink onClick={fileUpload.retry} type={'button'}>
                Zkusit znovu
              </ButtonLink>
            )}
            <ButtonLink
              onClick={() => inputRef.current?.click()}
              type={'button'}
            >
              Vybrat jiný soubor
            </ButtonLink>
          </div>
        )}
      </FailedFile>
    )
  }

  // Úpravu přebírá … in its paragraphs (26l).
  const [holdTakenLead = '', ...holdTakenRest] =
    holdLoss?.dialog === 'taken'
      ? formatIssueHoldTakenDescription({
          now,
          savedAt: hasSaved ? savedAt : null,
          unsentLabels: holdLoss.unsentLabels,
        })
      : []

  return (
    <AdminPage measure={'form'}>
      <header className={styles.header}>
        <div className={styles.title}>
          <div className={styles.titleLine}>
            <PageTitle>{title}</PageTitle>
            {/* A deleted issue has no state (26m). */}
            {!isDeleted && (
              <StatusTag state={issue.submission?.state ?? 'draft'} />
            )}
          </div>
          {renderSaveLine()}
        </div>
        {/* Sends what waits, then leaves (24e). */}
        <LinkButton
          onClick={handleClose}
          state={closeReturn.state}
          to={closeReturn.href}
          variant={'outline'}
        >
          Zavřít
        </LinkButton>
      </header>

      {editorSentence !== null && !isDeleted && (
        <p className={styles.sentence}>{editorSentence}</p>
      )}

      {readOnlyNotice !== null && (
        <AdminParagraph>{readOnlyNotice}</AdminParagraph>
      )}

      {/* Deleted, the details are only here; the files went with the issue
          (26m; copy rvp9ojsm). */}
      {isDeleted && (
        <Callout className={styles.deletedWarning} tone={'warning'}>
          <div className={styles.deletedContent}>
            <p className={styles.deletedTitle}>
              Údaje čísla zůstaly jen v tomto editoru.
            </p>
            <p className={styles.deletedAdvice}>
              Než stránku obnovíte, opustíte nebo editor zavřete, poznamenejte
              si je.
            </p>
            <p className={styles.deletedAdvice}>
              Soubory PDF a obálky byly smazány.
            </p>
          </div>
        </Callout>
      )}

      {pendingLeave !== null && renderLeaveDialog(pendingLeave)}

      {deletion?.isDialogOpen && (
        <ContentDeletedDialog
          onOpenList={() =>
            navigate(listReturn.href, { state: listReturn.state })
          }
          onStay={() =>
            setDeletion((current) =>
              current === null ? null : { ...current, isDialogOpen: false },
            )
          }
        >
          <AdminModalTitle>Číslo bylo smazáno</AdminModalTitle>
          <AdminModalDescription>
            Číslo už nelze upravovat. Údaje zůstanou vidět jen do obnovení
            stránky, odchodu nebo zavření editoru. Soubory PDF a obálky byly
            smazány.
          </AdminModalDescription>
          {deletion.unsentLabels.length > 0 && (
            <AdminModalDescription>
              {`Některé změny údajů se nestihly uložit. ${formatUnsavedIssueFields(deletion.unsentLabels)}`}
            </AdminModalDescription>
          )}
          <AdminModalDescription>
            Před odchodem na seznam si poznamenejte údaje.
          </AdminModalDescription>
        </ContentDeletedDialog>
      )}

      {holdLoss?.dialog === 'taken' && !isDeleted && (
        <HoldTakenDialog
          holderName={holdLoss.holderName}
          onOpenDetail={() =>
            navigate(closeReturn.href, { state: closeReturn.state })
          }
          onStay={closeHoldLossDialog}
        >
          <AdminModalDescription>{holdTakenLead}</AdminModalDescription>
          {holdTakenRest.map((paragraph) => (
            <AdminModalDescription key={paragraph}>
              {paragraph}
            </AdminModalDescription>
          ))}
          {holdLoss.unsentLabels.length > 0 && (
            <AdminModalDescription>
              Před otevřením detailu si poznamenejte neuložené údaje.
            </AdminModalDescription>
          )}
        </HoldTakenDialog>
      )}
      {holdLoss?.dialog === 'changed' &&
        editHold.state.status === 'changed' && (
          <ContentChangedDialog
            canReload={canReloadChanged}
            onClose={closeHoldLossDialog}
            onOpenDetail={() =>
              navigate(closeReturn.href, { state: closeReturn.state })
            }
            onReload={reload}
          >
            <AdminModalTitle>Číslo se mezitím změnilo</AdminModalTitle>
            <AdminModalDescription>
              {formatIssueChangedDescription({
                awayMilliseconds: editHold.state.awayMilliseconds,
                now: new Date(),
                savedAt: hasSaved ? savedAt : null,
              })}
            </AdminModalDescription>
            <AdminModalDescription>
              {formatUnsavedIssueFields(holdLoss.unsentLabels)}
            </AdminModalDescription>
            <AdminModalDescription>
              {canReloadChanged
                ? 'Před načtením aktuální verze si poznamenejte neuložené údaje.'
                : 'Před otevřením detailu si poznamenejte neuložené údaje.'}
            </AdminModalDescription>
            <ContentChangedDialogActions />
          </ContentChangedDialog>
        )}

      {/* Someone else's edit, only the Coordinator's to take (24g). */}
      {editHold.state.status === 'held-by-other' && isApprover && (
        <EditHoldDialog
          content={'issue'}
          holder={editHold.state.holder}
          key={editHold.attempt}
          kind={'take-over'}
          onCancel={() =>
            navigate(closeReturn.href, { state: closeReturn.state })
          }
          onConfirm={() => void editHold.takeOver()}
        />
      )}
      {editHold.state.status === 'own-other-tab' && (
        <EditHoldDialog
          content={'issue'}
          key={editHold.attempt}
          kind={'other-tab'}
          onCancel={() =>
            navigate(closeReturn.href, { state: closeReturn.state })
          }
          onConfirm={() => void editHold.takeOver()}
        />
      )}

      <FormProvider context={form.context}>
        <Form
          method={'post'}
          {...formProps}
          // Leaving a field saves at once (24e).
          onBlur={() => void autosave.flush()}
          onChangeCapture={markInteracted}
          onClickCapture={markInteracted}
          onInputCapture={markInteracted}
          onSubmit={handleSubmit}
          ref={formRef}
        >
          <AuthenticityTokenInput />
          <input
            name={fields.editTabId.name}
            type={'hidden'}
            value={editHold.tabId ?? ''}
          />

          {/* The files left, the details right, as on the detail (26b, 26c). */}
          <AdminDetailLayout>
            <AdminDetailMain>
              <AdminDetailSection>
                <AdminDetailSectionTitle>Soubory</AdminDetailSectionTitle>
                <div className={styles.files}>
                  {/* *Nahradit* and *Vybrat jiný soubor* open these. */}
                  <input
                    accept={'image/*'}
                    form={''}
                    hidden
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0]
                      event.currentTarget.value = ''
                      if (file !== undefined) coverUpload.pick(file)
                    }}
                    ref={coverInputRef}
                    type={'file'}
                  />
                  <input
                    accept={'application/pdf'}
                    form={''}
                    hidden
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0]
                      event.currentTarget.value = ''
                      if (file !== undefined) pdfUpload.pick(file)
                    }}
                    ref={pdfInputRef}
                    type={'file'}
                  />

                  {/* Deleted, the files went with the issue: no cover
                      preview and nothing to pick (26m). */}
                  <figure className={styles.cover} ref={coverRef}>
                    {coverUpload.upload?.previewUrl ? (
                      // The picked cover, dimmed until it saves; the stored
                      // one stays with the issue meanwhile (26c).
                      <img
                        alt={''}
                        className={clsx(styles.coverImage, styles.uploading)}
                        src={coverUpload.upload.previewUrl}
                      />
                    ) : coverUpload.failure !== null &&
                      !coverUpload.failure.replaces ? (
                      renderFileProblem('cover', coverUpload.failure.fileName)
                    ) : isDeleted ? null : issue.cover === null ? (
                      <>
                        <FileDropField
                          accept={'image/*'}
                          errorId={
                            coverUpload.rejection === null
                              ? undefined
                              : rejectionIds.cover
                          }
                          isDisabled={isLocked || coverUpload.isCancelling}
                          onPick={coverUpload.pick}
                          shape={'page'}
                        >
                          <FileDropFieldLabel>Vybrat obálku</FileDropFieldLabel>
                          <FileDropFieldHint>
                            nebo ji sem přetáhněte · obrázek do 5 MB
                          </FileDropFieldHint>
                        </FileDropField>
                        {renderFileProblem('cover', '')}
                      </>
                    ) : (
                      <>
                        <Image
                          {...issue.cover.sources}
                          alt={issue.cover.altText}
                          className={styles.coverImage}
                          // As on the detail: a 440 px section from a 472 px window.
                          sizes={'(width >= 472px) 220px, 100vw'}
                        />
                        {renderFileProblem(
                          'cover',
                          coverUpload.failure?.fileName ?? '',
                        )}
                      </>
                    )}
                    {/* The row and *Nahradit* take one slot, so the caption
                        stays put when the upload ends. */}
                    {coverUpload.upload !== null ? (
                      <UploadStatus
                        cancelLabel={'Zrušit nahrávání obálky'}
                        onCancel={() => void coverUpload.cancel()}
                      />
                    ) : (
                      issue.cover !== null &&
                      !coverUpload.failure?.replaces &&
                      !isLocked &&
                      !coverUpload.isCancelling && (
                        <div className={styles.fileActions}>
                          <ButtonLink
                            onClick={() => coverInputRef.current?.click()}
                            type={'button'}
                          >
                            Nahradit
                          </ButtonLink>
                        </div>
                      )
                    )}
                    <figcaption className={styles.caption}>Obálka</figcaption>
                    <span className={'screen-reader-only'} role={'status'}>
                      {coverUpload.announcement}
                    </span>
                  </figure>

                  {/* The PDF card as on the detail (26b); without a PDF the
                      dashed field stands in it (26c, 26d). */}
                  <article className={styles.pdf} ref={pdfRef}>
                    <h3 className={styles.caption}>PDF</h3>
                    {pdfUpload.upload !== null ? (
                      <>
                        {/* The name it has, or the one picked: publish
                            names it by the number (26c, log 0039). */}
                        <p className={styles.pdfName}>
                          {issue.pdf?.fileName ?? pdfUpload.upload.fileName}
                        </p>
                        <p className={styles.uploaded}>
                          vybráno jako {pdfUpload.upload.fileName}
                        </p>
                        <UploadStatus
                          cancelLabel={'Zrušit nahrávání PDF'}
                          onCancel={() => void pdfUpload.cancel()}
                        />
                      </>
                    ) : pdfUpload.failure !== null &&
                      !pdfUpload.failure.replaces ? (
                      renderFileProblem('pdf', pdfUpload.failure.fileName)
                    ) : issue.pdf === null && isDeleted ? null : issue.pdf ===
                      null ? (
                      <>
                        <FileDropField
                          accept={'application/pdf'}
                          errorId={
                            pdfUpload.rejection === null
                              ? undefined
                              : rejectionIds.pdf
                          }
                          isDisabled={isLocked || pdfUpload.isCancelling}
                          onPick={pdfUpload.pick}
                        >
                          <FileDropFieldLabel>Vybrat PDF</FileDropFieldLabel>
                          <FileDropFieldHint>
                            nebo ho sem přetáhněte · nejvýš 10 MB
                          </FileDropFieldHint>
                        </FileDropField>
                        {renderFileProblem('pdf', '')}
                      </>
                    ) : (
                      <>
                        {/* Without its name, before publish, the name it was
                            uploaded under (logs 0033, 0039). */}
                        <p className={styles.pdfName}>
                          {issue.pdf.fileName ?? issue.pdf.originalFileName}
                        </p>
                        <p className={styles.uploaded}>
                          nahráno {issue.pdf.uploadedAt}
                          {issue.pdf.fileName !== null &&
                            issue.pdf.originalFileName !== null && (
                              <> jako {issue.pdf.originalFileName}</>
                            )}
                        </p>
                        {!isLocked &&
                          !pdfUpload.failure?.replaces &&
                          !pdfUpload.isCancelling && (
                            <div className={styles.fileActions}>
                              <ButtonLink
                                onClick={() => pdfInputRef.current?.click()}
                                type={'button'}
                              >
                                Nahradit
                              </ButtonLink>
                            </div>
                          )}
                        {renderFileProblem(
                          'pdf',
                          pdfUpload.failure?.fileName ?? '',
                        )}
                      </>
                    )}
                    <span className={'screen-reader-only'} role={'status'}>
                      {pdfUpload.announcement}
                    </span>
                  </article>
                </div>
              </AdminDetailSection>
            </AdminDetailMain>

            <AdminDetailAside>
              <AdminDetailSection>
                <AdminDetailSectionTitle>Údaje</AdminDetailSectionTitle>
                <fieldset className={styles.lock} disabled={isLocked}>
                  <div className={styles.numberGroup}>
                    <div className={styles.number}>
                      <TextField
                        errors={withUnsavedChange('year')}
                        id={fields.year.id}
                        required={fields.year.required}
                      >
                        <TextFieldLabel>Rok</TextFieldLabel>
                        <TextFieldControl
                          {...getInputProps(fields.year, { type: 'text' })}
                          inputMode={'numeric'}
                          onInput={handleYearInput}
                        />
                      </TextField>
                      <TextField
                        errors={withUnsavedChange('order')}
                        id={fields.order.id}
                        required={fields.order.required}
                      >
                        <TextFieldLabel>Pořadí v roce</TextFieldLabel>
                        <TextFieldControl
                          {...getInputProps(fields.order, { type: 'text' })}
                          inputMode={'numeric'}
                          onInput={handleOrderInput}
                        />
                      </TextField>
                    </div>
                    <div className={styles.numberOffer}>
                      {renderNumberOffer()}
                    </div>
                  </div>
                  <TextField
                    errors={fields.name.errors}
                    id={fields.name.id}
                    required={fields.name.required}
                  >
                    <TextFieldLabel>Název</TextFieldLabel>
                    <TextFieldControl
                      {...getInputProps(fields.name, { type: 'text' })}
                    />
                    <TextFieldHint>
                      Bez roku. Rok se k názvu přidá automaticky.
                    </TextFieldHint>
                  </TextField>
                  <TextField
                    errors={withUnsavedChange('supplement')}
                    id={fields.supplement.id}
                    required={fields.supplement.required}
                  >
                    <TextFieldLabel>Doplněk</TextFieldLabel>
                    <TextFieldControl
                      {...getInputProps(fields.supplement, { type: 'text' })}
                      onInput={handleSupplementInput}
                      placeholder={'Nepovinné'}
                    />
                    <TextFieldHint>
                      Název samostatně vytištěné části, která se do čísla
                      nevešla. Zadejte rok a pořadí čísla, ke kterému patří.
                    </TextFieldHint>
                  </TextField>
                  {/* Only the Coordinator chooses the author (26c, as 25c). */}
                  {authors !== null && (
                    <Select
                      errors={fields.authorId.errors}
                      id={fields.authorId.id}
                      required={fields.authorId.required}
                    >
                      <SelectLabel>Autor</SelectLabel>
                      <SelectControl {...getSelectProps(fields.authorId)}>
                        {authors.map((author) => (
                          <option key={author.id} value={author.id}>
                            {author.name}
                          </option>
                        ))}
                      </SelectControl>
                    </Select>
                  )}
                </fieldset>

                {/* What a reader sees, under a line, as 26c draws it. */}
                <dl className={styles.webPreview}>
                  <dt className={styles.webPreviewLabel}>Na webu jako</dt>
                  {webPreview.title !== null && (
                    <dd>
                      {webPreview.title}
                      {webPreview.orderLabel !== null && (
                        <span className={styles.tertiary}>
                          {' '}
                          · {webPreview.orderLabel}
                        </span>
                      )}
                    </dd>
                  )}
                  {webPreview.address !== null && (
                    <dd className={styles.tertiary}>{webPreview.address}</dd>
                  )}
                  {webPreview.missingNote !== null && (
                    <dd className={styles.tertiary}>
                      {webPreview.missingNote}
                    </dd>
                  )}
                </dl>
              </AdminDetailSection>
            </AdminDetailAside>
          </AdminDetailLayout>
        </Form>
      </FormProvider>
    </AdminPage>
  )
}
