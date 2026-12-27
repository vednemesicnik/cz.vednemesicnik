import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CharacterCount } from '@vednemesicnik/ui/public/character-count/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { keptLength } from '@vednemesicnik/ui/public/kept-text.ts'
import {
  PENDING_WAIT_EVENT,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RepeatedFields } from '@vednemesicnik/ui/public/repeated-fields/component.tsx'
import { RepeatedFieldsLimit } from '@vednemesicnik/ui/public/repeated-fields-limit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  checkTask,
  DEADLINE_INVALID,
  DESCRIPTION_MAX_LENGTH,
  EARLIEST_DEADLINE,
  lineLength,
  type LinkInput,
  LINKS_LIMIT,
  LINKS_MAX,
  readTaskInput,
  summaryMessage,
  summaryTitle,
  TASK_FIELDS,
  type TaskFieldError,
  type TaskFieldKey,
  type TaskInput,
  TITLE_MAX_LENGTH,
} from '../../../domain/public/task-form.ts'
import { LinkCard, linkCardTitleId } from './link-card.tsx'
import {
  ADD_LINK_INTENT,
  DESTINATION_FIELD,
  type Destination,
  fieldId,
} from './task-form-fields.ts'

export type TaskFormProps = {
  action: string
  /** What the form sends back as it got it: its one-time key, or the version it edits. */
  carried: { name: string; value: string }
  /** Why the board takes no change any more (`15b`); its button is locked then. */
  closedNote: string | null
  csrfToken: string
  /** `null` in an edit, which leaves the task where it is. */
  destination: Destination | null
  errors: readonly TaskFieldError[]
  /** What the server's answer starts on after it added a card or took one away. */
  focus: 'add-link' | { card: number; part: 'title' | 'url' } | null
  /** Who sees the task, over the button; `null` where it is seen already. */
  notice: string | null
  submit: { label: string; pendingLabel: string }
  values: TaskInput
}

type Card = LinkInput & { key: number }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '24px' })

const defaultSubmitStyle = css({ display: 'none' })

const dayStyle = css({ maxWidth: '220px' })

const noticeStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

const ADD_LINK_ID = 'task-add-link'

/**
 * Whether the date is typed only in part or does not exist, as 31. 2. The browser sends such a
 * field as empty, which would leave the deadline out without a word.
 */
function hasUnfinishedDate(form: HTMLFormElement): boolean {
  let field = form.elements.namedItem(TASK_FIELDS.dueOn)
  return field instanceof HTMLInputElement && field.validity.badInput
}

/**
 * The form of a task, a new one (`15a`, `15d`) or one being edited (`15c`), with its errors
 * (`15b`).
 *
 * In the browser it checks the fields by the server's own rules before anything is sent, counts
 * what is typed, and adds and removes the cards of the links without a round trip. Without the
 * runtime it is an ordinary form, whose _Přidat odkaz_ and _Odebrat_ the server answers by drawing
 * it again.
 */
