import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import {
  alarmBandStyle,
  bandLinkStyle,
  bandListStyle,
  bandStyle,
  bandTitleStyle,
} from '../../../ui/public/band-style.ts'
import { errors as errorCount } from '../../../ui/public/plurals.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'

/** One thing the record lacks, and the field on this screen that would answer it. */
export type BandProblem = {
  /** `#id` of a field here, a route away from here, or nothing where neither applies. */
  href?: string
  message: string
}

interface InvoiceBandProps extends SerializableProps {
  problems: BandProblem[]
}

/**
 * What the record lacks, standing above the form that can fix it.
 *
 * The same band the doklad carries, down to the sentences: *„Pás patří záznamu a jde s ním na
 * každou obrazovku, kde ten záznam je"* (`04 Navigace a hlášky` → **Banner a souhrn chyb**, `9c/7`). Two
 * differences the design names, and only two — it has no action, because *Upravit* would lead
 * to the screen the reader is on, and its bullets are links to the fields.
 *
 * An island because of what typing does to it: **a bullet only ever goes out.** The first
 * change to a field's value takes its bullet, and at nothing left the band goes with it, so
 * the count falls as the invoice is repaired. Nothing lights up here — a new error waits for
 * the next refused act, which is the summary's business and not this one's.
 *
 * It clears on the field's **first change**, not on the value becoming right, because that is
 * the rule the field's own frame already follows (`Chybový stav pole`: *„Hlasitá fáze toho
 * pole končí první změnou jeho hodnoty"*). Two rules would let the band and the field it points
 * at disagree in front of the reader.
 *
 * No `role="alert"`: at opening this is ordinary content in reading order, and nothing was
 * refused. Interruption belongs to the summary after a refused act.
 */
export const InvoiceBandIsland = clientEntry(
  import.meta.url,
  function InvoiceBandIsland(handle: Handle<InvoiceBandProps>) {
    let problems = [...handle.props.problems]
    let isRedrawn = watchRedraw(handle.props.problems)

    function clear(target: EventTarget | null): void {
      if (!(target instanceof Element) || target.id === '') return

      let remaining = problems.filter((problem) => problem.href !== `#${target.id}`)
      if (remaining.length === problems.length) return

      problems = remaining
      handle.update()
    }

    return () => {
      // A round trip redraws the band from the record as the server now reads it.
      if (isRedrawn(handle.props.problems)) problems = [...handle.props.problems]

      if (problems.length === 0) return null

      return (
        <div
          mix={[
            bandStyle,
            alarmBandStyle,
            /* On the document, because the fields belong to other islands and to the plain
               form around them; the band knows them only by the id its own bullets point at. */
            ref((node, signal) => {
              node.ownerDocument.addEventListener('input', (event) => clear(event.target), {
                signal,
              })
            }),
          ]}
        >
          <div>
            <div
              mix={bandTitleStyle}
            >{`Fakturu nelze vystavit — ${errorCount(problems.length)}`}</div>
            <ul mix={bandListStyle}>
              {problems.map((problem) => (
                <li key={problem.message}>
                  {problem.href === undefined ? (
                    problem.message
                  ) : (
                    <a href={problem.href} mix={bandLinkStyle}>
                      {problem.message}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )
    }
  },
)
