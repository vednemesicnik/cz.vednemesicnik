import { clsx } from 'clsx'
import { createContext, type ReactNode, useContext, useId } from 'react'

import styles from './_styles.module.css'

type NextStepAreaContextValue = {
  headingId: string
}

const Context = createContext<NextStepAreaContextValue | undefined>(undefined)

type Props = {
  children: ReactNode
  /** `aside` for an area outside the page's own content, named by its heading. */
  element?: 'section' | 'aside'
  className?: string
}

/**
 * One way on from a page, on its own surface (design 15c): a heading, a
 * sentence and an address or a link. A `section` stays unnamed, so it does not
 * become a region landmark; an `aside` is a landmark, named by its heading.
 *
 * @param props.children - `NextStepAreaHeading`, `NextStepAreaText` and
 * optionally `NextStepAreaLink`
 * @param props.element - `section` (default) or `aside`
 * @returns The area
 */
export const NextStepArea = ({
  children,
  element: Element = 'section',
  className,
}: Props) => {
  const headingId = useId()

  return (
    <Context.Provider value={{ headingId }}>
      <Element
        aria-labelledby={Element === 'aside' ? headingId : undefined}
        className={clsx(styles.area, className)}
      >
        {children}
      </Element>
    </Context.Provider>
  )
}

/**
 * The enclosing `NextStepArea`'s values, for its parts.
 *
 * @returns The id its heading carries
 */
export const useNextStepArea = () => {
  const context = useContext(Context)

  if (context === undefined) {
    throw new Error('useNextStepArea must be used within a NextStepArea')
  }

  return context
}