export const TaskForm = clientEntry(
  import.meta.url,
  function TaskForm(handle: Handle<TaskFormProps>) {
    let { values } = handle.props
    let cards: Card[] = values.links.map((link, index) => ({ ...link, key: index + 1 }))
    let nextKey = cards.length + 1
    let titleLength = lineLength(values.title)
    let descriptionLength = keptLength(values.description)
    let errors = handle.props.errors
    let shownErrors = handle.props.errors
    let shownClosedNote = handle.props.closedNote
    let isPending = false
    let form: HTMLFormElement | null = null
    let message: HTMLElement | null = null

    function focusById(id: string): void {
      handle.queueTask(() => document.getElementById(id)?.focus())
    }

    function addCard(): void {
      cards = [...cards, { key: nextKey++, label: '', url: '' }]
      handle.update()
      focusById(fieldId(`link-${cards.length}-url`))
    }

    function removeCard(key: number): void {
      let index = cards.findIndex((card) => card.key === key)
      cards = cards.filter((card) => card.key !== key)
      /* The numbers the errors go by have moved. */
      errors = []
      handle.update()
      /* To the card that took its place, else the last one, else the button that adds one. */
      focusById(
        cards.length === 0 ? ADD_LINK_ID : linkCardTitleId(Math.min(index + 1, cards.length)),
      )
    }

    function onSubmit(event: Event): void {
      if (form === null) return
      let check = checkTask(readTaskInput(new FormData(form)))
      errors = check.ok ? [] : check.errors
      if (hasUnfinishedDate(form))
        errors = [...errors, { key: 'due-on', message: DEADLINE_INVALID }]
      handle.update()
      if (errors.length === 0) return
      event.preventDefault()
      handle.queueTask(() => message?.focus())
    }

    return () => {
      let props = handle.props
      if (props.errors !== shownErrors || props.closedNote !== shownClosedNote) {
        shownErrors = props.errors
        shownClosedNote = props.closedNote
        errors = props.errors
        if (errors.length > 0 || shownClosedNote !== null) {
          handle.queueTask(() => message?.focus())
        }
      }
      let isLocked = isPending || props.closedNote !== null
      let hasMessage = props.closedNote !== null || errors.length > 0
      let errorFor = (key: TaskFieldKey) => errors.find((error) => error.key === key)?.message

      return (
        <form
          action={props.action}
          method="post"
          mix={[
            formStyle,
            on<HTMLFormElement, 'submit'>('submit', onSubmit),
            ref((node, signal) => {
              form = node as HTMLFormElement
              form.addEventListener(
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
          {/* Enter submits through the first submit button, which would otherwise be _Odebrat_ or
              _Přidat odkaz_. */}
          <button
            aria-hidden="true"
            disabled={isLocked}
            mix={defaultSubmitStyle}
            tabIndex={-1}
            type="submit"
          />
          <input name="_csrf" type="hidden" value={props.csrfToken} />
          <input name={props.carried.name} type="hidden" value={props.carried.value} />
          {hasMessage ? (
            <div
              autofocus={props.closedNote !== null || props.errors.length > 0 ? true : undefined}
              mix={ref((node) => {
                message = node as HTMLElement
              })}
              tabIndex={-1}
            >
              <Callout tone="error">
                {props.closedNote === null ? (
                  <>
                    <CalloutTitle>{summaryTitle(errors.length)}</CalloutTitle>
                    <CalloutList>
                      {errors.map((error) => (
                        <li key={error.key}>
                          <a href={`#${fieldId(error.key)}`}>{summaryMessage(error)}</a>
                        </li>
                      ))}
                    </CalloutList>
                  </>
                ) : (
                  props.closedNote
                )}
              </Callout>
            </div>
          ) : null}
          <RequiredLegend />
          <Field
            error={errorFor('title')}
            hint={
              <CharacterCount length={titleLength} limit={TITLE_MAX_LENGTH}>
                {tied`Jedna řádka: co je potřeba udělat.`}
              </CharacterCount>
            }
            id={fieldId('title')}
            isRequired
          >
            <FieldLabel>Název</FieldLabel>
            <FieldInput
              autocomplete="off"
              defaultValue={props.values.title}
              mix={on<HTMLInputElement, 'input'>('input', (event) => {
                titleLength = lineLength(event.currentTarget.value)
                handle.update()
              })}
              name={TASK_FIELDS.title}
            />
          </Field>
          <Field
            error={errorFor('description')}
            hint={
              <CharacterCount length={descriptionLength} limit={DESCRIPTION_MAX_LENGTH}>
                {tied`Prostý text. Adresy https:// se stanou odkazy.`}
              </CharacterCount>
            }
            id={fieldId('description')}
            isOptional
          >
            <FieldLabel>Popis</FieldLabel>
            <FieldTextarea
              defaultValue={props.values.description}
              mix={on<HTMLTextAreaElement, 'input'>('input', (event) => {
                descriptionLength = keptLength(event.currentTarget.value)
                handle.update()
              })}
              name={TASK_FIELDS.description}
              rows={6}
            />
          </Field>
          <FieldGroup
            error={errorFor('links')}
            hint={tied`Vlákno na Slacku, dokument nebo složka.`}
            id={fieldId('links')}
            isOptional
            tabIndex={-1}
          >
            <FieldGroupLegend>Odkazy</FieldGroupLegend>
            <RepeatedFields>
              {cards.map((card, index) => (
                <LinkCard
                  focusedPart={
                    typeof props.focus === 'object' && props.focus?.card === index + 1
                      ? props.focus.part
                      : null
                  }
                  isLocked={isPending}
                  key={card.key}
                  labelError={errorFor(`link-${index + 1}-label`)}
                  number={index + 1}
                  onRemove={() => removeCard(card.key)}
                  urlError={errorFor(`link-${index + 1}-url`)}
                  value={card}
                />
              ))}
              {cards.length >= LINKS_MAX ? (
                <RepeatedFieldsLimit>{LINKS_LIMIT}</RepeatedFieldsLimit>
              ) : (
                <Button
                  autofocus={props.focus === 'add-link' ? true : undefined}
                  disabled={isPending}
                  formNoValidate
                  id={ADD_LINK_ID}
                  mix={on('click', (event) => {
                    event.preventDefault()
                    addCard()
                  })}
                  name="intent"
                  size="sm"
                  type="submit"
                  value={ADD_LINK_INTENT}
                  variant="outline"
                >
                  Přidat odkaz
                </Button>
              )}
            </RepeatedFields>
          </FieldGroup>
          <Field
            error={errorFor('due-on')}
            hint={tied`Den, do kdy má být hotovo.`}
            id={fieldId('due-on')}
            isOptional
          >
            <FieldLabel>Termín</FieldLabel>
            <FieldInput
              defaultValue={props.values.dueOn}
              min={EARLIEST_DEADLINE}
              mix={dayStyle}
              name={TASK_FIELDS.dueOn}
              type="date"
            />
          </Field>
          {props.destination === null ? null : (
            <FieldGroup>
              <FieldGroupLegend>Kam</FieldGroupLegend>
              <RadioRowGroup>
                <RadioRow
                  defaultChecked={props.destination === 'backlog'}
                  name={DESTINATION_FIELD}
                  value="backlog"
                >
                  Do zásobníku
                  <RadioRowDetail>{tied`Zatím to není potřeba, nebo to není připravené.`}</RadioRowDetail>
                </RadioRow>
                <RadioRow
                  defaultChecked={props.destination === 'ready'}
                  name={DESTINATION_FIELD}
                  value="ready"
                >
                  {tied`Rovnou do sloupce K řešení`}
                  <RadioRowDetail>{tied`Je to potřeba teď. Úkol přijde na konec sloupce.`}</RadioRowDetail>
                </RadioRow>
              </RadioRowGroup>
            </FieldGroup>
          )}
          {props.notice === null ? null : <p mix={noticeStyle}>{props.notice}</p>}
          {props.closedNote === null ? (
            <PendingSubmit {...props.submit} size="full-width" />
          ) : (
            <Button disabled isFullWidth type="submit">
              {props.submit.label}
            </Button>
          )}
        </form>
      )
    }
  },
)
