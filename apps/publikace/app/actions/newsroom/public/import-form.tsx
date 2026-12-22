import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DropZone } from '@vednemesicnik/ui/public/drop-zone/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { LabelButton } from '@vednemesicnik/ui/public/label-button/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_LOCK_MARK,
  PENDING_WAIT_EVENT,
  pendingLockStyle,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { summaryTitle } from '../../../domain/public/article-form.ts'
import {
  CHOOSE_BOTH_AGAIN,
  CHOOSE_OTHER_SHEET_LABEL,
  CHOOSE_SHEET_HINT,
  CHOOSE_SHEET_LABEL,
  formatSheetSize,
  IMPORT_INSTRUCTION,
  IMPORT_LABEL,
  IMPORT_PENDING_LABEL,
} from '../../../domain/public/roster-import-page.ts'
import {
  checkSheetFile,
  missingSheetMessage,
  readSheet,
  type SheetKind,
  sheetLabel,
} from '../../../domain/public/roster-sheets.ts'

export type SheetErrors = Partial<Record<SheetKind, string>>

export type ImportFormProps = {
  action: string
  cancelHref: string
  csrfToken: string
  /** The server's refusal of the files sent; the browser keeps none of them after it. */
  errors: SheetErrors
}

const KINDS: readonly SheetKind[] = ['contacts', 'roles']

const SUMMARY_ID = 'import-summary'

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

const instructionStyle = css({ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 })

