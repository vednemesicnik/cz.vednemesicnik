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

/* As tall as the hint beside its button on a phone, and taller only for a long file name. */
const zoneStyle = css({
  height: 'auto',
  minHeight: '80px',
  '&:has(input[aria-invalid="true"])': { borderColor: 'var(--error)' },
})

const textStyle = css({ flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' })

const fileNameStyle = css({ color: 'var(--text-primary)', display: 'block', fontWeight: 500 })

const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

const againStyle = css({ margin: 0 })

function fieldId(kind: SheetKind): string {
  return `sheet-${kind}`
}

/**
 * The two files of the import (`16j`). In the browser each is checked as soon as it is chosen, by
 * the server's own rules, so the other one stays chosen; without the runtime the server checks
 * both.
 */
export const ImportForm = clientEntry(
  import.meta.url,
  function ImportForm(handle: Handle<ImportFormProps>) {
    let chosen: Partial<Record<SheetKind, { name: string; size: number }>> = {}
    let errors: SheetErrors = { ...handle.props.errors }
    let isRefused = Object.keys(handle.props.errors).length > 0
    let shownErrors = handle.props.errors
    let over: SheetKind | null = null
    let isPending = false
    let inputs: Partial<Record<SheetKind, HTMLInputElement>> = {}
    let summary: HTMLElement | null = null

    /** The file now in the field: its name at once, what is wrong with it once it is read. */
    async function onChosen(kind: SheetKind): Promise<void> {
      let file = inputs[kind]?.files?.[0]
      isRefused = false
      if (file === undefined) {
        delete chosen[kind]
        handle.update()
        return
      }
      chosen[kind] = { name: file.name, size: file.size }
      let refusal = checkSheetFile(kind, file)
      delete errors[kind]
      if (refusal !== null) errors[kind] = refusal
      handle.update()
      if (refusal !== null) return

      let check = readSheet(kind, new Uint8Array(await file.arrayBuffer()))
      /* Another file may have been chosen while this one was read. */
      if (check.ok || inputs[kind]?.files?.[0] !== file) return
      errors[kind] = check.message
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
        if (chosen[kind] === undefined) errors[kind] = missingSheetMessage(kind)
      }
      isRefused = false
      let hasErrors = KINDS.some((kind) => errors[kind] !== undefined)
      handle.update()
      if (!hasErrors) return
      event.preventDefault()
      handle.queueTask(() => summary?.focus())
    }

    function sheetField(kind: SheetKind) {
      let file = chosen[kind]
      return (
        <Field error={errors[kind]} id={fieldId(kind)} isRequired key={kind}>
          <FieldLabel>{sheetLabel(kind)}</FieldLabel>
          <DropZone
            isOver={over === kind}
            isWrapping
            mix={[
              zoneStyle,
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
                  inputs[kind] = node as HTMLInputElement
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
        isRefused = Object.keys(errors).length > 0
        /* The runtime keeps the input it reuses with its files, which a browser that loaded the
           page anew would have dropped: both answers ask for both files again. */
        chosen = {}
        handle.queueTask(() => {
          for (let kind of KINDS) {
            let input = inputs[kind]
            if (input !== undefined) input.value = ''
          }
          if (isRefused) summary?.focus()
        })
      }
      let refused = KINDS.filter((kind) => errors[kind] !== undefined)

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
          {refused.length === 0 ? null : (
            <div
              autofocus={Object.keys(props.errors).length > 0 ? true : undefined}
              id={SUMMARY_ID}
              mix={ref((node) => {
                summary = node as HTMLElement
              })}
              tabIndex={-1}
            >
              <Callout tone="error">
                <CalloutTitle>{summaryTitle(refused.length)}</CalloutTitle>
                <CalloutList>
                  {refused.map((kind) => (
                    <li key={kind}>
                      <a href={`#${fieldId(kind)}`}>{sheetLabel(kind)}</a>
                    </li>
                  ))}
                </CalloutList>
                {isRefused ? <p mix={againStyle}>{CHOOSE_BOTH_AGAIN}</p> : null}
              </Callout>
            </div>
          )}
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
