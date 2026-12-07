import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import {
  checkAuthors,
  type FieldError,
  fieldLabel,
  summaryTitle,
} from '../../../domain/public/article-form.ts'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import {
  type CalloutPart,
  CalloutParts,
} from '@vednemesicnik/ui/public/callout-parts/component.tsx'
import {
  AUTHOR_EMAIL_FIELD,
  AUTHOR_NAME_FIELD,
  type AuthorCardView,
  AuthorCards,
} from '../../../ui/public/author-cards/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_WAIT_EVENT,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { PageChangeDialogBody } from '../../../ui/public/page-change-dialog-body/component.tsx'

export type AuthorsFormProps = {
  action: string
  /** A refusal of Drive or of the account, in the dialog over the cards (`12y`). */
  callout: { text: readonly CalloutPart[]; title: readonly CalloutPart[] } | null
  cancelHref: string
  cards: readonly AuthorCardView[]
  confirmLabel: string
  csrfToken: string
  errors: readonly FieldError[]
  /**
   * After the final version: the cards keep their places and their number, nobody is added or
   * removed, and an address may not be one an agreed author has (`12y`).
   */
  isFinal: boolean
  /** What the dialog showed, which the answer checks: the article and its marking. */
  hidden: readonly { name: string; value: string }[]
  lead: string
  /** What saving sends and to whom, above the buttons, where the editor decides (`12y`). */
  note: string
  pendingLabel: string
}

/** The id of the summary over the cards, which a refused save focuses. */
export const AUTHORS_SUMMARY_ID = 'authors-summary'

const formStyle = css({ display: 'contents' })

const defaultSubmitStyle = css({ display: 'none' })

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
})

/**
 * The form of _Upravit autory_ (`12y`): the cards of `20a` in the dialog, the sentence over the
 * buttons and the buttons.
 *
 * In the browser it checks the cards by the rules of `20b` before anything is sent, keeps the
 * summary on top, adds and removes cards without a round trip, and waits through `PendingSubmit`,
 * whose wait it follows to lock _Odebrat_ and _Přidat autora_ too. A save the check refuses sends
 * nothing and starts no wait. Without the runtime it is an ordinary form, whose _Přidat autora_
 * and _Odebrat_ the server answers by drawing the cards again.
 */
export const AuthorsForm = clientEntry(
  import.meta.url,
  function AuthorsForm(handle: Handle<AuthorsFormProps>) {
    let cards: AuthorCardView[] = [...handle.props.cards]
    let nextKey = Math.max(0, ...cards.map((card) => card.key)) + 1
    let errors: readonly FieldError[] = handle.props.errors
    let shownErrors = handle.props.errors
    let isPending = false
    let form: HTMLFormElement | null = null
    let summary: HTMLElement | null = null

    function focusById(id: string): void {
      handle.queueTask(() => document.getElementById(id)?.focus())
    }

    function renumbered(next: AuthorCardView[]): AuthorCardView[] {
      return next.map((card, index) => ({ ...card, number: index + 1 }))
    }

    function addCard(): void {
      cards = renumbered([
        ...cards,
        { email: '', key: nextKey++, kind: 'editable', name: '', number: 0 },
      ])
      handle.update()
      focusById(`author-${cards.length}-name`)
    }

    function removeCard(key: number): void {
      let index = cards.findIndex((card) => card.key === key)
      cards = renumbered(cards.filter((card) => card.key !== key))
      errors = []
      handle.update()
      /* Focus to the card that took its place, or the one before, never to nothing. */
      focusById(`author-${Math.min(index + 1, cards.length)}-name`)
    }

    function onSubmit(event: Event): void {
      if (form === null) return
      let data = new FormData(form)
      let names = data.getAll(AUTHOR_NAME_FIELD).map(String)
      let emails = data.getAll(AUTHOR_EMAIL_FIELD).map(String)
      let typed = names.map((name, index) => ({ email: emails[index] ?? '', name }))
      let { isFinal } = handle.props
      let editable = cards.filter((card) => card.kind === 'editable')
      let check = checkAuthors(
        typed,
        isFinal
          ? {
              fixed: cards
                .filter((card) => card.kind === 'agreed')
                .map((card) => ({ email: card.email, number: card.number })),
              keepsEmptyCards: true,
              numbers: editable.map((card) => card.number),
            }
          : {},
      )
      if (check.errors.length > 0) {
        event.preventDefault()
        if (!isFinal) {
          /* The cards the check kept, a wholly empty one dropped, so each error stands under the
             card its number names, as it does in the server's answer. */
          cards = check.authors.map((author, index) => ({
            ...author,
            key: nextKey++,
            kind: 'editable' as const,
            number: index + 1,
          }))
        }
        errors = check.errors
        handle.update()
        handle.queueTask(() => summary?.focus())
        return
      }
      errors = []
      handle.update()
    }

    return () => {
      let props = handle.props
      if (props.errors !== shownErrors) {
        shownErrors = props.errors
        errors = props.errors
        if (errors.length > 0) handle.queueTask(() => summary?.focus())
      }
      return (
        <form
          action={props.action}
          method="post"
          {...returnMark(props.cancelHref)}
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
          {/* Enter submits through the first submit button, which would otherwise be _Odebrat_. */}
          <button
            aria-hidden="true"
            disabled={isPending}
            mix={defaultSubmitStyle}
            name="intent"
            tabIndex={-1}
            type="submit"
            value="save"
          />
          <input name="_csrf" type="hidden" value={props.csrfToken} />
          {props.hidden.map((field) => (
            <input name={field.name} type="hidden" value={field.value} />
          ))}
          <PageChangeDialogBody>
            <DialogText>{props.lead}</DialogText>
            {props.callout === null ? null : (
              <Callout tone="error">
                <CalloutTitle>
                  <CalloutParts parts={props.callout.title} />
                </CalloutTitle>
                <p style={{ margin: 0 }}>
                  <CalloutParts parts={props.callout.text} />
                </p>
              </Callout>
            )}
            {errors.length === 0 ? null : (
              <div
                id={AUTHORS_SUMMARY_ID}
                mix={ref((node) => {
                  summary = node as HTMLElement
                })}
                tabIndex={-1}
              >
                <Callout tone="error">
                  <CalloutTitle>{summaryTitle(errors.length)}</CalloutTitle>
                  <CalloutList>
                    {errors.map((error) => (
                      <li key={error.key}>
                        <a href={`#${error.key === 'authors' ? 'author-1-name' : error.key}`}>
                          {fieldLabel(error.key)}
                        </a>
                      </li>
                    ))}
                  </CalloutList>
                </Callout>
              </div>
            )}
            <RequiredLegend />
            <AuthorCards
              canAdd={!props.isFinal}
              cards={cards}
              errors={errors}
              isPending={isPending}
              onAdd={addCard}
              onRemove={removeCard}
              removable={props.isFinal ? 'none' : 'all-of-two'}
            />
            <p mix={noteStyle}>{props.note}</p>
          </PageChangeDialogBody>
          <DialogActions>
            {/* No `intent`: the server takes a save without one, and the hidden submit above sends
                `save` for Enter. */}
            <PendingSubmit
              cancel={{ href: props.cancelHref, label: 'Zrušit' }}
              label={props.confirmLabel}
              pendingLabel={props.pendingLabel}
            />
          </DialogActions>
        </form>
      )
    }
  },
)