const textStyle = css({ flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' })

const fileNameStyle = css({ color: 'var(--text-primary)', display: 'block', fontWeight: 500 })

const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

const againStyle = css({ margin: 0 })

function fieldId(kind: SheetKind): string {
  return `sheet-${kind}`
}

function refusedKinds(errors: SheetErrors): SheetKind[] {
  return KINDS.filter((kind) => errors[kind] !== undefined)
}

/**
 * The two files of the import (`16j`). In the browser each is checked as soon as it is chosen, by
 * the server's own rules, so the other one stays chosen; what is wrong with it stands at its field
 * and is read out. The summary on top belongs to a submit and stays until the next one, so that
 * choosing a file never moves the fields under the pointer. Without the runtime the server checks
 * both.
 */
export const ImportForm = clientEntry(
  import.meta.url,
  function ImportForm(handle: Handle<ImportFormProps>) {
    let chosen: Partial<Record<SheetKind, { name: string; size: number }>> = {}
    let errors: SheetErrors = { ...handle.props.errors }
    /** The fields the summary names, those the last submit was refused for. */
    let summed = refusedKinds(handle.props.errors)
    let isRefusedByServer = summed.length > 0
    /** What is wrong with the file just chosen, for a screen reader. */
    let announcement = ''
    let shownErrors = handle.props.errors
    let over: SheetKind | null = null
    let isPending = false
    let inputs: Partial<Record<SheetKind, HTMLInputElement>> = {}
    let summary: HTMLElement | null = null

    /** The file now in the field: its name at once, what is wrong with it once it is read. */
    async function onChosen(kind: SheetKind): Promise<void> {
      let file = inputs[kind]?.files?.[0]
      delete errors[kind]
      announcement = ''
      if (file === undefined) {
        delete chosen[kind]
        handle.update()
        return
      }
      chosen[kind] = { name: file.name, size: file.size }
      let refusal = checkSheetFile(kind, file)
      if (refusal !== null) return refuse(kind, refusal)
      handle.update()

      let check = readSheet(kind, new Uint8Array(await file.arrayBuffer()))
      /* Another file may have been chosen while this one was read. */
      if (check.ok || inputs[kind]?.files?.[0] !== file) return
      refuse(kind, check.message)
    }

    function refuse(kind: SheetKind, message: string): void {
      errors[kind] = message
      announcement = `${sheetLabel(kind)}: ${message}`
      handle.update()
    }

    function onDrag(kind: SheetKind, event: DragEvent, isEntering: boolean): void {
      if (isPending) return
      event.preventDefault()
      over = isEntering ? kind : null
      handle.update()
    }

    function onDrop(kind: SheetKind, event: DragEvent): void {
      if (isPending) return
      event.preventDefault()
      over = null
      let file = event.dataTransfer?.files[0]
      let input = inputs[kind]
      if (file !== undefined && input !== undefined) {
        /* One file for one field, however many were dropped. */
        let transfer = new DataTransfer()
        transfer.items.add(file)
        input.files = transfer.files
        void onChosen(kind)
      }
      handle.update()
    }

    function onSubmit(event: Event): void {
      for (let kind of KINDS) {
        if (inputs[kind]?.files?.length === 0) errors[kind] = missingSheetMessage(kind)
      }
      summed = refusedKinds(errors)
      isRefusedByServer = false
      announcement = ''
      handle.update()
      if (summed.length === 0) return
      event.preventDefault()
      handle.queueTask(() => summary?.focus())
    }

    function sheetField(kind: SheetKind) {
      let file = chosen[kind]
      return (
        <Field error={errors[kind]} id={fieldId(kind)} isRequired key={kind}>
          <FieldLabel>{sheetLabel(kind)}</FieldLabel>
          <DropZone
            isGrowing
            isOver={over === kind}
            isWrapping
            mix={[
              on<HTMLLabelElement, 'dragenter'>('dragenter', (event) => onDrag(kind, event, true)),
              on<HTMLLabelElement, 'dragover'>('dragover', (event) => onDrag(kind, event, true)),
              on<HTMLLabelElement, 'dragleave'>('dragleave', (event) => onDrag(kind, event, false)),
              on<HTMLLabelElement, 'drop'>('drop', (event) => onDrop(kind, event)),
            ]}
          >
            <input
              accept=".csv,text/csv"
              aria-describedby={errors[kind] === undefined ? undefined : `${fieldId(kind)}-error`}
              aria-invalid={errors[kind] === undefined ? undefined : 'true'}
              aria-label={sheetLabel(kind)}
              disabled={isPending}
              id={fieldId(kind)}
              mix={[
                on<HTMLInputElement, 'change'>('change', () => void onChosen(kind)),
                ref((node) => {
                  let input = node as HTMLInputElement
                  inputs[kind] = input
                  /* Chosen before the runtime came, or kept by the browser on the way back. */
                  if (input.files?.length === 1) handle.queueTask(() => void onChosen(kind))
                }),
              ]}
              name={kind}
              required
              type="file"
            />
            {file === undefined ? (
              <span mix={textStyle}>{CHOOSE_SHEET_HINT}</span>
            ) : (
              <span mix={textStyle}>
                <span mix={fileNameStyle}>{file.name}</span>
                <small>{formatSheetSize(file.size)}</small>
              </span>
            )}
            <LabelButton size="sm" variant="outline">
              {file === undefined ? CHOOSE_SHEET_LABEL : CHOOSE_OTHER_SHEET_LABEL}
            </LabelButton>
          </DropZone>
        </Field>
      )
    }

    return () => {
      let props = handle.props
      if (props.errors !== shownErrors) {
        shownErrors = props.errors
        errors = { ...props.errors }
        summed = refusedKinds(errors)
        isRefusedByServer = summed.length > 0
        announcement = ''
        /* The runtime keeps the input it reuses with its files, which a browser that loaded the
           page anew would have dropped: both answers ask for both files again. */
        chosen = {}
        handle.queueTask(() => {
          for (let kind of KINDS) {
            let input = inputs[kind]
            if (input !== undefined) input.value = ''
          }
          if (isRefusedByServer) summary?.focus()
        })
      }

      return (
        <form
          action={props.action}
          encType="multipart/form-data"
          method="post"
          {...returnMark(props.cancelHref)}
          mix={[
            formStyle,
            on<HTMLFormElement, 'submit'>('submit', onSubmit),
            ref((node, signal) => {
              node.addEventListener(
                PENDING_WAIT_EVENT,
                (event) => {
                  isPending = (event as CustomEvent<boolean>).detail
                  handle.update()
                },
                { signal },
              )
            }),
          ]}
          noValidate
        >
          <input name="_csrf" type="hidden" value={props.csrfToken} />
          {summed.length === 0 ? null : (
            <div
              autofocus={Object.keys(props.errors).length > 0 ? true : undefined}
              id={SUMMARY_ID}
              mix={ref((node) => {
                summary = node as HTMLElement
              })}
              tabIndex={-1}
            >
              <Callout tone="error">
                <CalloutTitle>{summaryTitle(summed.length)}</CalloutTitle>
                <CalloutList>
                  {summed.map((kind) => (
                    <li key={kind}>
                      <a href={`#${fieldId(kind)}`}>{sheetLabel(kind)}</a>
                    </li>
                  ))}
                </CalloutList>
                {isRefusedByServer ? <p mix={againStyle}>{CHOOSE_BOTH_AGAIN}</p> : null}
              </Callout>
            </div>
          )}
          <p mix={instructionStyle}>{IMPORT_INSTRUCTION}</p>
          <div class="vdm-sr-only" role="alert">
            {announcement}
          </div>
          <RequiredLegend />
          {KINDS.map(sheetField)}
          <div mix={actionsStyle}>
            <PendingSubmit label={IMPORT_LABEL} pendingLabel={IMPORT_PENDING_LABEL} size="md" />
            <ButtonLink
              href={props.cancelHref}
              {...PENDING_LOCK_MARK}
              mix={pendingLockStyle}
              variant="ghost"
            >
              Zrušit
            </ButtonLink>
          </div>
        </form>
      )
    }
  },
)
