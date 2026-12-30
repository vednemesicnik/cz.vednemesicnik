import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import {
  type RuleSchedule,
  SAMPLE_CHANGE_EVENT,
  type ScheduleCallout,
} from './rule-schedule-change.ts'

export type RuleScheduleCalloutProps = {
  callout: ScheduleCallout
  /** Where the dates are asked for, with the edited rule in its query. */
  scheduleHref: string
}

/** The fields of the form the dates hang on. */
const SCHEDULE_FIELDS = ['period', 'startsOn', 'outcome', 'end.kind', 'end.count', 'end.on']

const TYPING_PAUSE_MS = 300
const ANSWER_TIMEOUT_MS = 10_000

/** Whether a field the dates hang on holds something else than the page was drawn with. */
function isScheduleChanged(form: HTMLFormElement): boolean {
  return Array.from(form.elements).some(
    (field) =>
      field instanceof HTMLInputElement &&
      SCHEDULE_FIELDS.includes(field.name) &&
      (field.type === 'radio'
        ? field.checked !== field.defaultChecked
        : field.value !== field.defaultValue),
  )
}

/**
 * What the rule will do once it is saved, over the form's buttons (`1h`, `1i`). The server counts the
 * dates, since the browsers of the floor have no `Temporal`. Before the runtime the band holds what the
 * page was drawn with. Where no answer comes it leaves, since it would speak of fields that have changed.
 */
export const RuleScheduleCallout = clientEntry(
  import.meta.url,
  function RuleScheduleCallout(handle: Handle<RuleScheduleCalloutProps>) {
    let callout: ScheduleCallout | null = handle.props.callout
    let pause: ReturnType<typeof setTimeout> | undefined
    let asked: AbortController | undefined

    function show(form: HTMLFormElement, schedule: RuleSchedule | null): void {
      callout = schedule?.callout ?? null
      handle.update()
      form.dispatchEvent(new CustomEvent(SAMPLE_CHANGE_EVENT, { detail: schedule?.sample ?? null }))
    }

    async function ask(form: HTMLFormElement): Promise<void> {
      let request = new AbortController()
      asked = request
      let url = new URL(handle.props.scheduleHref, location.href)
      let fields = new FormData(form)
      for (let name of SCHEDULE_FIELDS) url.searchParams.set(name, String(fields.get(name) ?? ''))

      let schedule: RuleSchedule | null = null
      try {
        let response = await fetch(url, {
          headers: { Accept: 'application/json' },
          redirect: 'manual',
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]),
        })
        if (response.ok) schedule = (await response.json()) as RuleSchedule
      } catch {
        /* No answer in time, or none at all: the band leaves below. */
      }
      if (!request.signal.aborted) show(form, schedule)
    }

    function follow(node: HTMLElement, signal: AbortSignal): void {
      let form = node.closest('form')
      if (form === null) return

      form.addEventListener(
        'input',
        (event) => {
          let { target } = event
          if (!(target instanceof HTMLInputElement) || !SCHEDULE_FIELDS.includes(target.name))
            return
          asked?.abort()
          clearTimeout(pause)
          pause = setTimeout(() => void ask(form), TYPING_PAUSE_MS)
        },
        { signal },
      )
      /* Filled in before the script came, or put back by the browser after _Zpět_. */
      if (isScheduleChanged(form)) void ask(form)
      signal.addEventListener('abort', () => {
        clearTimeout(pause)
        asked?.abort()
      })
    }

    return () => (
      <div mix={ref(follow)} role="status">
        {callout === null ? null : (
          <Callout tone={callout.isWarning ? 'warning' : 'info'}>
            <CalloutTitle>{callout.title}</CalloutTitle>
            {callout.sentences.join(' ')}
          </Callout>
        )}
      </div>
    )
  },
)
