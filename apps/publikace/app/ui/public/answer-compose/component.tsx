import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { QueueItemActions } from '@vednemesicnik/ui/public/queue-item-actions/component.tsx'
import { QueueItemCompose } from '@vednemesicnik/ui/public/queue-item-compose/component.tsx'
import {
  PENDING_WAIT_EVENT,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'

/**
 * What the form says and does in each moment of `13d`/`13e`:
 *
 * - `write`: the field is editable, _Odeslat odpověď_ and _Zrušit_;
 * - `unconfirmed`: the Mailer did not confirm a send, the field is locked so a retry sends the
 *   same text, _Odeslat znovu_ and _Zavřít_;
 * - `closed`: nothing more can go from here (refused for good, or another answer went), the text
 *   stays to be copied, _Zavřít_ alone.
 */
export type AnswerComposeMode = 'closed' | 'unconfirmed' | 'write'

export type AnswerComposeProps = {
  /** Where the form posts: the answer, or the retry of the one on record. */
  action: string
  /** The card's anchor: the form opens from `reply-{anchor}-answer` and hides `reply-{anchor}-actions`. */
  anchor: string
  /** The stored answer a retry sends again. */
  answerId: string | null
  callout: { text: string; title: string; tone: 'error' | 'success' | 'warning' } | null
  /** _Zrušit_ or _Zavřít_ as a link to the queue without the form, for a page without script. */
  closeHref: string
  closeLabel: string
  csrfToken: string
  /** The sentence under the field when the text cannot go as it is (`13d`). */
  error: string | null
  /** The note under the field; empty where the text can only be copied (`13e`). */
  hint: string
  /** Open as the page is drawn: `?reply=`, or the answer coming back from a send. */
  isOpen: boolean
  label: string
  maxLength: number
  /** The reply the card showed, which the answer is to. */
  messageId: string
  mode: AnswerComposeMode
  /** The name under the text, `null` for the newsroom's signature alone. */
  signatureName: string | null
  newsroom: string
  pendingLabel: string
  submitLabel: string
  text: string
}

/* The hint and the signature as lines of their own, 6 px apart as a field's lines are. */
const hintLineStyle = css({ display: 'block', '& + &': { marginTop: '6px' } })

/**
 * The answer on a card of _Ke kontrole_ (`13d`, r1oqllvb): a form under the quote that stands in
 * for the card's actions while it is open, so the card has one main action. It opens in place from
 * _Odpovědět_, which stays a link to `?reply=` that opens it on a page without script, and each
 * card keeps its own text. _Zrušit_ throws the text away and gives focus back to _Odpovědět_.
 *
 * It sends through `PendingSubmit`, which waits as the design system's `Dialog` does (`13d`); the
 * island follows that wait to lock its own _Zrušit_/_Zavřít_, which closes in place, and gets it
 * back also when the answer draws no submit (`closed`).
 *
 * The field takes `defaultValue`: a hydrated `value` is controlled and would undo typing.
 */
export const AnswerCompose = clientEntry(
  import.meta.url,
  function AnswerCompose(handle: Handle<AnswerComposeProps>) {
    let isOpen = handle.props.isOpen
    let isWaiting = false
    let field: HTMLTextAreaElement | null = null

    function others(): { actions: HTMLElement | null; opener: HTMLElement | null } {
      let { anchor } = handle.props
      return {
        actions: document.getElementById(`reply-${anchor}-actions`),
        opener: document.getElementById(`reply-${anchor}-answer`),
      }
    }

    function open(): void {
      isOpen = true
      handle.update()
      requestAnimationFrame(() => field?.focus())
    }

    function close(): void {
      isOpen = false
      if (field !== null && handle.props.mode === 'write') field.value = ''
      handle.update()
      requestAnimationFrame(() => others().opener?.focus())
    }

    /*
     * Whether the server drew the form open last time. A reload of the page keeps this island's
     * state and hands it new props, so a change of that answer wins over what was clicked here;
     * the same answer again leaves the form as the editor left it.
     */
    let drawnOpen = handle.props.isOpen

    /* The island alone shows or hides the card's actions, after every render, so the two never
       stand on the card at once whatever the server drew. */
    function syncActions(): void {
      let { actions } = others()
      if (actions !== null) actions.hidden = isOpen
    }

    return () => {
      let props = handle.props
      if (props.isOpen !== drawnOpen) {
        drawnOpen = props.isOpen
        isOpen = props.isOpen
      }
      handle.queueTask(syncActions)
      let isLocked = props.mode !== 'write'

      /* `hidden` on a wrapper of its own: the form's own `display: flex` would win over the
         attribute. */
      return (
        <div hidden={isOpen ? undefined : true}>
          <QueueItemCompose
            action={props.action}
            method="post"
            mix={[
              ref((node, signal) => {
                let { opener } = others()
                opener?.addEventListener(
                  'click',
                  (event) => {
                    event.preventDefault()
                    open()
                  },
                  { signal },
                )
                if (isOpen) requestAnimationFrame(() => field?.focus())
                node.addEventListener(
                  PENDING_WAIT_EVENT,
                  (event) => {
                    isWaiting = (event as CustomEvent<boolean>).detail
                    /* The end of the wait gives the field back as it was at the press; an answer
                       that left nothing more to write locks it again here (`13e`). */
                    if (!isWaiting && field !== null && handle.props.mode !== 'write') {
                      field.readOnly = true
                      field.setAttribute('data-locked', '')
                    }
                    handle.update()
                  },
                  { signal },
                )
              }),
            ]}
          >
            <input name="_csrf" type="hidden" value={props.csrfToken} />
            <input name="reply" type="hidden" value={props.messageId} />
            {props.answerId === null ? null : (
              <input name="answer" type="hidden" value={String(props.answerId)} />
            )}
            <Field
              error={props.error ?? undefined}
              hint={
                props.hint === '' && isLocked ? undefined : (
                  <>
                    {props.hint === '' ? null : <span mix={hintLineStyle}>{props.hint}</span>}
                    {isLocked ? null : (
                      <span mix={hintLineStyle}>
                        {props.signatureName === null ? null : (
                          <>
                            {props.signatureName}
                            <br />
                          </>
                        )}
                        {props.newsroom}
                      </span>
                    )}
                  </>
                )
              }
            >
              <FieldLabel>{props.label}</FieldLabel>
              <FieldTextarea
                defaultValue={props.text}
                isLocked={isLocked}
                maxLength={props.maxLength}
                mix={ref((node) => {
                  field = node as HTMLTextAreaElement
                })}
                name="text"
                rows={6}
              />
            </Field>
            {props.callout === null ? null : (
              <div role={props.callout.tone === 'success' ? 'status' : 'alert'}>
                <Callout tone={props.callout.tone}>
                  <CalloutTitle>{props.callout.title}</CalloutTitle>
                  <p style={{ margin: 0 }}>{props.callout.text}</p>
                </Callout>
              </div>
            )}
            <QueueItemActions>
              {props.mode === 'closed' ? null : (
                <PendingSubmit label={props.submitLabel} pendingLabel={props.pendingLabel} />
              )}
              {isWaiting ? (
                <Button disabled size="sm" variant="ghost">
                  {props.closeLabel}
                </Button>
              ) : (
                <ButtonLink
                  href={props.closeHref}
                  mix={on('click', (event) => {
                    event.preventDefault()
                    close()
                  })}
                  size="sm"
                  variant="ghost"
                >
                  {props.closeLabel}
                </ButtonLink>
              )}
            </QueueItemActions>
          </QueueItemCompose>
        </div>
      )
    }
  },
)
