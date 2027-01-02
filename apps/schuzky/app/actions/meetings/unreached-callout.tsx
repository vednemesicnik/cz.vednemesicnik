import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'

import { UNREACHED_ONCE, UNREACHED_TEXT, type UnreachedAbout } from './unreached-text.ts'

/** Whom an e-mail did not reach. */
export type UnreachedPeople = { about: UnreachedAbout; addresses: string[] }

/* Every address in one value to copy. */
const addressesStyle = css({ display: 'block', marginTop: '8px' })

const onceStyle = css({ display: 'block', fontSize: 'var(--font-size-sm)', marginTop: '8px' })

/**
 * Whom an e-mail of the app did not reach and what to tell them (`14al`, `14o`, `14t`). After
 * changed dates it is here only once; otherwise until a newer e-mail leaves.
 */
export function UnreachedCallout(handle: Handle<{ people: UnreachedPeople }>) {
  return () => {
    let { about, addresses } = handle.props.people
    return (
      <Callout tone="error">
        {UNREACHED_TEXT[about]}
        <span mix={addressesStyle}>
          <CopyButton shown={addresses.join(', ')} value={addresses.join(', ')} />
        </span>
        {about === 'dates-changed' ? <span mix={onceStyle}>{UNREACHED_ONCE}</span> : null}
      </Callout>
    )
  }
}
